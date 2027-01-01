; Made by setup/package/windows.py, which passes Version, Program, Art and Root.
#define Id "{9E0C6B52-7C0B-4E0E-9B55-3C1B3E5D7A41}"

[Setup]
AppId={{#Id}
AppName=SolidCraft Learn
AppVersion={#Version}
AppVerName=SolidCraft Learn {#Version}
AppPublisher=SolidCraft Learn contributors
AppPublisherURL=https://github.com/raykholo/solidcraft-learn
AppSupportURL=https://github.com/raykholo/solidcraft-learn/issues
AppUpdatesURL=https://github.com/raykholo/solidcraft-learn/releases/latest
VersionInfoVersion={#Version}
VersionInfoProductName=SolidCraft Learn
VersionInfoDescription=SolidCraft Learn installer
VersionInfoCopyright=MIT license
DefaultDirName={localappdata}\Programs\SolidCraft Learn
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableWelcomePage=no
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
LicenseFile={#Root}\LICENSE
WizardStyle=modern dynamic
WizardImageFile={#Art}\wizard-100.bmp,{#Art}\wizard-125.bmp,{#Art}\wizard-150.bmp,{#Art}\wizard-175.bmp,{#Art}\wizard-200.bmp,{#Art}\wizard-250.bmp,{#Art}\wizard-300.bmp
WizardSmallImageFile={#Art}\wizard-small-100.bmp,{#Art}\wizard-small-125.bmp,{#Art}\wizard-small-150.bmp,{#Art}\wizard-small-175.bmp,{#Art}\wizard-small-200.bmp,{#Art}\wizard-small-250.bmp,{#Art}\wizard-small-300.bmp
; Without these, dark mode shows Inno Setup's own pictures.
WizardImageFileDynamicDark={#Art}\wizard-100.bmp,{#Art}\wizard-125.bmp,{#Art}\wizard-150.bmp,{#Art}\wizard-175.bmp,{#Art}\wizard-200.bmp,{#Art}\wizard-250.bmp,{#Art}\wizard-300.bmp
WizardSmallImageFileDynamicDark={#Art}\wizard-small-100.bmp,{#Art}\wizard-small-125.bmp,{#Art}\wizard-small-150.bmp,{#Art}\wizard-small-175.bmp,{#Art}\wizard-small-200.bmp,{#Art}\wizard-small-250.bmp,{#Art}\wizard-small-300.bmp
SetupIconFile={#Art}\icon.ico
UninstallDisplayIcon={app}\solidcraft-learn.exe
UninstallDisplayName=SolidCraft Learn
Compression=lzma2
SolidCompression=yes
CloseApplications=yes
RestartApplications=no
SetupLogging=yes

[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"
Name: "de"; MessagesFile: "compiler:Languages\German.isl"

[Messages]
en.WelcomeLabel2=SolidCraft Learn is a free course. You learn to design 3D parts inside SolidCraft, step by step.%n%nThis puts a small app on your computer. It adds the lessons to SolidCraft and opens it. You don't need a password.
de.WelcomeLabel2=SolidCraft Learn ist ein kostenloser Kurs. Du lernst direkt in SolidCraft, 3D-Teile zu entwerfen, Schritt für Schritt.%n%nHiermit kommt eine kleine App auf deinen Computer. Sie fügt die Lektionen zu SolidCraft hinzu und öffnet es. Du brauchst kein Passwort.
en.FinishedLabelNoIcons=One more step: open SolidCraft Learn and add the lessons.
de.FinishedLabelNoIcons=Noch ein Schritt: Öffne SolidCraft Learn und füge die Lektionen hinzu.
en.FinishedLabel=One more step: open SolidCraft Learn and add the lessons.
de.FinishedLabel=Noch ein Schritt: Öffne SolidCraft Learn und füge die Lektionen hinzu.

[CustomMessages]
en.DesktopIcon=Put an icon on the desktop
de.DesktopIcon=Ein Symbol auf den Desktop legen
en.OpenNow=Open SolidCraft Learn now
de.OpenNow=SolidCraft Learn jetzt öffnen
en.Newer=A newer SolidCraft Learn is already on this computer. Nothing was changed.
de.Newer=Auf diesem Computer ist schon ein neueres SolidCraft Learn. Es wurde nichts geändert.
en.RemoveLessons=Do you also want to remove the lessons from SolidCraft?%n%nYour progress is kept either way.
de.RemoveLessons=Sollen auch die Lektionen aus SolidCraft entfernt werden?%n%nDein Fortschritt bleibt in beiden Fällen erhalten.
en.RemoveFailed=The lessons are still in SolidCraft. To remove them, open SolidCraft, click the gear, then Plugins.
de.RemoveFailed=Die Lektionen sind noch in SolidCraft. Zum Entfernen öffne SolidCraft, klicke auf das Zahnrad und dann auf Erweiterungen.

[Tasks]
Name: "desktopicon"; Description: "{cm:DesktopIcon}"; Flags: unchecked

[Files]
Source: "{#Program}"; DestDir: "{app}"; DestName: "solidcraft-learn.exe"; Flags: ignoreversion
Source: "{#Root}\LICENSE"; DestDir: "{app}"; DestName: "LICENSE.txt"; Flags: ignoreversion
Source: "{#Root}\content\LICENSE.md"; DestDir: "{app}"; DestName: "LICENSE-lessons.md"; Flags: ignoreversion
Source: "{#Root}\setup\app\third-party.txt"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{userprograms}\SolidCraft Learn"; Filename: "{app}\solidcraft-learn.exe"
Name: "{userdesktop}\SolidCraft Learn"; Filename: "{app}\solidcraft-learn.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\solidcraft-learn.exe"; Description: "{cm:OpenNow}"; Flags: nowait postinstall skipifsilent

; The app's own settings: the size of its window and where SolidCraft is.
[UninstallDelete]
Type: filesandordirs; Name: "{userappdata}\io.github.raykholo.solidcraft_learn"

[Code]
function InitializeSetup: Boolean;
var
  Installed: String;
  Old, New: Int64;
begin
  Result := True;
  if RegQueryStringValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{#Id}_is1', 'DisplayVersion', Installed) then
    if StrToVersion(Installed, Old) and StrToVersion('{#Version}', New) and (ComparePackedVersion(Old, New) > 0) then
    begin
      SuppressibleMsgBox(CustomMessage('Newer'), mbInformation, MB_OK, IDOK);
      Result := False;
    end;
end;

// Asked before the app is gone, since the app does the removing. A silent uninstall leaves the lessons.
procedure CurUninstallStepChanged(Step: TUninstallStep);
var
  Code: Integer;
begin
  if Step <> usUninstall then exit;
  if SuppressibleMsgBox(CustomMessage('RemoveLessons'), mbConfirmation, MB_YESNO or MB_DEFBUTTON2, IDNO) <> IDYES then exit;
  if not Exec(ExpandConstant('{app}\solidcraft-learn.exe'), '--remove --yes --json "' + ExpandConstant('{%TEMP}\solidcraft-learn-removed.json') + '"',
    '', SW_HIDE, ewWaitUntilTerminated, Code) or (Code <> 0) then
    MsgBox(CustomMessage('RemoveFailed'), mbInformation, MB_OK);
  DeleteFile(ExpandConstant('{%TEMP}\solidcraft-learn-removed.json'));
end;
