#!/usr/bin/env bash
set -euo pipefail
mkdir extracted
ditto -x -k dist/*.zip extracted
mount=$(mktemp -d)
hdiutil attach -readonly -nobrowse -mountpoint "$mount" dist/*.dmg
trap 'hdiutil detach "$mount"' EXIT
test -L "$mount/Applications"
cmp "$mount/BurnStudio.app/Contents/MacOS/BurnStudio" extracted/BurnStudio.app/Contents/MacOS/BurnStudio
codesign --verify --strict --all-architectures "$mount/BurnStudio.app"
bin=extracted/BurnStudio.app/Contents/MacOS/BurnStudio
codesign --verify --strict --all-architectures extracted/BurnStudio.app
lipo "$bin" -verify_arch arm64 x86_64
arch -"$(uname -m)" "$bin" &
pid=$!
sleep 10
kill -0 "$pid"
kill "$pid"
wait "$pid" || test $? = 143
