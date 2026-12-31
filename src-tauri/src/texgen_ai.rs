use base64::{engine::general_purpose::STANDARD, Engine};
use reqwest::{Client, Url};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    collections::{BTreeMap, HashMap}, fs, io::Read, path::{Path, PathBuf}, sync::Mutex, time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter, Manager, State, Window};
use tauri_plugin_dialog::DialogExt;
use tokio::task::AbortHandle;

#[derive(Default)]
pub struct Jobs(Mutex<HashMap<String, AbortHandle>>);

#[derive(Deserialize)]
pub struct Connection {
    provider: String,
    endpoint: String,
    model: String,
}

impl Connection {
    fn url(&self, route: &str) -> Result<Url, String> {
        let endpoint = match self.provider.as_str() {
            "google" => "https://generativelanguage.googleapis.com/v1beta/openai",
            "openrouter" => "https://openrouter.ai/api/v1",
            "ollama" if self.endpoint.trim().is_empty() => "http://localhost:11434/v1",
            "ollama" | "custom" => self.endpoint.trim(),
            _ => return Err("configuration".into()),
        };
        let mut url = Url::parse(endpoint).map_err(|_| "endpoint")?;
        let loopback = matches!(url.host_str(), Some("localhost" | "127.0.0.1" | "[::1]"));
        if !(url.scheme() == "https" || url.scheme() == "http" && loopback)
            || url.host().is_none() || !url.username().is_empty() || url.password().is_some()
            || url.query().is_some() || url.fragment().is_some() {
            return Err("endpoint".into());
        }
        let path = format!("{}/{}", url.path().trim_end_matches('/'), route);
        url.set_path(&path);
        Ok(url)
    }

    fn credential(&self) -> Result<String, String> {
        Ok(format!("BurnCraft/TexGen/{}", self.url("chat/completions")?))
    }
}

#[cfg(windows)]
fn credential(target: &str, change: Option<&str>) -> Result<Option<String>, String> {
    use windows_sys::Win32::{
        Foundation::{GetLastError, ERROR_NOT_FOUND},
        Security::Credentials::{
            CredDeleteW, CredFree, CredReadW, CredWriteW, CREDENTIALW, CRED_PERSIST_LOCAL_MACHINE,
            CRED_TYPE_GENERIC,
        },
    };
    let mut target: Vec<u16> = target.encode_utf16().chain([0]).collect();
    // The target and the optional blob stay alive through the synchronous Win32 call.
    unsafe {
        if let Some(value) = change {
            if value.is_empty() {
                if CredDeleteW(target.as_ptr(), CRED_TYPE_GENERIC, 0) == 0
                    && GetLastError() != ERROR_NOT_FOUND {
                    return Err("credential".into());
                }
                return Ok(None);
            }
            if value.len() > 2048 || value.chars().any(char::is_control) { return Err("credential".into()); }
            let mut blob = value.as_bytes().to_vec();
            let record = CREDENTIALW {
                Type: CRED_TYPE_GENERIC,
                TargetName: target.as_mut_ptr(),
                CredentialBlobSize: blob.len() as u32,
                CredentialBlob: blob.as_mut_ptr(),
                Persist: CRED_PERSIST_LOCAL_MACHINE,
                ..std::mem::zeroed()
            };
            let result = CredWriteW(&record, 0);
            blob.fill(0);
            return if result == 0 { Err("credential".into()) } else { Ok(None) };
        }
        let mut record = std::ptr::null_mut();
        if CredReadW(target.as_ptr(), CRED_TYPE_GENERIC, 0, &mut record) == 0 {
            return if GetLastError() == ERROR_NOT_FOUND { Ok(None) } else { Err("credential".into()) };
        }
        let bytes = if (*record).CredentialBlobSize == 0 { &[][..] } else {
            std::slice::from_raw_parts((*record).CredentialBlob, (*record).CredentialBlobSize as usize)
        };
        let result = String::from_utf8(bytes.to_vec()).map(Some).map_err(|_| "credential".into());
        CredFree(record.cast());
        result
    }
}

#[cfg(target_os = "macos")]
fn credential(target: &str, change: Option<&str>) -> Result<Option<String>, String> {
    use security_framework::passwords::{delete_generic_password, get_generic_password, set_generic_password};
    const SERVICE: &str = "dev.burncraft.launcher.api";
    const ITEM_NOT_FOUND: i32 = -25300;
    let result = match change {
        Some("") => delete_generic_password(SERVICE, target).map(|_| None),
        Some(value) => set_generic_password(SERVICE, target, value.as_bytes()).map(|_| None),
        None => get_generic_password(SERVICE, target).map(Some),
    };
    match result {
        Ok(Some(bytes)) => String::from_utf8(bytes).map(Some).map_err(|_| "credential".into()),
        Ok(None) => Ok(None),
        Err(e) if e.code() == ITEM_NOT_FOUND && change.unwrap_or("").is_empty() => Ok(None),
        Err(_) => Err("credential".into()),
    }
}

#[cfg(not(any(windows, target_os = "macos")))]
fn credential(target: &str, change: Option<&str>) -> Result<Option<String>, String> {
    use std::io::Write;
    use std::process::{Command, Stdio};
    let mut cmd = Command::new("secret-tool");
    match change {
        Some("") => { cmd.arg("clear"); }
        Some(_) => { cmd.args(["store", "--label=BurnStudio API"]); }
        None => { cmd.arg("lookup"); }
    }
    let mut child = cmd.args(["application", "BurnStudio", "endpoint", target])
        .stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped())
        .spawn().map_err(|_| "credential")?;
    if let Some(value) = change {
        child.stdin.take().ok_or("credential")?.write_all(value.as_bytes()).map_err(|_| "credential")?;
    }
    let result = child.wait_with_output().map_err(|_| "credential")?;
    if !result.status.success() {
        if result.status.code() == Some(1) && result.stderr.is_empty() && change.unwrap_or("").is_empty() {
            return Ok(None);
        }
        return Err("credential".into());
    }
    if change.is_some() { return Ok(None); }
    Ok(Some(String::from_utf8(result.stdout).map_err(|_| "credential")?.trim_end().to_owned()))
}

