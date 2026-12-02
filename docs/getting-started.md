# Install and run Job Manager

[Requirements](#requirements) · [Build and start the app](#build-and-start-the-app) · [Install with the setup](#install-with-the-setup)

## Requirements

To build the app, you need the .NET 10 SDK and Node.js 22.13 or a later 22 version, Node.js 24, or Node.js 26 or later. The file `frontend/.nvmrc` names the Node version that the project uses. For the window program, you need Rust. On Windows, install it with `winget install Rustlang.Rustup`. Rust on Windows also needs the Visual Studio Build Tools with the workload "Desktop development with C++". The file `shell/rust-toolchain.toml` names the Rust version, and rustup installs it at the first build. On Linux, the window program is built in a container, so you need Podman or Docker instead of Rust. To save job ads, you need Google Chrome, or Firefox 140 or later. To send mails from Thunderbird, you need Thunderbird 128 or later.

On Windows:

- Windows 10 or 11
- Microsoft Edge WebView2 Runtime (Windows 10 and 11 usually include it)
- Classic Outlook (Microsoft 365 desktop), only for the optional Outlook add-in. The new Outlook does not support this kind of add-in.

The execution policy of PowerShell decides whether the scripts of this repository can run. The default policy of Windows 10 and 11 refuses every script. If PowerShell says that running scripts is disabled, run this command in the same PowerShell window first. It allows scripts for this window only:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
```

On Linux, the window needs WebKitGTK 2.40 or later with its 4.1 interface, GTK 3.24, and glibc 2.34 or later. Ubuntu 22.04, Debian 12 and newer systems have them. On Ubuntu or Debian, install the libraries with this command:

```
sudo apt install libwebkit2gtk-4.1-0 libgtk-3-0
```

If a library is missing, the program does not start. The system writes the name of the missing library to the standard error output, so start `job-manager` in a terminal to see it.

## Build and start the app

1. Open a terminal in the repository folder.
2. Run the command for your platform. The build also installs the frontend packages and builds the UI.

   On Windows, build the server and the window program, and copy the window program next to the server:

   ```
   dotnet publish src/JobManager -c Release -o publish
   cargo build --release --locked --manifest-path shell/Cargo.toml
   copy shell\target\release\job-manager.exe publish\JobManager.exe
   ```

   On Linux, build the server, and build the window program in a container with PowerShell 7:

   ```
   dotnet publish src/JobManager -c Release -r linux-x64 --self-contained -o publish
   pwsh shell/build-linux.ps1 -Out publish
   ```

3. Start `publish\JobManager.exe` on Windows or `publish/job-manager` on Linux.

The extension can only send job ads while the app runs. To start the app with Windows, put a shortcut to `JobManager.exe` in your Startup folder. To open the Startup folder, press Win+R and type `shell:startup`. On Linux, add `publish/job-manager` to the autostart programs of your desktop.

`shell/build-linux.ps1` uses Podman, or Docker if Podman is missing. Before it builds the window program, it runs rustfmt, clippy, and the unit tests of the window program, and clippy for Windows. A finding of one of them stops the build. The container is Ubuntu 22.04, so the program runs on that system and on newer ones.

## Install with the setup

The setup and the Linux package contain the app and everything it needs. You do not need the .NET SDK or Node.js for them. When a packaged release is available, download it from the [Releases page](https://github.com/JustusTimmerer/job-manager/releases). To run a source checkout, follow [Build and start the app](#build-and-start-the-app). To make them yourself, see [Build the installers](development.md#build-the-installers).

On Windows:

1. Start `JobManager-Setup-<version>.exe`, for example `JobManager-Setup-1.0.4.0.exe`. The setup has no signature yet, so Windows can show "Windows protected your PC". In that case, click More info and then Run anyway.
2. Accept the license, and keep or change the folder.
3. Choose the options: a desktop shortcut, and the start of the app with Windows.
4. On the page "Outlook add-in", choose whether the add-in is on. It works with 64-bit classic Outlook for Windows from Microsoft 365 or Office 2016, 2019, 2021 and 2024. The 32-bit edition and the new Outlook for Windows do not support it. The setup always installs the add-in, and the box only decides whether it is on. In a first install, the box "Turn on the Outlook add-in" is clear. Above the box, the page shows the current state of the add-in. Later, you can turn the add-in on or off in Settings, see [Install the Outlook add-in](#install-the-outlook-add-in).
5. Click Install. The pages before only collect your choices, and the setup changes nothing before this click. If Job Manager runs, the setup asks you to close it. If Outlook uses the add-in files that the setup replaces, the setup asks you to close Outlook too. It never closes them itself. If you click Cancel in this message, the setup stops without a change.
6. Before the last page, the setup shows the steps for the Chrome extension.

The setup installs the app for your Windows user into `%LOCALAPPDATA%\Programs\JobManager`, and the add-in into its folder `OutlookAddin`. It needs no administrator rights. If the Microsoft Edge WebView2 Runtime is missing, the setup installs it. Your data stays in `%LOCALAPPDATA%\JobManager`. To update the app, see [Update Job Manager](#update-job-manager). To remove it, uninstall Job Manager in the list of installed apps of Windows. The uninstall also turns off the add-in of the program folder. A removal never changes your data. An update keeps your applications, mails and settings, with one exception in 1.0.5.0, see [Update Job Manager](#update-job-manager).

If you installed the add-in with `outlook\install.ps1` before, the page "Outlook add-in" says that another copy of the add-in is on. The box is then clear. If you leave the box clear, the registration of `outlook\install.ps1` stays. If you check the box, the setup takes over the registration of the add-in. Do not run `outlook\uninstall.ps1` afterwards, because it also removes the registration of the setup. The old copy in `%LOCALAPPDATA%\JobManager\OutlookAddin` is then unused. Close Outlook before you delete it.

On Bazzite x86-64, download the AppImage, make it executable, and run it with
`--install-user` to add Job Manager to the applications menu. It installs under
`~/.local/opt/job-manager` and uses the system WebKitGTK 4.1 library.

On Ubuntu 24.04 or Debian:

1. Install the package, for example `sudo apt install ./job-manager_1.0.4.0_amd64.deb`. Apt also installs WebKitGTK and the other libraries that the app needs.
2. Start Job Manager from the menu of your desktop, or run `job-manager`.
3. Load the Chrome extension from the folder `Job Manager/extension` in your Documents folder, for example `~/Documents/Job Manager/extension`, as [Install the Chrome extension](#install-the-chrome-extension) describes. Job Manager copies the extension there when it starts. For Firefox, install the add-on, as [Install the Firefox add-on](#install-the-firefox-add-on) describes.

Your data stays in `~/.local/share/JobManager`. To remove the app, run `sudo apt remove job-manager`. The data and the copy of the extension in your Documents folder stay.

## Update Job Manager

Download the newer version from the [Releases page](https://github.com/JustusTimmerer/job-manager/releases).

On Windows, close Job Manager and start the setup of the newer version. The setup finds the installed version and says, for example, "This will update Job Manager 1.0.4.0 to 1.0.5.0". It keeps the folder of the first install, so it skips that page. If the license changed since the installed version, it shows the license page again. It shows the options and the page "Outlook add-in" with your current choices, and you can change them. The add-in page shows the current state of the add-in, also after a change in Settings. If the add-in of the program folder is on, the box "Keep the Outlook add-in on" is checked. If you clear the box, the setup turns the add-in off. If the add-in is off, the box "Turn on the Outlook add-in" is clear. The files of the add-in stay in the program folder, so you can turn it on again in Settings. The setup does these steps only after you click Update. If Job Manager runs, the setup asks you to close it. If Outlook uses the add-in, the setup asks you to close Outlook too, because the update replaces the files of the add-in. On the last page, "Start Job Manager" is checked.

An older setup does not install over a newer version. It shows a message and stops, because an older version can refuse the data of a newer version. The setup of version 1.0.0 does not have this check yet.

On Ubuntu 24.04 or Debian, close Job Manager and install the newer package over the old one, for example `sudo apt install ./job-manager_1.0.4.0_amd64.deb`. Apt replaces the program. When you start Job Manager again, it replaces its copy of the extension with the new files.

An update keeps your applications, mails and settings. The update to 1.0.5.0 deletes the own mail addresses that earlier versions saved, because the app no longer uses them. The backup before the update keeps them. After an update, Chrome still runs the old files of the extension. Open `chrome://extensions` and click the reload button of Send to Job Manager, or close Chrome and start it again. On Linux, start Job Manager first. Firefox does not update the add-on by itself. Install the file of the newer version, as [Install the Firefox add-on](#install-the-firefox-add-on) describes.

An update of the app does not update the Thunderbird add-in. If you installed the add-in from a file, pack it again and install the new file, as [Install the Thunderbird add-in](#install-the-thunderbird-add-in) describes.

## What works only on Windows

These parts use Windows features and do nothing on Linux:

- The Outlook add-in. On Linux, use the Thunderbird add-in, see [Install the Thunderbird add-in](#install-the-thunderbird-add-in).
- The title bar color. On Windows, the title bar follows the light or dark theme of the app. On Linux, the desktop decides the title bar.

The app opens web links, for example a job ad link, in your default browser. On Linux it uses `xdg-open` for this. The Open original mail button needs a program for the mail file type. Linux usually has no program for Outlook `.msg` files. Use the Save button to keep a copy instead.

## Install the Chrome extension

1. In Chrome, open `chrome://extensions`.
2. Turn on Developer mode in the top-right corner.
3. Click Load unpacked and select the `extension` folder. Settings in Job Manager (the gear button) shows this folder, with a button that copies its path.
4. Optional: pin the extension to the toolbar to get a one-click button.

Which folder Chrome loads depends on how you got Job Manager:

- On Windows, the setup installs the extension into the program folder, for example `%LOCALAPPDATA%\Programs\JobManager\extension`.
- On Linux, a Chrome from Flatpak cannot read the program folder `/opt/job-manager`. So at each start, Job Manager copies the extension to `Job Manager/extension` in your Documents folder. It finds the Documents folder as your desktop names it, for example `~/Dokumente` on a German system, and uses `~/Documents` if the desktop names none. If the copy is missing or a file in it differs from the installed extension, Job Manager deletes the folder and copies the extension again. So keep no own files in this folder. If the copy fails, Job Manager starts anyway and Settings shows the folder in the program folder.
- In a build from the repository, select the `extension` folder of the repository.

## Install the Firefox add-on

The add-on needs Firefox 140 or later. It also works in the Firefox Flatpak. The add-on is not listed on addons.mozilla.org, so you install it from a file:

1. Download `send-to-job-manager-firefox-<version>.xpi` from the [Releases page](https://github.com/JustusTimmerer/job-manager/releases).
2. In Firefox, open `about:addons`.
3. Click the gear button and select Install Add-on From File.
4. Select the file that you downloaded.
5. Firefox lists the permissions and the data that the add-on sends. Click Add.
6. Optional: pin the add-on to the toolbar to get a one-click button. Click the Extensions button in the toolbar, then the gear button next to Send to Job Manager, then Pin to Toolbar.

The add-on sends the address and the text of the page to Job Manager. Firefox calls this data browsing activity and website content. The add-on sends it only to the app on your computer, on port 47811. Firefox does not apply a host permission that names a port, so it treats each job ad as a request from another origin and asks the app first with a preflight request. Job Manager answers this preflight for Firefox add-ons, but only on its two routes for add-ons, `POST /api/captures` and `POST /api/mail-imports`.

## Install the Thunderbird add-in

The add-in works with Thunderbird 128 or later on Windows and Linux. It is meant for the Thunderbird add-on site, addons.thunderbird.net. Once it is available there, install it from that site. Until then, pack it yourself and install the file:

1. In PowerShell, run `thunderbird\pack.ps1`. On Linux, run `pwsh thunderbird/pack.ps1`. The script writes the file `thunderbird/out/send-mail-to-job-manager-<version>.xpi`. If PowerShell refuses to run scripts, see the execution policy under Requirements.
2. In Thunderbird, open the menu ≡ and select Add-ons and Themes.
3. Click the gear button and select Install Add-on From File.
4. Select the `.xpi` file and click Add.

To update an add-in that you installed from a file, pack it again and install the new file the same way. To remove the add-in, click Remove next to Send to Job Manager in Add-ons and Themes.

To send a mail, start Job Manager. In Thunderbird, right-click one or more mails in the list and select Send to Job Manager. You can also click Send to Job Manager in the toolbar of an open mail. The add-in sends a copy of each mail as an `.eml` file. The original mails stay in your mailbox. Job Manager shows a dialog for each mail, as for a mail from Outlook.

If a mail does not reach Job Manager, Thunderbird shows a notification:

- Job Manager is not running: start Job Manager and try again.
- Job Manager does not answer: Job Manager stopped during the send. The notification names the mails that were not sent. Send them again after you start Job Manager.
- Job Manager did not take some mails: the notification names each mail and the reason, for example a file that is not a mail.

The add-in asks for these permissions:

| Permission | Why |
| --- | --- |
| `menus` | It adds the entry Send to Job Manager to the right-click menu of the mail list. |
| `messagesRead` | It reads the selected mails and their source. |
| `accountsRead` | It reads your own addresses and finds mails in the Sent folder, to tell sent mails from received ones. It sends your addresses with each mail, and Job Manager uses them only for that mail. |
| `notifications` | It tells you when a mail did not reach Job Manager. |
| Host `http://127.0.0.1:47811/*` | It lets the add-in send the mails to the app on your computer. Thunderbird does not apply a permission with a port by itself, so the app answers the check that Thunderbird sends before each mail, see [Security](development.md#security). |

The add-in always sends the mails to port 47811, the port of the app. It sends data to no other address.

## Install the Outlook add-in

The setup always installs the add-in into the program folder. Its page "Outlook add-in" decides whether the add-in is on, see [Install with the setup](#install-with-the-setup). After the install, you turn the add-in on or off in Job Manager. Open Settings, go to the section "Outlook add-in", and click Turn on or Turn off. The section names the supported Outlook versions and shows whether the add-in is on. If Job Manager does not find 64-bit classic Outlook, the section says so. Outlook loads or unloads the add-in at its next start, so restart Outlook after a change. If Outlook does not show the add-in after a restart, Outlook disabled it, for example after a crash. Then enable Job Manager in Outlook under File, Options, Add-ins, Manage: Disabled Items. Job Manager writes the same registry values as the setup and `outlook\install.ps1`, for your Windows user only.

On Linux there is no classic Outlook, so the section shows "Not available" and no button. Without the add-in files in the program folder, as in a build from source, the section shows "Not available" with these notes:

- For an installation from the setup, it asks you to run the setup again.
- For a build from source, it asks you to install the add-in with `outlook\install.ps1`. If another copy of the add-in is registered, it leaves out this step.
- If Outlook still has the add-in of this program registered, it offers Turn off.
- If another copy of the add-in is registered, for example from `outlook\install.ps1`, it names that copy and offers no button.

With the add-in files in the program folder, the section shows whether the add-in is on, and offers Turn on or Turn off. If another copy of the add-in is registered, the section names it and offers only Turn on, which replaces that copy. Settings never turns off another copy.

The steps below are for a build from source. The add-in works with 64-bit classic Outlook. You do not need administrator rights.

1. Close Outlook.
2. In PowerShell, run `outlook\install.ps1`. If PowerShell refuses to run scripts, see the execution policy under Requirements.
3. Start Outlook.

After the restart, right-click a mail and select Job Manager: Attach. You can also use the Attach to Job Manager button on the Home tab, or in the toolbar of an open mail. The add-in sends a copy of the selected mails to Job Manager. The original mails stay in your mailbox. The add-in also accepts meeting requests, for example an interview invitation, and only stores a copy. It never answers them.

To see the changes of the install script without making them, run `outlook\install.ps1 -WhatIf`. To remove the add-in, run `outlook\uninstall.ps1` and restart Outlook.

If Job Manager does not run, the add-in shows a message. Start Job Manager and try again.

The add-in sends the mails to port 47811, the port of the app. If the environment of Outlook has the variable `JOBMANAGER_PORT`, the add-in uses that port instead, with the same rule as the app. If the value is not a number from 1 to 65535, the add-in shows a message and sends nothing. The variable is for tests with a development instance. Do not set it for your Windows user, because the app reads the same variable.
