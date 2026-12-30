use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha1::{Digest, Sha1};
use std::collections::{BTreeMap, HashSet};
use std::fs;
use std::io::{Cursor, Read};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;

const MAX_PACK_ZIP_BYTES: usize = 220 * 1024 * 1024;
const MAX_META_BYTES: u64 = 512 * 1024;
const MAX_ICON_BYTES: usize = 2 * 1024 * 1024;
const MAX_ITEM_TEXTURE_BYTES: usize = 2 * 1024 * 1024;

#[tauri::command]
pub async fn load_item_pack_textures(
    app: AppHandle,
    keys: Vec<String>,
    source: Option<String>,
) -> Result<BTreeMap<String, String>, String> {
    if keys.len() > 256 || keys.iter().any(|key| {
        key.is_empty() || key.len() > 128 ||
            !key.bytes().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'_')
    }) {
        return Err("Invalid Minecraft item texture key".into());
    }

    tauri::async_runtime::spawn_blocking(move || {
        let mut packs = match source.as_deref() {
            Some("vanilla") => Vec::new(),
            Some(s) if s.starts_with("pack:") => open_pack_by_id(&app, &s[5..]),
            _ => open_enabled_packs(&app),
        };
        let mut textures = BTreeMap::new();
        for key in keys {
            let path = format!("textures/item/{key}.png");
            if let Some(bytes) = packs.iter_mut().find_map(|pack| {
                pack.read_entry(&path, MAX_ITEM_TEXTURE_BYTES)
                    .filter(|data| data.starts_with(b"\x89PNG\r\n\x1a\n"))
            }) {
                textures.insert(key, format!("data:image/png;base64,{}", STANDARD.encode(bytes)));
            }
        }
        textures
    })
    .await
    .map_err(|error| error.to_string())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResourcePackInfo {
    pub id: String,
    pub name: String,
    pub description: String,
    pub icon_url: Option<String>,
    pub kind: String,
    pub path: String,
    pub block_textures: usize,
    pub mob_textures: usize,
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResourcePackState {
    pub mode: String,
    pub packs: Vec<ResourcePackInfo>,
}

impl Default for ResourcePackState {
    fn default() -> Self {
        Self {
            mode: "vanilla".to_string(),
            packs: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PackToggleItem {
    pub id: String,
    pub enabled: bool,
}

pub enum OpenPack {
    Zip {
        root: String,
        archive: zip::ZipArchive<Cursor<Vec<u8>>>,
    },
    Dir {
        root: PathBuf,
    },
}

impl OpenPack {
    pub fn read_entry(&mut self, rel_under_minecraft: &str, max_bytes: usize) -> Option<Vec<u8>> {
        let rel = rel_under_minecraft.trim_start_matches('/');
        match self {
            OpenPack::Zip { root, archive } => {
                let full = format!("{root}assets/minecraft/{rel}");
                let entry = archive.by_name(&full).ok()?;
                if entry.size() as usize > max_bytes {
                    return None;
                }
                let mut buf = Vec::new();
                entry.take((max_bytes + 1) as u64).read_to_end(&mut buf).ok()?;
                if buf.len() <= max_bytes {
                    Some(buf)
                } else {
                    None
                }
            }
            OpenPack::Dir { root } => {
                let mut target = root.join("assets").join("minecraft");
                for seg in rel.split('/') {
                    if seg.is_empty() || seg == "." || seg == ".." {
                        return None;
                    }
                    target.push(seg);
                }
                let meta = fs::metadata(&target).ok()?;
                if !meta.is_file() || meta.len() as usize > max_bytes {
                    return None;
                }
                fs::read(&target).ok()
            }
        }
    }

    pub fn collect_json_entries(&mut self, prefix_under_minecraft: &str, max_bytes: usize) -> Vec<(String, Value)> {
        let mut out = Vec::new();
        let prefix = prefix_under_minecraft.trim_start_matches('/').trim_end_matches('/');
        match self {
            OpenPack::Zip { root, archive } => {
                let full_prefix = format!("{root}assets/minecraft/{prefix}/");
                let names: Vec<String> = archive
                    .file_names()
                    .filter(|n| {
                        let norm = n.replace('\\', "/");
                        norm.starts_with(&full_prefix) && norm.ends_with(".json")
                    })
                    .map(str::to_owned)
                    .collect();
                for name in names {
                    let Ok(entry) = archive.by_name(&name) else {
                        continue;
                    };
                    if entry.size() as usize > max_bytes {
                        continue;
                    }
                    let rel = name
                        .strip_prefix(&full_prefix)
                        .and_then(|s| s.strip_suffix(".json"))
                        .map(str::to_owned);
                    let Some(key) = rel else {
                        continue;
                    };
                    let mut buf = Vec::new();
                    if entry.take((max_bytes + 1) as u64).read_to_end(&mut buf).is_ok()
                        && buf.len() <= max_bytes
                    {
                        if let Ok(val) = serde_json::from_slice::<Value>(&buf) {
                            out.push((key, val));
                        }
                    }
                }
            }
            OpenPack::Dir { root } => {
                let mut base = root.join("assets").join("minecraft");
                for seg in prefix.split('/') {
                    if !seg.is_empty() {
                        base.push(seg);
                    }
                }
                if !base.is_dir() {
                    return out;
                }
                let mut stack = vec![(base.clone(), String::new())];
                while let Some((dir, rel_dir)) = stack.pop() {
                    let Ok(entries) = fs::read_dir(&dir) else {
                        continue;
                    };
                    for entry in entries.flatten() {
                        let path = entry.path();
                        let fname = entry.file_name().to_string_lossy().to_string();
                        let next_rel = if rel_dir.is_empty() {
                            fname.clone()
                        } else {
                            format!("{rel_dir}/{fname}")
                        };
                        if path.is_dir() {
                            stack.push((path, next_rel));
                        } else if fname.ends_with(".json") {
                            if let Ok(meta) = fs::metadata(&path) {
                                if meta.len() as usize <= max_bytes {
                                    if let Ok(buf) = fs::read(&path) {
                                        if let Ok(val) = serde_json::from_slice::<Value>(&buf) {
                                            if let Some(key) = next_rel.strip_suffix(".json") {
                                                out.push((key.to_string(), val));
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        out
    }
}

fn packs_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("resourcepacks");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn manifest_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(packs_dir(app)?.join("manifest.json"))
}

fn load_manifest(app: &AppHandle) -> Result<ResourcePackState, String> {
    let path = manifest_path(app)?;
    if !path.is_file() {
        return Ok(ResourcePackState::default());
    }
    let raw = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let mut state: ResourcePackState = serde_json::from_str(&raw).unwrap_or_default();
    if state.mode != "pack" {
        state.mode = "vanilla".to_string();
    }
    // Keep only packs whose archive/folder still exists on disk.
    let before_len = state.packs.len();
    state.packs.retain(|p| Path::new(&p.path).exists());
    if state.packs.len() != before_len {
        save_manifest(app, &state)?;
    }
    Ok(state)
}

fn save_manifest(app: &AppHandle, state: &ResourcePackState) -> Result<(), String> {
    let path = manifest_path(app)?;
    let data = serde_json::to_string_pretty(state).map_err(|e| e.to_string())?;
    fs::write(path, data).map_err(|e| e.to_string())
}

fn strip_mc_codes(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut chars = s.chars();
    while let Some(ch) = chars.next() {
        if ch == '§' {
            let _ = chars.next();
        } else if ch == '\n' || ch == '\r' || ch == '\t' {
            out.push(' ');
        } else {
            out.push(ch);
        }
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn extract_text_component(val: &Value) -> String {
    match val {
        Value::String(s) => s.clone(),
        Value::Object(map) => {
            let mut s = map
                .get("text")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            if let Some(extra) = map.get("extra").and_then(|v| v.as_array()) {
                for item in extra {
                    s.push_str(&extract_text_component(item));
                }
            }
            s
        }
        Value::Array(arr) => arr
            .iter()
            .map(extract_text_component)
            .collect::<Vec<_>>()
            .join(""),
        _ => String::new(),
    }
}

fn parse_mcmeta(bytes: &[u8]) -> Option<String> {
    let val: Value = serde_json::from_slice(bytes).ok()?;
    let desc = val.get("pack")?.get("description")?;
    let clean = strip_mc_codes(&extract_text_component(desc));
    if clean.is_empty() {
        None
    } else {
        Some(clean)
    }
}

fn encode_icon(bytes: Vec<u8>) -> Option<String> {
    if bytes.len() <= MAX_ICON_BYTES && bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        Some(format!("data:image/png;base64,{}", STANDARD.encode(bytes)))
    } else {
        None
    }
}

fn detect_zip_root(names: &[String]) -> String {
    if names
        .iter()
        .any(|n| n.starts_with("assets/minecraft/") || n == "pack.mcmeta")
    {
        return String::new();
    }
    let mut top_candidates = HashSet::new();
    for n in names {
        if let Some((top, rest)) = n.split_once('/') {
            if !top.is_empty() && (rest.starts_with("assets/minecraft/") || rest == "pack.mcmeta") {
                top_candidates.insert(top.to_string());
            }
        }
    }
    if top_candidates.len() == 1 {
        if let Some(only) = top_candidates.into_iter().next() {
            return format!("{only}/");
        }
    }
    String::new()
}

fn inspect_zip_bytes(bytes: &[u8], fallback_name: &str) -> Result<(String, Option<String>, usize, usize), String> {
    let mut archive = zip::ZipArchive::new(Cursor::new(bytes)).map_err(|_| {
        "Invalid .zip resource pack archive".to_string()
    })?;
    let names: Vec<String> = archive
        .file_names()
        .map(|s| s.replace('\\', "/"))
        .collect();
    let root = detect_zip_root(&names);
    let assets_prefix = format!("{root}assets/minecraft/");
    let block_prefix = format!("{root}assets/minecraft/textures/block/");
    let entity_prefix = format!("{root}assets/minecraft/textures/entity/");

    let mut has_assets = false;
    let mut block_textures = 0usize;
    let mut mob_textures = 0usize;
    for n in &names {
        if n.starts_with(&assets_prefix) {
            has_assets = true;
        }
        if n.ends_with(".png") {
            if n.starts_with(&block_prefix) {
                block_textures += 1;
            } else if n.starts_with(&entity_prefix) {
                mob_textures += 1;
            }
        }
    }

    let mcmeta_name = format!("{root}pack.mcmeta");
    let has_mcmeta = archive.by_name(&mcmeta_name).is_ok();
    if !has_assets && !has_mcmeta {
        return Err(format!("'{fallback_name}' does not look like a Minecraft resource pack"));
    }

    let description = archive
        .by_name(&mcmeta_name)
        .ok()
        .and_then(|e| {
            if e.size() > MAX_META_BYTES {
                return None;
            }
            let mut buf = Vec::new();
            e.take(MAX_META_BYTES + 1).read_to_end(&mut buf).ok()?;
            parse_mcmeta(&buf)
        })
        .unwrap_or_default();

    let icon_name = format!("{root}pack.png");
    let icon_url = archive.by_name(&icon_name).ok().and_then(|e| {
        if e.size() > MAX_ICON_BYTES as u64 {
            return None;
        }
        let mut buf = Vec::new();
        e.take((MAX_ICON_BYTES + 1) as u64).read_to_end(&mut buf).ok()?;
        encode_icon(buf)
    });

    Ok((description, icon_url, block_textures, mob_textures))
}

fn detect_dir_root(dir: &Path) -> PathBuf {
    if dir.join("assets").join("minecraft").is_dir() || dir.join("pack.mcmeta").is_file() {
        return dir.to_path_buf();
    }
    if let Ok(entries) = fs::read_dir(dir) {
        let mut subs = Vec::new();
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() && (p.join("assets").join("minecraft").is_dir() || p.join("pack.mcmeta").is_file()) {
                subs.push(p);
            }
        }
        if subs.len() == 1 {
            return subs.remove(0);
        }
    }
    dir.to_path_buf()
}

fn count_pngs(dir: &Path) -> usize {
    if !dir.is_dir() {
        return 0;
    }
    let mut count = 0usize;
    let mut stack = vec![dir.to_path_buf()];
    while let Some(cur) = stack.pop() {
        if let Ok(entries) = fs::read_dir(cur) {
            for entry in entries.flatten() {
                let p = entry.path();
                if p.is_dir() {
                    stack.push(p);
                } else if p.extension().and_then(|e| e.to_str()).is_some_and(|e| e.eq_ignore_ascii_case("png")) {
                    count += 1;
                }
            }
        }
    }
    count
}

fn inspect_dir(dir: &Path) -> Result<(PathBuf, String, Option<String>, usize, usize), String> {
    let root = detect_dir_root(dir);
    let mc = root.join("assets").join("minecraft");
    let mcmeta = root.join("pack.mcmeta");
    if !mc.is_dir() && !mcmeta.is_file() {
        return Err("Selected folder does not contain a Minecraft resource pack".to_string());
    }
    let description = fs::read(&mcmeta)
        .ok()
        .and_then(|b| parse_mcmeta(&b))
        .unwrap_or_default();
    let icon_url = fs::read(root.join("pack.png"))
        .ok()
        .and_then(encode_icon);
    let block_textures = count_pngs(&mc.join("textures").join("block"));
    let mob_textures = count_pngs(&mc.join("textures").join("entity"));
    Ok((root, description, icon_url, block_textures, mob_textures))
}

pub fn open_pack_by_id(app: &AppHandle, pack_id: &str) -> Vec<OpenPack> {
    let Ok(state) = load_manifest(app) else {
        return Vec::new();
    };
    let Some(pack) = state.packs.into_iter().find(|p| p.id == pack_id) else {
        return Vec::new();
    };
    let path = PathBuf::from(&pack.path);
    if pack.kind == "dir" {
        if path.is_dir() {
            return vec![OpenPack::Dir {
                root: detect_dir_root(&path),
            }];
        }
    } else if let Ok(bytes) = fs::read(&path) {
        if let Ok(archive) = zip::ZipArchive::new(Cursor::new(bytes)) {
            let names: Vec<String> = archive.file_names().map(|s| s.replace('\\', "/")).collect();
            let root = detect_zip_root(&names);
            return vec![OpenPack::Zip { root, archive }];
        }
    }
    Vec::new()
}

pub fn open_enabled_packs(app: &AppHandle) -> Vec<OpenPack> {
    let Ok(state) = load_manifest(app) else {
        return Vec::new();
    };
    if state.mode != "pack" {
        return Vec::new();
    }
    let mut opened = Vec::new();
    for pack in state.packs {
        if !pack.enabled {
            continue;
        }
        let path = PathBuf::from(&pack.path);
        if pack.kind == "dir" {
            if path.is_dir() {
                opened.push(OpenPack::Dir {
                    root: detect_dir_root(&path),
                });
            }
        } else if let Ok(bytes) = fs::read(&path) {
            if let Ok(archive) = zip::ZipArchive::new(Cursor::new(bytes)) {
                let names: Vec<String> = archive.file_names().map(|s| s.replace('\\', "/")).collect();
                let root = detect_zip_root(&names);
                opened.push(OpenPack::Zip { root, archive });
            }
        }
    }
    opened
}

pub(crate) fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(h), Some(l)) = (
                char::from(bytes[i + 1]).to_digit(16),
                char::from(bytes[i + 2]).to_digit(16),
            ) {
                out.push((h * 16 + l) as u8);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

fn clean_pack_name(raw: &str) -> String {
    let trimmed = Path::new(raw)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or(raw)
        .trim();
    let cleaned: String = trimmed
        .chars()
        .filter(|c| !c.is_control() && !matches!(c, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|'))
        .collect();
    if cleaned.is_empty() {
        "Resource Pack".to_string()
    } else {
        cleaned
    }
}

fn add_zip_pack(app: &AppHandle, state: &mut ResourcePackState, filename: &str, bytes: Vec<u8>) -> Result<(), String> {
    if bytes.is_empty() || bytes.len() > MAX_PACK_ZIP_BYTES {
        return Err("Resource pack archive must be under 220 MB".to_string());
    }
    let name = clean_pack_name(filename);
    let (description, icon_url, block_textures, mob_textures) = inspect_zip_bytes(&bytes, &name)?;
    let hash = format!("{:x}", Sha1::digest(&bytes));
    let id = format!("zip-{}", &hash[..16]);

    // Replace existing identical pack or prepend on top so newest added pack gets highest priority.
    let dir = packs_dir(app)?;
    let dest = dir.join(format!("{id}.zip"));
    fs::write(&dest, &bytes).map_err(|e| e.to_string())?;

    state.packs.retain(|p| p.id != id);
    state.packs.insert(
        0,
        ResourcePackInfo {
            id,
            name,
            description,
            icon_url,
            kind: "zip".to_string(),
            path: dest.to_string_lossy().to_string(),
            block_textures,
            mob_textures,
            enabled: true,
        },
    );
    state.mode = "pack".to_string();
    Ok(())
}

#[tauri::command]
pub async fn get_resource_packs(app: AppHandle) -> Result<ResourcePackState, String> {
    tauri::async_runtime::spawn_blocking(move || load_manifest(&app))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn import_resource_pack_bytes(
    app: AppHandle,
    request: tauri::ipc::Request<'_>,
) -> Result<ResourcePackState, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("Missing resource pack data".to_string());
    };
    let raw_name = request
        .headers()
        .get("x-file-name")
        .and_then(|v| v.to_str().ok())
        .map(percent_decode)
        .unwrap_or_else(|| "pack.zip".to_string());
    let bytes = bytes.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let mut state = load_manifest(&app)?;
        add_zip_pack(&app, &mut state, &raw_name, bytes)?;
        save_manifest(&app, &state)?;
        Ok(state)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn pick_resource_pack_folders(
    app: AppHandle,
    window: tauri::WebviewWindow,
) -> Result<ResourcePackState, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut dialog = window.dialog().file().set_parent(&window);
        if let Some(appdata) = std::env::var_os(if cfg!(windows) { "APPDATA" } else { "HOME" }) {
            let mc_packs = PathBuf::from(appdata).join(".minecraft").join("resourcepacks");
            if mc_packs.is_dir() {
                dialog = dialog.set_directory(mc_packs);
            }
        }
        let Some(folders) = dialog.blocking_pick_folders() else {
            return load_manifest(&app);
        };
        let mut state = load_manifest(&app)?;
        for folder in folders {
            let Ok(path) = folder.into_path() else {
                continue;
            };
            let (root, description, icon_url, block_textures, mob_textures) = inspect_dir(&path)?;
            let canonical = root.to_string_lossy().to_string();
            let hash = format!("{:x}", Sha1::digest(canonical.as_bytes()));
            let id = format!("dir-{}", &hash[..16]);
            let name = clean_pack_name(
                path.file_name()
                    .and_then(|s| s.to_str())
                    .unwrap_or("Resource Pack"),
            );
            state.packs.retain(|p| p.id != id);
            state.packs.insert(
                0,
                ResourcePackInfo {
                    id,
                    name,
                    description,
                    icon_url,
                    kind: "dir".to_string(),
                    path: canonical,
                    block_textures,
                    mob_textures,
                    enabled: true,
                },
            );
            state.mode = "pack".to_string();
        }
        save_manifest(&app, &state)?;
        Ok(state)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn update_resource_packs(
    app: AppHandle,
    mode: String,
    order: Vec<PackToggleItem>,
) -> Result<ResourcePackState, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut state = load_manifest(&app)?;
        state.mode = if mode == "pack" {
            "pack".to_string()
        } else {
            "vanilla".to_string()
        };

        let mut existing: std::collections::HashMap<String, ResourcePackInfo> =
            state.packs.drain(..).map(|p| (p.id.clone(), p)).collect();
        let mut next_packs = Vec::with_capacity(order.len());
        for item in order {
            if let Some(mut pack) = existing.remove(&item.id) {
                pack.enabled = item.enabled;
                next_packs.push(pack);
            }
        }
        // Delete removed cached .zip files from app_data_dir/resourcepacks
        if let Ok(cache_dir) = packs_dir(&app) {
            for (_, removed) in existing {
                if removed.kind == "zip" {
                    let p = PathBuf::from(&removed.path);
                    if p.starts_with(&cache_dir) {
                        let _ = fs::remove_file(p);
                    }
                }
            }
        }
        state.packs = next_packs;
        save_manifest(&app, &state)?;
        Ok(state)
    })
    .await
    .map_err(|e| e.to_string())?
}