fn client() -> Result<Client, String> {
    Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .user_agent(concat!("BurnStudio/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(8))
        .timeout(Duration::from_secs(90))
        .build().map_err(|_| "network".into())
}

fn error_object(body: &Value) -> Option<&Value> {
    body.get("error").is_some().then_some(body)
        .or_else(|| body.as_array()?.first().filter(|v| v.get("error").is_some()))
}

fn clean_error_detail(raw: &str) -> String {
    let single: String = raw.split_whitespace().collect::<Vec<_>>().join(" ");
    let truncated: String = single.chars().take(180).collect();
    if single.chars().count() > 180 { format!("{truncated}…") } else { truncated }
}

fn provider_error(status: u16, body: Option<&Value>) -> &'static str {
    let err_root = body.and_then(error_object);
    let upstream = err_root.and_then(|b| b.pointer("/error/metadata/provider_name"))
        .and_then(Value::as_str).is_some_and(|name| !name.is_empty());
    if matches!(status, 400 | 403 | 404 | 451) {
        let region_error = ["/error/message", "/error/metadata/raw"].iter()
            .filter_map(|path| err_root?.pointer(path))
            .any(|value| {
                let detail = value.to_string().to_ascii_lowercase();
                ["not available in your region", "not available in your country", "unsupported country",
                 "country not supported", "region not supported", "not supported in your region",
                 "not supported in your country", "unavailable in your region"]
                    .iter().any(|phrase| detail.contains(phrase))
            });
        if region_error { return "modelRegion"; }
    }
    match status {
        401 if upstream => "modelAuth",
        401 => "keyRejected",
        402 => "credits",
        403 if upstream => "modelForbidden",
        403 => "forbidden",
        429 => "rate",
        400 | 404 | 422 => "unsupported",
        408 | 504 => "timeout",
        _ => "service",
    }
}

fn format_provider_error(status: u16, body: Option<&Value>, raw_bytes: &[u8]) -> String {
    let code = provider_error(status, body);
    let detail = body.and_then(error_object).and_then(|root| {
        ["/error/metadata/raw", "/error/message"].iter()
            .filter_map(|p| root.pointer(p).and_then(Value::as_str))
            .map(str::trim)
            .find(|s| !s.is_empty())
            .map(|s| clean_error_detail(s))
    }).or_else(|| {
        let text = String::from_utf8_lossy(raw_bytes);
        let cleaned = clean_error_detail(text.trim());
        (!cleaned.is_empty() && !cleaned.starts_with('<')).then_some(cleaned)
    });
    match detail {
        Some(msg) => format!("{code}|HTTP {status}: {msg}"),
        None => format!("{code}|HTTP {status}"),
    }
}

fn openrouter_key(value: &str) -> Result<&str, String> {
    let value = value.trim().strip_prefix("Bearer ").unwrap_or(value.trim()).trim();
    let complete = value.strip_prefix("sk-or-")
        .is_some_and(|secret| secret.len() >= 24 && secret.bytes().all(|c| c.is_ascii_alphanumeric() || matches!(c, b'-' | b'_')));
    if complete { Ok(value) } else { Err("keyFormat".into()) }
}

#[derive(Default)]
struct StreamToolCall {
    id: String,
    name: String,
    args: String,
}

fn count_completed_variants(text: &str) -> u32 {
    let Some(pos) = text.find("\"variants\"") else { return 0; };
    let Some(bracket_rel) = text[pos..].find('[') else { return 0; };
    let mut count = 0u32;
    let mut depth = 0i32;
    let mut quoted = false;
    let mut escaped = false;
    for ch in text[pos + bracket_rel + 1..].chars() {
        if quoted {
            if escaped { escaped = false; }
            else if ch == '\\' { escaped = true; }
            else if ch == '"' { quoted = false; }
        } else if ch == '"' {
            quoted = true;
        } else if ch == '{' {
            depth += 1;
        } else if ch == '}' && depth > 0 {
            depth -= 1;
            if depth == 0 { count += 1; }
        } else if depth == 0 && ch == ']' {
            break;
        }
    }
    count
}

fn feed_sse_line(
    line: &str, content_buf: &mut String, reasoning_chars: &mut usize,
    tool_calls: &mut BTreeMap<u64, StreamToolCall>, finish_reason: &mut Option<String>,
    last_usage: &mut Option<Value>, annotations: &mut Vec<Value>, saw_event: &mut bool,
) -> Result<(), String> {
    let trimmed = line.trim();
    let Some(raw) = trimmed.strip_prefix("data:") else { return Ok(()); };
    let payload = raw.trim();
    if payload.is_empty() || payload == "[DONE]" { return Ok(()); }
    *saw_event = true;
    let Ok(v) = serde_json::from_str::<Value>(payload) else { return Ok(()); };
    if let Some(err_root) = error_object(&v) {
        if let Some(error) = err_root.get("error").filter(|e| e.is_object()) {
            let code = error.get("code").and_then(Value::as_u64).and_then(|c| u16::try_from(c).ok()).unwrap_or(500);
            return Err(format_provider_error(code, Some(err_root), &[]));
        }
    }
    if let Some(usage) = v.get("usage").filter(|u| u.is_object()) {
        *last_usage = Some(usage.clone());
    }
    let Some(choice) = v.pointer("/choices/0") else { return Ok(()); };
    if let Some(fr) = choice.get("finish_reason").and_then(Value::as_str) {
        *finish_reason = Some(fr.to_owned());
    }
    let Some(delta) = choice.get("delta") else { return Ok(()); };
    if let Some(r) = delta.get("reasoning").or_else(|| delta.get("reasoning_content")).and_then(Value::as_str) {
        *reasoning_chars += r.len();
    }
    if let Some(c) = delta.get("content").and_then(Value::as_str) {
        content_buf.push_str(c);
    }
    if let Some(ann) = delta.get("annotations").and_then(Value::as_array) {
        annotations.extend(ann.iter().cloned());
    }
    if let Some(tcs) = delta.get("tool_calls").and_then(Value::as_array) {
        for tc in tcs {
            let idx = tc.get("index").and_then(Value::as_u64).unwrap_or(0);
            let entry = tool_calls.entry(idx).or_default();
            if let Some(id) = tc.get("id").and_then(Value::as_str) { entry.id.push_str(id); }
            if let Some(name) = tc.pointer("/function/name").and_then(Value::as_str) { entry.name.push_str(name); }
            if let Some(args) = tc.pointer("/function/arguments").and_then(Value::as_str) { entry.args.push_str(args); }
        }
    }
    Ok(())
}

async fn request_with_key(
    connection: &Connection, route: &str, payload: Option<Value>, supplied: Option<&str>,
    timeout_secs: Option<u64>, progress: Option<(AppHandle, String)>,
) -> Result<Value, String> {
    let wants_stream = payload.as_ref().and_then(|p| p.get("stream")).and_then(Value::as_bool) == Some(true);
    let url = connection.url(route)?;
    let client = client()?;
    let mut request = match payload {
        Some(body) => client.post(url).json(&body),
        None => client.get(url),
    };
    if connection.provider != "ollama" {
        let key = match supplied {
            Some(key) => Some(key.to_owned()),
            None => credential(&connection.credential()?, None)?,
        };
        if let Some(key) = key { request = request.bearer_auth(key); }
        else if connection.provider == "openrouter" && route != "models" { return Err("keyMissing".into()); }
    }
    if route == "key" {
        request = request.timeout(Duration::from_secs(15));
    } else if let Some(secs) = timeout_secs {
        request = request.timeout(Duration::from_secs(secs.clamp(1, 300)));
    }
    let mut response = request.send().await.map_err(|e| if e.is_timeout() { "timeout" } else { "network" })?;
    let status = response.status();
    let is_sse_header = response.headers().get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .is_some_and(|ct| ct.to_ascii_lowercase().contains("text/event-stream"));
    let max_size = if status.is_success() { 8 * 1024 * 1024 } else { 64 * 1024 };

    let mut total_bytes = 0usize;
    let mut bytes = Vec::new();
    let mut sse_mode: Option<bool> = (status.is_success() && is_sse_header).then_some(true);
    if status.is_success() && wants_stream && !is_sse_header {
        // Wait for first non-whitespace byte to distinguish SSE vs fallback plain JSON.
        sse_mode = None;
    } else if !status.is_success() || !wants_stream {
        sse_mode = Some(false);
    }

    let mut content_buf = String::new();
    let mut reasoning_chars = 0usize;
    let mut tool_calls: BTreeMap<u64, StreamToolCall> = BTreeMap::new();
    let mut finish_reason: Option<String> = None;
    let mut last_usage: Option<Value> = None;
    let mut annotations: Vec<Value> = Vec::new();
    let mut saw_sse_event = false;
    let mut last_emit = Instant::now();
    let mut last_variants = 0u32;

    while let Some(chunk) = response.chunk().await.map_err(|e| if e.is_timeout() { "timeout" } else { "network" })? {
        total_bytes += chunk.len();
        if total_bytes > max_size {
            return Err(if status.is_success() { "responseSize" } else { provider_error(status.as_u16(), None) }.into());
        }
        bytes.extend_from_slice(&chunk);
        if sse_mode.is_none() {
            if let Some(first) = bytes.iter().copied().find(|b| !b.is_ascii_whitespace()) {
                sse_mode = Some(first != b'{' && first != b'[');
            }
        }
        if sse_mode == Some(true) {
            while let Some(nl) = bytes.iter().position(|&b| b == b'\n') {
                let line_bytes: Vec<u8> = bytes.drain(..=nl).collect();
                let line = String::from_utf8_lossy(&line_bytes);
                feed_sse_line(&line, &mut content_buf, &mut reasoning_chars, &mut tool_calls,
                    &mut finish_reason, &mut last_usage, &mut annotations, &mut saw_sse_event)?;
            }
            if let Some((ref app, ref req_id)) = progress {
                let active_json = if let Some(tc) = tool_calls.values().next() { &tc.args } else { &content_buf };
                let v_done = count_completed_variants(active_json);
                if v_done > last_variants || last_emit.elapsed() >= Duration::from_millis(120) {
                    last_variants = v_done;
                    last_emit = Instant::now();
                    let _ = app.emit("texgen://ai-progress", json!({
                        "id": req_id,
                        "variantsDone": v_done,
                        "chars": active_json.len(),
                        "reasoningChars": reasoning_chars
                    }));
                }
            }
        }
    }

    if !status.is_success() {
        let result: Result<Value, _> = serde_json::from_slice(&bytes);
        return Err(format_provider_error(status.as_u16(), result.as_ref().ok(), &bytes));
    }
    if sse_mode == Some(true) {
        if !bytes.is_empty() {
            let line = String::from_utf8_lossy(&bytes);
            feed_sse_line(&line, &mut content_buf, &mut reasoning_chars, &mut tool_calls,
                &mut finish_reason, &mut last_usage, &mut annotations, &mut saw_sse_event)?;
        }
        if !saw_sse_event { return Err("response".into()); }
        let mut message = json!({ "role": "assistant", "content": content_buf });
        if !tool_calls.is_empty() {
            let list: Vec<Value> = tool_calls.into_values().map(|tc| json!({
                "id": tc.id, "type": "function", "function": { "name": tc.name, "arguments": tc.args }
            })).collect();
            message["tool_calls"] = Value::Array(list);
        }
        if !annotations.is_empty() { message["annotations"] = Value::Array(annotations); }
        let mut choice = json!({ "message": message });
        if let Some(fr) = finish_reason { choice["finish_reason"] = json!(fr); }
        let mut out = json!({ "choices": [choice] });
        if let Some(u) = last_usage { out["usage"] = u; }
        return Ok(out);
    }

    let body: Value = serde_json::from_slice(&bytes).map_err(|_| "response")?;
    // Some upstream inference errors arrive after OpenRouter has sent HTTP 200.
    if let Some(err_root) = error_object(&body) {
        if let Some(error) = err_root.get("error").filter(|error| error.is_object()) {
            let status = error.get("code").and_then(Value::as_u64).and_then(|code| u16::try_from(code).ok()).unwrap_or(500);
            return Err(format_provider_error(status, Some(err_root), &[]));
        }
    }
    Ok(body)
}

async fn check_openrouter_key(connection: &Connection, candidate: Option<&str>) -> Result<(), String> {
    let body = request_with_key(connection, "key", None, candidate, Some(15), None).await?;
    let data = body.get("data").filter(|data| data.is_object()).ok_or("response")?;
    if data.get("is_management_key").and_then(Value::as_bool) == Some(true) {
        return Err("managementKey".into());
    }
    Ok(())
}

#[tauri::command]
pub async fn ai_verify_key(connection: Connection, key: Option<String>) -> Result<(), String> {
    match connection.provider.as_str() {
        "openrouter" => {
            let candidate = key.as_deref().map(openrouter_key).transpose()?;
            check_openrouter_key(&connection, candidate).await
        }
        "google" => {
            let candidate = key.as_deref().map(str::trim).filter(|s| !s.is_empty());
            request_with_key(&connection, "models", None, candidate, Some(15), None).await.map(|_| ())
        }
        _ => Err("configuration".into()),
    }
}

#[tauri::command]
pub async fn ai_key(connection: Connection, key: Option<String>) -> Result<bool, String> {
    let target = connection.credential()?;
    if let Some(key) = key {
        let mut key = key.trim();
        if !key.is_empty() && connection.provider == "openrouter" {
            key = openrouter_key(key)?;
            check_openrouter_key(&connection, Some(key)).await?;
        }
        credential(&target, Some(key))?;
    }
    Ok(credential(&target, None)?.is_some())
}

#[tauri::command]
pub async fn ai_models(connection: Connection, key: Option<String>) -> Result<Value, String> {
    let supplied = key.as_deref().map(str::trim).filter(|s| !s.is_empty());
    request_with_key(&connection, "models", None, supplied, None, None).await
}

fn prepare_messages(model: &str, messages: Vec<Value>) -> Vec<Value> {
    if !model.to_ascii_lowercase().contains("gemma") {
        return messages;
    }
    let mut sys_parts = Vec::new();
    let mut out = Vec::with_capacity(messages.len());
    for msg in messages {
        if msg.get("role").and_then(Value::as_str) == Some("system") {
            if let Some(text) = msg.get("content").and_then(Value::as_str) {
                if !text.trim().is_empty() { sys_parts.push(text.trim().to_owned()); }
            }
        } else {
            out.push(msg);
        }
    }
    if sys_parts.is_empty() { return out; }
    let prefix = format!("Instructions:\n{}\n\n", sys_parts.join("\n\n"));
    if let Some(first_user) = out.iter_mut().find(|m| m.get("role").and_then(Value::as_str) == Some("user")) {
        match first_user.get_mut("content") {
            Some(Value::String(s)) => { *s = format!("{prefix}{s}"); }
            Some(Value::Array(parts)) => { parts.insert(0, json!({ "type": "text", "text": prefix })); }
            _ => {}
        }
    } else {
        out.insert(0, json!({ "role": "user", "content": prefix }));
    }
    out
}

#[tauri::command]
pub async fn ai_request(
    app: AppHandle, jobs: State<'_, Jobs>, id: String, connection: Connection, messages: Vec<Value>,
    schema: Option<Value>, limit: u32, web: bool, output_mode: Option<String>,
    low_reasoning: Option<bool>, reasoning_effort: Option<String>, timeout_secs: Option<u64>,
    key: Option<String>, stream: Option<bool>,
) -> Result<Value, String> {
    if id.len() > 64 || connection.model.trim().is_empty() || connection.model.len() > 240
        || messages.len() > 30 || serde_json::to_vec(&messages).map_err(|_| "configuration")?.len() > 8_000_000
        || (web && connection.provider != "openrouter") {
        return Err("configuration".into());
    }
    let google_openai = connection.provider == "google"
        || (connection.provider == "custom"
            && connection.endpoint.to_ascii_lowercase().contains("generativelanguage.googleapis.com"));
    let model_low = connection.model.to_ascii_lowercase();
    let prepared = prepare_messages(&connection.model, messages);
    let use_stream = stream.unwrap_or(false) && !web;
    let mut body = json!({
        "model": connection.model, "messages": prepared, "stream": use_stream,
        "max_tokens": limit.clamp(64, 24576)
    });
    if use_stream && !model_low.contains("gemma") {
        body["stream_options"] = json!({"include_usage": true});
    }
    let openrouter = connection.provider == "openrouter";
    let effort = reasoning_effort
        .as_deref()
        .filter(|value| matches!(*value, "low" | "medium" | "high"))
        .or_else(|| (low_reasoning == Some(true)).then_some("low"));
    if let Some(effort) = effort.filter(|_| !web) {
        if openrouter {
            body["reasoning"] = json!({"effort": effort, "exclude": true});
        } else if google_openai && !model_low.contains("gemma") {
            body["reasoning_effort"] = json!(effort);
        }
    }
    if let Some(schema) = schema.filter(|_| !web) {
        let build = schema.pointer("/properties/steps").is_some();
        let model = schema.get("title").and_then(Value::as_str) == Some("BBenchGen");
        let scene = schema.get("title").and_then(Value::as_str) == Some("SceneCreator");
        let name = if scene { "scene_plan" } else if model { "blockbench_model" } else if build { "build_plan" } else { "texture_recipe" };
        let description = if scene { "Return the scene objects, poses and animation steps." }
            else if model { "Return the requested Blockbench plan for the active view (model, texture, animation, or display slots)." }
            else if build { "Return the Minecraft building plan and message." }
            else { "Return the requested JSON answer and texture variants." };
        if output_mode.as_deref() == Some("tool") {
            body["tools"] = json!([{"type":"function", "function":{
                "name":name, "description":description,
                "parameters":schema
            }}]);
            body["tool_choice"] = json!({"type":"function", "function":{"name":name}});
        } else {
            body["response_format"] = json!({
                "type":"json_schema", "json_schema":{"name":name, "strict":true, "schema":schema}
            });
            if openrouter { body["provider"] = json!({"require_parameters":true}); }
        }
    }
    if web {
        body["tools"] = json!([{"type":"openrouter:web_search","parameters":{
            "engine":"exa", "max_results":3, "max_total_results":3, "max_uses":1
        }}]);
    }
    let task = {
        let mut active = jobs.0.lock().map_err(|_| "service")?;
        if active.len() >= 8 || active.contains_key(&id) { return Err("busy".into()); }
        let req_timeout = Some(timeout_secs.unwrap_or(300));
        let supplied = key.as_deref().map(str::trim).filter(|s| !s.is_empty()).map(str::to_owned);
        let progress = use_stream.then(|| (app.clone(), id.clone()));
        let task = tauri::async_runtime::spawn(async move {
            request_with_key(&connection, "chat/completions", Some(body), supplied.as_deref(), req_timeout, progress).await
        });
        active.insert(id.clone(), task.inner().abort_handle());
        task
    };
    let result = task.await;
    jobs.0.lock().map_err(|_| "service")?.remove(&id);
    result.map_err(|_| "cancelled")?
}

#[tauri::command]
pub fn ai_cancel(jobs: State<'_, Jobs>, id: String) {
    if let Ok(active) = jobs.0.lock() {
        if let Some(task) = active.get(&id) { task.abort(); }
    }
}

fn folder_config(app: &AppHandle) -> Result<PathBuf, String> {
    let config = app.path().app_config_dir().map_err(|_| "folder")?;
    Ok(config.join("texgen-references-path.json"))
}

fn reference_root(app: &AppHandle) -> Result<Option<PathBuf>, String> {
    let file = folder_config(app)?;
    let value = match fs::read(file) {
        Ok(bytes) => bytes,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(_) => return Err("folder".into()),
    };
    serde_json::from_slice(&value).map_err(|_| "folder".into())
}

fn within(root: &Path, path: &Path) -> Result<PathBuf, String> {
    let path = path.canonicalize().map_err(|_| "folder")?;
    if path.starts_with(root) { Ok(path) } else { Err("folder".into()) }
}

fn image_mime(name: &str) -> Option<&'static str> {
    match Path::new(name).extension()?.to_str()?.to_ascii_lowercase().as_str() {
        "png" => Some("image/png"), "jpg" | "jpeg" => Some("image/jpeg"), "webp" => Some("image/webp"), _ => None,
    }
}

