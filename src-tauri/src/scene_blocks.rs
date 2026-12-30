use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha1::{Digest, Sha1};
use std::collections::{BTreeMap, HashMap};
use std::fs;
use std::io::{Cursor, Read};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::UNIX_EPOCH;
use tauri::{AppHandle, Manager};

const MANIFEST: &str = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
const MAX_CLIENT: usize = 96 * 1024 * 1024;

#[derive(Deserialize)]
struct Versions {
    latest: Latest,
    versions: Vec<Version>,
}

#[derive(Deserialize)]
struct Latest {
    release: String,
}

#[derive(Deserialize)]
struct Version {
    id: String,
    url: String,
}

#[derive(Deserialize)]
struct ClientVersion {
    downloads: Downloads,
}

#[derive(Deserialize)]
struct Downloads {
    client: Client,
}

#[derive(Deserialize)]
struct Client {
    url: String,
    sha1: String,
    size: usize,
}

#[derive(Serialize)]
pub struct BlockTextures {
    version: String,
    textures: BTreeMap<String, String>,
}

#[derive(Serialize)]
pub struct ResolvedFace {
    dir: u8,
    uv: [f32; 4],
    tex: u16,
    rot: u16,
    tint: bool,
}

#[derive(Serialize)]
pub struct ResolvedElement {
    from: [f32; 3],
    to: [f32; 3],
    #[serde(skip_serializing_if = "Option::is_none")]
    rot: Option<[f32; 6]>,
    faces: Vec<ResolvedFace>,
}

#[derive(Serialize)]
pub struct ModelPart {
    #[serde(skip_serializing_if = "is_zero_u16")]
    rx: u16,
    #[serde(skip_serializing_if = "is_zero_u16")]
    ry: u16,
    elems: Vec<ResolvedElement>,
}

#[derive(Serialize)]
pub struct ConnectPart {
    dir: u8,
    part: ModelPart,
}

#[derive(Serialize)]
pub struct BlockDef {
    id: String,
    name: String,
    ru: Option<String>,
    parts: Vec<ModelPart>,
    companion: Option<Companion>,
    top: Option<ModelPart>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    connect: Vec<ConnectPart>,
    icon: Option<u16>,
    icon_tint: bool,
}

#[derive(Serialize)]
struct Companion {
    offset: [i8; 3],
    part: ModelPart,
}

#[derive(Serialize)]
pub struct AllBlocksData {
    version: String,
    texture_names: Vec<String>,
    textures: BTreeMap<String, String>,
    blocks: Vec<BlockDef>,
}

fn is_zero_u16(v: &u16) -> bool {
    *v == 0
}

fn download(url: &str, max_bytes: usize, timeout: u32) -> Result<Vec<u8>, String> {
    #[cfg(not(windows))]
    let mut command = Command::new("curl");
    #[cfg(windows)]
    let system = std::env::var_os("SystemRoot").ok_or("Windows directory is unavailable")?;
    #[cfg(windows)]
    let mut command = Command::new(PathBuf::from(system).join("System32/curl.exe"));
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    let response = command
        .args([
            "-q",
            "--fail",
            "--silent",
            "--show-error",
            "--proto",
            "=https",
            "--connect-timeout",
            "6",
            "--max-time",
            &timeout.to_string(),
            "--max-filesize",
            &max_bytes.to_string(),
            url,
        ])
        .output()
        .map_err(|error| error.to_string())?;
    if !response.status.success() || response.stdout.len() > max_bytes {
        return Err("Could not retrieve Minecraft data from Mojang".into());
    }
    Ok(response.stdout)
}

fn version_id(id: &str) -> bool {
    let pieces: Vec<_> = id.split('.').collect();
    (2..=3).contains(&pieces.len())
        && pieces
            .iter()
            .all(|n| !n.is_empty() && n.parse::<u32>().is_ok())
}

