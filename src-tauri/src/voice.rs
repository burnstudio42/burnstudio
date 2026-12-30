use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::Read,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc, Arc, Mutex, OnceLock,
    },
    time::{Duration, Instant},
};
use tauri::{ipc::Channel, AppHandle, Manager, State};
use tinyasr::{Event, Word};

const REV: &str = "c2e03f26442ab2e4b9e14c3919a85eede2f86d84";
type Result<T> = std::result::Result<T, &'static str>;
#[derive(Deserialize)]
struct Pack {
    file: String,
    langs: Vec<String>,
    size: usize,
    hash: String,
}
fn packs() -> &'static [Pack] {
    static P: OnceLock<Vec<Pack>> = OnceLock::new();
    P.get_or_init(|| serde_json::from_str(include_str!("voice-packs.json")).unwrap())
}
fn language(lang: &str) -> Result<&'static Pack> {
    packs()
        .iter()
        .find(|p| p.langs.iter().any(|l| l == lang))
        .ok_or("language")
}
fn directory(app: &AppHandle) -> Result<PathBuf> {
    Ok(app
        .path()
        .app_local_data_dir()
        .map_err(|_| "disk")?
        .join("TinyASR")
        .join(REV))
}
impl Pack {
    fn valid(&self, data: &[u8]) -> bool {
        data.len() == self.size
            && Sha256::digest(data)
                .iter()
                .map(|b| format!("{b:02x}"))
                .collect::<String>()
                == self.hash
    }
    fn cached(&self, dir: &Path) -> Result<Vec<u8>> {
        let path = dir.join(&self.file);
        if fs::metadata(&path).map_err(|_| "missing")?.len() != self.size as u64 {
            return Err("missing");
        }
        let data = fs::read(path).map_err(|_| "disk")?;
        if !self.valid(&data) {
            return Err("checksum");
        }
        Ok(data)
    }
    fn unpack(&self, dir: &Path) -> Result<Vec<u8>> {
        let data = self.cached(dir)?;
        let mut bytes = Vec::new();
        flate2::read::GzDecoder::new(&data[..])
            .read_to_end(&mut bytes)
            .map_err(|_| "checksum")?;
        Ok(bytes)
    }
    async fn download(&self, dir: &Path, progress: impl Fn(usize) -> Result<()>) -> Result<()> {
        if self.cached(dir).is_ok() {
            return Ok(());
        }
        let url = format!(
            "https://raw.githubusercontent.com/dkaraush/tinyasr/{REV}/models/{}",
            self.file
        );
        let mut response = reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(25))
            .timeout(Duration::from_secs(300))
            .build()
            .map_err(|_| "network")?
            .get(url)
            .send()
            .await
            .and_then(|r| r.error_for_status())
            .map_err(|_| "network")?;
        let mut data = Vec::with_capacity(self.size);
        let mut last = 0;
        while let Some(chunk) = response.chunk().await.map_err(|_| "network")? {
            if data.len() + chunk.len() > self.size {
                return Err("checksum");
            }
            data.extend_from_slice(&chunk);
            if data.len() - last >= 256 * 1024 {
                last = data.len();
                progress(last)?
            }
        }
        if !self.valid(&data) {
            return Err("checksum");
        }
        let temp = dir.join(format!("{}.part", self.file));
        fs::write(&temp, data)
            .and_then(|_| fs::rename(&temp, dir.join(&self.file)))
            .map_err(|_| "disk")
    }
}

#[tauri::command]
pub fn voice_catalog() -> Value {
    Value::Array(
        packs()
            .iter()
            .map(|p| json!({"langs":p.langs,"size":p.size}))
            .collect(),
    )
}

#[tauri::command]
pub async fn voice_install(
    app: AppHandle,
    langs: Vec<String>,
    auto: bool,
    progress: Channel<usize>,
) -> Result<()> {
    static LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
    let _guard = LOCK.lock().await;
    let dir = directory(&app)?;
    fs::create_dir_all(&dir).map_err(|_| "disk")?;
    fs::write(
        dir.join("LICENSE-TinyASR.txt"),
        include_bytes!("../vendor/tinyasr/LICENSE"),
    )
    .map_err(|_| "disk")?;
    fs::write(
        dir.join("LICENSE-Silero.txt"),
        include_bytes!("../vendor/tinyasr/SILERO-LICENSE"),
    )
    .map_err(|_| "disk")?;
    let mut files = vec![&packs()[0]];
    if auto {
        files.push(&packs()[1]);
    }
    for l in langs {
        let pack = language(&l)?;
        if !files.iter().any(|p| p.file == pack.file) {
            files.push(pack)
        }
    }
    let mut done = 0;
    for p in files {
        let report = |n| progress.send(done + n).map_err(|_| "closed");
        report(0)?;
        p.download(&dir, report).await?;
        done += p.size;
    }
    Ok(())
}

