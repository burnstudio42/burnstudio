#!/usr/bin/env bash
set -euo pipefail
version=$(python3 .github/version.py --deb)
root=$(mktemp -d)
mkdir -p "$root/DEBIAN" "$root/usr/share/applications" dist
install -Dm755 src-tauri/target/release/burnstudio-launcher "$root/usr/bin/burnstudio"
install -Dm644 src-tauri/icons/128x128.png "$root/usr/share/icons/hicolor/128x128/apps/burnstudio.png"
install -Dm644 LICENSE "$root/usr/share/doc/burnstudio/copyright"
cat > "$root/DEBIAN/control" <<EOF
Package: burnstudio
Version: $version
Architecture: amd64
Maintainer: gareldd <gareldd@users.noreply.github.com>
Depends: libwebkit2gtk-4.1-0, libgtk-3-0, libasound2, libssl3, libayatana-appindicator3-1, libxdo3, curl, libsecret-tools, xdg-utils
Recommends: ffmpeg, gnome-keyring
Description: Minecraft scene, texture, structure and model editors
EOF
cat > "$root/usr/share/applications/burnstudio.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=BurnStudio
Exec=burnstudio
Icon=burnstudio
Categories=Graphics;3DGraphics;
Terminal=false
EOF
dpkg-deb --root-owner-group --build "$root" dist/BurnStudio-Linux-amd64.deb
tar -C "$root/usr/bin" -czf dist/BurnStudio-Linux-amd64-portable.tar.gz burnstudio