fn latest() -> Result<(String, Client), String> {
    let manifest: Versions = serde_json::from_slice(&download(MANIFEST, 2 * 1024 * 1024, 12)?)
        .map_err(|error| error.to_string())?;
    let id = manifest.latest.release;
    let version = manifest
        .versions
        .into_iter()
        .find(|item| item.id == id)
        .ok_or("Latest Minecraft release is missing")?;
    if !version_id(&id) || !version.url.starts_with("https://piston-meta.mojang.com/") {
        return Err("Invalid Minecraft release metadata".into());
    }
    let detail: ClientVersion =
        serde_json::from_slice(&download(&version.url, 2 * 1024 * 1024, 12)?)
            .map_err(|error| error.to_string())?;
    let client = detail.downloads.client;
    if client.sha1.len() != 40
        || !client.sha1.bytes().all(|c| c.is_ascii_hexdigit())
        || client.url
            != format!(
                "https://piston-data.mojang.com/v1/objects/{}/client.jar",
                client.sha1
            )
        || client.size > MAX_CLIENT
    {
        return Err("Invalid Minecraft client metadata".into());
    }
    Ok((id, client))
}

pub(crate) fn local_archive(path: &Path) -> Option<Vec<u8>> {
    let len = fs::metadata(path).ok()?.len();
    if len == 0 || len > MAX_CLIENT as u64 {
        return None;
    }
    fs::read(path).ok()
}

fn local_version(root: &Path, id: &str) -> PathBuf {
    root.join(id).join(format!("{id}.jar"))
}

fn matches_client(bytes: &[u8], client: &Client) -> bool {
    bytes.len() == client.size && format!("{:x}", Sha1::digest(bytes)) == client.sha1
}

pub(crate) fn minecraft_cache(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_cache_dir()
        .map(|path| path.join("minecraft"))
        .map_err(|error| error.to_string())
}

pub(crate) fn local_clients(cache: &Path) -> Vec<(String, PathBuf)> {
    let mut candidates = Vec::new();
    if let Ok(id) = fs::read_to_string(cache.join("version.txt")) {
        if version_id(&id) {
            candidates.push((id, cache.join("client.jar")));
        }
    }
    for (directory, installed) in [
        (Some(cache.join("clients")), false),
        (
            std::env::var_os(if cfg!(windows) { "APPDATA" } else { "HOME" }).map(|path| PathBuf::from(path).join(".minecraft/versions")),
            true,
        ),
    ] {
        let Some(root) = directory else { continue };
        if let Ok(entries) = fs::read_dir(&root) {
            for entry in entries.flatten() {
                let path = entry.path();
                let id = if installed {
                    path.file_name()
                } else {
                    path.file_stem()
                };
                if let Some(id) = id.and_then(|s| s.to_str()).filter(|id| version_id(id)) {
                    if installed {
                        candidates.push((id.to_string(), local_version(&root, id)));
                    } else if path.extension().is_some_and(|ext| ext == "jar") {
                        candidates.push((id.to_string(), path));
                    }
                }
            }
        }
    }
    let version_key = |id: &str| {
        id.split('.')
            .map(|n| n.parse::<u32>().unwrap_or_default())
            .collect::<Vec<_>>()
    };
    candidates.sort_by_cached_key(|(id, _)| std::cmp::Reverse(version_key(id)));
    candidates
}

fn cache_bytes(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let parent = path.parent().expect("cache file has a parent");
    fs::create_dir_all(parent)?;
    let now = UNIX_EPOCH.elapsed().unwrap_or_default().as_nanos();
    let temp = parent.join(format!(".{}-{now}.tmp", std::process::id()));
    let result = fs::write(&temp, bytes).and_then(|_| fs::rename(&temp, path));
    if result.is_err() {
        let _ = fs::remove_file(temp);
    }
    result
}

fn download_client(cache: &Path, id: &str, client: &Client) -> Result<Vec<u8>, String> {
    let bytes = download(&client.url, MAX_CLIENT, 90)?;
    if !matches_client(&bytes, client) {
        return Err("Invalid Minecraft client download".into());
    }
    let _ = cache_bytes(&cache.join("clients").join(format!("{id}.jar")), &bytes);
    Ok(bytes)
}

fn read_png_entry(zip: &mut zip::ZipArchive<Cursor<Vec<u8>>>, name: &str) -> Option<String> {
    let path = if name.starts_with("item/") {
        format!("assets/minecraft/textures/{name}.png")
    } else {
        format!("assets/minecraft/textures/block/{name}.png")
    };
    let entry = zip.by_name(&path).ok()?;
    if entry.size() > 256 * 1024 {
        return None;
    }
    let mut bytes = Vec::new();
    entry.take(256 * 1024 + 1).read_to_end(&mut bytes).ok()?;
    if bytes.len() <= 256 * 1024 && bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        Some(format!("data:image/png;base64,{}", STANDARD.encode(bytes)))
    } else {
        None
    }
}

