mod artifacts;
mod bridge;
pub mod codex;
use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    fs,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
};
use tauri::{AppHandle, Emitter, Manager, State};
use uuid::Uuid;

fn err(e: impl ToString) -> String {
    e.to_string()
}
fn uuid(id: &Value) -> bool {
    id.as_str().is_some_and(|s| Uuid::parse_str(s).is_ok())
}
fn atomic(path: &Path, data: &impl Serialize) -> Result<(), String> {
    let tmp = path.with_extension(Uuid::new_v4().to_string());
    let bytes = serde_json::to_vec(data).map_err(err)?;
    fs::write(&tmp, bytes)
        .and_then(|_| fs::rename(&tmp, path))
        .map_err(|e| {
            let _ = fs::remove_file(tmp);
            err(e)
        })
}

#[derive(Clone, Deserialize, Serialize)]
struct Artifact {
    role: String,
    path: String,
}
#[derive(Clone, Deserialize, Serialize)]
struct Variant {
    id: String,
    name: String,
    files: Vec<Artifact>,
    #[serde(default)]
    warnings: Vec<String>,
}
#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Batch {
    event_id: String,
    batch_id: String,
    request_id: Option<String>,
    module: String,
    tool: String,
    prompt: Option<String>,
    kind: Option<String>,
    layout: Option<String>,
    model: Option<String>,
    variants: Vec<Variant>,
    #[serde(skip_deserializing, default)]
    // routing is always supplied by the local request registry
    route: Option<Value>,
}
#[derive(Default, Serialize, Deserialize)]
struct Journal {
    batches: Vec<Value>,
    seen: Vec<String>,
    sessions: HashMap<String, String>,
}
pub struct Connect {
    dir: PathBuf,
    listener: Mutex<Option<bridge::Listener>>,
    journal: Mutex<Journal>,
    jobs: Mutex<HashMap<String, codex::Job>>,
    consent: Mutex<HashMap<String, tokio::sync::oneshot::Sender<Option<Value>>>>,
}
impl Connect {
    pub fn new(app: &AppHandle) -> std::io::Result<Self> {
        let dir = app
            .path()
            .app_local_data_dir()
            .map_err(std::io::Error::other)?
            .join("connect");
        Self::from_dir(dir)
    }
    fn from_dir(dir: PathBuf) -> std::io::Result<Self> {
        fs::create_dir_all(&dir)?;
        bridge::protect(&dir)?;
        let journal = match fs::read(dir.join("journal.json")) {
            Ok(bytes) => match serde_json::from_slice(&bytes) {
                Ok(saved) => saved,
                Err(_) => {
                    fs::rename(
                        dir.join("journal.json"),
                        dir.join(format!("journal-{}.invalid", Uuid::new_v4())),
                    )?;
                    Journal::default()
                }
            },
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Journal::default(),
            Err(e) => return Err(e),
        };
        Ok(Self {
            dir,
            journal: Mutex::new(journal),
            listener: Default::default(),
            jobs: Default::default(),
            consent: Default::default(),
        })
    }
    fn save(&self, j: &Journal) -> Result<(), String> {
        atomic(&self.dir.join("journal.json"), j)
    }
    pub fn stop(&self) {
        self.listener.lock().unwrap().take();
        for job in self.jobs.lock().unwrap().values() {
            job.cancel.store(true, Ordering::Release)
        }
        codex::shutdown();
    }
}
fn register(app: &AppHandle, event: Value) -> Result<(), String> {
    let state = app.state::<Connect>();
    register_in(&state, event, |payload| {
        let _ = app.emit("connect://event", payload);
    })
}
fn register_in(state: &Connect, event: Value, emit: impl FnOnce(Value)) -> Result<(), String> {
    let id = event["eventId"].as_str().ok_or("invalid_id")?.to_owned();
    if event["v"] != 1 || !uuid(&event["eventId"]) || !uuid(&event["batchId"]) {
        return Err("invalid_id".into());
    }
    if state.journal.lock().unwrap().seen.contains(&id) {
        return Ok(());
    }
    if event.to_string().len() > 256 * 1024 {
        return Err("too_large".into());
    }
    let mut batch = match event["type"].as_str() {
        Some("batch.ready") => {
            let mut b: Batch =
                serde_json::from_value(event.clone()).map_err(|_| "invalid_batch")?;
            if !(1..=8).contains(&b.variants.len())
                || !b.tool.starts_with(&format!("{}_", b.module))
            {
                return Err("invalid_batch".into());
            }
            if b.request_id.is_some() && !uuid(&event["requestId"]) {
                return Err("invalid_request".into());
            }
            if let Some(req) = &b.request_id {
                let jobs = state.jobs.lock().unwrap();
                if let Some(job) = jobs.get(req) {
                    if job.route["module"] != b.module {
                        return Err("wrong_module".into());
                    }
                    let mut route = job.route.clone();
                    route["cancelled"] = Value::Bool(job.cancel.load(Ordering::Acquire));
                    b.route = Some(route);
                }
            }
            let mut ids = std::collections::HashSet::new();
            for v in &b.variants {
                let primary = if b.module == "texgen" {
                    "texture"
                } else {
                    "project"
                };
                if !ids.insert(&v.id)
                    || v.id.is_empty()
                    || v.name.len() > 512
                    || v.files.len() > 10
                    || !v.files.iter().any(|f| f.role == primary)
                {
                    return Err("invalid_variant".into());
                }
                let mut roles = std::collections::HashSet::new();
                for f in &v.files {
                    if !roles.insert(&f.role) {
                        return Err("duplicate_file".into());
                    }
                    artifacts::read(&b.module, f)?;
                }
            }
            serde_json::to_value(b).map_err(err)?
        }
        Some("reply")
            if event["text"]
                .as_str()
                .is_some_and(|s| s.chars().count() <= 8000) =>
        {
            Value::Null
        }
        _ => return Err("invalid_event".into()),
    };
    let mut j = state.journal.lock().unwrap();
    if j.seen.contains(&id) {
        return Ok(());
    }
    let pos = j
        .batches
        .iter()
        .position(|b| b["batchId"] == event["batchId"]);
    if batch.is_null() {
        batch = j
            .batches
            .get(pos.ok_or("unknown_batch")?)
            .ok_or("unknown_batch")?
            .clone();
        batch["reply"] = event["text"].clone();
    } else if let Some(i) = pos {
        let old = &j.batches[i];
        if old["requestId"] != batch["requestId"] || old["module"] != batch["module"] {
            return Err("batch_conflict".into());
        }
        batch["reply"] = old["reply"].clone();
        batch["route"] = old["route"].clone();
    }
    batch["read"] = false.into();
    let previous = pos.map(|i| j.batches.remove(i));
    j.batches.push(batch.clone());
    j.seen.push(id);
    if let Err(e) = state.save(&j) {
        j.seen.pop();
        j.batches.pop();
        if let (Some(i), Some(old)) = (pos, previous) {
            j.batches.insert(i, old)
        }
        return Err(e);
    }
    drop(j);
    emit(json!({"type":"batch","batch":batch}));
    Ok(())
}
#[tauri::command]
pub async fn connect_enable(
    app: AppHandle,
    state: State<'_, Connect>,
    enabled: bool,
) -> Result<(), String> {
    let mut listener = state.listener.lock().unwrap();
    if enabled && listener.is_none() {
        *listener = Some(bridge::start(app, &state)?)
    }
    if !enabled {
        listener.take();
    }
    Ok(())
}
#[tauri::command]
pub fn connect_context(state: State<Connect>, event_id: String, context: Option<Value>) {
    if let Some(tx) = state.consent.lock().unwrap().remove(&event_id) {
        let _ = tx.send(context);
    }
}
#[tauri::command]
pub fn connect_list_batches(state: State<Connect>, all: bool) -> Vec<Value> {
    state
        .journal
        .lock()
        .unwrap()
        .batches
        .iter()
        .filter(|b| all || b["read"] != true)
        .cloned()
        .collect()
}
#[tauri::command]
pub fn connect_mark_read(state: State<Connect>, batch_id: String) -> Result<(), String> {
    let mut j = state.journal.lock().unwrap();
    let b = j
        .batches
        .iter_mut()
        .find(|b| b["batchId"] == batch_id)
        .ok_or("unknown_batch")?;
    b["read"] = true.into();
    state.save(&j)
}
fn lookup(
    state: &Connect,
    batch_id: &str,
    variant_id: &str,
    role: &str,
) -> Result<(String, Artifact), String> {
    let journal = state.journal.lock().unwrap();
    let batch = journal
        .batches
        .iter()
        .find(|b| b["batchId"] == batch_id)
        .ok_or("unknown_batch")?;
    let variants: Vec<Variant> = serde_json::from_value(batch["variants"].clone()).map_err(err)?;
    let file = variants
        .into_iter()
        .find(|v| v.id == variant_id)
        .and_then(|v| v.files.into_iter().find(|f| f.role == role))
        .ok_or("unknown_file")?;
    Ok((
        batch["module"].as_str().ok_or("unknown_module")?.into(),
        file,
    ))
}
#[tauri::command]
pub async fn connect_read_artifact(
    state: State<'_, Connect>,
    batch_id: String,
    variant_id: String,
    role: String,
) -> Result<String, String> {
    let (module, file) = lookup(&state, &batch_id, &variant_id, &role)?;
    tauri::async_runtime::spawn_blocking(move || {
        let bytes = artifacts::read(&module, &file)?;
        if role == "project" {
            String::from_utf8(bytes).map_err(err)
        } else {
            Ok(STANDARD.encode(bytes))
        }
    })
    .await
    .map_err(err)?
}