fn bounded(path: PathBuf, max: u64) -> Result<Vec<u8>, String> {
    let mut bytes = Vec::new();
    fs::File::open(path).map_err(|_| "folder")?.take(max + 1).read_to_end(&mut bytes).map_err(|_| "folder")?;
    if bytes.len() as u64 > max { return Err("fileSize".into()); }
    Ok(bytes)
}

#[tauri::command]
pub async fn ai_reference_folder(window: Window, app: AppHandle, clear: bool) -> Result<Option<PathBuf>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let config = folder_config(&app)?;
        if clear {
            if config.exists() { fs::remove_file(config).map_err(|_| "folder")?; }
            return Ok(None);
        }
        let selected = window.dialog().file().set_parent(&window).blocking_pick_folder();
        let Some(selected) = selected else { return reference_root(&app); };
        let root = selected.into_path().map_err(|_| "folder")?;
        let root = root.canonicalize().map_err(|_| "folder")?;
        if !within(&root, &root.join("images"))?.is_dir() || !within(&root, &root.join("description.md"))?.is_file() {
            return Err("folder".into());
        }
        fs::create_dir_all(config.parent().ok_or("folder")?).map_err(|_| "folder")?;
        fs::write(config, serde_json::to_vec(&root).map_err(|_| "folder")?).map_err(|_| "folder")?;
        Ok(Some(root))
    }).await.map_err(|_| "folder")?
}