fn read_textures(
    bytes: Vec<u8>,
    version: String,
    names: &[String],
) -> Result<BlockTextures, String> {
    let mut zip = zip::ZipArchive::new(Cursor::new(bytes)).map_err(|error| error.to_string())?;
    let mut textures = BTreeMap::new();
    for name in names {
        if let Some(data) = read_png_entry(&mut zip, name) {
            textures.insert(name.clone(), data);
        }
    }
    if textures.is_empty() {
        return Err("Minecraft block textures were not found".into());
    }
    Ok(BlockTextures { version, textures })
}

fn extract_tex_value(val: &Value) -> Option<&str> {
    match val {
        Value::String(s) => Some(s.as_str()),
        Value::Object(map) => map.get("sprite").and_then(|v| v.as_str()),
        _ => None,
    }
}

fn resolve_model<'a>(
    ref_name: &str,
    models: &'a HashMap<String, Value>,
    depth: usize,
) -> Option<(HashMap<String, String>, Vec<&'a Value>)> {
    if depth > 16 {
        return None;
    }
    let key = ref_name.strip_prefix("minecraft:").unwrap_or(ref_name);
    let model = models.get(key)?;
    let (mut textures, mut elems) =
        if let Some(parent) = model.get("parent").and_then(|v| v.as_str()) {
            resolve_model(parent, models, depth + 1).unwrap_or_default()
        } else {
            (HashMap::new(), Vec::new())
        };
    if let Some(obj) = model.get("textures").and_then(|v| v.as_object()) {
        for (k, v) in obj {
            if let Some(s) = extract_tex_value(v) {
                textures.insert(k.clone(), s.to_string());
            }
        }
    }
    if let Some(arr) = model.get("elements").and_then(|v| v.as_array()) {
        elems = arr.iter().collect();
    }
    Some((textures, elems))
}

fn resolve_tex_ref(tex_map: &HashMap<String, String>, raw: &str, depth: usize) -> Option<String> {
    if depth > 12 {
        return None;
    }
    if let Some(var) = raw.strip_prefix('#') {
        let next = tex_map.get(var)?;
        return resolve_tex_ref(tex_map, next, depth + 1);
    }
    let clean = raw.strip_prefix("minecraft:").unwrap_or(raw);
    if let Some(rest) = clean.strip_prefix("block/") {
        return Some(rest.to_string());
    }
    if clean.starts_with("item/") {
        return Some(clean.to_string());
    }
    None
}

fn f32_tri(val: Option<&Value>) -> Option<[f32; 3]> {
    let arr = val?.as_array()?;
    if arr.len() != 3 {
        return None;
    }
    Some([
        arr[0].as_f64()? as f32,
        arr[1].as_f64()? as f32,
        arr[2].as_f64()? as f32,
    ])
}

fn default_uv(dir: u8, from: [f32; 3], to: [f32; 3]) -> [f32; 4] {
    match dir {
        0 => [from[0], 16.0 - to[1], to[0], 16.0 - from[1]], // south (+Z)
        1 => [16.0 - to[0], 16.0 - to[1], 16.0 - from[0], 16.0 - from[1]], // north (-Z)
        2 => [from[2], 16.0 - to[1], to[2], 16.0 - from[1]], // west (-X)
        3 => [16.0 - to[2], 16.0 - to[1], 16.0 - from[2], 16.0 - from[1]], // east (+X)
        4 => [from[0], from[2], to[0], to[2]],               // up (+Y)
        _ => [from[0], 16.0 - to[2], to[0], 16.0 - from[2]], // down (-Y)
    }
}

fn face_dir(name: &str) -> Option<u8> {
    match name {
        "south" => Some(0),
        "north" => Some(1),
        "west" => Some(2),
        "east" => Some(3),
        "up" => Some(4),
        "down" => Some(5),
        _ => None,
    }
}

fn intern_tex(
    name: String,
    tex_index: &mut HashMap<String, u16>,
    tex_names: &mut Vec<String>,
) -> Option<u16> {
    if let Some(&idx) = tex_index.get(&name) {
        return Some(idx);
    }
    let idx = u16::try_from(tex_names.len()).ok()?;
    tex_names.push(name.clone());
    tex_index.insert(name, idx);
    Some(idx)
}

