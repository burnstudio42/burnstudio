use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Child, Command};
use std::sync::Mutex;
use tauri::{AppHandle, DragDropEvent, Emitter, Manager, State, WindowEvent};
use tauri_plugin_dialog::DialogExt;
#[cfg(windows)]
mod connect;
mod scene_blocks;
mod scene_mobs;
mod scene_packs;
mod scene_video;
mod texgen_ai;
mod updates;
mod voice;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LauncherSettings {
    pub language: String,
    #[serde(default = "default_font")]
    pub font: String,
    pub minimize_on_launch: bool,
}

fn default_font() -> String {
    "outfit".to_string()
}

fn normalize_font(font: &str) -> String {
    match font {
        "outfit" | "bahnschrift" | "segoe" | "mono" => font.to_string(),
        _ => "outfit".to_string(),
    }
}

impl Default for LauncherSettings {
    fn default() -> Self {
        Self {
            language: "en".to_string(),
            font: default_font(),
            minimize_on_launch: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredSlot {
    pub id: String,
    pub index: u32,
    pub accent: String,
    pub name: String,
    pub description: String,
    pub executable_path: Option<String>,
    pub arguments: String,
    pub version: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SlotView {
    pub id: String,
    pub index: u32,
    pub accent: String,
    pub name: String,
    pub description: String,
    pub executable_path: Option<String>,
    pub arguments: String,
    pub version: Option<String>,
    pub status: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LauncherState {
    pub slots: Vec<SlotView>,
    pub settings: LauncherSettings,
    pub first_run: bool,
    pub modules_dir: String,
    pub platform_label: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SlotUpdate {
    pub id: String,
    pub name: String,
    pub description: String,
    pub executable_path: Option<String>,
    pub arguments: String,
    pub version: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct DragPayload {
    paths: Vec<String>,
    x: f64,
    y: f64,
}

struct AppRuntime {
    children: Mutex<HashMap<String, Child>>,
    io_lock: Mutex<()>,
}

fn default_slots() -> Vec<StoredSlot> {
    vec![
        StoredSlot {
            id: "slot-01".to_string(),
            index: 1,
            accent: "ember".to_string(),
            name: "X".to_string(),
            description: "X".to_string(),
            executable_path: None,
            arguments: String::new(),
            version: None,
        },
        StoredSlot {
            id: "slot-02".to_string(),
            index: 2,
            accent: "gold".to_string(),
            name: "X".to_string(),
            description: "X".to_string(),
            executable_path: None,
            arguments: String::new(),
            version: None,
        },
        StoredSlot {
            id: "slot-03".to_string(),
            index: 3,
            accent: "crimson".to_string(),
            name: "X".to_string(),
            description: "X".to_string(),
            executable_path: None,
            arguments: String::new(),
            version: None,
        },
        StoredSlot {
            id: "slot-04".to_string(),
            index: 4,
            accent: "blue".to_string(),
            name: "BBenchGen".to_string(),
            description: String::new(),
            executable_path: None,
            arguments: String::new(),
            version: None,
        },
    ]
}

fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("Failed to resolve local app data folder: {e}"))?;
    let modules = base.join("modules");
    fs::create_dir_all(&modules).map_err(|e| format!("Failed to create BurnStudio folder: {e}"))?;
    Ok(base)
}

fn read_settings(base: &Path) -> LauncherSettings {
    let path = base.join("config.json");
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(mut parsed) = serde_json::from_str::<LauncherSettings>(&raw) {
            parsed.font = normalize_font(&parsed.font);
            return parsed;
        }
    }
    // Only persist the language after the user confirms it.
    LauncherSettings {
        language: system_language().to_string(),
        ..LauncherSettings::default()
    }
}

fn minecraft_dir() -> Option<PathBuf> {
    let home = std::env::var_os(if cfg!(windows) { "APPDATA" } else { "HOME" })?;
    Some(PathBuf::from(home).join(if cfg!(target_os = "macos") {
        "Library/Application Support/minecraft"
    } else {
        ".minecraft"
    }))
}

#[cfg(not(windows))]
const DESKTOP_OPEN: &str = if cfg!(target_os = "macos") { "/usr/bin/open" } else { "xdg-open" };

fn system_language() -> &'static str {
    #[cfg(target_os = "macos")]
    if let Ok(out) = Command::new("/usr/bin/defaults").args(["read", "-g", "AppleLanguages"]).output() {
        let languages = String::from_utf8_lossy(&out.stdout);
        if languages.split(|c: char| !c.is_ascii_alphabetic()).find(|s| !s.is_empty()) == Some("ru") {
            return "ru";
        }
    }
    #[cfg(target_os = "linux")]
    if let Some(locale) = ["LC_ALL", "LC_MESSAGES", "LANG"].iter()
        .filter_map(|key| std::env::var(key).ok()).find(|value| !value.is_empty())
    {
        if locale.split(['_', '-', '.', '@']).next() == Some("ru") {
            return "ru";
        }
    }
    #[cfg(windows)]
    {
        // SAFETY: this Windows API has no parameters or preconditions.
        let lang = unsafe { windows_sys::Win32::Globalization::GetUserDefaultUILanguage() };
        if lang & 0x03ff == 0x19 {
            return "ru";
        }
    }
    "en"
}

fn write_settings(base: &Path, settings: &LauncherSettings) -> Result<(), String> {
    let json = serde_json::to_string_pretty(settings)
        .map_err(|e| format!("Failed to serialize settings: {e}"))?;
    fs::write(base.join("config.json"), json)
        .map_err(|e| format!("Failed to save config.json: {e}"))
}

fn read_slots(base: &Path) -> Vec<StoredSlot> {
    let path = base.join("modules.json");
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(parsed) = serde_json::from_str::<Vec<StoredSlot>>(&raw) {
            if !parsed.is_empty() {
                return parsed;
            }
        }
    }
    let defaults = default_slots();
    let _ = write_slots(base, &defaults);
    defaults
}

fn write_slots(base: &Path, slots: &[StoredSlot]) -> Result<(), String> {
    let json = serde_json::to_string_pretty(slots)
        .map_err(|e| format!("Failed to serialize modules: {e}"))?;
    fs::write(base.join("modules.json"), json)
        .map_err(|e| format!("Failed to save modules.json: {e}"))
}

fn clean_running_children(runtime: &AppRuntime) {
    if let Ok(mut map) = runtime.children.lock() {
        map.retain(|_, child| matches!(child.try_wait(), Ok(None)));
    }
}

fn build_state(app: &AppHandle, runtime: &AppRuntime) -> Result<LauncherState, String> {
    let _guard = runtime
        .io_lock
        .lock()
        .map_err(|_| "State lock error".to_string())?;
    clean_running_children(runtime);

    let base = data_dir(app)?;
    let settings = read_settings(&base);
    let stored = read_slots(&base);

    let running_ids: Vec<String> = runtime
        .children
        .lock()
        .map(|m| m.keys().cloned().collect())
        .unwrap_or_default();

    let slots = stored
        .into_iter()
        .map(|slot| {
            let status = if running_ids.contains(&slot.id) {
                "running".to_string()
            } else if let Some(ref exe) = slot.executable_path {
                let trimmed = exe.trim();
                if trimmed.is_empty() {
                    "empty".to_string()
                } else if Path::new(trimmed).exists() {
                    "ready".to_string()
                } else {
                    "missing".to_string()
                }
            } else {
                "empty".to_string()
            };

            SlotView {
                id: slot.id,
                index: slot.index,
                accent: slot.accent,
                name: slot.name,
                description: slot.description,
                executable_path: slot.executable_path,
                arguments: slot.arguments,
                version: slot.version,
                status,
            }
        })
        .collect();

    let arch = match std::env::consts::ARCH {
        "x86_64" => "X64",
        "aarch64" => "ARM64",
        other => other,
    };

    Ok(LauncherState {
        first_run: !base.join("config.json").exists(),
        slots,
        settings,
        modules_dir: base.join("modules").to_string_lossy().to_string(),
        platform_label: format!("WINDOWS {arch} · BURNSTUDIO"),
    })
}

#[tauri::command]
fn get_state(app: AppHandle, runtime: State<AppRuntime>) -> Result<LauncherState, String> {
    build_state(&app, &runtime)
}

#[tauri::command]
fn save_slot(
    app: AppHandle,
    runtime: State<AppRuntime>,
    update: SlotUpdate,
) -> Result<LauncherState, String> {
    {
        let _guard = runtime
            .io_lock
            .lock()
            .map_err(|_| "State lock error".to_string())?;
        let base = data_dir(&app)?;
        let mut slots = read_slots(&base);
        let slot = slots
            .iter_mut()
            .find(|s| s.id == update.id)
            .ok_or_else(|| format!("Slot '{}' not found", update.id))?;

        let clean_name = update.name.trim();
        let clean_desc = update.description.trim();
        let clean_exe = update
            .executable_path
            .map(|p| p.trim().to_string())
            .filter(|p| !p.is_empty());

        if let Some(ref exe_path) = clean_exe {
            let p = Path::new(exe_path);
            if !p.exists() {
                return Err(format!("Target file does not exist: {exe_path}"));
            }
            if p.is_dir() {
                return Err("Selected path is a folder. Choose a program file.".to_string());
            }
        }

        slot.name = if clean_name.is_empty() {
            "X".to_string()
        } else {
            clean_name.to_string()
        };
        slot.description = if clean_desc.is_empty() {
            "X".to_string()
        } else {
            clean_desc.to_string()
        };
        slot.executable_path = clean_exe;
        slot.arguments = update.arguments.trim().to_string();
        slot.version = update
            .version
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty());

        write_slots(&base, &slots)?;
    }

    build_state(&app, &runtime)
}

#[tauri::command]
fn reset_slot(
    app: AppHandle,
    runtime: State<AppRuntime>,
    slot_id: String,
) -> Result<LauncherState, String> {
    {
        let _guard = runtime
            .io_lock
            .lock()
            .map_err(|_| "State lock error".to_string())?;
        let base = data_dir(&app)?;
        let mut slots = read_slots(&base);
        let slot = slots
            .iter_mut()
            .find(|s| s.id == slot_id)
            .ok_or_else(|| format!("Slot '{slot_id}' not found"))?;
        slot.name = "X".to_string();
        slot.description = "X".to_string();
        slot.executable_path = None;
        slot.arguments.clear();
        slot.version = None;
        write_slots(&base, &slots)?;
    }

    build_state(&app, &runtime)
}

#[tauri::command]
fn reset_all_slots(app: AppHandle, runtime: State<AppRuntime>) -> Result<LauncherState, String> {
    {
        let _guard = runtime
            .io_lock
            .lock()
            .map_err(|_| "State lock error".to_string())?;
        let base = data_dir(&app)?;
        write_slots(&base, &default_slots())?;
    }

    build_state(&app, &runtime)
}

#[tauri::command]
fn save_settings(
    app: AppHandle,
    runtime: State<AppRuntime>,
    settings: LauncherSettings,
) -> Result<LauncherState, String> {
    {
        let _guard = runtime
            .io_lock
            .lock()
            .map_err(|_| "State lock error".to_string())?;
        let base = data_dir(&app)?;
        let normalized = LauncherSettings {
            language: if settings.language == "ru" {
                "ru".to_string()
            } else {
                "en".to_string()
            },
            font: normalize_font(&settings.font),
            minimize_on_launch: settings.minimize_on_launch,
        };
        write_settings(&base, &normalized)?;
    }

    build_state(&app, &runtime)
}

fn split_args(raw: &str) -> Vec<String> {
    let mut args = Vec::new();
    let mut current = String::new();
    let mut in_quotes = false;
    for ch in raw.chars() {
        match ch {
            '"' => in_quotes = !in_quotes,
            c if c.is_whitespace() && !in_quotes => {
                if !current.is_empty() {
                    args.push(std::mem::take(&mut current));
                }
            }
            c => current.push(c),
        }
    }
    if !current.is_empty() {
        args.push(current);
    }
    args
}

#[tauri::command]
fn launch_slot(
    app: AppHandle,
    runtime: State<AppRuntime>,
    slot_id: String,
) -> Result<LauncherState, String> {
    let (exe_path, arguments, settings) = {
        let _guard = runtime
            .io_lock
            .lock()
            .map_err(|_| "State lock error".to_string())?;
        let base = data_dir(&app)?;
        let settings = read_settings(&base);
        let slots = read_slots(&base);
        let slot = slots
            .into_iter()
            .find(|s| s.id == slot_id)
            .ok_or_else(|| format!("Slot '{slot_id}' not found"))?;
        let exe = slot
            .executable_path
            .filter(|p| !p.trim().is_empty())
            .ok_or_else(|| "No program is linked to this slot.".to_string())?;
        (exe, slot.arguments, settings)
    };

    let target = Path::new(&exe_path);
    if !target.exists() {
        return Err(format!("Linked program not found: {exe_path}"));
    }

    let ext = target
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    let extra_args = split_args(&arguments);

    let mut cmd = match ext.as_str() {
        "bat" | "cmd" => {
            let mut c = Command::new("cmd");
            c.arg("/C").arg(target);
            c.args(&extra_args);
            c
        }
        "ps1" => {
            let mut c = Command::new("powershell");
            c.args(["-ExecutionPolicy", "Bypass", "-File"])
                .arg(target)
                .args(&extra_args);
            c
        }
        "jar" => {
            let mut c = Command::new("javaw");
            c.arg("-jar").arg(target).args(&extra_args);
            c
        }
        "py" => {
            let mut c = Command::new("python");
            c.arg(target).args(&extra_args);
            c
        }
        "lnk" | "url" => {
            let mut c = Command::new("cmd");
            c.args(["/C", "start", ""]).arg(target);
            c
        }
        _ => {
            let mut c = Command::new(target);
            c.args(&extra_args);
            c
        }
    };

    if let Some(parent) = target.parent() {
        cmd.current_dir(parent);
    }

    let child = cmd
        .spawn()
        .map_err(|e| format!("Failed to start '{}': {e}", target.display()))?;

    if let Ok(mut map) = runtime.children.lock() {
        map.insert(slot_id, child);
    }

    if settings.minimize_on_launch {
        if let Some(win) = app.get_webview_window("main") {
            let _ = win.minimize();
        }
    }

    build_state(&app, &runtime)
}

#[tauri::command]
fn open_modules_dir(app: AppHandle) -> Result<(), String> {
    let base = data_dir(&app)?;
    let modules = base.join("modules");
    #[cfg(windows)]
    let opener = "explorer.exe";
    #[cfg(not(windows))]
    let opener = DESKTOP_OPEN;
    Command::new(opener)
        .arg(&modules)
        .spawn()
        .map_err(|e| format!("Failed to open Explorer: {e}"))?;
    Ok(())
}

#[tauri::command]
fn reveal_executable(path: String) -> Result<(), String> {
    let target = Path::new(path.trim());
    if !target.exists() {
        return Err("File no longer exists at that path.".to_string());
    }
    #[cfg(not(windows))]
    Command::new(DESKTOP_OPEN)
        .arg(target.parent().unwrap_or(target))
        .spawn()
        .map_err(|e| e.to_string())?;
    #[cfg(windows)]
    Command::new("explorer.exe")
        .arg(format!("/select,{}", target.display()))
        .spawn()
        .map_err(|e| format!("Failed to open Explorer: {e}"))?;
    Ok(())
}

#[tauri::command]
async fn save_scene_image(
    window: tauri::WebviewWindow,
    request: tauri::ipc::Request<'_>,
) -> Result<bool, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("Missing image data".to_string());
    };
    let glb = bytes.starts_with(b"glTF\x02\0\0\0");
    let limit = if glb { 256 } else { 36 };
    if bytes.len() > limit * 1024 * 1024 {
        return Err(format!("Scene export exceeds {limit} MB"));
    }
    let (label, extension) = match bytes.as_slice() {
        _ if glb && bytes.len() >= 28
            && bytes[8..12] == (bytes.len() as u32).to_le_bytes()
            && &bytes[16..20] == b"JSON" => ("Blender / glTF", "glb"),
        [0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a, ..] => ("PNG", "png"),
        [0xff, 0xd8, 0xff, ..] => ("JPEG", "jpg"),
        [b'R', b'I', b'F', b'F', _, _, _, _, b'W', b'E', b'B', b'P', ..] => ("WebP", "webp"),
        _ => return Err("Unsupported scene image format".to_string()),
    };
    let custom_name = request
        .headers()
        .get("x-file-name-encoded")
        .and_then(|v| v.to_str().ok())
        .map(scene_packs::percent_decode)
        .or_else(|| {
            request.headers().get("x-file-name")
                .and_then(|v| v.to_str().ok())
                .map(str::to_owned)
        })
        .map(|s| {
            s.trim()
                .chars()
                .filter(|c| !matches!(c, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|') && !c.is_control())
                .collect::<String>()
        })
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "burnstudio-scene".to_string());
    save_export(window, bytes.clone(), custom_name, label, extension).await
}

