//! Antigravity and OpenCode speak ACP. Claude Code uses stream-json.
//! Each child gets a dedicated stdio MCP server, scoped to this request.
use super::*;
pub(super) const NAMES: [&str; 3] = ["antigravity", "opencode", "claude"];
fn program(client: &str) -> Result<PathBuf, String> {
    let (name, package) = match client {
        "antigravity" => ("agy.exe", ""),
        "opencode" => ("opencode.exe", "opencode-windows-x64/bin/opencode.exe"),
        "claude" => (
            "claude.exe",
            "@anthropic-ai/claude-code-win32-x64/claude.exe",
        ),
        _ => return Err("unknown_client".into()),
    };
    if let Ok(p) = executable(name) {
        return Ok(p);
    }
    if let Some(local) = std::env::var_os("LOCALAPPDATA") {
        let base = PathBuf::from(local);
        let path = if package.is_empty() {
            base.join("agy/bin/agy.exe")
        } else {
            base.join("dev.burncraft.launcher/clients/node_modules")
                .join(package)
        };
        if path.is_file() {
            return Ok(path);
        }
    }
    Err(format!("{name} · PATH"))
}

struct Scope(PathBuf);
impl Drop for Scope {
    fn drop(&mut self) {
        if let Ok(files) = fs::read_dir(&self.0) {
            for file in files.flatten() {
                let _ = fs::remove_file(file.path());
            }
        }
        let _ = fs::remove_dir(&self.0);
    }
}
impl Scope {
    fn new(base: &Path) -> Result<Self, String> {
        let dir = base.join("turns").join(Uuid::new_v4().to_string());
        fs::create_dir_all(&dir).map_err(err)?;
        Ok(Self(dir))
    }
    fn server(&self, req: &Value) -> Result<Value, String> {
        let script = artifacts::server_dir().join("src/server.js");
        if !script.is_file() {
            return Err(format!("MCP · {}", script.display()));
        }
        let mut env = json!({"BURNSTUDIO_TURN_DIR":self.0,"BURNSTUDIO_TURN_ID":req["requestId"].as_str().unwrap_or(""),"BURNSTUDIO_TURN_MODULE":req["module"].as_str().unwrap_or("")});
        for key in [
            "TEXGEN_CONFIG",
            "SCHEMBUILD_CONFIG",
            "BBENCH_CONFIG",
            "SCENECREATOR_CONFIG",
        ] {
            if let Ok(value) = std::env::var(key) {
                env[key] = value.into();
            }
        }
        Ok(json!({"command":executable("node.exe")?,"args":[script],"env":env}))
    }
    fn modules(&self, cancel: &AtomicBool) -> Result<Vec<&'static str>, String> {
        let path = self.0.join("ready.json");
        for _ in 0..200 {
            if cancel.load(Ordering::Acquire) {
                return Err("cancelled".into());
            }
            if path.is_file() {
                let tools: Vec<String> =
                    serde_json::from_slice(&fs::read(&path).map_err(err)?).map_err(err)?;
                return Ok(MODULES
                    .into_iter()
                    .filter(|m| {
                        ["prepare", "render"]
                            .iter()
                            .all(|op| tools.contains(&format!("{m}_{op}")))
                    })
                    .collect());
            }
            thread::sleep(Duration::from_millis(50));
        }
        Err("MCP · burnstudio-texgen · timeout".into())
    }
    fn collect(
        &self,
        state: &Connect,
        req: &Value,
        emit: &impl Fn(Value),
    ) -> Result<Option<Value>, String> {
        for file in fs::read_dir(&self.0).map_err(err)?.flatten() {
            let p = file.path();
            if p.extension().is_none_or(|x| x != "json") || p.ends_with("ready.json") {
                continue;
            }
            let meta = fs::symlink_metadata(&p).map_err(err)?;
            if !meta.is_file() || meta.len() > 256 * 1024 {
                return Err("invalid_batch".into());
            }
            let event: Value = serde_json::from_slice(&fs::read(&p).map_err(err)?).map_err(err)?;
            if event["requestId"] != req["requestId"] || event["module"] != req["module"] {
                return Err("invalid_request".into());
            }
            if let Err(problem) = register_in(state, event.clone(), emit) {
                return Ok(Some(json!({"problem":problem,"recovery":event})));
            }
        }
        Ok(None)
    }
}

