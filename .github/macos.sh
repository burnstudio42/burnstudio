#!/usr/bin/env bash
set -euo pipefail
app=BurnStudio.app
bin="$app/Contents/MacOS/BurnStudio"
mkdir -p "$app/Contents/"{MacOS,Resources} dist BurnStudio.iconset
lipo -create slices/arm64 slices/x86_64 -output "$bin"
chmod +x "$bin"
lipo "$bin" -verify_arch arm64 x86_64
for size in 16 32 128 256 512; do
  for scale in 1 2; do
    suffix=""
    if [[ $scale == 2 ]]; then suffix=@2x; fi
    sips -z "$((size*scale))" "$((size*scale))" src-tauri/icons/icon.png --out "BurnStudio.iconset/icon_${size}x${size}${suffix}.png" >/dev/null
  done
done
iconutil -c icns BurnStudio.iconset -o "$app/Contents/Resources/BurnStudio.icns"
python3 - <<'PY'
import json, plistlib, re
from pathlib import Path
config = json.loads(Path("src-tauri/tauri.conf.json").read_text())
version = re.search(r"version: '([^']+)'", Path("ui/scripts/release.js").read_text()).group(1)
info = dict(CFBundleExecutable="BurnStudio", CFBundleName="BurnStudio",
    CFBundleIconFile="BurnStudio.icns", CFBundleIdentifier=config["identifier"],
    CFBundlePackageType="APPL", CFBundleInfoDictionaryVersion="6.0",
    CFBundleShortVersionString=".".join(version.split("-")[0].split(".")[:3]),
    CFBundleVersion=".".join(version.split("-")[0].split(".")[:3]), BurnStudioRelease=version,
    LSMinimumSystemVersion="12.0", NSHighResolutionCapable=True,
    NSMicrophoneUsageDescription="BurnStudio uses the microphone for local voice typing in chat.")
Path("BurnStudio.app/Contents/Info.plist").write_bytes(plistlib.dumps(info))
PY
plutil -lint "$app/Contents/Info.plist"
codesign --force --sign - "$app"
codesign --verify --strict --all-architectures "$app"
ditto -c -k --keepParent "$app" dist/BurnStudio-macOS-Universal-portable.zip
mkdir image
ditto "$app" "image/$app"
ln -s /Applications image/Applications
# DiskImages may briefly hold the source after signing or indexing.
for delay in 1 2 4 8; do
  if hdiutil create -ov -volname BurnStudio -srcfolder image -format UDZO dist/BurnStudio-macOS-Universal.dmg; then
    exit 0
  fi
  sleep "$delay"
done
exit 1
