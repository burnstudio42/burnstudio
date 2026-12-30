use base64::{engine::general_purpose::STANDARD, Engine};
use std::collections::BTreeMap;
use std::fs;
use std::io::{Cursor, Read};
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

const MAX_MOB_PNG: usize = 2 * 1024 * 1024;

fn find_mobs_dir(app: &AppHandle) -> Option<PathBuf> {
    let mut candidates = Vec::new();
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("Mobs").join("Textures"));
        }
    }
    if let Ok(res) = app.path().resource_dir() {
        candidates.push(res.join("Mobs").join("Textures"));
    }
    if let Ok(cwd) = std::env::current_dir() {
        candidates.push(cwd.join("Mobs").join("Textures"));
        if let Some(parent) = cwd.parent() {
            candidates.push(parent.join("Mobs").join("Textures"));
        }
    }
    candidates.into_iter().find(|path| path.is_dir())
}

fn valid_mob_rel_path(path: &str) -> bool {
    !path.is_empty()
        && path.len() <= 128
        && path.ends_with(".png")
        && !path.starts_with('/')
        && !path.contains("..")
        && path
            .bytes()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, b'_' | b'/' | b'.'))
}

fn encode_png(bytes: Vec<u8>) -> Option<String> {
    if bytes.len() <= MAX_MOB_PNG && bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        Some(format!("data:image/png;base64,{}", STANDARD.encode(bytes)))
    } else {
        None
    }
}

#[tauri::command]
pub async fn load_mob_textures(
    app: AppHandle,
    paths: Vec<String>,
    source: Option<String>,
) -> Result<BTreeMap<String, String>, String> {
    if paths.len() > 256 || paths.iter().any(|p| !valid_mob_rel_path(p)) {
        return Err("Invalid Minecraft mob texture path".into());
    }
    if paths.is_empty() {
        return Ok(BTreeMap::new());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let mut out = BTreeMap::new();
        let mut packs = match source.as_deref() {
            Some("vanilla") => Vec::new(),
            Some(s) if s.starts_with("pack:") => crate::scene_packs::open_pack_by_id(&app, &s[5..]),
            _ => crate::scene_packs::open_enabled_packs(&app),
        };
        let mut after_packs = Vec::with_capacity(paths.len());

        if packs.is_empty() {
            after_packs = paths;
        } else {
            for rel in paths {
                let entry_rel = format!("textures/entity/{rel}");
                let mut found = None;
                for pack in packs.iter_mut() {
                    if let Some(url) = pack.read_entry(&entry_rel, MAX_MOB_PNG).and_then(encode_png) {
                        found = Some(url);
                        break;
                    }
                }
                if let Some(url) = found {
                    out.insert(rel, url);
                } else {
                    after_packs.push(rel);
                }
            }
        }

        let mut missing = Vec::new();
        if let Some(dir) = find_mobs_dir(&app) {
            for rel in after_packs {
                let file_path = dir.join(&rel);
                if let Ok(meta) = fs::metadata(&file_path) {
                    if meta.is_file() && meta.len() as usize <= MAX_MOB_PNG {
                        if let Some(url) = fs::read(&file_path).ok().and_then(encode_png) {
                            out.insert(rel, url);
                            continue;
                        }
                    }
                }
                missing.push(rel);
            }
        } else {
            missing = after_packs;
        }

        if !missing.is_empty() {
            if let Ok(cache) = crate::scene_blocks::minecraft_cache(&app) {
                for (_, jar_path) in crate::scene_blocks::local_clients(&cache) {
                    if let Some(bytes) = crate::scene_blocks::local_archive(&jar_path) {
                        if let Ok(mut zip) = zip::ZipArchive::new(Cursor::new(bytes)) {
                            let mut remaining = Vec::new();
                            for rel in missing {
                                let entry_name = format!("assets/minecraft/textures/entity/{rel}");
                                let loaded = zip.by_name(&entry_name).ok().and_then(|entry| {
                                    if entry.size() as usize > MAX_MOB_PNG {
                                        return None;
                                    }
                                    let mut buf = Vec::new();
                                    entry.take((MAX_MOB_PNG + 1) as u64).read_to_end(&mut buf).ok()?;
                                    encode_png(buf)
                                });
                                if let Some(url) = loaded {
                                    out.insert(rel, url);
                                } else {
                                    remaining.push(rel);
                                }
                            }
                            missing = remaining;
                            if missing.is_empty() {
                                break;
                            }
                        }
                    }
                }
            }
        }

        Ok(out)
    })
    .await
    .map_err(|error| error.to_string())?
}