fn valid_city_v2(data: &serde_json::Value) -> bool {
    let plan = &data["plan"];
    let Some(size) = plan["site"]["size"].as_u64().filter(|n| (96..=1024).contains(n)) else {
        return false;
    };
    if data["type"] != "burnstudio-city-v2" || data["schemaVersion"] != 2
        || !plan["buildings"].is_array() {
        return false;
    }
    for (field, limit) in [
        ("buildings", 400), ("terrain", 64), ("hydrology", 32), ("districts", 64),
        ("parcels", 400), ("routes", 128), ("decoration", 128), ("locks", 128),
        ("landmarks", 64), ("sightlines", 32), ("patches", 256), ("edits", 100000),
    ] {
        if let Some(value) = plan.get(field) {
            let Some(items) = value.as_array() else { return false };
            if items.len() > limit || items.iter().any(|entry| {
                if field == "edits" { !entry.is_array() } else { !entry.is_object() }
            }) { return false; }
        }
    }
    let low = -(size as i64 / 2);
    plan["buildings"].as_array().unwrap().iter().all(|b| {
        b["id"].as_str().is_some_and(|id| !id.is_empty())
            && b["archetype"].is_string()
            && (b["parcel"].is_string() || b["xz"].as_array().is_some_and(|xz| {
                xz.len() == 2 && xz.iter().all(|v| v.as_i64().is_some_and(|n| (low..low + size as i64).contains(&n)))
            }))
    })
}

