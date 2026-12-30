use super::*;
use std::io::{Cursor, Read};
use std::os::windows::{
    fs::{MetadataExt, OpenOptionsExt},
    io::AsRawHandle,
};
use windows_sys::Win32::Storage::FileSystem::{
    GetFinalPathNameByHandleW, FILE_ATTRIBUTE_REPARSE_POINT,
};

pub fn server_dir() -> PathBuf {
    if let Some(p) = std::env::var_os("BURNSTUDIO_MCP_DIR") {
        return p.into();
    }
    for parent in std::env::current_exe()
        .ok()
        .iter()
        .flat_map(|p| p.ancestors())
        .skip(2)
    {
        let path = parent.join("BurnStudio-MCP");
        if path.join("src/server.js").is_file() {
            return path;
        }
    }
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap()
        .parent()
        .unwrap()
        .join("BurnStudio-MCP")
}
fn profile(dir: &Path, key: &str, file: &str) -> (PathBuf, Value) {
    let p = std::env::var_os(key)
        .map(PathBuf::from)
        .unwrap_or_else(|| dir.join(file));
    let data = fs::read_to_string(&p)
        .ok()
        .and_then(|s| serde_json::from_str(s.trim_start_matches('\u{feff}')).ok())
        .unwrap_or_default();
    (p.parent().unwrap_or(dir).into(), data)
}
fn roots(module: &str) -> Vec<PathBuf> {
    let (dir, config) = profile(&server_dir(), "TEXGEN_CONFIG", "burnstudio.config.json");
    let base = dir.join(config["outputDir"].as_str().unwrap_or("output"));
    let (key, file, default) = match module {
        "texgen" => {
            return ["textures", "skins", "gui"]
                .map(|k| base.join(config[format!("{k}Dir")].as_str().unwrap_or(k)))
                .into()
        }
        "schembuild" => ("SCHEMBUILD_CONFIG", "schembuild.config.json", "builds"),
        "bbenchgen" => ("BBENCH_CONFIG", "bbenchgen.config.json", "models"),
        "scenecreator" => ("SCENECREATOR_CONFIG", "scenecreator.config.json", "scenes"),
        _ => return vec![],
    };
    let (folder, c) = profile(&dir, key, file);
    vec![c["outputDir"]
        .as_str()
        .map(|s| folder.join(s))
        .unwrap_or_else(|| base.join(default))]
}