fn build_model_part(
    apply: &Value,
    models: &HashMap<String, Value>,
    tex_index: &mut HashMap<String, u16>,
    tex_names: &mut Vec<String>,
) -> Option<ModelPart> {
    let obj = if let Some(arr) = apply.as_array() {
        arr.first()?
    } else {
        apply
    };
    let model_ref = obj.get("model")?.as_str()?;
    let (tex_map, raw_elems) = resolve_model(model_ref, models, 0)?;
    if raw_elems.is_empty() {
        return None;
    }
    let rx = obj.get("x").and_then(|v| v.as_u64()).unwrap_or(0) as u16;
    let ry = obj.get("y").and_then(|v| v.as_u64()).unwrap_or(0) as u16;

    let mut elems = Vec::with_capacity(raw_elems.len());
    for raw in raw_elems {
        let Some(from) = f32_tri(raw.get("from")) else {
            continue;
        };
        let Some(to) = f32_tri(raw.get("to")) else {
            continue;
        };
        let rot = raw.get("rotation").and_then(|r| {
            let origin = f32_tri(r.get("origin"))?;
            let axis = match r.get("axis")?.as_str()? {
                "x" => 0.0,
                "y" => 1.0,
                "z" => 2.0,
                _ => return None,
            };
            let angle = r.get("angle")?.as_f64()? as f32;
            let rescale = if r.get("rescale").and_then(|v| v.as_bool()).unwrap_or(false) {
                1.0
            } else {
                0.0
            };
            Some([origin[0], origin[1], origin[2], axis, angle, rescale])
        });
        let Some(faces_obj) = raw.get("faces").and_then(|v| v.as_object()) else {
            continue;
        };
        let mut faces = Vec::with_capacity(faces_obj.len());
        for (fname, fval) in faces_obj {
            let Some(dir) = face_dir(fname) else {
                continue;
            };
            let Some(tex_ref) = fval.get("texture").and_then(|v| v.as_str()) else {
                continue;
            };
            let Some(tex_name) = resolve_tex_ref(&tex_map, tex_ref, 0) else {
                continue;
            };
            let Some(tex) = intern_tex(tex_name, tex_index, tex_names) else {
                continue;
            };
            let uv = fval
                .get("uv")
                .and_then(|v| v.as_array())
                .filter(|a| a.len() == 4)
                .and_then(|a| {
                    Some([
                        a[0].as_f64()? as f32,
                        a[1].as_f64()? as f32,
                        a[2].as_f64()? as f32,
                        a[3].as_f64()? as f32,
                    ])
                })
                .unwrap_or_else(|| default_uv(dir, from, to));
            let frot = fval.get("rotation").and_then(|v| v.as_u64()).unwrap_or(0) as u16;
            let tint = fval
                .get("tintindex")
                .and_then(|v| v.as_i64())
                .map(|n| n >= 0)
                .unwrap_or(false);
            faces.push(ResolvedFace {
                dir,
                uv,
                tex,
                rot: frot,
                tint,
            });
        }
        if !faces.is_empty() {
            elems.push(ResolvedElement {
                from,
                to,
                rot,
                faces,
            });
        }
    }
    if elems.is_empty() {
        return None;
    }
    Some(ModelPart { rx, ry, elems })
}

#[test]
#[ignore = "requires a local Minecraft Java client for the browser test"]
fn schembuild_preview_fixture() {
    let path = std::env::var("BURNSTUDIO_TEST_CATALOG").expect("set BURNSTUDIO_TEST_CATALOG");
    let root = PathBuf::from(std::env::var_os("LOCALAPPDATA").unwrap()).join("dev.burncraft.launcher/minecraft");
    let (version, file) = local_clients(&root).into_iter().next().unwrap();
    let data = read_all_blocks(local_archive(&file).unwrap(), version, &mut []).unwrap();
    std::fs::write(path, serde_json::to_vec(&data).unwrap()).unwrap();
}

fn variant_score(key: &str) -> (i32, &str) {
    let mut score = 0;
    for penalty in [
        "open=true",
        "half=top",
        "half=upper",
        "type=top",
        "type=double",
        "snowy=true",
        "lit=true",
        "powered=true",
        "in_wall=true",
        "hanging=true",
        "waterlogged=true",
        "extended=true",
        "has_bottle",
        "occupied=true",
        "conditional=true",
    ] {
        if key.contains(penalty) {
            score += 10;
        }
    }
    for bonus in [
        "facing=north",
        "axis=y",
        "tilt=none",
        "part=foot",
        "shape=straight",
        "face=floor",
        "age=0",
        "stage=0",
        "layers=1",
        "level=0",
        "bites=0",
        "candles=1",
        "eggs=1",
    ] {
        if key.contains(bonus) {
            score -= 2;
        }
    }
    (score, key)
}

