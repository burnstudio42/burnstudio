use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs::{self, File, OpenOptions};
use std::io::{BufWriter, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{Arc, Mutex};
use tauri::{State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Default)]
pub struct VideoSessions {
    inner: Mutex<HashMap<String, Arc<Mutex<VideoSession>>>>,
}

enum VideoBackend {
    Ffmpeg {
        child: Child,
        stdin: Option<ChildStdin>,
    },
    BuiltinGif {
        writer: BufWriter<File>,
        transparent: bool,
        fps: u32,
        frames: u64,
    },
}

struct VideoSession {
    width: u32,
    height: u32,
    temp_path: PathBuf,
    target_path: PathBuf,
    backend: VideoBackend,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoBeginParams {
    pub width: u32,
    pub height: u32,
    pub fps: u32,
    pub format: String,
    pub quality: u32,
    pub transparent: bool,
    pub file_name: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoBeginResult {
    pub session_id: String,
    pub encoder: String,
}

fn clean_file_stem(raw: &str) -> String {
    let cleaned: String = raw
        .trim()
        .chars()
        .filter(|c| {
            !matches!(c, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|') && !c.is_control()
        })
        .collect();
    if cleaned.is_empty() {
        "burnstudio-animation".to_string()
    } else {
        cleaned
    }
}

fn quality_to_crf(quality: u32) -> u32 {
    let q = quality.clamp(1, 100);
    30 - (q * 16) / 100
}

pub fn find_ffmpeg() -> Option<PathBuf> {
    #[cfg(target_os = "macos")]
    for path in ["/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg"] {
        if Path::new(path).is_file() {
            return Some(PathBuf::from(path));
        }
    }
    let candidates_in_path = ["ffmpeg.exe", "ffmpeg"];
    if let Ok(path_var) = std::env::var("PATH") {
        for dir in std::env::split_paths(&path_var) {
            for name in candidates_in_path {
                let candidate = dir.join(name);
                if candidate.is_file() {
                    return Some(candidate);
                }
            }
        }
    }
    #[cfg(windows)]
    {
        let mut extras: Vec<PathBuf> = Vec::new();
        if let Ok(local) = std::env::var("LOCALAPPDATA") {
            extras.push(
                Path::new(&local)
                    .join("Microsoft")
                    .join("WinGet")
                    .join("Links")
                    .join("ffmpeg.exe"),
            );
        }
        if let Ok(prog_data) = std::env::var("ProgramData") {
            extras.push(
                Path::new(&prog_data)
                    .join("chocolatey")
                    .join("bin")
                    .join("ffmpeg.exe"),
            );
        }
        if let Ok(home) = std::env::var("USERPROFILE") {
            extras.push(
                Path::new(&home)
                    .join("scoop")
                    .join("shims")
                    .join("ffmpeg.exe"),
            );
        }
        for path in extras {
            if path.is_file() {
                return Some(path);
            }
        }
    }
    None
}

pub fn build_ffmpeg_args(
    out_path: &Path,
    width: u32,
    height: u32,
    fps: u32,
    format: &str,
    quality: u32,
    transparent: bool,
) -> Result<Vec<String>, String> {
    let size = format!("{width}x{height}");
    let fps_str = fps.to_string();
    let crf = quality_to_crf(quality).to_string();
    let out = out_path.to_string_lossy().to_string();

    let mut args = vec![
        "-y".to_string(),
        "-hide_banner".to_string(),
        "-loglevel".to_string(),
        "error".to_string(),
        "-f".to_string(),
        "rawvideo".to_string(),
        "-pixel_format".to_string(),
        "rgba".to_string(),
        "-video_size".to_string(),
        size,
        "-framerate".to_string(),
        fps_str,
        "-i".to_string(),
        "pipe:0".to_string(),
    ];

    match format {
        "mp4" => {
            args.extend([
                "-vf".to_string(),
                "pad=ceil(iw/2)*2:ceil(ih/2)*2:color=050505".to_string(),
                "-c:v".to_string(),
                "libx264".to_string(),
                "-preset".to_string(),
                "medium".to_string(),
                "-crf".to_string(),
                crf,
                "-pix_fmt".to_string(),
                "yuv420p".to_string(),
                "-movflags".to_string(),
                "+faststart".to_string(),
                out,
            ]);
        }
        "mov" => {
            if transparent {
                args.extend([
                    "-c:v".to_string(),
                    "qtrle".to_string(),
                    "-pix_fmt".to_string(),
                    "argb".to_string(),
                    out,
                ]);
            } else {
                args.extend([
                    "-vf".to_string(),
                    "pad=ceil(iw/2)*2:ceil(ih/2)*2:color=050505".to_string(),
                    "-c:v".to_string(),
                    "libx264".to_string(),
                    "-preset".to_string(),
                    "medium".to_string(),
                    "-crf".to_string(),
                    crf,
                    "-pix_fmt".to_string(),
                    "yuv420p".to_string(),
                    "-movflags".to_string(),
                    "+faststart".to_string(),
                    out,
                ]);
            }
        }
        "gif" => {
            let filter = if transparent {
                "split[s0][s1];[s0]palettegen=reserve_transparent=1:stats_mode=single[p];[s1][p]paletteuse=new=1:alpha_threshold=128:dither=bayer:bayer_scale=3"
            } else {
                "split[s0][s1];[s0]palettegen=reserve_transparent=0:stats_mode=single[p];[s1][p]paletteuse=new=1:dither=bayer:bayer_scale=3"
            };
            args.extend([
                "-vf".to_string(),
                filter.to_string(),
                "-loop".to_string(),
                "0".to_string(),
                out,
            ]);
        }
        _ => return Err("Unsupported video format".to_string()),
    }

    Ok(args)
}

// Standalone pure-Rust fallback GIF89a LZW encoder when FFmpeg is absent.
// Palette layout: indices 0..251 = 6x7x6 RGB cube (252 colors), index 255 = transparent.
fn write_gif_header(w: &mut impl Write, width: u16, height: u16) -> std::io::Result<()> {
    w.write_all(b"GIF89a")?;
    w.write_all(&width.to_le_bytes())?;
    w.write_all(&height.to_le_bytes())?;
    w.write_all(&[0xF7, 255, 0])?; // Global color table: 256 colors (bit 7 + size=7)
    for idx in 0..256u16 {
        if idx < 252 {
            let r = (idx / 42) * 51;
            let g = ((idx / 6) % 7) * 42;
            let b = (idx % 6) * 51;
            w.write_all(&[r as u8, g as u8, b as u8])?;
        } else {
            w.write_all(&[0, 0, 0])?;
        }
    }
    // Netscape 2.0 infinite loop block
    w.write_all(&[
        0x21, 0xFF, 11, b'N', b'E', b'T', b'S', b'C', b'A', b'P', b'E', b'2', b'.', b'0', 3, 1, 0,
        0, 0,
    ])
}

fn quantize_rgba_to_gif_indices(rgba: &[u8], transparent: bool) -> Vec<u8> {
    let mut out = Vec::with_capacity(rgba.len() / 4);
    for px in rgba.chunks_exact(4) {
        if transparent && px[3] < 128 {
            out.push(255);
        } else {
            let r = ((px[0] as u16 * 5 + 127) / 255) as u8;
            let g = ((px[1] as u16 * 6 + 127) / 255) as u8;
            let b = ((px[2] as u16 * 5 + 127) / 255) as u8;
            out.push(r * 42 + g * 6 + b);
        }
    }
    out
}

fn write_gif_lzw_frame(
    w: &mut impl Write,
    indices: &[u8],
    width: u16,
    height: u16,
    delay_cs: u16,
    transparent: bool,
) -> std::io::Result<()> {
    let flags = if transparent { 0x09 } else { 0x04 }; // disposal=2 (restore background) if transparent
    w.write_all(&[0x21, 0xF9, 4, flags])?;
    w.write_all(&delay_cs.to_le_bytes())?;
    w.write_all(&[255, 0])?;

    w.write_all(&[0x2C])?;
    w.write_all(&0u16.to_le_bytes())?;
    w.write_all(&0u16.to_le_bytes())?;
    w.write_all(&width.to_le_bytes())?;
    w.write_all(&height.to_le_bytes())?;
    w.write_all(&[0x00, 8])?; // min code size = 8

    // Stream uncompressed/clean LZW with periodic clear codes to guarantee valid universal decoding
    let clear_code: u16 = 256;
    let eoi_code: u16 = 257;
    let mut subblock = Vec::with_capacity(255);
    let mut bit_buf: u32 = 0;
    let mut bit_count: u8 = 0;

    let flush_byte = |byte: u8, buf: &mut Vec<u8>, writer: &mut dyn Write| -> std::io::Result<()> {
        buf.push(byte);
        if buf.len() == 255 {
            writer.write_all(&[255])?;
            writer.write_all(buf)?;
            buf.clear();
        }
        Ok(())
    };

    let mut emit = |code: u16, bits: u8, writer: &mut dyn Write| -> std::io::Result<()> {
        bit_buf |= (code as u32) << bit_count;
        bit_count += bits;
        while bit_count >= 8 {
            flush_byte((bit_buf & 0xFF) as u8, &mut subblock, writer)?;
            bit_buf >>= 8;
            bit_count -= 8;
        }
        Ok(())
    };

    emit(clear_code, 9, w)?;
    let mut table: HashMap<(u16, u8), u16> = HashMap::with_capacity(4096);
    let mut next_code: u16 = 258;
    let mut code_size: u8 = 9;
    let mut prefix: u16 = indices[0] as u16;

    for &pixel in &indices[1..] {
        if let Some(&existing) = table.get(&(prefix, pixel)) {
            prefix = existing;
        } else {
            emit(prefix, code_size, w)?;
            if next_code < 4096 {
                table.insert((prefix, pixel), next_code);
                if next_code == (1 << code_size) && code_size < 12 {
                    code_size += 1;
                }
                next_code += 1;
            } else {
                emit(clear_code, code_size, w)?;
                table.clear();
                next_code = 258;
                code_size = 9;
            }
            prefix = pixel as u16;
        }
    }
    emit(prefix, code_size, w)?;
    emit(eoi_code, code_size, w)?;
    if bit_count > 0 {
        flush_byte((bit_buf & 0xFF) as u8, &mut subblock, w)?;
    }
    if !subblock.is_empty() {
        w.write_all(&[subblock.len() as u8])?;
        w.write_all(&subblock)?;
    }
    w.write_all(&[0])
}

#[tauri::command]
pub async fn begin_scene_video(
    window: WebviewWindow,
    sessions: State<'_, VideoSessions>,
    params: VideoBeginParams,
) -> Result<Option<VideoBeginResult>, String> {
    if !(1..=4096).contains(&params.width)
        || !(1..=4096).contains(&params.height)
        || (params.width as u64) * (params.height as u64) > 4096 * 2160
    {
        return Err("Invalid video resolution".to_string());
    }
    if !(1..=120).contains(&params.fps) {
        return Err("Invalid FPS".to_string());
    }
    let fmt = params.format.to_ascii_lowercase();
    let (ext, filter_label) = match fmt.as_str() {
        "mp4" => ("mp4", "MP4 Video"),
        "mov" => ("mov", "QuickTime Video"),
        "gif" => ("gif", "GIF Animation"),
        _ => return Err("Unsupported video format".to_string()),
    };

    let ffmpeg_path = find_ffmpeg();
    if ffmpeg_path.is_none() && fmt != "gif" {
        return Err("FFmpeg was not found for MP4/MOV export.".to_string());
    }

    let clean_stem = clean_file_stem(&params.file_name);
    let selection = tauri::async_runtime::spawn_blocking(move || {
        window
            .dialog()
            .file()
            .set_parent(&window)
            .set_file_name(format!("{clean_stem}.{ext}"))
            .add_filter(filter_label, &[ext])
            .blocking_save_file()
    })
    .await
    .map_err(|e| e.to_string())?;

    let Some(chosen) = selection else {
        return Ok(None);
    };
    let target_path = chosen.into_path().map_err(|e| e.to_string())?;

    let session_id = format!(
        "vid-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0),
    );
    let temp_path = target_path.with_file_name(format!(".burnstudio-{session_id}.{ext}"));
    let file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&temp_path)
        .map_err(|e| format!("Failed to open temporary video: {e}"))?;

    let (backend, encoder_name) = if let Some(ffmpeg) = ffmpeg_path {
        drop(file);
        let args = build_ffmpeg_args(
            &temp_path,
            params.width,
            params.height,
            params.fps,
            &fmt,
            params.quality,
            params.transparent,
        )?;
        let mut cmd = Command::new(ffmpeg);
        cmd.args(args)
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(Stdio::piped());
        #[cfg(windows)]
        cmd.creation_flags(CREATE_NO_WINDOW);
        let mut child = cmd.spawn().map_err(|e| {
            let _ = fs::remove_file(&temp_path);
            format!("Failed to start FFmpeg: {e}")
        })?;
        let stdin = child.stdin.take();
        (VideoBackend::Ffmpeg { child, stdin }, "ffmpeg".to_string())
    } else {
        (
            VideoBackend::BuiltinGif {
                writer: BufWriter::new(file),
                transparent: params.transparent,
                fps: params.fps,
                frames: 0,
            },
            "builtin-gif".to_string(),
        )
    };

    let session = Arc::new(Mutex::new(VideoSession {
        width: params.width,
        height: params.height,
        temp_path,
        target_path,
        backend,
    }));
    sessions
        .inner
        .lock()
        .map_err(|_| "Video session lock error".to_string())?
        .insert(session_id.clone(), session);

    Ok(Some(VideoBeginResult {
        session_id,
        encoder: encoder_name,
    }))
}

#[tauri::command]
pub async fn push_scene_video_frame(
    request: tauri::ipc::Request<'_>,
    sessions: State<'_, VideoSessions>,
) -> Result<(), String> {
    let session_id = request
        .headers()
        .get("x-session-id")
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| "Missing x-session-id header".to_string())?
        .to_string();

    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("Invalid frame payload".to_string());
    };
    let rgba = bytes.clone();