#[tauri::command]
pub async fn ai_reference_index(app: AppHandle) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(root) = reference_root(&app)? else { return Ok(Value::Null); };
        let images = within(&root, &root.join("images"))?;
        let description = bounded(within(&root, &root.join("description.md"))?, 128 * 1024)?;
        let mut names: Vec<_> = fs::read_dir(images).map_err(|_| "folder")?.filter_map(Result::ok)
            .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_file()))
            .filter_map(|entry| entry.file_name().into_string().ok())
            .filter(|name| image_mime(name).is_some()).take(3000).collect();
        names.sort();
        Ok(json!({"path": root, "files": names, "description": String::from_utf8_lossy(&description)}))
    }).await.map_err(|_| "folder")?
}

#[tauri::command]
pub async fn ai_reference_read(app: AppHandle, name: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if name.contains(['/', '\\', ':']) || name.starts_with('.') { return Err("folder".into()); }
        let mime = image_mime(&name).ok_or("folder")?;
        let root = reference_root(&app)?.ok_or("folder")?;
        let images = within(&root, &root.join("images"))?;
        let bytes = bounded(within(&images, &images.join(name))?, 3_000_000)?;
        Ok(format!("data:{mime};base64,{}", STANDARD.encode(bytes)))
    }).await.map_err(|_| "folder")?
}