fn multipart_side_dir(when: &Value) -> Option<u8> {
    let obj = when.as_object()?;
    let check = |target: &serde_json::Map<String, Value>| -> Option<u8> {
        if target.len() != 1 {
            return None;
        }
        let (k, v) = target.iter().next()?;
        let val = v.as_str()?;
        if val != "true" && val != "low" {
            return None;
        }
        match k.as_str() {
            "north" => Some(0),
            "south" => Some(1),
            "west" => Some(2),
            "east" => Some(3),
            _ => None,
        }
    };
    if let Some(dir) = check(obj) {
        return Some(dir);
    }
    if obj.len() == 1 {
        if let Some(or_arr) = obj.get("OR").and_then(|v| v.as_array()) {
            for item in or_arr {
                if let Some(m) = item.as_object() {
                    if let Some(dir) = check(m) {
                        return Some(dir);
                    }
                }
            }
        }
    }
    None
}

fn encode_block_png(bytes: Vec<u8>) -> Option<String> {
    if bytes.len() <= 2 * 1024 * 1024 && bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        Some(format!("data:image/png;base64,{}", STANDARD.encode(bytes)))
    } else {
        None
    }
}

fn read_pack_png_entry(
    packs: &mut [crate::scene_packs::OpenPack],
    name: &str,
) -> Option<String> {
    let rel = if name.starts_with("item/") {
        format!("textures/{name}.png")
    } else {
        format!("textures/block/{name}.png")
    };
    for pack in packs.iter_mut() {
        if let Some(bytes) = pack.read_entry(&rel, 2 * 1024 * 1024) {
            if let Some(url) = encode_block_png(bytes) {
                return Some(url);
            }
        }
    }
    None
}

