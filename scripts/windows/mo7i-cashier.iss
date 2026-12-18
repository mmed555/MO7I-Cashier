; MO7I / MUQTAREN Cashier POS - Inno Setup 6
; Build via scripts/windows/build-and-publish.ps1 (passes /DMyAppVersion=x.y.z)
;
; Expected defines from ISCC:
;   MyAppVersion   e.g. 1.0.0
;   MyBuildDir     absolute path to Flutter Release folder
;   MyOutputDir    absolute path for the setup.exe
;   MyOutputBase   e.g. mo7i-cashier-1.0.0-windows-x64-setup

#ifndef MyAppVersion
  #define MyAppVersion "0.0.0"
#endif
#ifndef MyBuildDir
  #define MyBuildDir "..\..\apps\desktop\build\windows\x64\runner\Release"
#endif
#ifndef MyOutputDir
  #define MyOutputDir "..\..\dist\app-releases"
#endif
#ifndef MyOutputBase
  #define MyOutputBase "mo7i-cashier-" + MyAppVersion + "-windows-x64-setup"
#endif

[Setup]
AppId={{B8D4F3A2-0C5E-4F9B-9A3D-2E7C1B6F0D4A}
AppName=MUQTAREN Cashier POS
AppVersion={#MyAppVersion}
AppVerName=MUQTAREN Cashier POS {#MyAppVersion}
AppPublisher=MUQTAREN Digital Solutions
AppPublisherURL=https://muqtaren.com/
AppSupportURL=https://cashier.muqtaren.com/
DefaultDirName={autopf}\MUQTAREN Cashier
DefaultGroupName=MUQTAREN Cashier
DisableProgramGroupPage=yes
OutputDir={#MyOutputDir}
OutputBaseFilename={#MyOutputBase}
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=admin
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
SetupIconFile=..\..\apps\desktop\windows\runner\resources\app_icon.ico
UninstallDisplayIcon={app}\mo7i_cashier.exe
VersionInfoVersion={#MyAppVersion}.0
VersionInfoCompany=MUQTAREN Digital Solutions
VersionInfoDescription=MO7I / MUQTAREN Cashier POS installer
VersionInfoProductName=MUQTAREN Cashier POS

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Files]
Source: "{#MyBuildDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\MUQTAREN Cashier POS"; Filename: "{app}\mo7i_cashier.exe"
Name: "{autodesktop}\MUQTAREN Cashier POS"; Filename: "{app}\mo7i_cashier.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\mo7i_cashier.exe"; Description: "{cm:LaunchProgram,MUQTAREN Cashier POS}"; Flags: nowait postinstall skipifsilent