fn find_examples_subdir<F>(extras: &[PathBuf], rel: &Path, predicate: F) -> Option<PathBuf>
where
    F: Fn(&Path) -> bool,
{
    for base in extras {
        for ancestor in base.ancestors().take(6) {
            let candidate = ancestor.join("examples").join(rel);
            if predicate(&candidate) {
                return Some(candidate);
            }
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        for ancestor in exe.ancestors().take(6) {
            let candidate = ancestor.join("examples").join(rel);
            if predicate(&candidate) {
                return Some(candidate);
            }
        }
    }
    if let Ok(cwd) = std::env::current_dir() {
        for ancestor in cwd.ancestors().take(6) {
            let candidate = ancestor.join("examples").join(rel);
            if predicate(&candidate) {
                return Some(candidate);
            }
        }
    }
    if let Some(manifest_dir) = option_env!("CARGO_MANIFEST_DIR") {
        for ancestor in Path::new(manifest_dir).ancestors().take(3) {
            let candidate = ancestor.join("examples").join(rel);
            if predicate(&candidate) {
                return Some(candidate);
            }
        }
    }
    None
}

fn find_examples_items_root(extra_candidates: &[PathBuf]) -> Option<PathBuf> {
    find_examples_subdir(extra_candidates, Path::new("items"), |dir| {
        dir.is_dir() && ["blooomy", "resprited"].iter().any(|p| dir.join(p).join("images").is_dir())
    })
}

fn find_examples_skins_root(extra_candidates: &[PathBuf]) -> Option<PathBuf> {
    find_examples_subdir(extra_candidates, Path::new("skins"), |dir| {
        dir.is_dir() && dir.join("README.md").is_file()
    })
}

fn examples_items_dir(app: &AppHandle) -> Option<PathBuf> {
    let mut extras = Vec::new();
    if let Ok(res) = app.path().resource_dir() {
        extras.push(res);
    }
    find_examples_items_root(&extras)
}

fn examples_skins_dir(app: &AppHandle) -> Option<PathBuf> {
    let mut extras = Vec::new();
    if let Ok(res) = app.path().resource_dir() {
        extras.push(res);
    }
    find_examples_skins_root(&extras)
}

fn validate_example_pack(pack: &str) -> Result<&'static str, String> {
    match pack {
        "blooomy" => Ok("blooomy"),
        "resprited" => Ok("resprited"),
        _ => Err("folder".into()),
    }
}