fn local(path: &Path) -> bool {
    use std::path::{Component, Prefix};
    path.is_absolute()
        && matches!(path.components().next(),Some(Component::Prefix(p)) if matches!(p.kind(),Prefix::Disk(_)))
        && !path.to_string_lossy()[2..].contains(':')
        && !path.components().any(|c| matches!(c, Component::ParentDir))
        && path.ancestors().all(|p| {
            fs::symlink_metadata(p)
                .is_ok_and(|m| m.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT == 0)
        })
}
fn open(path: &Path, allowed: &[PathBuf], limit: u64) -> Result<Vec<u8>, String> {
    let deny = "path_denied";
    if !local(path) || !allowed.iter().any(|p| path.starts_with(p) && local(p)) {
        return Err(deny.into());
    }
    let file = fs::OpenOptions::new()
        .read(true)
        .share_mode(1)
        .open(path)
        .map_err(|_| "missing_file")?;
    let info = file.metadata().map_err(|_| deny)?;
    if !info.is_file() || info.len() == 0 || info.len() > limit {
        return Err("invalid_size".into());
    }
    let mut name = vec![0u16; 32768];
    let len = unsafe {
        GetFinalPathNameByHandleW(
            file.as_raw_handle(),
            name.as_mut_ptr(),
            name.len() as u32,
            0,
        )
    } as usize;
    if len == 0 || len >= name.len() {
        return Err(deny.into());
    }
    let full = String::from_utf16(&name[..len]).map_err(|_| deny)?;
    let actual = Path::new(full.strip_prefix(r"\\?\").ok_or(deny)?);
    if !allowed.iter().any(|root| actual.starts_with(root)) || actual != path {
        return Err(deny.into());
    }
    let mut bytes = Vec::new();
    file.take(limit + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "read_failed")?;
    if bytes.len() as u64 != info.len() {
        return Err("file_changed".into());
    }
    Ok(bytes)
}
pub fn read(module: &str, file: &Artifact) -> Result<Vec<u8>, String> {
    let (suffix, mb) = match (module, file.role.as_str()) {
        ("texgen", "texture") => (".png", 4),
        ("texgen", "recipe") => ("recipe.json", 4),
        ("bbenchgen", "texture") | (_, "preview") => (".png", 16),
        ("bbenchgen", "model") => (".bbmodel", 24),
        ("scenecreator", "video") => (".mp4", 128),
        ("schembuild", s) if s.starts_with("export") => (".schem", 8),
        ("schembuild", "project") => (".build.json", 16),
        ("bbenchgen", "project") => (".bb.json", 12),
        ("scenecreator", "project") => (".scene.json", 48),
        _ => return Err("invalid_role".into()),
    };
    let path = Path::new(&file.path);
    let name = path
        .file_name()
        .and_then(|s| s.to_str())
        .ok_or("invalid_file")?;
    let invalid = "invalid_artifact";
    if suffix == ".schem" {
        if ![".nbt", ".schem", ".schematic", ".litematic"]
            .iter()
            .any(|s| name.ends_with(s))
        {
            return Err(invalid.into());
        }
    } else if !name.ends_with(suffix) {
        return Err(invalid.into());
    }
    let bytes = open(path, &roots(module), mb * 1024 * 1024)?;
    let valid = match suffix {
        ".png" => {
            let mut reader = png::Decoder::new(Cursor::new(&bytes))
                .read_info()
                .map_err(|_| invalid)?;
            let info = reader.info();
            let max = if module == "texgen" { 512 } else { 4096 };
            if info.width > max || info.height > max || info.animation_control.is_some() {
                return Err(invalid.into());
            }
            let size = reader
                .output_buffer_size()
                .filter(|n| *n <= 64 * 1024 * 1024)
                .ok_or(invalid)?;
            reader.next_frame(&mut vec![0; size]).is_ok()
        }
        ".mp4" => bytes.get(4..8) == Some(b"ftyp"),
        ".schem" => bytes.starts_with(&[31, 139]),
        _ => {
            let data: Value = serde_json::from_slice(&bytes).map_err(|_| invalid)?;
            match suffix {
                ".bbmodel" => data["elements"].is_array(),
                "recipe.json" => data["variants"].is_array(),
                ".bb.json" => {
                    data["type"] == "burnstudio-bb-v1"
                        && data["spec"]["boxes"]
                            .as_array()
                            .is_some_and(|a| a.len() <= 1024)
                        && data["rgba"].is_string()
                }
                ".build.json" => {
                    (data["type"] == "burnstudio-schembuild-v1"
                        && data["blocks"].as_array().is_some_and(|a| a.len() <= 24000))
                        || (data["type"] == "burnstudio-city-v1"
                            && data["city"]["size"].as_u64().is_some_and(|n| (96..=1024).contains(&n))
                            && data["city"]["lots"].as_array().is_some_and(|a| a.len() <= 1200))
                        || crate::valid_city_v2(&data)
                }
                _ => {
                    data["type"] == "burnstudio-scene-v1"
                        && data["batches"].is_array()
                        && data["blocks"].as_array().is_some_and(|a| a.len() <= 2048)
                }
            }
        }
    };
    if !valid {
        return Err(invalid.into());
    }
    Ok(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn checks_the_actual_handle_and_budget() {
        let dir = std::env::temp_dir().join(Uuid::new_v4().to_string());
        fs::create_dir(&dir).unwrap();
        let file = dir.join("item.png");
        fs::write(&file, b"large").unwrap();
        let roots = vec![dir.clone()];
        assert_eq!(open(&file, &roots, 5).unwrap(), b"large");
        assert_eq!(open(&file, &roots, 4).unwrap_err(), "invalid_size");
        assert!(open(&file, &[dir.join("other")], 10).is_err());
        assert!(!local(Path::new(r"\\localhost\share\item.png")));
        assert!(!local(Path::new(r"\\?\C:\item.png")));
        assert!(!local(&dir.join("../item.png")));
        fs::remove_dir_all(dir).unwrap();
    }
}
