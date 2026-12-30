use super::*;
use std::io;
use std::os::windows::ffi::OsStrExt;
use std::ptr::null_mut;
use tokio::{
    io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader},
    net::windows::named_pipe::{NamedPipeServer, ServerOptions},
    time::{timeout, Duration},
};
use windows_sys::Win32::{
    Foundation::{CloseHandle, LocalFree},
    Security::{Authorization::*, *},
    System::Threading::{GetCurrentProcess, OpenProcessToken},
};

struct Descriptor(PSECURITY_DESCRIPTOR);
impl Drop for Descriptor {
    fn drop(&mut self) {
        unsafe {
            LocalFree(self.0);
        }
    }
}
impl Descriptor {
    fn user() -> io::Result<Self> {
        // Use the actual user SID, including for elevated processes whose default owner can be a group.
        unsafe {
            let mut token = null_mut();
            if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token) == 0 {
                return Err(io::Error::last_os_error());
            }
            let mut storage = [0usize; 128];
            let mut len = 0;
            let ok = GetTokenInformation(
                token,
                TokenUser,
                storage.as_mut_ptr().cast(),
                std::mem::size_of_val(&storage) as u32,
                &mut len,
            );
            CloseHandle(token);
            if ok == 0 {
                return Err(io::Error::last_os_error());
            }
            let sid = (*(storage.as_ptr().cast::<TOKEN_USER>())).User.Sid;
            let mut text = null_mut();
            if ConvertSidToStringSidW(sid, &mut text) == 0 {
                return Err(io::Error::last_os_error());
            }
            let user = windows_core::PCWSTR(text).to_string().unwrap_or_default();
            LocalFree(text.cast());
            let sddl: Vec<u16> = format!("D:P(A;OICI;GA;;;{user})\0")
                .encode_utf16()
                .collect();
            let mut sd = null_mut();
            if ConvertStringSecurityDescriptorToSecurityDescriptorW(
                sddl.as_ptr(),
                1,
                &mut sd,
                null_mut(),
            ) == 0
            {
                return Err(io::Error::last_os_error());
            }
            Ok(Self(sd))
        }
    }
}
pub fn protect(dir: &Path) -> io::Result<()> {
    let sd = Descriptor::user()?;
    let path: Vec<u16> = dir.as_os_str().encode_wide().chain([0]).collect();
    if unsafe {
        SetFileSecurityW(
            path.as_ptr(),
            DACL_SECURITY_INFORMATION | PROTECTED_DACL_SECURITY_INFORMATION,
            sd.0,
        )
    } == 0
    {
        return Err(io::Error::last_os_error());
    }
    Ok(())
}
fn create(name: &str, first: bool) -> io::Result<NamedPipeServer> {
    let sd = Descriptor::user()?;
    let mut attr = SECURITY_ATTRIBUTES {
        nLength: std::mem::size_of::<SECURITY_ATTRIBUTES>() as u32,
        lpSecurityDescriptor: sd.0,
        bInheritHandle: 0,
    };
    unsafe {
        ServerOptions::new()
            .first_pipe_instance(first)
            .reject_remote_clients(true)
            .create_with_security_attributes_raw(
                name,
                (&mut attr as *mut SECURITY_ATTRIBUTES).cast(),
            )
    }
}
pub struct Listener {
    task: tauri::async_runtime::JoinHandle<()>,
    endpoint: PathBuf,
    _owner: fs::File,
    enabled: Arc<AtomicBool>,
}
impl Drop for Listener {
    fn drop(&mut self) {
        self.enabled.store(false, Ordering::Release);
        self.task.abort();
        let _ = fs::remove_file(&self.endpoint);
    }
}
pub fn start(app: AppHandle, state: &Connect) -> Result<Listener, String> {
    let owner = fs::File::options()
        .create(true)
        .write(true)
        .truncate(false)
        .open(state.dir.join("owner.lock"))
        .map_err(err)?;
    owner.try_lock().map_err(|_| "already_running")?;
    let name = format!(r"\\.\pipe\burnstudio-{}", Uuid::new_v4());
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).map_err(err)?;
    let token: String = bytes.iter().map(|b| format!("{b:02x}")).collect();
    let mut pipe = create(&name, true).map_err(err)?;
    let endpoint = state.dir.join("endpoint.json");
    atomic(
        &endpoint,
        &json!({"v":1,"pipe":name,"token":token,"pid":std::process::id()}),
    )?;
    let enabled = Arc::new(AtomicBool::new(true));
    let live = enabled.clone();
    let task = tauri::async_runtime::spawn(async move {
        let slots = Arc::new(tokio::sync::Semaphore::new(8));
        loop {
            let Ok(permit) = slots.clone().acquire_owned().await else {
                break;
            };
            let connected = pipe.connect().await.is_ok();
            let Ok(next) = create(&name, false) else {
                break;
            };
            let current = std::mem::replace(&mut pipe, next);
            if connected {
                let (app, token, live) = (app.clone(), token.clone(), live.clone());
                tauri::async_runtime::spawn(async move {
                    let _permit = permit;
                    let _ =
                        timeout(Duration::from_secs(38), client(current, app, &token, live)).await;
                });
            }
        }
    });
    Ok(Listener {
        task,
        endpoint,
        _owner: owner,
        enabled,
    })
}
async fn line<R: tokio::io::AsyncBufRead + Unpin>(reader: &mut R) -> Option<Value> {
    let mut bytes = Vec::new();
    timeout(
        Duration::from_secs(3),
        reader.take(256 * 1024).read_until(b'\n', &mut bytes),
    )
    .await
    .ok()?
    .ok()?;
    if bytes.last() != Some(&b'\n') {
        return None;
    }
    serde_json::from_slice(&bytes).ok()
}
fn hello(v: &Value, token: &str) -> bool {
    v["v"] == 1 && v["type"] == "hello" && v["token"] == token
}
async fn client(
    pipe: NamedPipeServer,
    app: AppHandle,
    token: &str,
    live: Arc<AtomicBool>,
) -> Option<()> {
    let mut io = BufReader::new(pipe);
    if !hello(&line(&mut io).await?, token) {
        return None;
    }
    io.get_mut()
        .write_all(b"{\"v\":1,\"type\":\"hello\"}\n")
        .await
        .ok()?;
    let event = line(&mut io).await?;
    if !live.load(Ordering::Acquire) {
        return None;
    }
    let id = event["eventId"].clone();
    let mut ack = json!({"v":1,"type":"ack","eventId":id});
    let result = if event["v"] != 1 || !uuid(&id) {
        Err("invalid_event".into())
    } else if event["type"] == "context" {
        let state = app.state::<Connect>();
        let (tx, rx) = tokio::sync::oneshot::channel();
        let key = id.as_str()?.to_owned();
        state.consent.lock().ok()?.insert(key.clone(), tx);
        let include = event["include"]
            .as_str()
            .filter(|s| matches!(*s, "snapshot" | "selection" | "attachments"));
        let client = event["client"]
            .as_str()
            .unwrap_or("MCP")
            .chars()
            .filter(|c| !c.is_control())
            .take(100)
            .collect::<String>();
        let _ = app.emit(
            "connect://event",
            json!({"type":"context","eventId":key,"client":client,"include":include}),
        );
        let result = timeout(Duration::from_secs(30), rx).await;
        state.consent.lock().ok()?.remove(&key);
        match result {
            Ok(Ok(Some(mut data))) if live.load(Ordering::Acquire) => {
                if let Some(fields) = data.as_object_mut() {
                    fields.retain(|k, _| {
                        matches!(k.as_str(), "module" | "dimensions" | "revision")
                            || Some(k.as_str()) == include
                    });
                }
                if data.to_string().len() > 255 * 1024 {
                    return None;
                }
                ack["context"] = data;
                Ok(())
            }
            _ => Err("denied".into()),
        }
    } else {
        tauri::async_runtime::spawn_blocking(move || {
            if !live.load(Ordering::Acquire) {
                return Err("offline".into());
            }
            register(&app, event)
        })
        .await
        .ok()?
    };
    if let Err(code) = result {
        ack = json!({"v":1,"type":"error","code":code,"eventId":id})
    }
    io.get_mut()
        .write_all(format!("{ack}\n").as_bytes())
        .await
        .ok()?;
    // Keep the Windows server handle open until the peer has consumed the acknowledgement.
    let _ = timeout(Duration::from_secs(1), io.read_u8()).await;
    Some(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_bad_handshake_and_incomplete_frames() {
        assert!(!hello(
            &json!({"v":1,"type":"hello","token":"bad"}),
            "token"
        ));
        assert!(!hello(
            &json!({"v":2,"type":"hello","token":"token"}),
            "token"
        ));
        assert!(hello(
            &json!({"v":1,"type":"hello","token":"token"}),
            "token"
        ));
        tauri::async_runtime::block_on(async {
            let mut input = &b"{\"a\":1}\n{\"a\":2}\n{\"a\":3}"[..];
            assert_eq!(line(&mut input).await.unwrap()["a"], 1);
            assert_eq!(line(&mut input).await.unwrap()["a"], 2);
            assert!(line(&mut input).await.is_none());
            let bytes = vec![b'a'; 256 * 1024 + 10];
            assert!(line(&mut bytes.as_slice()).await.is_none());
        });
    }
}