fn read_example_pack_image(root: &Path, pack: &str, name: &str) -> Result<String, String> {
    let pack = validate_example_pack(pack)?;
    if name.contains(['/', '\\', ':']) || name.starts_with('.') {
        return Err("folder".into());
    }
    let mime = image_mime(name).ok_or("folder")?;
    let pack_root = within(root, &root.join(pack))?;
    let images = within(&pack_root, &pack_root.join("images"))?;
    let bytes = bounded(within(&images, &images.join(name))?, 3_000_000)?;
    Ok(format!("data:{mime};base64,{}", STANDARD.encode(bytes)))
}

#[tauri::command]
pub async fn ai_example_packs(app: AppHandle) -> Result<Vec<Value>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(root) = examples_items_dir(&app) else {
            return Ok(Vec::new());
        };
        let Ok(canon_root) = root.canonicalize() else {
            return Ok(Vec::new());
        };
        let mut packs = Vec::new();
        for pack in ["blooomy", "resprited"] {
            let Ok(pack_dir) = within(&canon_root, &canon_root.join(pack)) else { continue };
            let Ok(images_dir) = within(&pack_dir, &pack_dir.join("images")) else { continue };
            let Ok(desc_path) = within(&pack_dir, &pack_dir.join("description.md")) else { continue };
            let Ok(desc_bytes) = bounded(desc_path, 512 * 1024) else { continue };
            let mut files: Vec<String> = match fs::read_dir(images_dir) {
                Ok(rd) => rd
                    .filter_map(Result::ok)
                    .filter(|e| e.file_type().is_ok_and(|k| k.is_file()))
                    .filter_map(|e| e.file_name().into_string().ok())
                    .filter(|name| image_mime(name).is_some())
                    .take(3000)
                    .collect(),
                Err(_) => continue,
            };
            files.sort();
            packs.push(json!({
                "id": pack,
                "description": String::from_utf8_lossy(&desc_bytes),
                "files": files,
            }));
        }
        Ok(packs)
    })
    .await
    .map_err(|_| "folder".to_string())?
}

#[tauri::command]
pub async fn ai_example_read(app: AppHandle, pack: String, name: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = examples_items_dir(&app).ok_or("folder")?;
        let root = root.canonicalize().map_err(|_| "folder")?;
        read_example_pack_image(&root, &pack, &name)
    })
    .await
    .map_err(|_| "folder".to_string())?
}