fn next(rpc: &Rpc, deadline: Instant, cancel: &AtomicBool) -> Result<Value, String> {
    while Instant::now() < deadline {
        if cancel.load(Ordering::Acquire) {
            return Err("cancelled".into());
        }
        match rpc.rx.recv_timeout(Duration::from_millis(100)) {
            Ok(msg) => return Ok(msg),
            Err(mpsc::RecvTimeoutError::Timeout) => continue,
            Err(_) => return Err("CLI · disconnected".into()),
        }
    }
    Err("CLI · timeout".into())
}

fn acp(rpc: &mut Rpc, method: &str, params: Value, cancel: &AtomicBool) -> Result<Value, String> {
    rpc.id += 1;
    rpc.write(json!({"jsonrpc":"2.0","id":rpc.id,"method":method,"params":params}))?;
    let deadline = Instant::now() + Duration::from_secs(45);
    loop {
        let msg = next(rpc, deadline, cancel)?;
        if msg.get("method").is_some() {
            if msg.get("id").is_some() {
                rpc.write(json!({"jsonrpc":"2.0","id":msg["id"],"error":{"code":-32601,"message":"Unsupported"}}))?;
            }
            continue;
        }
        if msg["id"] != rpc.id {
            continue;
        }
        if let Some(error) = msg.get("error") {
            return Err(format!(
                "{method} · {}",
                error["message"].as_str().unwrap_or("error")
            ));
        }
        return Ok(msg["result"].clone());
    }
}

fn catalog(response: &Value, claude: bool) -> Vec<Value> {
    let options = response["configOptions"].as_array().and_then(|a| {
        a.iter()
            .find(|o| o["category"] == "model" || o["id"] == "model")
    });
    let items = if claude {
        response["models"].as_array()
    } else {
        options
            .and_then(|m| m["options"].as_array())
            .or_else(|| response["models"]["availableModels"].as_array())
    };
    items
        .into_iter()
        .flatten()
        .filter_map(|m| {
            let id = m["value"].as_str().or_else(|| m["modelId"].as_str())?;
            let name = m["name"]
                .as_str()
                .or_else(|| m["displayName"].as_str())
                .unwrap_or(id);
            Some(json!({"model":id,"displayName":name,"inputModalities":["text","image"]}))
        })
        .collect()
}