#[tauri::command]
pub async fn connect_open_model(
    state: State<'_, Connect>,
    batch_id: String,
    variant_id: String,
) -> Result<(), String> {
    let (module, file) = lookup(&state, &batch_id, &variant_id, "model")?;
    tauri::async_runtime::spawn_blocking(move || {
        artifacts::read(&module, &file)?;
        std::process::Command::new("explorer.exe")
            .arg(file.path)
            .spawn()
            .map_err(err)?;
        Ok(())
    })
    .await
    .map_err(err)?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn replies_are_idempotent_across_restarts() {
        let dir = std::env::temp_dir().join(Uuid::new_v4().to_string());
        let state = Connect::from_dir(dir.clone()).unwrap();
        let id = Uuid::new_v4().to_string();
        let reply = json!({"v":1,"type":"reply","eventId":Uuid::new_v4().to_string(),"batchId":id,"text":"test"});
        assert_eq!(
            register_in(&state, reply.clone(), |_| panic!()).unwrap_err(),
            "unknown_batch"
        );
        state
            .journal
            .lock()
            .unwrap()
            .batches
            .push(json!({"batchId":id}));
        register_in(&state, reply.clone(), |v| {
            assert_eq!(v["batch"]["reply"], "test")
        })
        .unwrap();
        let restored = Connect::from_dir(dir.clone()).unwrap();
        register_in(&restored, reply, |_| panic!()).unwrap();
        assert_eq!(restored.journal.lock().unwrap().batches.len(), 1);
        fs::remove_dir_all(dir).unwrap();
    }
}