fn read_all_blocks(
    bytes: Vec<u8>,
    version: String,
    packs: &mut [crate::scene_packs::OpenPack],
) -> Result<AllBlocksData, String> {
    let mut zip = zip::ZipArchive::new(Cursor::new(bytes)).map_err(|error| error.to_string())?;
    // Official ru_ru block names from the 26.3 asset index, available offline.
    let ru_names: HashMap<String, String> =
        serde_json::from_str(include_str!("block_names_ru.json"))
            .map_err(|error| error.to_string())?;

    let mut lang_map: HashMap<String, String> = HashMap::new();
    if let Ok(entry) = zip.by_name("assets/minecraft/lang/en_us.json") {
        let mut buf = Vec::new();
        if entry.take(8 * 1024 * 1024).read_to_end(&mut buf).is_ok() {
            if let Ok(parsed) = serde_json::from_slice::<HashMap<String, Value>>(&buf) {
                for (k, v) in parsed {
                    if let Some(id) = k.strip_prefix("block.minecraft.") {
                        if let Some(s) = v.as_str() {
                            lang_map.insert(id.to_string(), s.to_string());
                        }
                    }
                }
            }
        }
    }

    let mut models: HashMap<String, Value> = HashMap::new();
    let mut blockstates_map: HashMap<String, Value> = HashMap::new();

    let paths: Vec<_> = zip
        .file_names()
        .filter(|name| {
            name.ends_with(".json")
                && (name.starts_with("assets/minecraft/models/block/")
                    || name.starts_with("assets/minecraft/models/item/")
                    || name.starts_with("assets/minecraft/blockstates/"))
        })
        .map(str::to_owned)
        .collect();
    for name in paths {
        let Ok(file) = zip.by_name(&name) else {
            continue;
        };
        if let Some(rest) = name
            .strip_prefix("assets/minecraft/models/")
            .and_then(|s| s.strip_suffix(".json"))
        {
            if rest.starts_with("block/") || rest.starts_with("item/") {
                let mut buf = Vec::new();
                if file.take(512 * 1024).read_to_end(&mut buf).is_ok() {
                    if let Ok(val) = serde_json::from_slice::<Value>(&buf) {
                        models.insert(rest.to_string(), val);
                    }
                }
            }
        } else if let Some(id) = name
            .strip_prefix("assets/minecraft/blockstates/")
            .and_then(|s| s.strip_suffix(".json"))
        {
            if matches!(
                id,
                "air"
                    | "cave_air"
                    | "void_air"
                    | "barrier"
                    | "light"
                    | "structure_void"
                    | "moving_piston"
                    | "piston_head"
            ) {
                continue;
            }
            let mut buf = Vec::new();
            if file.take(512 * 1024).read_to_end(&mut buf).is_ok() {
                if let Ok(val) = serde_json::from_slice::<Value>(&buf) {
                    blockstates_map.insert(id.to_string(), val);
                }
            }
        }
    }

    // Apply resource pack models/blockstates overrides (lowest priority first so top pack wins).
    for pack in packs.iter_mut().rev() {
        for (key, val) in pack.collect_json_entries("models/block", 512 * 1024) {
            models.insert(format!("block/{key}"), val);
        }
        for (key, val) in pack.collect_json_entries("models/item", 512 * 1024) {
            models.insert(format!("item/{key}"), val);
        }
        for (id, val) in pack.collect_json_entries("blockstates", 512 * 1024) {
            if !id.contains('/')
                && !matches!(
                    id.as_str(),
                    "air"
                        | "cave_air"
                        | "void_air"
                        | "barrier"
                        | "light"
                        | "structure_void"
                        | "moving_piston"
                        | "piston_head"
                )
            {
                blockstates_map.insert(id, val);
            }
        }
    }

    let mut blockstates: Vec<(String, Value)> = blockstates_map.into_iter().collect();
    blockstates.sort_by(|a, b| a.0.cmp(&b.0));

    let mut tex_index: HashMap<String, u16> = HashMap::new();
    let mut tex_names: Vec<String> = Vec::new();
    let mut blocks: Vec<BlockDef> = Vec::new();

    for (id, bs) in blockstates {
        let mut parts = Vec::new();
        let mut connect = Vec::new();
        let mut companion = None;
        let mut top = None;

        if let Some(variants) = bs.get("variants").and_then(|v| v.as_object()) {
            if let Some((key, apply)) = variants.iter().min_by_key(|(key, _)| {
                let grown = matches!(id.as_str(), "pumpkin_stem" | "melon_stem" | "pitcher_crop")
                    && key
                        .split(',')
                        .any(|p| p == "age=7" || p == "age=4" && id == "pitcher_crop");
                let (score, key) = variant_score(key);
                (score - if grown { 20 } else { 0 }, key)
            }) {
                if let Some(part) = build_model_part(apply, &models, &mut tex_index, &mut tex_names)
                {
                    parts.push(part);
                    let upper_key = key
                        .replace("half=bottom", "half=top")
                        .replace("type=bottom", "type=top");
                    if upper_key != *key {
                        top = variants.get(&upper_key).and_then(|v| {
                            build_model_part(v, &models, &mut tex_index, &mut tex_names)
                        });
                    }
                    let pair = if key.split(',').any(|p| p == "part=foot") {
                        Some((key.replace("part=foot", "part=head"), [0, 0, -1]))
                    } else if key.split(',').any(|p| p == "half=lower") {
                        Some((key.replace("half=lower", "half=upper"), [0, 1, 0]))
                    } else {
                        None
                    };
                    if let Some((other, offset)) = pair {
                        companion = variants
                            .get(&other)
                            .and_then(|v| {
                                build_model_part(v, &models, &mut tex_index, &mut tex_names)
                            })
                            .map(|part| Companion { offset, part });
                    }
                }
            }
        } else if let Some(mp) = bs.get("multipart").and_then(|v| v.as_array()) {
            for rule in mp {
                let Some(apply) = rule.get("apply") else {
                    continue;
                };
                match rule.get("when") {
                    None => {
                        if let Some(part) =
                            build_model_part(apply, &models, &mut tex_index, &mut tex_names)
                        {
                            parts.push(part);
                        }
                    }
                    Some(when) => {
                        let is_up = when.as_object().map_or(false, |m| {
                            m.len() == 1 && m.get("up").and_then(|v| v.as_str()) == Some("true")
                        });
                        let plant_part = matches!(
                            id.as_str(),
                            "bamboo" | "pink_petals" | "wildflowers" | "leaf_litter"
                        ) && when.as_object().is_some_and(|properties| {
                            properties.iter().all(|(k, v)| {
                                let expected = match k.as_str() {
                                    "age" => "0",
                                    "leaves" => "small",
                                    "facing" => "north",
                                    "flower_amount" | "segment_amount" => "1",
                                    _ => return false,
                                };
                                v.as_str()
                                    .is_some_and(|s| s.split('|').any(|value| value == expected))
                            })
                        });
                        if is_up || plant_part {
                            if let Some(part) =
                                build_model_part(apply, &models, &mut tex_index, &mut tex_names)
                            {
                                parts.push(part);
                            }
                        } else if let Some(dir) = multipart_side_dir(when) {
                            if !connect.iter().any(|c: &ConnectPart| c.dir == dir) {
                                if let Some(part) =
                                    build_model_part(apply, &models, &mut tex_index, &mut tex_names)
                                {
                                    connect.push(ConnectPart { dir, part });
                                }
                            }
                        }
                    }
                }
            }
        }

        if parts.is_empty() {
            let inv_model =
                serde_json::json!({ "model": format!("minecraft:block/{id}_inventory") });
            if let Some(part) =
                build_model_part(&inv_model, &models, &mut tex_index, &mut tex_names)
            {
                parts.push(part);
            }
        }
        if parts.is_empty() {
            continue;
        }

        // Wall-mounted signs share the inventory item with the standing/hanging version.
        let item_id = id
            .replace("_wall_hanging_sign", "_hanging_sign")
            .replace("_wall_sign", "_sign");
        let item_model = format!("item/{item_id}");
        let icon = resolve_model(&item_model, &models, 0)
            .and_then(|(textures, _)| {
                let layer = textures.get("layer0")?.trim_start_matches("minecraft:");
                Some(layer.strip_prefix("block/").unwrap_or(layer).to_owned())
            })
            .and_then(|name| intern_tex(name, &mut tex_index, &mut tex_names));
        let icon_tint = icon.is_some_and(|index| {
            parts
                .iter()
                .flat_map(|p| &p.elems)
                .flat_map(|e| &e.faces)
                .any(|f| f.tex == index && f.tint)
        });
        let name = lang_map
            .get(&id)
            .cloned()
            .unwrap_or_else(|| id.replace('_', " "));

        blocks.push(BlockDef {
            ru: ru_names.get(&id).cloned(),
            id,
            name,
            parts,
            connect,
            companion,
            top,
            icon,
            icon_tint,
        });
    }

    let mut textures = BTreeMap::new();
    for tex_name in &tex_names {
        if let Some(data) = read_pack_png_entry(packs, tex_name)
            .or_else(|| read_png_entry(&mut zip, tex_name))
        {
            textures.insert(tex_name.clone(), data);
        }
    }

    if blocks.is_empty() || textures.is_empty() {
        return Err("Minecraft block assets were not found".into());
    }

    Ok(AllBlocksData {
        version,
        texture_names: tex_names,
        textures,
        blocks,
    })
}