struct Session {
    rpc: Rpc,
    id: Option<String>,
    models: Vec<Value>,
    version: Value,
    claude: bool,
}
fn connect(
    mut cmd: Command,
    client: &str,
    dir: &Path,
    scope: &Scope,
    req: &Value,
    saved: Option<&str>,
    cancel: &AtomicBool,
) -> Result<Session, String> {
    cmd.current_dir(dir).creation_flags(0x08000000);
    let mut server = scope.server(req)?;
    let claude = client == "claude";
    if claude {
        cmd.args([
            "-p",
            "--verbose",
            "--input-format",
            "stream-json",
            "--output-format",
            "stream-json",
            "--include-partial-messages",
            "--strict-mcp-config",
            "--setting-sources",
            "",
            "--tools",
            "",
            "--permission-mode",
            "dontAsk",
            "--allowedTools",
            "mcp__burnstudio-texgen",
            "--mcp-config",
        ])
        .arg(json!({"mcpServers":{(SERVER):server}}).to_string());
        if let Some(id) = saved {
            cmd.arg("--resume").arg(id);
        }
        if let Some(model) = req["model"].as_str().filter(|s| *s != "default") {
            cmd.arg("--model").arg(model);
        }
        let mut rpc = Rpc::spawn(&mut cmd)?;
        rpc.write(json!({"type":"control_request","request_id":"init","request":{"subtype":"initialize"}}))?;
        let deadline = Instant::now() + Duration::from_secs(40);
        loop {
            let msg = next(&rpc, deadline, cancel)?;
            if msg["response"]["request_id"] == "init" {
                let r = &msg["response"]["response"];
                if msg["response"]["subtype"] != "success" {
                    return Err("Claude Code · initialize".into());
                }
                return Ok(Session {
                    rpc,
                    id: saved.map(String::from),
                    models: catalog(r, true),
                    version: json!("Claude Code"),
                    claude,
                });
            }
        }
    }
    cmd.arg("acp");
    if client == "antigravity" {
        cmd.arg("--include-default-customizations=false");
    }
    let mut rpc = Rpc::spawn(&mut cmd)?;
    let info = acp(
        &mut rpc,
        "initialize",
        json!({"protocolVersion":1,"clientCapabilities":{},"clientInfo":{"name":"BurnStudio","version":"1"}}),
        cancel,
    )?;
    server["name"] = SERVER.into();
    server["env"] = Value::Array(
        server["env"]
            .as_object()
            .unwrap()
            .iter()
            .map(|(k, v)| json!({"name":k,"value":v}))
            .collect(),
    );
    let mut params = json!({"cwd":dir,"mcpServers":[server]});
    let method = if let Some(id) = saved {
        params["sessionId"] = id.into();
        if info["agentCapabilities"]["sessionCapabilities"]["resume"].is_object() {
            "session/resume"
        } else {
            "session/load"
        }
    } else {
        "session/new"
    };
    let start = acp(&mut rpc, method, params, cancel)?;
    let id = start["sessionId"]
        .as_str()
        .or(saved)
        .ok_or("sessionId")?
        .to_owned();
    if let Some(model) = req["model"].as_str() {
        acp(
            &mut rpc,
            "session/set_config_option",
            json!({"sessionId":id,"configId":"model","value":model}),
            cancel,
        )?;
    }
    Ok(Session {
        rpc,
        id: Some(id),
        models: catalog(&start, false),
        version: info["agentInfo"]["version"].clone(),
        claude,
    })
}

pub(super) fn status(base: &Path, client: &str) -> Result<Value, String> {
    let cancel = AtomicBool::new(false);
    let scope = Scope::new(base)?;
    let dir = base.join("checks").join(client);
    let cmd = Command::new(program(client)?);
    fs::create_dir_all(&dir).map_err(err)?;
    let session = connect(cmd, client, &dir, &scope, &Value::Null, None, &cancel)?;
    let modules = scope.modules(&cancel)?;
    let signed = if session.claude {
        let mut cmd = Command::new(program(client)?);
        cmd.creation_flags(0x08000000)
            .current_dir(dir)
            .args(["auth", "status", "--json"]);
        // auth status prints one multi-line JSON object, not stream-json.
        let output = cmd.output().map_err(err)?;
        serde_json::from_slice::<Value>(&output.stdout).map_err(err)?["loggedIn"] == true
    } else {
        !session.models.is_empty()
    };
    let mut info = json!({"version":session.version,"signed":signed,"modules":modules,"models":session.models,"server":artifacts::server_dir().join("src/server.js")});
    if session.claude && !signed {
        info["login"] = format!(
            "& '{}' auth login",
            program(client)?.display().to_string().replace("'", "''")
        )
        .into();
    }
    Ok(info)
}

fn prompt(input: Vec<Value>, claude: bool) -> Vec<Value> {
    let mut parts = vec![json!({"type":"text","text":INSTRUCTIONS})];
    for item in input {
        if item["type"] == "text" {
            parts.push(json!({"type":"text","text":item["text"]}));
        } else if let Some((mime, data)) = item["url"]
            .as_str()
            .and_then(|u| u.strip_prefix("data:"))
            .and_then(|u| u.split_once(";base64,"))
        {
            parts.push(if claude {
                json!({"type":"image","source":{"type":"base64","media_type":mime,"data":data}})
            } else {
                json!({"type":"image","mimeType":mime,"data":data})
            });
        }
    }
    parts
}