#[derive(Default)]
struct Transcript {
    fixed: String,
    partial: String,
}
impl Transcript {
    fn append(out: &mut String, words: Vec<Word>) {
        for w in words {
            if !w.join && !out.is_empty() {
                out.push(' ')
            }
            out.push_str(&w.text)
        }
    }
    fn update(&mut self, events: Vec<Event>) -> Option<String> {
        let mut changed = false;
        for event in events {
            match event {
                Event::Commit(words) => {
                    Self::append(&mut self.fixed, words);
                    self.partial.clear()
                }
                Event::Replace(words) => {
                    self.fixed.clear();
                    Self::append(&mut self.fixed, words);
                    self.partial.clear()
                }
                Event::Partial { open, tail } => {
                    self.partial.clone_from(&self.fixed);
                    Self::append(&mut self.partial, open);
                    Self::append(&mut self.partial, tail);
                }
                _ => continue,
            }
            changed = true;
        }
        changed.then(|| {
            if self.partial.is_empty() {
                self.fixed.clone()
            } else {
                self.partial.clone()
            }
        })
    }
}

fn recognize(
    dir: &Path,
    langs: &[String],
    auto: bool,
    mut next: impl FnMut() -> Result<Option<Vec<f32>>>,
    send: impl Fn(Value) -> Result<()>,
) -> Result<()> {
    let vad = packs()[0].unpack(dir)?;
    let mut prefix = Vec::new();
    let mut lang = langs.first().ok_or("language")?.clone();
    if auto {
        let mut lid =
            tinyasr::lid::Model::from_bytes(&packs()[1].unpack(dir)?).map_err(|_| "model")?;
        lid.set_vad(&vad).map_err(|_| "model")?;
        let candidates: Vec<_> = langs.iter().map(String::as_str).collect();
        let mut check = 32000;
        while let Some(data) = next()? {
            prefix.extend(data);
            if prefix.len() >= check {
                if lid.speech(&prefix).is_some_and(|x| x.len() >= 24000) {
                    break;
                }
                if prefix.len() > 96000 {
                    prefix.drain(..16000);
                }
                check = prefix.len() + 8000;
            }
        }
        if prefix.is_empty() {
            return Ok(());
        }
        if let Some((code, _)) = lid.detect(&prefix, &candidates) {
            if langs.contains(&code) {
                lang = code
            }
        }
    }
    let asr = language(&lang)?.unpack(dir)?;
    let mut model = tinyasr::Models::load(tinyasr::Files {
        asr: &asr,
        vad: &vad,
    })
    .map_err(|_| "model")?;
    drop(asr);
    model.set_threads(2);
    let start = Instant::now();
    let mut session = tinyasr::Session::new(
        &model,
        &lang,
        tinyasr::Options {
            clock: Some(Box::new(move || start.elapsed().as_secs_f64())),
            low_cpu: true,
            ..Default::default()
        },
    )
    .map_err(|_| "language")?;
    send(json!({"lang":lang}))?;
    let mut transcript = Transcript::default();
    let mut emit = |events| -> Result<()> {
        if let Some(text) = transcript.update(events) {
            send(json!({"text":text}))?
        }
        Ok(())
    };
    emit(session.push(&prefix))?;
    while let Some(chunk) = next()? {
        emit(session.push(&chunk))?
    }
    emit(session.finish())
}

struct Live {
    id: String,
    stop: AtomicBool,
    heartbeat: Mutex<Instant>,
}
#[derive(Default)]
pub struct Recorder(Mutex<Option<Arc<Live>>>);

