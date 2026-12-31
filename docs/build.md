# Сборка и обновления

Сборка использует стабильную версию Rust, Cargo и [системные зависимости Tauri](https://v2.tauri.app/start/prerequisites/). Интерфейс загружается из каталога `ui`. Для Windows нужны MSVC Build Tools и WebView2. Пакеты Ubuntu перечислены в [Desktop](../.github/workflows/desktop.yml).

```sh
cargo build --manifest-path src-tauri/Cargo.toml --release --locked
```

Исполняемый файл находится в `src-tauri/target/release`. На Linux запустите `bash .github/linux.sh` из корня репозитория после сборки. Пакет появится в `dist`.

### Windows

Для запуска без установки достаточно файла EXE из каталога сборки. Для установщика укажите в переменной окружения `BURN_VERSION` номер выпуска и скомпилируйте `.github/windows.iss` в Inno Setup 6. Установщик работает для текущего пользователя.

### Linux

Скрипт создаёт DEB и архив TAR.GZ. Для архива на Ubuntu 22.04 установите зависимости командой

```sh
sudo apt install libwebkit2gtk-4.1-0 libgtk-3-0 libasound2 libssl3 libayatana-appindicator3-1 libxdo3 curl libsecret-tools xdg-utils
```

### macOS

На Mac с Xcode Command Line Tools соберите приложение для обеих архитектур из корня проекта.

```sh
export MACOSX_DEPLOYMENT_TARGET=12.0
mkdir -p slices
for arch in aarch64 x86_64; do
  rustup target add "$arch-apple-darwin"
  cargo build --release --locked --manifest-path src-tauri/Cargo.toml --target "$arch-apple-darwin"
  cp "src-tauri/target/$arch-apple-darwin/release/burnstudio-launcher" "slices/${arch/aarch64/arm64}"
done
bash .github/macos.sh
bash .github/mac-test.sh
```

В Actions каждый бинарный файл собирается на своей архитектуре. Скрипт упаковки объединяет их через `lipo`, добавляет иконку и описание доступа к микрофону, выполняет локальную подпись ad hoc и создаёт DMG и ZIP. Проверка монтирует DMG, сверяет бинарные файлы и запускает приложение из распакованного архива на каждом типе Mac. Для распространения с подтверждённым издателем нужны Developer ID и нотариализация.

## Выпуск версии

1. Создайте описание изменений в файле `docs/releases/v1.0.1.md`. При его отсутствии GitHub сформирует заметки автоматически.
2. Выполните `python .github/version.py v1.0.1`, чтобы проверить версию локально. Закоммитьте изменения и отправьте их в main.
3. Создайте тег `git tag v1.0.1` и отправьте его командой `git push origin v1.0.1`. GitHub Actions подставит номер из тега, соберёт все три платформы и прикрепит файлы и SHA256SUMS к релизу.

Для предварительного выпуска можно взять тег `v1.0.0.1-alpha`. Поддерживаются три или четыре числа и суффиксы alpha, beta, rc с необязательным номером. Порядок при одинаковых числах — alpha, beta, rc, стабильный выпуск. Публичный номер в интерфейсе отделён от трёхкомпонентной версии пакета Cargo и Tauri.

## Проверка обновлений

При запуске приложение запрашивает список последних 100 публичных релизов GitHub. Оно исключает черновики и по умолчанию пропускает предварительные выпуски. При первом запуске запрос выполняется после выбора языка. При сбое сети можно повторить проверку в настройках. Кнопка открытия ведёт на страницу релиза в браузере.

«Позже» откладывает предложение до следующего запуска. «Пропустить версию» запоминает конкретный тег на этом устройстве. Ручная проверка показывает и пропущенный релиз.