fn permission(
    state: &Connect,
    msg: &Value,
    client: &str,
    cancel: &AtomicBool,
    emit: &impl Fn(Value),
) -> Value {
    let p = &msg["params"];
    let tool = &p["toolCall"];
    let key = Uuid::new_v4().to_string();
    let (tx, mut rx) = tokio::sync::oneshot::channel();
    state.consent.lock().unwrap().insert(key.clone(), tx);
    let detail = tool["rawInput"].to_string();
    emit(
        json!({"type":"permission","eventId":key,"client":client,"title":tool["title"],"detail":detail.chars().take(500).collect::<String>()}),
    );
    let mut allowed = false;
    for _ in 0..160 {
        if cancel.load(Ordering::Acquire) {
            break;
        }
        if let Ok(result) = rx.try_recv() {
            allowed = result == Some(Value::Bool(true));
            break;
        }
        thread::sleep(Duration::from_millis(100));
    }
    state.consent.lock().unwrap().remove(&key);
    let option = p["options"]
        .as_array()
        .into_iter()
        .flatten()
        .find(|o| o["kind"] == "allow_once");
    let outcome = match option {
        Some(o) if allowed => json!({"outcome":"selected","optionId":o["optionId"]}),
        _ => json!({"outcome":"cancelled"}),
    };
    json!({"jsonrpc":"2.0","id":msg["id"],"result":{"outcome":outcome}})
}

