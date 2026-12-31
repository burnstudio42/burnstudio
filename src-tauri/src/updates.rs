use serde::{Deserialize, Serialize};
use std::time::Duration;

#[derive(Deserialize, Serialize)]
pub struct Release {
    tag_name: String,
    prerelease: bool,
    draft: bool,
}

#[tauri::command]
pub async fn check_releases() -> Result<Vec<Release>, String> {
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(12))
        .user_agent("BurnStudio-Desktop")
        .build()
        .map_err(|_| "network")?;
    let releases = client
        .get("https://api.github.com/repos/burnstudio42/burnstudio/releases?per_page=100")
        .send()
        .await
        .map_err(|_| "network")?
        .error_for_status()
        .map_err(|_| "github")?
        .json::<Vec<Release>>()
        .await
        .map_err(|_| "invalid")?;
    Ok(releases.into_iter().filter(|r| !r.draft).collect())
}

#[tauri::command]
pub fn open_release(tag: String) -> Result<(), String> {
    if tag.is_empty()
        || tag.len() > 80
        || !tag.bytes().any(|b| b.is_ascii_digit())
        || !tag
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-'))
    {
        return Err("invalid tag".into());
    }
    let url = format!("https://github.com/burnstudio42/burnstudio/releases/tag/{tag}");
    #[cfg(windows)]
    let mut browser = {
        use std::os::windows::process::CommandExt;
        let mut cmd = std::process::Command::new("rundll32.exe");
        cmd.creation_flags(0x08000000)
            .arg("url.dll,FileProtocolHandler");
        cmd
    };
    #[cfg(not(windows))]
    let mut browser = std::process::Command::new(crate::DESKTOP_OPEN);
    let mut child = browser.arg(url).spawn().map_err(|_| "open")?;
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}