fn capture(
    live: &Live,
    dir: &Path,
    langs: &[String],
    auto: bool,
    events: &Channel<Value>,
) -> Result<()> {
    let device = cpal::default_host().default_input_device().ok_or("mic")?;
    let config = device.default_input_config().map_err(|_| "mic")?;
    let rate = config.sample_rate().0;
    let channels = config.channels() as usize;
    let (tx, rx) = mpsc::sync_channel(512);
    let failed = Arc::new(AtomicBool::new(false));
    let overflow = failed.clone();
    let error = failed.clone();
    let stream = device
        .build_input_stream_raw(
            &config.config(),
            config.sample_format(),
            move |data, _| {
                fn mono<T: cpal::SizedSample>(data: &cpal::Data, n: usize) -> Vec<f32>
                where
                    f32: cpal::FromSample<T>,
                {
                    data.as_slice::<T>()
                        .unwrap()
                        .chunks_exact(n)
                        .map(|frame| {
                            frame
                                .iter()
                                .map(|&x| cpal::Sample::to_sample::<f32>(x))
                                .sum::<f32>()
                                / n as f32
                        })
                        .collect()
                }
                let samples = match data.sample_format() {
                    cpal::SampleFormat::F32 => mono::<f32>(data, channels),
                    cpal::SampleFormat::I16 => mono::<i16>(data, channels),
                    cpal::SampleFormat::U16 => mono::<u16>(data, channels),
                    cpal::SampleFormat::I32 => mono::<i32>(data, channels),
                    _ => {
                        overflow.store(true, Ordering::Relaxed);
                        return;
                    }
                };
                if tx.try_send(samples).is_err() {
                    overflow.store(true, Ordering::Relaxed)
                }
            },
            move |_| error.store(true, Ordering::Relaxed),
            None,
        )
        .map_err(|_| "mic")?;
    if live.stop.load(Ordering::Relaxed) {
        return Ok(());
    }
    stream.play().map_err(|_| "mic")?;
    let send = |v| events.send(v).map_err(|_| "closed");
    send(json!({"listening":true}))?;
    let mut stream = Some(stream);
    let mut buffer = Vec::new();
    let next = || loop {
        if failed.load(Ordering::Relaxed) {
            return Err("mic");
        }
        if live.heartbeat.lock().unwrap().elapsed() > Duration::from_secs(10) {
            return Err("closed");
        }
        if live.stop.load(Ordering::Relaxed) {
            stream.take();
        }
        match rx.recv_timeout(Duration::from_millis(100)) {
            Ok(chunk) => buffer.extend(chunk),
            Err(mpsc::RecvTimeoutError::Disconnected) if stream.is_none() => {}
            Err(mpsc::RecvTimeoutError::Disconnected) => return Err("mic"),
            Err(mpsc::RecvTimeoutError::Timeout) => continue,
        }
        if stream.is_none() && buffer.is_empty() {
            return Ok(None);
        }
        if buffer.len() >= rate as usize / 10 || stream.is_none() {
            let data = tinyasr::lid::resample(&buffer, rate, 16000);
            buffer.clear();
            return Ok(Some(data));
        }
    };
    recognize(dir, langs, auto, next, send)
}

#[tauri::command]
pub fn voice_control(state: State<Recorder>, id: String, stop: bool) {
    if let Some(live) = state.0.lock().unwrap().as_ref().filter(|l| l.id == id) {
        *live.heartbeat.lock().unwrap() = Instant::now();
        if stop {
            live.stop.store(true, Ordering::Relaxed)
        }
    }
}

#[tauri::command]
pub fn voice_start(
    app: AppHandle,
    state: State<Recorder>,
    id: String,
    langs: Vec<String>,
    auto: bool,
    events: Channel<Value>,
) -> Result<()> {
    let dir = directory(&app)?;
    if langs.is_empty() {
        return Err("language");
    }
    for l in &langs {
        language(l)?;
    }
    let mut current = state.0.lock().unwrap();
    if current.is_some() {
        return Err("busy");
    }
    let live = Arc::new(Live {
        id,
        stop: AtomicBool::new(false),
        heartbeat: Mutex::new(Instant::now()),
    });
    *current = Some(live.clone());
    if std::thread::Builder::new()
        .name("TinyASR".into())
        .stack_size(8 * 1024 * 1024)
        .spawn(move || {
            let result = capture(&live, &dir, &langs, auto, &events);
            app.state::<Recorder>().0.lock().unwrap().take();
            let _ = events.send(json!({"done":true,"error":result.err()}));
        })
        .is_err()
    {
        current.take();
        return Err("mic");
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    #[ignore = "Requires TinyASR model files and a Russian 16 kHz mono PCM16 WAV in ASR_OUT"]
    fn live() {
        let root = PathBuf::from(std::env::var("ASR_OUT").unwrap());
        let dir = root.join("tinyasr/models");
        let wav = fs::read(root.join("voice.wav")).unwrap();
        let start = wav.windows(4).position(|w| w == b"data").unwrap() + 8;
        let pcm: Vec<_> = wav[start..]
            .chunks_exact(2)
            .map(|b| i16::from_le_bytes([b[0], b[1]]) as f32 / 32768.)
            .collect();
        for auto in [false, true] {
            let mut chunks = pcm.chunks(1600);
            let count = std::cell::Cell::new(0);
            let updates = std::cell::RefCell::new(Vec::new());
            recognize(
                &dir,
                &["ru".into(), "uk".into(), "de".into(), "en".into()],
                auto,
                || {
                    count.set(count.get() + 1);
                    Ok(chunks.next().map(|x| x.to_vec()))
                },
                |msg| {
                    if let Some(text) = msg["text"].as_str().filter(|x| !x.is_empty()) {
                        updates.borrow_mut().push((count.get(), text.to_owned()))
                    }
                    if let Some(lang) = msg["lang"].as_str() {
                        println!("language {lang}")
                    }
                    Ok(())
                },
            )
            .unwrap();
            let updates = updates.into_inner();
            println!(
                "auto={auto}, {} updates, first {:?}, last {:?}",
                updates.len(),
                updates.first(),
                updates.last()
            );
            assert!(updates[0].0 * 1600 < pcm.len());
            assert!(updates.last().unwrap().1.contains("город"));
        }
    }
}
