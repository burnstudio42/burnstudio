[Setup]
AppName=BurnStudio
AppVersion={#GetEnv("BURN_VERSION")}
DefaultDirName={localappdata}\Programs\BurnStudio
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
UninstallDisplayIcon={app}\BurnStudio.exe
SetupIconFile=..\src-tauri\icons\icon.ico
OutputDir=..\dist
OutputBaseFilename=BurnStudio-Windows-x64-Setup
Compression=lzma2
[Files]
Source: "..\src-tauri\target\release\burnstudio-launcher.exe"; DestDir: "{app}"; DestName: "BurnStudio.exe"; Flags: ignoreversion
[Icons]
Name: "{userprograms}\BurnStudio"; Filename: "{app}\BurnStudio.exe"
