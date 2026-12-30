fn main() {
    // Recompile the Windows resource when only the application icon changes.
    println!("cargo:rerun-if-changed=icons/icon.ico");
    tauri_build::build()
}