fn list_dir_images(dir: &Path) -> Vec<String> {
    let mut names: Vec<String> = match fs::read_dir(dir) {
        Ok(rd) => rd
            .filter_map(Result::ok)
            .filter(|e| e.file_type().is_ok_and(|k| k.is_file()))
            .filter_map(|e| e.file_name().into_string().ok())
            .filter(|name| image_mime(name).is_some())
            .take(500)
            .collect(),
        Err(_) => return Vec::new(),
    };
    names.sort();
    names
}

fn read_skin_example_image(root: &Path, kind: &str, name: &str) -> Result<String, String> {
    if name.contains(['/', '\\', ':']) || name.starts_with('.') {
        return Err("folder".into());
    }
    let mime = image_mime(name).ok_or("folder")?;
    let base_dir = match kind {
        "photo" => root.to_path_buf(),
        "sheet" => within(root, &root.join("skins"))?,
        _ => return Err("folder".into()),
    };
    let bytes = bounded(within(&base_dir, &base_dir.join(name))?, 4_000_000)?;
    Ok(format!("data:{mime};base64,{}", STANDARD.encode(bytes)))
}

#[tauri::command]
pub async fn ai_skin_example_index(app: AppHandle) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(root) = examples_skins_dir(&app) else {
            return Ok(Value::Null);
        };
        let Ok(canon_root) = root.canonicalize() else {
            return Ok(Value::Null);
        };
        let photo_readme = within(&canon_root, &canon_root.join("README.md"))
            .and_then(|p| bounded(p, 512 * 1024))
            .map(|b| String::from_utf8_lossy(&b).into_owned())
            .unwrap_or_default();
        let photo_files = list_dir_images(&canon_root);

        let sheets_dir = within(&canon_root, &canon_root.join("skins"));
        let (sheet_readme, sheet_files) = match sheets_dir {
            Ok(dir) if dir.is_dir() => {
                let md = within(&dir, &dir.join("README.md"))
                    .and_then(|p| bounded(p, 512 * 1024))
                    .map(|b| String::from_utf8_lossy(&b).into_owned())
                    .unwrap_or_default();
                (md, list_dir_images(&dir))
            }
            _ => (String::new(), Vec::new()),
        };

        Ok(json!({
            "photos": { "readme": photo_readme, "files": photo_files },
            "sheets": { "readme": sheet_readme, "files": sheet_files }
        }))
    })
    .await
    .map_err(|_| "folder".to_string())?
}

