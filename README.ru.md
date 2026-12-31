<div align="center">
  <p><a href="README.md">English</a> · <strong>Русский</strong></p>
  <img src="ui/assets/brand/BurnStudioLogo512.png" width="86" alt="">
  <h1>BurnStudio</h1>
  <p>Редактор сцен, текстур, построек и 3D-моделей для Minecraft Java Edition</p>
  <p>
    <a href="https://github.com/burnstudio42/burnstudio/releases"><img alt="Скачать BurnStudio" src="https://img.shields.io/badge/Релизы-BurnStudio-e95121?style=for-the-badge"></a>
    <a href="https://github.com/burnstudio42/burnstudio/actions/workflows/desktop.yml"><img alt="GitHub Actions" src="https://github.com/burnstudio42/burnstudio/actions/workflows/desktop.yml/badge.svg?branch=main"></a>
    <a href="LICENSE"><img alt="GPL v3" src="https://img.shields.io/badge/license-GPLv3-30323b"></a>
  </p>
  <p><a href="#install">Установка</a> · <a href="#editors">Редакторы</a> · <a href="docs/gallery.md">Галерея</a> · <a href="https://github.com/burnstudio42/burnstudio/releases">История версий</a> · <a href="docs/build.md">Сборка</a></p>
</div>

![Японский город Момидзи с пагодой, каналами и осенним парком](docs/images/Momiji-Overview.png)

*Момидзи · Вид сверху на город из SchemBuild. [Посмотреть другие проекты](docs/gallery.md)*

В BurnStudio можно нарисовать скин, собрать реквизит из кубов и поставить персонажа перед камерой. Для больших проектов есть редактор построек с планом города. Инструменты рисования, моделирования и анимации работают локально. Для генерации по описанию и фотографиям подключите ИИ в настройках.

<a id="install"></a>
## Установка

Готовые сборки появляются после успешного выпуска. Откройте [Releases](https://github.com/burnstudio42/burnstudio/releases) и выберите файл под свою систему в разделе **Assets**.

| Система | Установка | Без установки |
| --- | --- | --- |
| Windows 10 / 11 x64 | `BurnStudio-Windows-x64-Setup.exe` | `BurnStudio-Windows-x64.exe` |
| macOS · Apple Silicon и Intel | `BurnStudio-macOS-Universal.dmg` | `BurnStudio-macOS-Universal-portable.zip` |
| Linux x86-64 · Ubuntu 22.04 / 24.04 | `BurnStudio-Linux-amd64.deb` | `BurnStudio-Linux-amd64-portable.tar.gz` |

- **Windows** · Запустите установщик или отдельный EXE. Для интерфейса нужен [WebView2](https://developer.microsoft.com/microsoft-edge/webview2/).
- **macOS** · Откройте DMG и перетащите BurnStudio в «Программы» или распакуйте ZIP и откройте приложение. Оба файла подходят для обоих типов Mac. Сборка без Apple Developer ID и нотариализации может быть заблокирована Gatekeeper.
- **Linux** · Выполните `sudo apt install ./BurnStudio-Linux-amd64.deb` или распакуйте архив и запустите `./burnstudio`. Для архива нужны [системные библиотеки](docs/build.md#linux).

Варианты без установки сохраняют настройки и кэш в профиле пользователя. При переносе приложения на другой компьютер настройки и ключи API остаются на исходном устройстве.

При первом запуске выберите русский или английский язык. Для блоков и предметов пригодится установленный клиент Minecraft Java Edition. Для записи видео установите FFmpeg и добавьте его в PATH.

<a id="editors"></a>
## Четыре редактора

<table>
<tr>
<td width="50%" valign="top">

### Scene Creator

[![Персонаж и шкала времени](docs/images/harbor.png)](docs/images/harbor.png)

Настройте позу, расставьте мобов, предметы и блоки. Задайте движение ключевыми кадрами. Сохраните кадр, видео или перенесите сцену в Blender.

</td>
<td width="50%" valign="top">

### TexGen

[![Скин космонавта, ожерелье, лунный блок и меню «Ювелирка» в TexGen](docs/images/texgen-jewelry.png)](docs/images/texgen-jewelry.png)

Рисуйте текстуры предметов, блоки, скины и меню. Проверьте узор на соседних блоках или поверните персонажа в 3D перед экспортом PNG.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### SchemBuild

[![Магазин «Ювелирка» в SchemBuild · 48 × 19 × 61 блок](docs/images/schembuild-jewelry.png)](docs/images/schembuild-jewelry.png)

Ставьте блоки вручную или начните с плана местности. Проложите дороги, разместите здания и перенесите постройку в мир с помощью файла `.schem`.

</td>
<td width="50%" valign="top">

### BBenchGen

[![Камера из кубов](docs/images/camera.png)](docs/images/camera.png)

Создайте модель по описанию или импортируйте `.bbmodel`. Отредактируйте атлас, настройте положение предмета в руках и добавьте анимацию для Blockbench.

</td>
</tr>
</table>

## Обновления

При запуске BurnStudio проверяет релизы на GitHub. Чтобы проверить их вручную, нажмите **Проверить обновления** рядом с номером версии в настройках. Включите **Предлагать тестовые версии**, если хотите получать alpha, beta и rc.

## Первый проект

1. Откройте **BBenchGen**, создайте проект и выберите пример камеры.
2. Во вкладке **Текстура** поменяйте цвет корпуса. Вернитесь в **Модель**, чтобы проверить результат со всех сторон.
3. Откройте **Анимацию**, добавьте пример вращения и запустите воспроизведение. Сохраните модель в формате `.bbmodel`.

## ИИ и диктовка

В **Настройки → Подключение ИИ / API → Настройки ИИ** выберите провайдера и модель. Можно настроить собственную точку подключения. Для работы по фотографии нужна модель с поддержкой изображений. При отправке запроса провайдер получает текст и прикреплённые материалы. Расходы зависят от его тарифа.

На Windows доступен [BurnStudio MCP](https://github.com/gareldd/burnstudio-mcp) для работы с внешними клиентами. На macOS ключи API хранятся в Связке ключей, на Linux для этого нужна служба Secret Service. Диктовка TinyASR загружает языковые файлы при включении и распознаёт речь на компьютере.

## Разработка и лицензии

[Как собрать программу и выпустить обновление](docs/build.md) · [Сообщить об ошибке](https://github.com/burnstudio42/burnstudio/issues/new) · [Сторонние компоненты](THIRD_PARTY.md)

Код BurnStudio распространяется по [GNU GPL v3](LICENSE). Minecraft и товарные знаки принадлежат их правообладателям. BurnStudio — независимый проект, не связанный с Mojang Studios и Microsoft.