#[tauri::command]
pub async fn load_block_textures(
    app: AppHandle,
    names: Vec<String>,
) -> Result<BlockTextures, String> {
    if names.is_empty()
        || names.len() > 128
        || names.iter().any(|name| {
            name.is_empty()
                || name.len() > 64
                || !name
                    .bytes()
                    .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'_')
        })
    {
        return Err("Invalid Minecraft block texture names".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let cache = minecraft_cache(&app)?;
        for (id, path) in local_clients(&cache) {
            if let Some(result) =
                local_archive(&path).and_then(|bytes| read_textures(bytes, id, &names).ok())
            {
                return Ok(result);
            }
        }
        let (id, client) = latest()?;
        read_textures(download_client(&cache, &id, &client)?, id, &names)
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn load_all_blocks(
    app: AppHandle,
    source: Option<String>,
) -> Result<tauri::ipc::Response, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let cache = minecraft_cache(&app)?;
        let mut packs = match source.as_deref() {
            Some("vanilla") => Vec::new(),
            Some(s) if s.starts_with("pack:") => crate::scene_packs::open_pack_by_id(&app, &s[5..]),
            _ => crate::scene_packs::open_enabled_packs(&app),
        };
        for (id, path) in local_clients(&cache) {
            if let Some(data) = local_archive(&path)
                .and_then(|jar| read_all_blocks(jar, id, &mut packs).ok())
            {
                let payload = serde_json::to_vec(&data).map_err(|error| error.to_string())?;
                return Ok(tauri::ipc::Response::new(payload));
            }
        }
        Err("Minecraft Java block resources are unavailable on this computer".into())
    })
    .await
    .map_err(|error| error.to_string())?
}