pub(super) fn run(
    state: &Connect,
    req: &Value,
    base: &Path,
    cancel: &AtomicBool,
    emit: impl Fn(Value),
) -> Result<Value, String> {
    let client = req["client"].as_str().ok_or("client")?;
    run_with(
        Command::new(program(client)?),
        state,
        req,
        base,
        cancel,
        emit,
    )
}
fn run_with(
    cmd: Command,
    state: &Connect,
    req: &Value,
    base: &Path,
    cancel: &AtomicBool,
    emit: impl Fn(Value),
) -> Result<Value, String> {
    let client = req["client"].as_str().ok_or("client")?;
    if !NAMES.contains(&client) {
        return Err("unknown_client".into());
    }
    let dir = base.join(client);
    fs::create_dir_all(&dir).map_err(err)?;
    let input = turn_input(state, req, &dir)?;
    let key = format!("{client}:{}", req["chat"].as_str().ok_or("chat")?);
    let saved = state.journal.lock().unwrap().sessions.get(&key).cloned();
    let scope = Scope::new(&state.dir)?;
    let mut session = connect(cmd, client, &dir, &scope, req, saved.as_deref(), cancel)?;
    let module = req["module"].as_str().ok_or("module")?;
    if !scope.modules(cancel)?.contains(&module) {
        return Err("MCP · module".into());
    }
    let parts = prompt(input, session.claude);
    let rpc = &mut session.rpc;
    if session.claude {
        rpc.write(json!({"type":"user","message":{"role":"user","content":parts},"parent_tool_use_id":null,"session_id":session.id.as_deref().unwrap_or("")}))?;
    } else {
        rpc.id += 1;
        rpc.write(json!({"jsonrpc":"2.0","id":rpc.id,"method":"session/prompt","params":{"sessionId":session.id,"prompt":parts}}))?;
    }
    let deadline = Instant::now() + Duration::from_secs(300);
    let mut text = String::new();
    let mut last = Instant::now() - Duration::from_secs(1);
    let result = (|| -> Result<(), String> {
        loop {
            let v = next(rpc, deadline, cancel)?;
            if session.claude {
                if let Some(id) = v["session_id"].as_str() {
                    session.id = Some(id.to_string());
                }
                match v["type"].as_str() {
                    Some("result") => {
                        if v["is_error"] == true {
                            return Err(v["result"]
                                .as_str()
                                .or_else(|| v["errors"][0].as_str())
                                .unwrap_or("Claude Code · error")
                                .into());
                        }
                        if let Some(s) = v["result"].as_str().filter(|s| !s.is_empty()) {
                            text = s.to_string();
                        }
                        break;
                    }
                    Some("stream_event") => {
                        let event = &v["event"];
                        if event["type"] == "message_start" && !text.is_empty() {
                            text.push_str("\n\n")
                        }
                        if let Some(chunk) = event["delta"]["text"].as_str() {
                            text.push_str(chunk)
                        } else {
                            continue;
                        }
                    }
                    _ => continue,
                }
            } else if v["method"] == "session/request_permission" {
                rpc.write(permission(state, &v, client, cancel, &emit))?;
                continue;
            } else if v.get("method").is_some() {
                if v.get("id").is_some() {
                    rpc.write(json!({"jsonrpc":"2.0","id":v["id"],"error":{"code":-32601,"message":"Unsupported"}}))?;
                    continue;
                }
                let p = &v["params"];
                let u = &p["update"];
                if v["method"] != "session/update"
                    || p["sessionId"].as_str() != session.id.as_deref()
                    || u["sessionUpdate"] != "agent_message_chunk"
                {
                    continue;
                }
                text.push_str(u["content"]["text"].as_str().unwrap_or(""));
            } else if v["id"] == rpc.id {
                if let Some(error) = v.get("error") {
                    return Err(error["message"].as_str().unwrap_or("ACP · error").into());
                }
                if v["result"]["stopReason"] != "end_turn" {
                    return Err(v["result"]["stopReason"]
                        .as_str()
                        .unwrap_or("ACP · stopped")
                        .into());
                }
                break;
            } else {
                continue;
            }
            if last.elapsed().as_millis() >= 80 {
                emit(json!({"type":"progress","requestId":req["requestId"],"text":text}));
                last = Instant::now();
            }
        }
        Ok(())
    })();
    if result.is_err() {
        let _ = rpc.write(if session.claude {
            json!({"type":"control_request","request_id":"stop","request":{"subtype":"interrupt"}})
        } else {
            json!({"jsonrpc":"2.0","method":"session/cancel","params":{"sessionId":session.id}})
        });
    }
    drop(session.rpc);
    let mut reply = scope
        .collect(state, req, &emit)?
        .unwrap_or_else(|| json!({}));
    if let Some(id) = session.id {
        let mut j = state.journal.lock().unwrap();
        j.sessions.insert(key, id);
        state.save(&j)?;
    }
    reply["text"] = text.into();
    reply["cancelled"] = cancel.load(Ordering::Acquire).into();
    if let Err(problem) = result {
        if reply["problem"].is_null() {
            reply["problem"] = problem.into();
        }
    }
    Ok(reply)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn streams_images_and_resumes_per_client() {
        let base = std::env::temp_dir().join(Uuid::new_v4().to_string());
        let state = Connect::from_dir(base.clone()).unwrap();
        for mode in ["start", "resume"] {
            for client in NAMES {
                let mut cmd = Command::new(executable("node.exe").unwrap());
                cmd.arg(
                    Path::new(env!("CARGO_MANIFEST_DIR"))
                        .join("../tests/fixtures/fake-clients.cjs"),
                )
                .arg(client)
                .arg(mode);
                let req = json!({"requestId":Uuid::new_v4().to_string(),"client":client,"chat":"one","module":"texgen","text":"Hello","context":{},"images":["data:image/png;base64,abcd"],"model":"test"});
                let out = run_with(cmd, &state, &req, &base, &AtomicBool::new(false), |v| {
                    assert_eq!(v["type"], "progress")
                })
                .unwrap();
                assert_eq!(out["text"], "Hello world");
            }
        }
        assert_eq!(state.journal.lock().unwrap().sessions.len(), 3);
        fs::remove_dir_all(base).unwrap();
    }
    #[test]
    #[ignore]
    fn installed_clients() {
        let base = std::env::temp_dir().join(Uuid::new_v4().to_string());
        for client in NAMES {
            let info = status(&base, client).unwrap_or_else(|e| panic!("{client}: {e}"));
            println!(
                "{client} signed={} models={} modules={}",
                info["signed"],
                info["models"].as_array().unwrap().len(),
                info["modules"]
            );
            assert!(!info["models"].as_array().unwrap().is_empty());
            assert_eq!(info["modules"].as_array().unwrap().len(), 4);
        }
    }
}