#[tauri::command]
pub async fn ai_skin_example_read(app: AppHandle, kind: String, name: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = examples_skins_dir(&app).ok_or("folder")?;
        let root = root.canonicalize().map_err(|_| "folder")?;
        read_skin_example_image(&root, &kind, &name)
    })
    .await
    .map_err(|_| "folder".to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rebranding_preserves_saved_key_names() {
        let c = Connection { provider: "custom".into(), endpoint: "https://example.org/v1/".into(), model: String::new() };
        assert_eq!(c.credential().unwrap(), "BurnCraft/TexGen/https://example.org/v1/chat/completions");
    }

    #[test]
    #[ignore = "requires a configured provider and network access"]
    fn check_saved_provider_models() {
        let c = Connection { provider: "custom".into(), endpoint: std::env::var("TEXGEN_TEST_ENDPOINT").unwrap(), model: String::new() };
        let models = tauri::async_runtime::block_on(ai_models(c, None)).unwrap();
        let data = models["data"].as_array().unwrap();
        println!("models: {}", data.len());
        for name in ["astra", "hydrogen"] {
            println!("{name}: {}", data.iter().any(|m| m["id"].as_str().unwrap_or("").to_lowercase().contains(name)));
        }
    }
    use std::{io::Write, net::TcpListener, thread};

    #[test]
    fn reports_region_restrictions_without_blaming_the_api_key() {
        let denied = json!({"error":{"message":"Provider returned error", "metadata":{
            "provider_name":"Example", "raw":"This model is not available in your region."
        }}});
        assert_eq!(provider_error(403, Some(&denied)), "modelRegion");
        assert_eq!(provider_error(403, None), "forbidden");
        assert_eq!(provider_error(401, None), "keyRejected");
        assert_eq!(provider_error(401, Some(&denied)), "modelAuth");
    }

    #[test]
    fn rejects_masked_keys_before_attempting_to_replace_the_saved_credential() {
        let key = format!("sk-or-v1-{}", "a".repeat(64));
        assert_eq!(openrouter_key(&format!("  Bearer {key}\n")).unwrap(), key);
        assert_eq!(openrouter_key("sk-or-v1-example...abcd").unwrap_err(), "keyFormat");
        assert_eq!(openrouter_key("sk-or-v1-example…abcd").unwrap_err(), "keyFormat");
    }

    #[test]
    fn connection_keeps_the_local_endpoint_and_rejects_plain_remote_http() {
        let mut connection = Connection { provider: "ollama".into(), endpoint: String::new(), model: "test".into() };
        assert_eq!(connection.url("models").unwrap().as_str(), "http://localhost:11434/v1/models");
        connection.provider = "google".into();
        assert_eq!(connection.url("chat/completions").unwrap().as_str(), "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
        connection.provider = "custom".into();
        connection.endpoint = "http://example.test/v1".into();
        assert!(connection.url("models").is_err());
        connection.endpoint = "https://example.test/inference/v1/".into();
        assert_eq!(connection.url("chat/completions").unwrap().as_str(), "https://example.test/inference/v1/chat/completions");
    }

    #[test]
    fn decodes_the_reply_from_an_openai_compatible_local_endpoint() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let endpoint = format!("http://{}/v1", listener.local_addr().unwrap());
        let server = thread::spawn(move || {
            let (mut socket, _) = listener.accept().unwrap();
            socket.set_read_timeout(Some(Duration::from_secs(5))).unwrap();
            let mut headers = Vec::new();
            while !headers.ends_with(b"\r\n\r\n") && headers.len() < 8192 {
                let mut byte = [0];
                socket.read_exact(&mut byte).unwrap();
                headers.push(byte[0]);
            }
            assert!(headers.starts_with(b"POST /v1/chat/completions HTTP/1.1\r\n"));
            let length = String::from_utf8_lossy(&headers).lines().find_map(|line| {
                let (name, value) = line.split_once(':')?;
                name.eq_ignore_ascii_case("content-length").then(|| value.trim().parse::<usize>().unwrap())
            }).unwrap();
            let mut body = vec![0; length];
            socket.read_exact(&mut body).unwrap();
            let body: Value = serde_json::from_slice(&body).unwrap();
            assert_eq!(body["model"], "test");
            let reply = r#"{"choices":[{"message":{"content":"mock JSON"}}]}"#;
            write!(socket, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", reply.len(), reply).unwrap();
        });
        let connection = Connection { provider: "ollama".into(), endpoint, model: "test".into() };
        let result = tauri::async_runtime::block_on(request_with_key(&connection, "chat/completions", Some(json!({"model":"test"})), None, None, None));
        server.join().unwrap();
        assert_eq!(result.unwrap()["choices"][0]["message"]["content"], "mock JSON");
    }

    #[test]
    fn reassembles_sse_stream_and_counts_completed_variants() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let endpoint = format!("http://{}/v1", listener.local_addr().unwrap());
        let server = thread::spawn(move || {
            let (mut socket, _) = listener.accept().unwrap();
            let mut buf = [0; 1024];
            let _ = socket.read(&mut buf);
            let sse = concat!(
                "data: {\"choices\":[{\"delta\":{\"reasoning\":\"thinking...\"}}]}\n\n",
                "data: {\"choices\":[{\"delta\":{\"content\":\"{\\\"message\\\":\\\"ok\\\",\\\"variants\\\":[{\\\"name\\\":\\\"A\\\"}\"}}]}\n\n",
                "data: {\"choices\":[{\"delta\":{\"content\":\",{\\\"name\\\":\\\"B\\\"}]}\"},\"finish_reason\":\"stop\"}],\"usage\":{\"total_tokens\":42}}\n\n",
                "data: [DONE]\n\n"
            );
            write!(socket, "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", sse.len(), sse).unwrap();
        });
        let connection = Connection { provider: "ollama".into(), endpoint, model: "test".into() };
        let result = tauri::async_runtime::block_on(request_with_key(
            &connection, "chat/completions", Some(json!({"model":"test","stream":true})), None, None, None
        )).unwrap();
        server.join().unwrap();
        let content = result["choices"][0]["message"]["content"].as_str().unwrap();
        assert_eq!(count_completed_variants(content), 2);
        assert_eq!(result["usage"]["total_tokens"], 42);
    }

    #[test]
    fn google_array_errors_preserve_detail_and_gemma_merges_system_prompt() {
        let google_err = json!([{"error": {"code": 400, "message": "Developer instruction is not enabled for models/gemma-4"}}]);
        let msg = format_provider_error(400, Some(&google_err), &[]);
        assert!(msg.starts_with("unsupported|HTTP 400: Developer instruction"));

        let msgs = vec![
            json!({"role": "system", "content": "Be concise."}),
            json!({"role": "user", "content": [{"type": "text", "text": "Draw coin"}]})
        ];
        let prepared = prepare_messages("models/gemma-4-26b-a4b-it", msgs);
        assert_eq!(prepared.len(), 1);
        assert_eq!(prepared[0]["role"], "user");
        let first_text = prepared[0]["content"][0]["text"].as_str().unwrap();
        assert!(first_text.contains("Be concise."));
    }

    #[test]
    fn resolves_builtin_example_packs_and_blocks_traversal() {
        let root = find_examples_items_root(&[]).expect("examples/items should be found from workspace");
        let canon = root.canonicalize().unwrap();
        assert!(canon.join("blooomy").join("images").is_dir());
        assert!(canon.join("resprited").join("images").is_dir());
        assert_eq!(read_example_pack_image(&canon, "invalid", "a.png").unwrap_err(), "folder");
        assert_eq!(read_example_pack_image(&canon, "blooomy", "../resprited/images/oak_planks.png").unwrap_err(), "folder");
        assert_eq!(read_example_pack_image(&canon, "blooomy", "nonexistent.png").unwrap_err(), "folder");
        let sample = read_example_pack_image(&canon, "blooomy", "amethyst_dust.png").unwrap();
        assert!(sample.starts_with("data:image/png;base64,"));
    }

    #[test]
    fn resolves_skin_examples_and_blocks_traversal() {
        let root = find_examples_skins_root(&[]).expect("examples/skins should be found from workspace");
        let canon = root.canonicalize().unwrap();
        assert!(list_dir_images(&canon).len() >= 40);
        let sheets_dir = canon.join("skins");
        assert!(list_dir_images(&sheets_dir).len() >= 15);
        assert_eq!(read_skin_example_image(&canon, "invalid", "black-armor-gold-stripe.png").unwrap_err(), "folder");
        assert_eq!(read_skin_example_image(&canon, "photo", "../items/blooomy/images/amethyst_dust.png").unwrap_err(), "folder");
        assert_eq!(read_skin_example_image(&canon, "sheet", "../black-armor-gold-stripe.png").unwrap_err(), "folder");
        let photo = read_skin_example_image(&canon, "photo", "black-armor-gold-stripe.png").unwrap();
        assert!(photo.starts_with("data:image/png;base64,"));
        let sheet = read_skin_example_image(&canon, "sheet", "gold-moth-knight.png").unwrap();
        assert!(sheet.starts_with("data:image/png;base64,"));
    }
}