    let session_arc = sessions
        .inner
        .lock()
        .map_err(|_| "Video session lock error".to_string())?
        .get(&session_id)
        .cloned()
        .ok_or_else(|| "Video session not found".to_string())?;

    tauri::async_runtime::spawn_blocking(move || {
        let mut guard = session_arc
            .lock()
            .map_err(|_| "Video frame lock error".to_string())?;
        let expected = (guard.width as usize) * (guard.height as usize) * 4;
        if rgba.len() != expected {
            return Err("Unexpected frame byte size".to_string());
        }
        let w = guard.width as u16;
        let h = guard.height as u16;
        match &mut guard.backend {
            VideoBackend::Ffmpeg { stdin, .. } => {
                let pipe = stdin
                    .as_mut()
                    .ok_or_else(|| "Encoder pipe closed".to_string())?;
                pipe.write_all(&rgba)
                    .map_err(|e| format!("Failed writing video frame: {e}"))?;
            }
            VideoBackend::BuiltinGif {
                writer,
                transparent,
                fps,
                frames,
            } => {
                if *frames == 0 {
                    write_gif_header(writer, w, h).map_err(|e| e.to_string())?;
                }
                let indices = quantize_rgba_to_gif_indices(&rgba, *transparent);
                let rate = u64::from((*fps).min(100));
                let at = |frame| (frame * 100 + rate / 2) / rate;
                let delay = (at(*frames + 1) - at(*frames)) as u16;
                write_gif_lzw_frame(writer, &indices, w, h, delay, *transparent)
                    .map_err(|e| e.to_string())?;
                *frames += 1;
            }
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn finish_scene_video(
    session_id: String,
    sessions: State<'_, VideoSessions>,
) -> Result<bool, String> {
    let session_arc = sessions
        .inner
        .lock()
        .map_err(|_| "Video session lock error".to_string())?
        .remove(&session_id)
        .ok_or_else(|| "Video session not found".to_string())?;

    tauri::async_runtime::spawn_blocking(move || {
        let mut guard = session_arc
            .lock()
            .map_err(|_| "Video finish lock error".to_string())?;
        let temp_path = guard.temp_path.clone();
        let target_path = guard.target_path.clone();

        let res = (|| match &mut guard.backend {
            VideoBackend::Ffmpeg { child, stdin } => {
                drop(stdin.take());
                let mut msg = String::new();
                if let Some(mut err_stream) = child.stderr.take() {
                    let _ = err_stream.read_to_string(&mut msg);
                }
                let status_out = child
                    .wait()
                    .map_err(|e| format!("FFmpeg wait failed: {e}"))?;
                if !status_out.success() {
                    Err(if msg.trim().is_empty() {
                        format!("FFmpeg exited with code {:?}", status_out.code())
                    } else {
                        msg.trim().to_string()
                    })
                } else {
                    Ok(())
                }
            }
            VideoBackend::BuiltinGif { writer, frames, .. } => {
                if *frames == 0 {
                    return Err("No video frames were supplied".into());
                }
                writer.write_all(&[0x3B]).map_err(|e| e.to_string())?;
                writer.flush().map_err(|e| e.to_string())
            }
        })();
        drop(guard);
        drop(session_arc);

        if let Err(e) = res {
            let _ = fs::remove_file(&temp_path);
            return Err(e);
        }

        fs::rename(&temp_path, &target_path).map_err(|e| {
            let _ = fs::remove_file(&temp_path);
            format!("Failed saving video: {e}")
        })?;
        Ok(true)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn cancel_scene_video(
    session_id: String,
    sessions: State<'_, VideoSessions>,
) -> Result<(), String> {
    let Some(session_arc) = sessions
        .inner
        .lock()
        .map_err(|_| "Video session lock error".to_string())?
        .remove(&session_id)
    else {
        return Ok(());
    };
    tauri::async_runtime::spawn_blocking(move || {
        let temp = {
            let Ok(mut guard) = session_arc.lock() else {
                return;
            };
            let temp = guard.temp_path.clone();
            if let VideoBackend::Ffmpeg { child, stdin } = &mut guard.backend {
                drop(stdin.take());
                let _ = child.kill();
                let _ = child.wait();
            }
            temp
        };
        drop(session_arc);
        let _ = fs::remove_file(temp);
    })
    .await
    .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_safe_ffmpeg_commands_for_mp4_mov_and_gif() {
        let mp4 = build_ffmpeg_args(Path::new("out.mp4"), 1281, 721, 30, "mp4", 90, false).unwrap();
        assert!(mp4
            .iter()
            .any(|a| a.contains("pad=ceil(iw/2)*2:ceil(ih/2)*2")));
        assert!(mp4.contains(&"libx264".to_string()));
        assert!(mp4.contains(&"yuv420p".to_string()));

        let mov_alpha =
            build_ffmpeg_args(Path::new("out.mov"), 1600, 900, 60, "mov", 90, true).unwrap();
        assert!(mov_alpha.contains(&"qtrle".to_string()));
        assert!(mov_alpha.contains(&"argb".to_string()));

        let gif_alpha =
            build_ffmpeg_args(Path::new("out.gif"), 640, 360, 24, "gif", 80, true).unwrap();
        assert!(gif_alpha
            .iter()
            .any(|a| a.contains("reserve_transparent=1")));
    }

    #[test]
    fn standalone_gif_encoder_emits_valid_gif89a_frames() {
        let mut buf = Vec::new();
        write_gif_header(&mut buf, 2, 2).unwrap();
        let frame = [255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 0, 0, 0, 0];
        let indices = quantize_rgba_to_gif_indices(&frame, true);
        assert_eq!(indices[3], 255);
        write_gif_lzw_frame(&mut buf, &indices, 2, 2, 3, true).unwrap();
        buf.push(0x3B);
        assert_eq!(&buf[0..6], b"GIF89a");
        assert_eq!(*buf.last().unwrap(), 0x3B);
    }
}
