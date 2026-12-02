; The Windows setup of Job Manager. installer\build-windows.ps1 builds the files
; and passes AppVersion, StageDir, AddinAssemblyName, LicenseHash and
; OutputDir.

#ifndef AppVersion
  #error Build the setup with installer\build-windows.ps1.
#endif

; ArchitecturesAllowed=x64compatible needs Inno Setup 6.3.
#if Ver < 0x06030000
  #error Inno Setup 6.3 or later is needed.
#endif

#define AppName "Job Manager"
#define AppExe "JobManager.exe"
; The window program starts the server and stops it again.
#define ServerExe "JobManager.Server.exe"
#define AddinClsid "{{8C3E5A7B-2F4D-4B9A-9E61-5D0C7A1B3F42}"
#define AddinProgId "JobManager.OutlookAddin"
#define AddinClass "JobManager.OutlookAddin.Connect"
#define AddinClassKey "Software\Classes\CLSID\" + AddinClsid

[Setup]
AppId={{42970D3B-0C13-493F-A3A7-4163B507DD37}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher=Justus Timmerer
VersionInfoVersion={#AppVersion}
DefaultDirName={autopf}\JobManager
DisableProgramGroupPage=yes
DisableWelcomePage=no
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
WizardStyle=modern
LicenseFile={#StageDir}\Setup-License.txt
SetupIconFile=..\..\src\JobManager\app.ico
UninstallDisplayIcon={app}\{#AppExe}
UninstallDisplayName={#AppName}
OutputDir={#OutputDir}
OutputBaseFilename=JobManager-Setup-{#AppVersion}
Compression=lzma2
SolidCompression=yes
CloseApplications=no
RestartApplications=no

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; GroupDescription: "Shortcuts:"; Flags: unchecked
Name: "autostart"; Description: "Start Job Manager when Windows starts"; GroupDescription: "Shortcuts:"

[InstallDelete]
Type: filesandordirs; Name: "{app}\wwwroot"
; Up to 1.0.4, JobManager.exe was the server with a Photino window.
Type: files; Name: "{app}\JobManager.dll"
Type: files; Name: "{app}\JobManager.deps.json"
Type: files; Name: "{app}\JobManager.runtimeconfig.json"
Type: files; Name: "{app}\Photino.NET.dll"
Type: files; Name: "{app}\Photino.Native.dll"
Type: files; Name: "{app}\WebView2Loader.dll"
Type: files; Name: "{app}\Microsoft.Win32.SystemEvents.dll"
Type: files; Name: "{app}\app.ico"
Type: files; Name: "{app}\app.png"
; An update shows the options again, so an unchecked shortcut goes.
Type: files; Name: "{autodesktop}\{#AppName}.lnk"; Tasks: not desktopicon; Check: WasTaskSelectedBefore('desktopicon')
Type: files; Name: "{userstartup}\{#AppName}.lnk"; Tasks: not autostart; Check: WasTaskSelectedBefore('autostart')

[Files]
Source: "{#StageDir}\app\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#StageDir}\addin\*"; DestDir: "{app}\OutlookAddin"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#StageDir}\extension\*"; DestDir: "{app}\extension"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#StageDir}\licenses\*"; DestDir: "{app}\licenses"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#StageDir}\LICENSE.txt"; DestDir: "{app}"
Source: "..\..\THIRD-PARTY-NOTICES.md"; DestDir: "{app}"
Source: "{#StageDir}\MicrosoftEdgeWebview2Setup.exe"; DestDir: "{tmp}"; Flags: deleteafterinstall; Check: not IsWebView2Installed

[Icons]
Name: "{autoprograms}\{#AppName}"; Filename: "{app}\{#AppExe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExe}"; Tasks: desktopicon
Name: "{userstartup}\{#AppName}"; Filename: "{app}\{#AppExe}"; Tasks: autostart

; The same keys and values as outlook\install.ps1 and as Settings in the app,
; with the add-in in the app folder. The box of the add-in page decides only
; these entries. They carry no uninstall flag:
; CurUninstallStepChanged alone decides.
[Registry]
Root: HKCU; Subkey: "{#AddinClassKey}"; ValueType: string; ValueName: ""; ValueData: "{#AddinClass}"; Check: AddinSelected
Root: HKCU; Subkey: "{#AddinClassKey}\InprocServer32"; ValueType: string; ValueName: ""; ValueData: "mscoree.dll"; Check: AddinSelected
Root: HKCU; Subkey: "{#AddinClassKey}\InprocServer32"; ValueType: string; ValueName: "ThreadingModel"; ValueData: "Both"; Check: AddinSelected
Root: HKCU; Subkey: "{#AddinClassKey}\InprocServer32"; ValueType: string; ValueName: "Class"; ValueData: "{#AddinClass}"; Check: AddinSelected
Root: HKCU; Subkey: "{#AddinClassKey}\InprocServer32"; ValueType: string; ValueName: "Assembly"; ValueData: "{#AddinAssemblyName}"; Check: AddinSelected
Root: HKCU; Subkey: "{#AddinClassKey}\InprocServer32"; ValueType: string; ValueName: "RuntimeVersion"; ValueData: "v4.0.30319"; Check: AddinSelected
Root: HKCU; Subkey: "{#AddinClassKey}\InprocServer32"; ValueType: string; ValueName: "CodeBase"; ValueData: "{code:AddinCodeBase}"; Check: AddinSelected
Root: HKCU; Subkey: "{#AddinClassKey}\InprocServer32\1.0.0.0"; ValueType: string; ValueName: "Class"; ValueData: "{#AddinClass}"; Check: AddinSelected
Root: HKCU; Subkey: "{#AddinClassKey}\InprocServer32\1.0.0.0"; ValueType: string; ValueName: "Assembly"; ValueData: "{#AddinAssemblyName}"; Check: AddinSelected
Root: HKCU; Subkey: "{#AddinClassKey}\InprocServer32\1.0.0.0"; ValueType: string; ValueName: "RuntimeVersion"; ValueData: "v4.0.30319"; Check: AddinSelected
Root: HKCU; Subkey: "{#AddinClassKey}\InprocServer32\1.0.0.0"; ValueType: string; ValueName: "CodeBase"; ValueData: "{code:AddinCodeBase}"; Check: AddinSelected
Root: HKCU; Subkey: "{#AddinClassKey}\ProgId"; ValueType: string; ValueName: ""; ValueData: "{#AddinProgId}"; Check: AddinSelected
Root: HKCU; Subkey: "{#AddinClassKey}\Implemented Categories\{{62C8FE65-4EBB-45E7-B440-6E39B2CDBF29}"; ValueType: none; Check: AddinSelected
Root: HKCU; Subkey: "Software\Classes\{#AddinProgId}"; ValueType: string; ValueName: ""; ValueData: "{#AddinClass}"; Check: AddinSelected
Root: HKCU; Subkey: "Software\Classes\{#AddinProgId}\CLSID"; ValueType: string; ValueName: ""; ValueData: "{#AddinClsid}"; Check: AddinSelected
Root: HKCU; Subkey: "Software\Microsoft\Office\Outlook\Addins\{#AddinProgId}"; ValueType: dword; ValueName: "LoadBehavior"; ValueData: "3"; Check: AddinSelected
Root: HKCU; Subkey: "Software\Microsoft\Office\Outlook\Addins\{#AddinProgId}"; ValueType: string; ValueName: "FriendlyName"; ValueData: "Job Manager"; Check: AddinSelected
Root: HKCU; Subkey: "Software\Microsoft\Office\Outlook\Addins\{#AddinProgId}"; ValueType: string; ValueName: "Description"; ValueData: "Sends a copy of the selected mail to the Job Manager app."; Check: AddinSelected
Root: HKCU; Subkey: "Software\Microsoft\Office\16.0\Outlook\Resiliency\DoNotDisableAddinList"; ValueType: dword; ValueName: "{#AddinProgId}"; ValueData: "1"; Check: AddinSelected

[Run]
Filename: "{tmp}\MicrosoftEdgeWebview2Setup.exe"; Parameters: "/silent /install"; StatusMsg: "Installing the Microsoft Edge WebView2 Runtime..."; Flags: waituntilterminated; Check: not IsWebView2Installed
Filename: "{app}\{#AppExe}"; Description: "Start Job Manager"; Flags: nowait postinstall skipifsilent

[Code]
const
  WebView2Key = 'Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}';
  OutlookAppPath = 'Software\Microsoft\Windows\CurrentVersion\App Paths\OUTLOOK.EXE';
  { The uninstall entry that Setup writes for the AppId of [Setup]. }
  UninstallKey = 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{42970D3B-0C13-493F-A3A7-4163B507DD37}_is1';
  NewVersion = '{#AppVersion}';
  { The SHA-256 of the staged LICENSE.txt. }
  LicenseHash = '{#LicenseHash}';
  AddinOutlookKey = 'Software\Microsoft\Office\Outlook\Addins\{#AddinProgId}';
  AddinResiliencyKey = 'Software\Microsoft\Office\16.0\Outlook\Resiliency\DoNotDisableAddinList';

var
  ExtensionPage: TOutputMsgMemoWizardPage;
  AddinPage: TInputOptionWizardPage;
  InstalledVersion: String;

{ -1, 0 or 1. Each dotted part counts as a number, so 1.0.10 is newer than 1.0.9. }
function CompareVersions(const Left, Right: String): Integer;
var
  RestLeft, RestRight: String;
  DotLeft, DotRight, PartLeft, PartRight: Integer;
begin
  Result := 0;
  RestLeft := Left;
  RestRight := Right;
  while (Result = 0) and ((RestLeft <> '') or (RestRight <> '')) do
  begin
    DotLeft := Pos('.', RestLeft);
    if DotLeft = 0 then
      DotLeft := Length(RestLeft) + 1;
    DotRight := Pos('.', RestRight);
    if DotRight = 0 then
      DotRight := Length(RestRight) + 1;
    PartLeft := StrToIntDef(Copy(RestLeft, 1, DotLeft - 1), 0);
    PartRight := StrToIntDef(Copy(RestRight, 1, DotRight - 1), 0);
    RestLeft := Copy(RestLeft, DotLeft + 1, Length(RestLeft));
    RestRight := Copy(RestRight, DotRight + 1, Length(RestRight));
    if PartLeft < PartRight then
      Result := -1
    else if PartLeft > PartRight then
      Result := 1;
  end;
end;

function IsUpdate: Boolean;
begin
  Result := InstalledVersion <> '';
end;

{ Setups before 1.0.4.16 stored no hash, so their update shows the license. }
function IsLicenseChanged: Boolean;
begin
  Result := IsUpdate and (GetPreviousData('LicenseHash', '') <> LicenseHash);
end;

procedure RegisterPreviousData(PreviousDataKey: Integer);
begin
  SetPreviousData(PreviousDataKey, 'LicenseHash', LicenseHash);
end;

{ The options of the installed version, from its uninstall entry. }
function WasTaskSelectedBefore(const Name: String): Boolean;
var
  Tasks: String;
begin
  Result := RegQueryStringValue(HKCU, UninstallKey, 'Inno Setup: Selected Tasks', Tasks)
    and (Pos(',' + Name + ',', ',' + Tasks + ',') > 0);
end;

function InitializeSetup: Boolean;
begin
  Result := True;
  if not RegQueryStringValue(HKCU, UninstallKey, 'DisplayVersion', InstalledVersion) then
    InstalledVersion := '';
  if IsUpdate and (CompareVersions(InstalledVersion, NewVersion) > 0) then
  begin
    SuppressibleMsgBox('Job Manager ' + InstalledVersion + ' is installed. This setup holds '
      + 'the older version ' + NewVersion + '.' + #13#10#13#10
      + 'An older version can refuse the data of a newer version, so Setup does not '
      + 'install it. Use the setup of version ' + InstalledVersion + ' or newer.',
      mbCriticalError, MB_OK, IDOK);
    Result := False;
  end;
end;

{ An update keeps the folder, and the license unless it changed. It shows the
  options and the add-in again, with the current choices. }
function ShouldSkipPage(PageID: Integer): Boolean;
begin
  Result := IsUpdate and (((PageID = wpLicense) and not IsLicenseChanged)
    or (PageID = wpSelectDir));
end;

function HasWebView2Version(RootKey: Integer; const SubKey: String): Boolean;
var
  Version: String;
begin
  Result := RegQueryStringValue(RootKey, SubKey, 'pv', Version)
    and (Version <> '') and (Version <> '0.0.0.0');
end;

function IsWebView2Installed: Boolean;
begin
  Result := HasWebView2Version(HKLM32, 'SOFTWARE\' + WebView2Key)
    or HasWebView2Version(HKCU, 'Software\' + WebView2Key);
end;

function IsBits64(const SubKey, Name: String): Boolean;
var
  Value: String;
begin
  Result := RegQueryStringValue(HKLM64, SubKey, Name, Value) and (Value = 'x64');
end;

{ 64-bit classic Outlook of Office 16, the only Outlook that loads the add-in.
  Classic Outlook registers OUTLOOK.EXE under App Paths, and the new Outlook
  does not. The app uses the same rule. }
function IsSupportedOutlookInstalled: Boolean;
begin
  Result := (RegKeyExists(HKLM64, OutlookAppPath)
      or RegKeyExists(HKLM32, OutlookAppPath)
      or RegKeyExists(HKCU, OutlookAppPath))
    and (IsBits64('SOFTWARE\Microsoft\Office\16.0\Outlook', 'Bitness')
      or IsBits64('SOFTWARE\Microsoft\Office\ClickToRun\Configuration', 'Platform'));
end;

{ The rule of FileUri in src\JobManager.Infrastructure\Outlook\FileUri.cs. The
  .NET Framework loader inside Outlook reads the CodeBase without decoding %XX,
  so the path stays raw, as RegAsm writes it. }
function FileUri(const Path: String): String;
begin
  Result := 'file:///' + Path;
  StringChangeEx(Result, '\', '/', True);
end;

{ RFC 3986 pchar without the percent-encoded form, and the slash. }
function IsUnescaped(Code: Integer): Boolean;
begin
  Result := ((Code >= Ord('a')) and (Code <= Ord('z')))
    or ((Code >= Ord('A')) and (Code <= Ord('Z')))
    or ((Code >= Ord('0')) and (Code <= Ord('9')))
    or ((Code < $80) and (Pos(Chr(Code), '-._~!$&''()*+,;=:@/') > 0));
end;

function PercentByte(Value: Integer): String;
begin
  Result := Format('%%%.2X', [Value]);
end;

{ The escaped CodeBase of earlier versions, so that this version still finds
  their registration. The setups up to 1.0.4.0 escaped a space and every
  character outside ASCII, with each UTF-16 unit on its own. The first build
  of 1.0.4.1 escaped every character outside the RFC 3986 pchar, with a
  surrogate pair as one character. Each escaped character becomes the %XX of
  its UTF-8 bytes. }
function EscapedFileUri(const Path: String; EscapeOutsidePchar: Boolean): String;
var
  I, Code, Next: Integer;
begin
  Result := 'file:///';
  I := 1;
  while I <= Length(Path) do
  begin
    Code := Ord(Path[I]);
    if Code = Ord('\') then
      Code := Ord('/');
    if EscapeOutsidePchar and (Code >= $D800) and (Code <= $DBFF)
      and (I < Length(Path)) then
    begin
      Next := Ord(Path[I + 1]);
      if (Next >= $DC00) and (Next <= $DFFF) then
      begin
        Code := $10000 + ((Code - $D800) shl 10) + (Next - $DC00);
        I := I + 1;
      end;
    end;
    if EscapeOutsidePchar and (Code >= $D800) and (Code <= $DFFF) then
      Code := $FFFD;
    if (EscapeOutsidePchar and IsUnescaped(Code))
      or (not EscapeOutsidePchar and (Code < $80) and (Code <> Ord(' '))) then
      Result := Result + Chr(Code)
    else if Code < $80 then
      Result := Result + PercentByte(Code)
    else if Code < $800 then
      Result := Result + PercentByte($C0 or (Code shr 6))
        + PercentByte($80 or (Code and $3F))
    else if Code < $10000 then
      Result := Result + PercentByte($E0 or (Code shr 12))
        + PercentByte($80 or ((Code shr 6) and $3F))
        + PercentByte($80 or (Code and $3F))
    else
      Result := Result + PercentByte($F0 or (Code shr 18))
        + PercentByte($80 or ((Code shr 12) and $3F))
        + PercentByte($80 or ((Code shr 6) and $3F))
        + PercentByte($80 or (Code and $3F));
    I := I + 1;
  end;
end;

function AddinFileIn(const Folder: String): String;
begin
  Result := AddBackslash(Folder) + 'OutlookAddin\JobManager.OutlookAddin.dll';
end;

function AddinFile: String;
begin
  Result := AddinFileIn(ExpandConstant('{app}'));
end;

function AddinCodeBase(Param: String): String;
begin
  Result := FileUri(AddinFile);
end;

{ The registration points to the add-in of the folder, in the raw form of this version or
  in an escaped form of an earlier one. }
function IsRegistrationOf(const Folder: String): Boolean;
var
  CodeBase, File: String;
begin
  File := AddinFileIn(Folder);
  Result := (Folder <> '')
    and RegQueryStringValue(HKCU,
      ExpandConstant('{#AddinClassKey}\InprocServer32'), 'CodeBase', CodeBase)
    and ((CompareText(CodeBase, FileUri(File)) = 0)
      or (CompareText(CodeBase, EscapedFileUri(File, False)) = 0)
      or (CompareText(CodeBase, EscapedFileUri(File, True)) = 0));
end;

function IsOwnRegistration: Boolean;
begin
  Result := IsRegistrationOf(ExpandConstant('{app}'));
end;

{ The folder of the installed version. The pages need it before Setup expands the app
  constant. }
function InstalledFolder: String;
begin
  if not RegQueryStringValue(HKCU, UninstallKey, 'Inno Setup: App Path', Result) then
    Result := '';
end;

function GetCurrentProcessId: Cardinal;
  external 'GetCurrentProcessId@kernel32.dll stdcall';
function ProcessIdToSessionId(ProcessId: Cardinal; var SessionId: Cardinal): Boolean;
  external 'ProcessIdToSessionId@kernel32.dll stdcall';

function IsProcessRunning(const Condition: String): Boolean;
var
  Locator, Service, Found: Variant;
begin
  try
    Locator := CreateOleObject('WbemScripting.SWbemLocator');
    Service := Locator.ConnectServer('.', 'root\CIMV2');
    Found := Service.ExecQuery(
      'SELECT ProcessId FROM Win32_Process WHERE ' + Condition);
    Result := Found.Count > 0;
  except
    Result := False;
  end;
end;

function WqlString(const Value: String): String;
begin
  Result := Value;
  StringChangeEx(Result, '\', '\\', True);
  StringChangeEx(Result, '''', '\''', True);
  Result := '''' + Result + '''';
end;

{ Each Windows user has an installation of their own. The server can outlive
  its window program for a few seconds. }
function IsAppRunning: Boolean;
begin
  Result := IsProcessRunning(
    'ExecutablePath = ' + WqlString(ExpandConstant('{app}\{#AppExe}'))
    + ' OR ExecutablePath = ' + WqlString(ExpandConstant('{app}\{#ServerExe}')));
end;

function IsOutlookRunning: Boolean;
var
  Session: Cardinal;
begin
  if ProcessIdToSessionId(GetCurrentProcessId, Session) then
    Result := IsProcessRunning(
      'Name = ''OUTLOOK.EXE'' AND SessionId = ' + IntToStr(Session))
  else
    Result := IsProcessRunning('Name = ''OUTLOOK.EXE''');
end;

{ A running program holds its file, and an Outlook that loaded the add-in holds
  the add-in file. Windows then refuses to open the file for writing. Setup
  replaces both files. }
function IsFileHeld(const Path: String): Boolean;
var
  Stream: TFileStream;
begin
  Result := False;
  if not FileExists(Path) then
    Exit;
  try
    Stream := TFileStream.Create(Path, fmOpenReadWrite or fmShareExclusive);
    Stream.Free;
  except
    Result := True;
  end;
end;

{ The box only decides the registration.
  Setup always installs the add-in files. }
function AddinSelected: Boolean;
begin
  Result := AddinPage.Values[0];
end;

{ Outlook loads the add-in at its next start. Settings in the app uses the same rule. }
function IsAddinOn: Boolean;
var
  LoadBehavior: Cardinal;
begin
  Result := RegQueryDWordValue(HKCU, AddinOutlookKey, 'LoadBehavior', LoadBehavior)
    and (LoadBehavior = 3);
end;

{ The keys and the value of outlook\uninstall.ps1. The files stay. }
procedure RemoveAddinRegistration;
begin
  RegDeleteKeyIncludingSubkeys(HKCU, AddinOutlookKey);
  RegDeleteKeyIncludingSubkeys(HKCU, 'Software\Classes\{#AddinProgId}');
  RegDeleteKeyIncludingSubkeys(HKCU, ExpandConstant('{#AddinClassKey}'));
  RegDeleteValue(HKCU, AddinResiliencyKey, '{#AddinProgId}');
end;

{ The file tests decide. WMI only names the program, because a WMI error
  answers that nothing runs. }
function RunningPrograms: String;
begin
  Result := '';
  if IsAppRunning or IsFileHeld(ExpandConstant('{app}\{#AppExe}'))
    or IsFileHeld(ExpandConstant('{app}\{#ServerExe}')) then
    Result := Result + #13#10 + '    Job Manager';
  if IsFileHeld(AddinFile) then
  begin
    if IsOutlookRunning then
      Result := Result + #13#10 + '    Outlook'
    else
      Result := Result + #13#10 + '    Outlook, or another program that uses the add-in';
  end;
end;

{ Setup never ends a program. It asks the user to close it. }
function AskToCloseRunningPrograms: Boolean;
var
  Running: String;
begin
  Result := True;
  Running := RunningPrograms;
  while Running <> '' do
  begin
    if SuppressibleMsgBox('Close these programs, then click Retry:' + #13#10 + Running,
      mbError, MB_RETRYCANCEL, IDCANCEL) = IDCANCEL then
    begin
      Result := False;
      Exit;
    end;
    Running := RunningPrograms;
  end;
end;

{ The pages only collect the choices. Setup checks the programs after the
  click on Install or Update, before it changes anything. }
function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  if AskToCloseRunningPrograms then
    Result := ''
  else
    Result := 'Setup did not change anything. Close Job Manager, and Outlook if it'
      + ' uses the add-in, then run Setup again.';
end;

procedure InitializeWizard;
var
  Explanation, State: String;
  OwnAddinOn, OtherAddinOn: Boolean;
begin
  OwnAddinOn := IsAddinOn and IsRegistrationOf(InstalledFolder);
  OtherAddinOn := IsAddinOn and not OwnAddinOn;
  Explanation := 'The add-in adds "Attach to Job Manager" to Outlook. It sends'
    + ' a copy of the selected mails to Job Manager, and the mails stay in your'
    + ' mailbox.' + #13#10#13#10
    + 'It works with 64-bit classic Outlook for Windows from Microsoft 365 or'
    + ' Office 2016, 2019, 2021 and 2024. The 32-bit edition and the new'
    + ' Outlook for Windows do not support it.' + #13#10#13#10
    + 'Setup always installs the add-in. The box decides whether it is on.'
    + ' You can turn it on or off later in Job Manager, under Settings. If'
    + ' Outlook does not show the add-in after a restart, enable Job Manager'
    + ' under File, Options, Add-ins, Manage: Disabled Items.';
  if OtherAddinOn then
    Explanation := Explanation + #13#10#13#10
      + 'Setup found another copy of the add-in, for example one from'
      + ' outlook\install.ps1. If you check the box, Setup turns on its own'
      + ' add-in in place of the other copy. Otherwise the other copy stays'
      + ' on.';
  if not IsSupportedOutlookInstalled then
    Explanation := Explanation + #13#10#13#10
      + 'Setup did not find 64-bit classic Outlook on this computer.';
  if OwnAddinOn then
    State := 'The add-in is on.'
  else if OtherAddinOn then
    State := 'Another copy of the add-in is on.'
  else
    State := 'The add-in is off.';
  Explanation := Explanation + #13#10#13#10 + 'Current state: ' + State;
  AddinPage := CreateInputOptionPage(wpSelectTasks, 'Outlook add-in',
    'Attach mails from Outlook to your applications.', Explanation, False, False);
  if OwnAddinOn then
    AddinPage.Add('Keep the Outlook add-in on')
  else
    AddinPage.Add('Turn on the Outlook add-in');
  AddinPage.Values[0] := OwnAddinOn;

  if not IsUpdate then
  begin
    ExtensionPage := CreateOutputMsgMemoPage(wpInfoAfter,
      'Add the Chrome extension',
      'The extension sends job ads from Chrome to Job Manager.',
      'Chrome adds an extension from a folder only when you do it yourself. Do these steps once:',
      '');
    Exit;
  end;

  if CompareVersions(InstalledVersion, NewVersion) = 0 then
    WizardForm.WelcomeLabel2.Caption := 'This will install Job Manager ' + NewVersion
      + ' again, over the same version.'
  else
    WizardForm.WelcomeLabel2.Caption := 'This will update Job Manager ' + InstalledVersion
      + ' to ' + NewVersion + '.';
  WizardForm.WelcomeLabel2.Caption := WizardForm.WelcomeLabel2.Caption + #13#10#13#10
    + 'Your data and the folder stay as they are.';
  if IsLicenseChanged then
    WizardForm.WelcomeLabel2.Caption := WizardForm.WelcomeLabel2.Caption
      + ' The license of Job Manager changed, so the next page shows it.'
      + ' The pages after it show the options and the Outlook add-in with'
      + ' your current choices.'
  else
    WizardForm.WelcomeLabel2.Caption := WizardForm.WelcomeLabel2.Caption
      + ' The next pages show the options and the Outlook add-in with your'
      + ' current choices.';
  WizardForm.WelcomeLabel2.Caption := WizardForm.WelcomeLabel2.Caption
    + ' Setup changes nothing before you click Update.'
    + #13#10#13#10 + 'Click Next to continue, or Cancel to exit Setup.';
  ExtensionPage := CreateOutputMsgMemoPage(wpInfoAfter,
    'Update the Chrome extension',
    'Chrome keeps the extension from the folder of Job Manager.',
    'Chrome loads the new files of the extension after one of these steps:',
    '');
end;

procedure CurPageChanged(CurPageID: Integer);
begin
  if (CurPageID = ExtensionPage.ID) and IsUpdate then
    ExtensionPage.RichEditViewer.Lines.Text :=
      '- In Chrome, open chrome://extensions and click the reload button of Send to Job'
      + ' Manager.' + #13#10 +
      '- Or close Chrome and start it again.' + #13#10 + #13#10 +
      'If Chrome has the extension from another folder, remove that copy, and load this folder'
      + ' with Load unpacked:' + #13#10 +
      '    ' + ExpandConstant('{app}\extension')
  else if CurPageID = ExtensionPage.ID then
    ExtensionPage.RichEditViewer.Lines.Text :=
      '1. In Chrome, open chrome://extensions.' + #13#10 +
      '2. Turn on Developer mode in the top-right corner.' + #13#10 +
      '3. Click Load unpacked and select this folder:' + #13#10 +
      '    ' + ExpandConstant('{app}\extension') + #13#10 + #13#10 +
      'If Chrome already has the extension from another folder, remove that copy first.'
  else if (CurPageID = wpReady) and IsUpdate then
  begin
    WizardForm.ReadyLabel.Caption := 'Setup is now ready to update Job Manager to '
      + NewVersion + '.';
    WizardForm.NextButton.Caption := '&Update';
  end
  else if (CurPageID = wpFinished) and IsUpdate then
    WizardForm.FinishedLabel.Caption := 'Setup updated Job Manager to ' + NewVersion + '.';
end;

{ A cleared box turns off the add-in of the program folder. An add-in that
  outlook\install.ps1 registered for another folder stays as it is. }
procedure CurStepChanged(CurStep: TSetupStep);
begin
  if (CurStep = ssPostInstall) and not AddinSelected and IsOwnRegistration then
    RemoveAddinRegistration;
end;

function UpdateReadyMemo(Space, NewLine, MemoUserInfoInfo, MemoDirInfo, MemoTypeInfo,
  MemoComponentsInfo, MemoGroupInfo, MemoTasksInfo: String): String;
var
  Addin: String;
  Own, OtherAddinOn: Boolean;
begin
  Own := IsOwnRegistration;
  OtherAddinOn := IsAddinOn and not Own;
  if AddinSelected and IsAddinOn and Own then
    Addin := 'Install the add-in, and keep it on'
  else if AddinSelected and OtherAddinOn then
    Addin := 'Install the add-in, and turn it on in place of the other copy'
  else if AddinSelected then
    Addin := 'Install the add-in, and turn it on'
  else if Own and IsAddinOn then
    Addin := 'Install the add-in, and turn it off'
  else if OtherAddinOn then
    Addin := 'Install the add-in, and leave the other copy on'
  else
    Addin := 'Install the add-in, and leave it off';
  Result := MemoDirInfo;
  if MemoTasksInfo <> '' then
    Result := Result + NewLine + NewLine + MemoTasksInfo;
  Result := Result + NewLine + NewLine + 'Outlook add-in:' + NewLine + Space + Addin;
end;

function InitializeUninstall: Boolean;
begin
  Result := AskToCloseRunningPrograms;
end;

{ Removes a registration of the add-in of the program folder, also one that Settings
  wrote. A registration of another copy, for example of outlook\install.ps1, stays. }
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if (CurUninstallStep = usUninstall) and IsOwnRegistration then
    RemoveAddinRegistration;
end;