#[test]
fn city_v2_envelope() {
    let mut data = serde_json::json!({"type":"burnstudio-city-v2","schemaVersion":2,
        "plan":{"site":{"size":256},"buildings":[{"id":"a","archetype":"house","xz":[-128,127]}]}});
    assert!(valid_city_v2(&data));
    data["plan"]["buildings"][0]["xz"][0] = 128.into();
    assert!(!valid_city_v2(&data));
    data["plan"]["buildings"] = serde_json::json!([]);
    data["schemaVersion"] = serde_json::Value::Null;
    assert!(!valid_city_v2(&data));
}

#[tauri::command]
async fn save_schembuild(window: tauri::WebviewWindow, format: String, bytes: Vec<u8>) -> Result<bool, String> {
    if format == "city" || format == "city-v2" {
        if bytes.len() > 16 * 1024 * 1024 {
            return Err("City project too large".into());
        }
        let data: serde_json::Value = serde_json::from_slice(&bytes).map_err(|e| e.to_string())?;
        let is_v1 = data["type"] == "burnstudio-city-v1" && data["city"].is_object();
        let is_v2 = valid_city_v2(&data);
        if (format == "city-v2" && !is_v2) || (!is_v1 && !is_v2) {
            return Err("Invalid city plan".into());
        }
        return save_export(window, bytes, "City.build".into(), "BurnStudio City", "json").await;
    }
    let (label, extension) = match format.as_str() {
        "schematic" => ("Schematica (MCEdit)", "schematic"),
        "schem" => ("WorldEdit (Sponge v2)", "schem"),
        "schem3" => ("WorldEdit (Sponge v3)", "schem"),
        "nbt" => ("Minecraft Java structure", "nbt"),
        "litematic" => ("Litematica", "litematic"),
        _ => return Err("Unknown schematic format".into()),
    };
    if bytes.len() > 8 * 1024 * 1024 || !bytes.starts_with(&[0x1f, 0x8b, 8]) {
        return Err("Invalid schematic data".into());
    }
    save_export(window, bytes, "SchemBuild".into(), label, extension).await
}

