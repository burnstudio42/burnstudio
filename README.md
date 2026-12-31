<div align="center">
  <p><strong>English</strong> · <a href="README.ru.md">Русский</a></p>
  <img src="ui/assets/brand/BurnStudioLogo512.png" width="86" alt="">
  <h1>BurnStudio</h1>
  <p>Create scenes, textures, builds, and 3D models for Minecraft Java Edition</p>
  <p>
    <a href="https://github.com/burnstudio42/burnstudio/releases"><img alt="Download BurnStudio" src="https://img.shields.io/badge/Releases-BurnStudio-e95121?style=for-the-badge"></a>
    <a href="https://github.com/burnstudio42/burnstudio/actions/workflows/desktop.yml"><img alt="GitHub Actions" src="https://github.com/burnstudio42/burnstudio/actions/workflows/desktop.yml/badge.svg?branch=main"></a>
    <a href="LICENSE"><img alt="GPL v3" src="https://img.shields.io/badge/license-GPLv3-30323b"></a>
  </p>
  <p><a href="#install">Install</a> · <a href="#editors">Editors</a> · <a href="docs/gallery.md">Gallery</a> · <a href="https://github.com/burnstudio42/burnstudio/releases">Release history</a> · <a href="docs/build.md">Build</a></p>
</div>

![Momiji, a Japanese city with a pagoda, canals, and an autumn park](docs/images/Momiji-Overview.png)

*Momiji · An aerial view of a city built in SchemBuild. [Explore the gallery](docs/gallery.md)*

Paint a skin, build a prop from cubes, and pose your character in front of the camera. For larger projects, plan a whole city in SchemBuild. Drawing, modeling, and animation work locally. To generate assets from text or photos, connect an AI provider in Settings.

<a id="install"></a>
## Installation

Open [Releases](https://github.com/burnstudio42/burnstudio/releases) and download **one file** from the **Assets** section for your system.

| System | Installer | Portable |
| --- | --- | --- |
| Windows 10 / 11 x64 | `BurnStudio-Windows-x64-Setup.exe` | `BurnStudio-Windows-x64.exe` |
| macOS · Apple Silicon and Intel | `BurnStudio-macOS-Universal.dmg` | `BurnStudio-macOS-Universal-portable.zip` |
| Linux x86-64 · Ubuntu 22.04 / 24.04 | `BurnStudio-Linux-amd64.deb` | `BurnStudio-Linux-amd64-portable.tar.gz` |

- **Windows** · Run the installer or open the standalone EXE. BurnStudio requires [WebView2](https://developer.microsoft.com/microsoft-edge/webview2/).
- **macOS** · Open the DMG and drag BurnStudio into Applications, or unzip the archive and open the app. Both downloads run on Apple Silicon and Intel. Gatekeeper may block the app because it lacks Apple Developer ID signing and notarization.
- **Linux** · Run `sudo apt install ./BurnStudio-Linux-amd64.deb` or extract the archive and run `./burnstudio`. The portable version requires [system libraries](docs/build.md#linux).

Portable builds store settings and cached files in your user profile. Copying the app to another computer leaves your settings and API keys on the original device.

Choose English or Russian on first launch. A local installation of Minecraft Java Edition is useful for working with blocks and items. To export video, install FFmpeg and add it to your PATH.

<a id="editors"></a>
## Four editors

<table>
<tr>
<td width="50%" valign="top">

### Scene Creator

[![Character and animation timeline](docs/images/harbor.png)](docs/images/harbor.png)

Pose characters, place mobs, props, and blocks, then animate them with keyframes. Export a still image or video, or take the scene into Blender.

</td>
<td width="50%" valign="top">

### TexGen

[![Astronaut skin, necklace, moon block, and jewelry shop menu in TexGen](docs/images/texgen-jewelry.png)](docs/images/texgen-jewelry.png)

Draw item textures, blocks, skins, and menus. Preview a repeating texture across adjacent blocks or rotate a character in 3D before exporting a PNG.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### SchemBuild

[![Jewelry shop in SchemBuild, 48 × 19 × 61 blocks](docs/images/schembuild-jewelry.png)](docs/images/schembuild-jewelry.png)

Place blocks by hand or start with a site plan. Lay out roads, position buildings, and bring your build into a Minecraft world with a `.schem` file.

</td>
<td width="50%" valign="top">

### BBenchGen

[![Camera model built from cubes](docs/images/camera.png)](docs/images/camera.png)

Generate a model from a description or import a `.bbmodel` file. Edit the texture atlas, adjust how the item sits in a character’s hands, and animate it for Blockbench.

</td>
</tr>
</table>

## Updates

BurnStudio checks GitHub for updates at launch. To check manually, use the button next to the version number in Settings. Enable pre-release updates to include alpha, beta, and release candidate builds.

## Your first project

1. Open **BBenchGen**, create a project, and select the camera example.
2. Change the camera body color in **Texture**. Return to **Model** and rotate the camera to inspect it from all sides.
3. Open **Animation**, add the sample rotation, and press Play. Save the model as a `.bbmodel` file.

## AI and dictation

In Settings, open the AI/API connection settings and choose a provider and model. You can also specify a custom endpoint. For photo references, choose a model that accepts images. Your provider receives the prompt and attachments you submit and may charge you according to your plan.

On Windows, [BurnStudio MCP](https://github.com/gareldd/burnstudio-mcp) connects the editors to external clients. macOS stores API keys in Keychain. Linux requires a Secret Service provider. TinyASR downloads language files when you enable dictation and transcribes speech locally.

## Development and licensing

[Build and release guide (Russian)](docs/build.md) · [Report a bug](https://github.com/burnstudio42/burnstudio/issues/new) · [Third-party components](THIRD_PARTY.md)

BurnStudio is licensed under the [GNU GPL v3](LICENSE). Minecraft and its trademarks belong to their respective owners. BurnStudio is an independent project with no affiliation to Mojang Studios or Microsoft.
