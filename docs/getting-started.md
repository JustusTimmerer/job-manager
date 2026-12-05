# Install and run Job Manager

[Windows](#windows) · [Ubuntu or Debian](#ubuntu-or-debian) · [Linux AppImage](#linux-appimage) · [Your first application](#your-first-application)

## Install with the setup

Choose the download for your system under **Assets** on the [latest release](https://github.com/JustusTimmerer/job-manager/releases/latest).

### Windows

1. On Windows 10 or 11 (x64), open `JobManager-Setup-<version>.exe`. The installer is unsigned, so Windows may show a SmartScreen prompt.
2. Accept the license and choose an installation folder. You can also add a desktop shortcut, start Job Manager with Windows, and enable the [classic Outlook add-in](#install-the-outlook-add-in).
3. Click **Install**, then start Job Manager from the last page of the installer or from the Start menu.

The installer sets up Job Manager for your Windows user and installs the Microsoft Edge WebView2 Runtime if needed. Your data lives in `%LOCALAPPDATA%\JobManager`. Uninstalling Job Manager from **Installed apps** keeps that data and turns off its Outlook add-in.

### Ubuntu or Debian

1. Download `job-manager_<version>_amd64.deb`.
2. Open a terminal in the download folder and install the file with apt. For example, for version 1.0.5.3 run `sudo apt install ./job-manager_1.0.5.3_amd64.deb`. Apt installs the libraries Job Manager needs.
3. Open **Job Manager** from the applications menu. If the window doesn't open, run `job-manager` in a terminal to see the startup message.

Your data lives in `~/.local/share/JobManager`. Removing the package with `sudo apt remove job-manager` keeps your data and the Chrome extension in your Documents folder.

### Linux AppImage

Use the x86-64 Linux AppImage on Fedora or Bazzite. It uses the system's GTK 3, WebKitGTK 4.1, ICU, and OpenSSL 3 libraries. On Fedora Workstation 45, you can install the required libraries with `sudo dnf install webkit2gtk4.1 libicu openssl3-libs`.

Download the AppImage, open a terminal in the download folder, and make the file executable. Run it with `--install-user` to add it to your applications menu. Use the name of the file you downloaded. For example, for version 1.0.5.3 run these commands.

```sh
chmod +x JobManager-1.0.5.3-x86_64.AppImage
./JobManager-1.0.5.3-x86_64.AppImage --install-user
```

Open **Job Manager** from the applications menu. The AppImage installs under `~/.local/opt/job-manager`.

## Your first application

Open Job Manager and click **+ New application** to enter a vacancy. A new database also has one fictional application you can edit or delete.

To save an ad from a job site, set up [Firefox](#install-the-firefox-add-on) or [Chrome](#install-the-chrome-extension). Leave Job Manager open, right-click the ad, and select **Send to Job Manager**. Review the details in Job Manager and click **Save**. You can attach mail later with [Thunderbird](#install-the-thunderbird-add-in) or [classic Outlook](#install-the-outlook-add-in). The [user guide](user-guide.md) covers tracking stages, interviews, and reminders.

## Install the Firefox add-on

Open [Send to Job Manager on Mozilla Add-ons](https://addons.mozilla.org/addon/send-to-job-manager/) and choose **Add to Firefox**. The add-on works with Firefox 140 or later, including the Firefox Flatpak.

When you send an ad, the add-on shares the page address and the ad text with Job Manager on the same computer. Firefox lists these as *browsing activity* and *website content*.

## Install the Chrome extension

1. To use the bundled extension, open **Settings → Chrome extension** in Job Manager and click **Copy path**. For a separate copy, download `send-to-job-manager-chrome-<version>.zip` from the [latest release](https://github.com/JustusTimmerer/job-manager/releases/latest) and extract it to a folder you will keep.
2. In Chrome, open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the folder from Settings or the extracted folder containing `manifest.json`. To use the toolbar button, pin **Send to Job Manager** in Chrome.

On Windows, the default extension folder is `%LOCALAPPDATA%\Programs\JobManager\extension`. On Linux, Job Manager copies the extension to `Job Manager/extension` in your Documents folder when it starts, so Chrome installed through Flatpak can open it. Keep your own files elsewhere because Job Manager replaces this copy when it updates the extension.

## Install the Thunderbird add-in

1. Download `send-mail-to-job-manager-<version>.xpi` from the [latest release](https://github.com/JustusTimmerer/job-manager/releases/latest).
2. In Thunderbird 128 or later, open the menu **≡ → Add-ons and Themes**. Open the gear menu and choose **Install Add-on From File**.
3. Select the downloaded `.xpi` file and click **Add**.

Start Job Manager. In Thunderbird, select one or more messages, right-click, and choose **Send to Job Manager**. You can also use the toolbar button in an open message. Job Manager opens a dialog for each message so you can choose its application. The original messages stay in your mailbox.

Thunderbird asks for permission to read the selected messages and your account addresses. The add-in uses your addresses and the Sent folder to tell sent mail from received mail. It sends a copy of each message and your addresses to Job Manager on your computer. Job Manager uses the addresses only for that message. If a message could not be delivered, Thunderbird shows a notification. If Job Manager is closed, start it and send the message again.

To update the add-in, install the newer `.xpi` the same way. To remove it, click **Remove** next to **Send to Job Manager** in **Add-ons and Themes**.

## Install the Outlook add-in

The Windows installer includes the add-in for 64-bit classic Outlook from Microsoft 365 or Office 2016, 2019, 2021, and 2024. Select **Turn on the Outlook add-in** during setup, or open **Settings → Outlook add-in** in Job Manager and click **Turn on**. Restart Outlook after turning the add-in on or off.

With Job Manager running, right-click a message in Outlook and select **Job Manager: Attach**, or use **Attach to Job Manager** on the Home tab. Job Manager opens a copy of the message so you can link it to an application. You can attach meeting requests the same way. The add-in leaves replies to invitations up to you.

If Settings shows **Not available**, check that 64-bit classic Outlook is installed and run the Job Manager installer again if the add-in files are missing. If the button is missing after you restart Outlook, check **File → Options → Add-ins → Manage → Disabled Items**. On Linux, use the [Thunderbird add-in](#install-the-thunderbird-add-in).

## Update Job Manager

Close Job Manager, then download the package for your system from the [latest release](https://github.com/JustusTimmerer/job-manager/releases/latest).

- **Windows.** Run the new installer. It keeps your installation folder and shows your current choices, including the Outlook add-in. Click **Update** and close Outlook if the installer asks.
- **Ubuntu or Debian.** Install the newer `.deb` with apt as in the [installation steps](#ubuntu-or-debian).
- **Linux AppImage.** Run the new AppImage with `--install-user` as in the [installation steps](#linux-appimage).

An update keeps your applications, mail, and settings. Version 1.0.5.0 removed your own mail addresses from settings. If you upgrade from a version that stored them, the backup made before the update preserves the old database.

After a Chrome extension update, open `chrome://extensions` and reload **Send to Job Manager**, or restart Chrome. On Linux, start Job Manager first so it copies the new extension. Firefox updates the Mozilla add-on when automatic updates are enabled. The Thunderbird add-in can be updated separately from the desktop app.

## What works only on Windows

The Outlook add-in needs classic Outlook for Windows. The window title bar follows the app's light or dark theme on Windows. On Linux, your desktop sets the title bar color.

Job Manager opens web links in your default browser. Opening an original mail file needs a program that handles its file type. If your Linux desktop has no program for Outlook `.msg` files, use **Save** to keep a copy.