#[tauri::command]
async fn save_texgen_model(
    window: tauri::WebviewWindow,
    name: String,
    model: serde_json::Value,
) -> Result<bool, String> {
    let name: String = name.trim().chars()
        .filter(|c| !matches!(c, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|') && !c.is_control())
        .take(100)
        .collect();
    let name = if name.is_empty() { "burnstudio-model".to_string() } else { name };
    let bytes = serde_json::to_vec_pretty(&model).map_err(|error| error.to_string())?;
    // A repacked 512×512 RGBA atlas can exceed 1 MiB after base64 encoding.
    if bytes.len() > 8 * 1024 * 1024 {
        return Err("Blockbench model is too large".to_string());
    }
    save_export(window, bytes, name, "Blockbench", "bbmodel").await
}

async fn save_export(
    window: tauri::WebviewWindow,
    bytes: Vec<u8>,
    custom_name: String,
    label: &'static str,
    extension: &'static str,
) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let selection = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_file_name(format!("{custom_name}.{extension}"))
            .add_filter(label, &[extension])
            .blocking_save_file();
        let Some(file) = selection else {
            return Ok(false);
        };
        let path = file.into_path().map_err(|error| error.to_string())?;
        fs::write(path, bytes).map_err(|error| error.to_string())?;
        Ok(true)
    })
    .await
    .map_err(|error| error.to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            #[cfg(windows)]
            app.manage(connect::Connect::new(app.handle())?);
            #[cfg(windows)]
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.with_webview(|webview| unsafe {
                    use webview2_com::Microsoft::Web::WebView2::Win32::{
                        ICoreWebView2Settings3, ICoreWebView2Settings4,
                    };
                    use windows_core::Interface;
                    if let Ok(core) = webview.controller().CoreWebView2() {
                        if let Ok(settings) = core.Settings() {
                            let _ = settings.SetAreDefaultContextMenusEnabled(false);
                            let _ = settings.SetIsStatusBarEnabled(false);
                            if let Ok(s3) = settings.cast::<ICoreWebView2Settings3>() {
                                let _ = s3.SetAreBrowserAcceleratorKeysEnabled(false);
                            }
                            if let Ok(s4) = settings.cast::<ICoreWebView2Settings4>() {
                                let _ = s4.SetIsGeneralAutofillEnabled(false);
                                let _ = s4.SetIsPasswordAutosaveEnabled(false);
                            }
                        }
                    }
                });
            }
            Ok(())
        })
        .manage(texgen_ai::Jobs::default())
            .manage(voice::Recorder::default())
        .manage(scene_video::VideoSessions::default())
        .manage(AppRuntime {
            children: Mutex::new(HashMap::new()),
            io_lock: Mutex::new(()),
        })
        .on_window_event(|window, event| {
            #[cfg(windows)]
            if matches!(event, WindowEvent::Destroyed) && window.label()=="main" {
                window.state::<connect::Connect>().stop();
            }
            if let WindowEvent::DragDrop(drag_event) = event {
                match drag_event {
                    DragDropEvent::Enter { paths, position } => {
                        let _ = window.emit(
                            "burnstudio://drag-enter",
                            DragPayload {
                                paths: paths.iter().map(|p| p.to_string_lossy().to_string()).collect(),
                                x: position.x,
                                y: position.y,
                            },
                        );
                    }
                    DragDropEvent::Drop { paths, position } => {
                        let _ = window.emit(
                            "burnstudio://drag-drop",
                            DragPayload {
                                paths: paths.iter().map(|p| p.to_string_lossy().to_string()).collect(),
                                x: position.x,
                                y: position.y,
                            },
                        );
                    }
                    DragDropEvent::Leave => {
                        let _ = window.emit("burnstudio://drag-leave", ());
                    }
                    _ => {}
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            voice::voice_catalog, voice::voice_install, voice::voice_start, voice::voice_control,
            #[cfg(windows)]
            connect::connect_enable,
            #[cfg(windows)]
            connect::connect_context,
            #[cfg(windows)]
            connect::connect_list_batches,
            #[cfg(windows)]
            connect::connect_open_model,
            #[cfg(windows)]
            connect::connect_read_artifact,
            #[cfg(windows)]
            connect::connect_mark_read,
            #[cfg(windows)]
            connect::codex::connect_status,
            #[cfg(windows)]
            connect::codex::connect_server_config,
            #[cfg(windows)]
            connect::codex::connect_start_turn,
            #[cfg(windows)]
            connect::codex::connect_cancel,
            #[cfg(windows)]
            connect::codex::connect_forget,
            #[cfg(windows)]
            connect::codex::connect_retry,
            get_state,
            save_slot,
            reset_slot,
            reset_all_slots,
            save_settings,
            launch_slot,
            updates::check_releases,
            updates::open_release,
            open_modules_dir,
            reveal_executable,
            save_scene_image,
            save_texgen_model,
            save_schembuild,
            scene_video::begin_scene_video,
            scene_video::push_scene_video_frame,
            scene_video::finish_scene_video,
            scene_video::cancel_scene_video,
            texgen_ai::ai_key,
            texgen_ai::ai_verify_key,
            texgen_ai::ai_models,
            texgen_ai::ai_request,
            texgen_ai::ai_cancel,
            texgen_ai::ai_reference_folder,
            texgen_ai::ai_reference_index,
            texgen_ai::ai_reference_read,
            texgen_ai::ai_example_packs,
            texgen_ai::ai_example_read,
            texgen_ai::ai_skin_example_index,
            texgen_ai::ai_skin_example_read,
            scene_blocks::load_block_textures,
            scene_blocks::load_all_blocks,
            scene_mobs::load_mob_textures,
            scene_packs::load_item_pack_textures,
            scene_packs::get_resource_packs,
            scene_packs::import_resource_pack_bytes,
            scene_packs::pick_resource_pack_folders,
            scene_packs::update_resource_packs
        ])
        .run(tauri::generate_context!())
        .expect("error while running BurnStudio Launcher");
}
