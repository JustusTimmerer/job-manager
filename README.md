# Job Manager

Job Manager is a desktop app for Windows and Linux that tracks your job applications. You save a job ad from Chrome or Firefox with a right-click. The app keeps each application, its status, and its status history in a local SQLite database.

You can use Job Manager for free for your own job search and for any noncommercial purpose. Commercial use needs a separate license from Justus Timmerer. The section [License](#license) tells you more.

A new desktop database starts with one fictional application, **Product Designer (sample)** at **Example Workshop**. You can edit or delete it like any other application. Once deleted, it stays deleted.

## How it works

The repository has these parts:

- `src/JobManager.Application`, `src/JobManager.Infrastructure`, and `src/JobManager.Domain` are the C# .NET 10 server. The server runs on `http://127.0.0.1:47811` and runs on Windows and Linux. `JobManager.Application` provides the API. `JobManager.Infrastructure` reads and writes the SQLite database and reads mail files. `JobManager.Domain` holds the data model and its rules.
- `src/JobManager` builds the server program `JobManager.Server`. It runs the server and serves the React UI.
- `shell` is the desktop program, written in Rust with [Tauri](https://tauri.app). It is `JobManager.exe` on Windows and `job-manager` on Linux. It starts the server, waits until the server answers, and opens a window with the React UI from the server. The window shows the UI in WebView2 (the Edge browser control) on Windows and in WebKitGTK on Linux. The page in the window gets no functions of Tauri. When you close the window, the program stops the server. If the program ends in another way, the server ends by itself. A second start of the program brings the open window to the front.
- `frontend` is the React UI, built with Vite and TypeScript.
- `extension` is the browser extension. It reads the job ad on the current page and sends it to the app. Chrome loads this folder as it is. Its `manifest.json` is the manifest for Chrome.
- `firefox` builds the Firefox add-on from the `extension` folder. It writes the manifest for Firefox and adds `namespace.js`, the one script that only Firefox needs.
- `outlook` is the add-in for classic Outlook. It sends a copy of the selected mail to the app.
- `thunderbird` is the add-in for Thunderbird. It sends a copy of the selected mail to the app.

Most job sites publish structured job data for search engines (schema.org JobPosting). The extension reads the company, title, location, employment type, salary, and description from this data. If a page has no such data, the extension uses these fallbacks:

- The title comes from the page heading.
- The company comes from a company link in the breadcrumb or from "bei Company" in the page summary. A page title such as "Job | Company | Site" also works.
- The location comes from German postal codes with the city, for example "20354 Hamburg". If an ad has several locations, the extension lists all of them, also those in a collapsed list.
- The employment type comes from words such as Vollzeit or Teilzeit in the page summary or in short labels.
- The description is the largest block of text on the page. The page text also replaces a description in the job data that is only a short teaser.

If you select text before you right-click, the selected text becomes the description. Always make sure that the fields are correct before you save.

After the extension sends a job ad, the app comes to the front and shows a form with the data filled in. Nothing is saved until you click Save.

## Status and stage

Each application has a status and a stage. The status tells whether the application is still open:

- Bookmarked: you saved the ad, but you did not apply yet.
- In progress: the application runs.
- Accepted: you signed a contract.
- Not applied: you read the ad and decided not to apply.
- Rejected: the company turned you down.

The stage tells how far the application got: Applied, 1st interview, 2nd interview, Assessment, On-site interview, or Offer. A new application has no stage. You set the stage yourself in the Stage column or in the application dialog. The Stage column shows one bar per stage, filled up to the reached stage, in the color of the status. A rejected application thus still shows how far it got.

The app records every change of the status and of the stage with a timestamp. An application in progress can wait 14 days or longer without a stage or at the stage Applied. In that case, the list shows a "No reply" hint.

## Sort, filter, and resize the list

- Click a column name to sort. The first click sorts ascending, the second descending, and the third returns to the default order (newest status change first).
- Click the filter icon next to a column name to filter. Text columns show a list of values with checkboxes. Date columns show a date range.
- Drag the right edge of a column header to change the width. Double-click the edge to reset the width.

The status tabs above the list set the Status filter. The app saves the sort order and the column widths in the database, so they come back after a restart. The app does not save filters. After a restart, the list shows all applications.

## Light and dark mode

To choose the colors, click the gear button in the top bar. Under Appearance, select System, Light, or Dark. System follows the light or dark setting of the computer. The app saves your choice in the database. On Windows, the window title bar uses the same colors. On Linux, the dropdown lists do.

## Preferred locations

Many ads name several locations. To choose which locations you care about, click the gear button in the top bar and add your preferred locations, for example Hamburg or Remote. The list always shows matching locations first and marks them with a pin. The other locations of an ad hide behind a +N button. Hover over the button to see them, or click it to show them in the list.

A preferred location matches whole words and ignores upper and lower case. "Hamburg" matches "Hamburg (DE)", "20354 Hamburg", and "Hamburg-Altona", but not "Hamburger Hafen". "München" also matches "Muenchen". Use * as a wildcard, for example "Frank*".

To enter several locations in one application, separate them with a slash, for example "Hamburg / Berlin". The Location filter lists each location on its own.

The list shows German locations without country and state. "Hamburg, DE", "Hamburg (DE)", and "Hamburg, Hamburg, DE" all show as "Hamburg" and count as one location in the filter. Locations in other countries keep the country, for example "Wien (AT)". The stored text does not change.

## Communication

Each application has a Communication tab. The tab shows a timeline with mails, phone calls, video interviews, on-site interviews, notes, and reminders. Upcoming entries and open reminders are at the top. The history follows, newest first.

To add an entry by hand, click one of the buttons at the top of the tab, for example + Phone call. To add a mail, use one of these ways:

- In Outlook, right-click the mail and select Job Manager: Attach. You can also select the mail and click Attach to Job Manager on the Home tab.
- In Thunderbird, right-click the mail and select Send to Job Manager. You can also click Send to Job Manager in the toolbar of an open mail.
- Drag the mail from Outlook, or a `.msg` or `.eml` file, onto the Communication tab.
- Click Import mail file and select a `.msg` or `.eml` file.

A mail from Outlook or Thunderbird, or a mail file dropped on the main window, opens a dialog. The dialog suggests the application that the mail most likely belongs to. The suggestion uses earlier mails with the same address, the sender's domain, and the company name in the subject. You can also change the status of the application in the same step. If you click Later, the mail waits in the top bar until you decide. Job Manager keeps a waiting mail only in memory and does not save it. If Job Manager closes, for example at a restart of Windows, the waiting mail is gone. Then add the mail again.

A mail is either received or sent by you. The Outlook add-in and the Thunderbird add-in tell Job Manager which one: a mail in the Sent folder, or from one of your Outlook accounts or Thunderbird identities, is sent by you. The add-ins also send your own addresses with each mail. Job Manager uses them only for that mail, to leave your own address out of the suggestion, and does not save them. A mail file that you drop or import counts as received. If you sent it, select Sent by me under Mail direction in the dialog, or change Direction in the entry later.

Job Manager stores the text of the mail and a copy of the original file, with its attachments. The original mail stays in your mailbox. The Open original mail button shows the copy in your mail program. Job Manager never sends, answers, or forwards mails, and it never accepts or declines meeting requests. Do all of that in your mail program.

When you show a mail as Formatted, Job Manager blocks images from the internet. Senders often use such images to learn the time at which you opened the mail.

## Calendar and reminders

The Calendar view shows phone calls, interviews, and reminders of all applications in a month grid. The Upcoming list next to it shows the next 30 days and all reminders that are not done. Click a day to add an entry on that day. Click an entry to open it in its application.

In the application list, a small marker next to the company shows that something is due. Hover over the marker to see what is due. Red means an overdue reminder. Yellow means a reminder or an interview today. Blue means a call or an interview in the next 7 days. Click the marker to open the entry. To clear a reminder, select Done in the timeline or in the Upcoming list.

## Requirements

To build the app, you need the .NET 10 SDK and Node.js 22.12 or a later 22 version, Node.js 24, or Node.js 26 or later. The file `frontend/.nvmrc` names the Node version that the project uses. For the window program, you need Rust. On Windows, install it with `winget install Rustlang.Rustup`. Rust on Windows also needs the Visual Studio Build Tools with the workload "Desktop development with C++". The file `shell/rust-toolchain.toml` names the Rust version, and rustup installs it at the first build. On Linux, the window program is built in a container, so you need Podman or Docker instead of Rust. To save job ads, you need Google Chrome, or Firefox 140 or later. To send mails from Thunderbird, you need Thunderbird 128 or later.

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

## Install with the setup

The setup and the Linux package contain the app and everything it needs. You do not need the .NET SDK or Node.js for them. Download them from the [Releases page](https://github.com/JustusTimmerer/job-manager/releases). To make them yourself, see the section "Build the installers".

On Windows:

1. Start `JobManager-Setup-<version>.exe`, for example `JobManager-Setup-1.0.4.0.exe`. The setup has no signature yet, so Windows can show "Windows protected your PC". In that case, click More info and then Run anyway.
2. Accept the license, and keep or change the folder.
3. Choose the options: a desktop shortcut, and the start of the app with Windows.
4. On the page "Outlook add-in", choose whether the add-in is on. It works with 64-bit classic Outlook for Windows from Microsoft 365 or Office 2016, 2019, 2021 and 2024. The 32-bit edition and the new Outlook for Windows do not support it. The setup always installs the add-in, and the box only decides whether it is on. In a first install, the box "Turn on the Outlook add-in" is clear. Above the box, the page shows the current state of the add-in. Later, you can turn the add-in on or off in Settings, see "Install the Outlook add-in".
5. Click Install. The pages before only collect your choices, and the setup changes nothing before this click. If Job Manager runs, the setup asks you to close it. If Outlook uses the add-in files that the setup replaces, the setup asks you to close Outlook too. It never closes them itself. If you click Cancel in this message, the setup stops without a change.
6. Before the last page, the setup shows the steps for the Chrome extension.

The setup installs the app for your Windows user into `%LOCALAPPDATA%\Programs\JobManager`, and the add-in into its folder `OutlookAddin`. It needs no administrator rights. If the Microsoft Edge WebView2 Runtime is missing, the setup installs it. Your data stays in `%LOCALAPPDATA%\JobManager`. To update the app, see "Update Job Manager". To remove it, uninstall Job Manager in the list of installed apps of Windows. The uninstall also turns off the add-in of the program folder. A removal never changes your data. An update keeps your applications, mails and settings, with one exception in 1.0.5.0, see "Update Job Manager".

If you installed the add-in with `outlook\install.ps1` before, the page "Outlook add-in" says that another copy of the add-in is on. The box is then clear. If you leave the box clear, the registration of `outlook\install.ps1` stays. If you check the box, the setup takes over the registration of the add-in. Do not run `outlook\uninstall.ps1` afterwards, because it also removes the registration of the setup. The old copy in `%LOCALAPPDATA%\JobManager\OutlookAddin` is then unused. Close Outlook before you delete it.

On Bazzite x86-64, download the AppImage, make it executable, and run it with
`--install-user` to add Job Manager to the applications menu. It installs under
`~/.local/opt/job-manager` and uses the system WebKitGTK 4.1 library.

On Ubuntu 24.04 or Debian:

1. Install the package, for example `sudo apt install ./job-manager_1.0.4.0_amd64.deb`. Apt also installs WebKitGTK and the other libraries that the app needs.
2. Start Job Manager from the menu of your desktop, or run `job-manager`.
3. Load the Chrome extension from the folder `Job Manager/extension` in your Documents folder, for example `~/Documents/Job Manager/extension`, as the section "Install the Chrome extension" describes. Job Manager copies the extension there when it starts. For Firefox, install the add-on, as the section "Install the Firefox add-on" describes.

Your data stays in `~/.local/share/JobManager`. To remove the app, run `sudo apt remove job-manager`. The data and the copy of the extension in your Documents folder stay.

## Update Job Manager

Download the newer version from the [Releases page](https://github.com/JustusTimmerer/job-manager/releases).

On Windows, close Job Manager and start the setup of the newer version. The setup finds the installed version and says, for example, "This will update Job Manager 1.0.4.0 to 1.0.5.0". It keeps the folder of the first install, so it skips that page. If the license changed since the installed version, it shows the license page again. It shows the options and the page "Outlook add-in" with your current choices, and you can change them. The add-in page shows the current state of the add-in, also after a change in Settings. If the add-in of the program folder is on, the box "Keep the Outlook add-in on" is checked. If you clear the box, the setup turns the add-in off. If the add-in is off, the box "Turn on the Outlook add-in" is clear. The files of the add-in stay in the program folder, so you can turn it on again in Settings. The setup does these steps only after you click Update. If Job Manager runs, the setup asks you to close it. If Outlook uses the add-in, the setup asks you to close Outlook too, because the update replaces the files of the add-in. On the last page, "Start Job Manager" is checked.

An older setup does not install over a newer version. It shows a message and stops, because an older version can refuse the data of a newer version. The setup of version 1.0.0 does not have this check yet.

On Ubuntu 24.04 or Debian, close Job Manager and install the newer package over the old one, for example `sudo apt install ./job-manager_1.0.4.0_amd64.deb`. Apt replaces the program. When you start Job Manager again, it replaces its copy of the extension with the new files.

An update keeps your applications, mails and settings. The update to 1.0.5.0 deletes the own mail addresses that earlier versions saved, because the app no longer uses them. The backup before the update keeps them. After an update, Chrome still runs the old files of the extension. Open `chrome://extensions` and click the reload button of Send to Job Manager, or close Chrome and start it again. On Linux, start Job Manager first. Firefox does not update the add-on by itself. Install the file of the newer version, as the section "Install the Firefox add-on" describes.

An update of the app does not update the Thunderbird add-in. If you installed the add-in from a file, pack it again and install the new file, as the section "Install the Thunderbird add-in" describes.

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

## What works only on Windows

These parts use Windows features and do nothing on Linux:

- The Outlook add-in. On Linux, use the Thunderbird add-in, see "Install the Thunderbird add-in".
- The title bar color. On Windows, the title bar follows the light or dark theme of the app. On Linux, the desktop decides the title bar.

The app opens web links, for example a job ad link, in your default browser. On Linux it uses `xdg-open` for this. The Open original mail button needs a program for the mail file type. Linux usually has no program for Outlook `.msg` files. Use the Save button to keep a copy instead.

## Test on Linux in a container

The folder `tests/linux` starts the Linux version in a container with a virtual display. It adds sample data and checks the API and the link opening. It checks that the window program and its server end on SIGTERM, and that the server ends by itself when the window program is killed. It checks that a second start restores and focuses the minimized window of the running instance, and that WebKit keeps its data in the data folder of the instance. It checks that a download, such as Save .eml of a mail, asks for its place in a Save As dialog. A file at that place stays while the dialog asks whether to replace it, and also when you refuse. The download replaces it when you agree, and it stops when you close the dialog. It shows the message box of three start-up errors: a port that another program holds, a server that ends early, and a running instance that does not answer. It saves a screenshot of the window. Last, it runs `tools/start-dev.ps1` in PowerShell 7. It checks that the script refuses the real port and the real data folder, and that it starts a separate instance. It also checks that a new account without `~/.local/share` keeps its data in its home folder.

1. On Windows, start Docker Desktop. On Linux, the script uses Podman, or Docker if Podman is missing.
2. In PowerShell, run `tests\linux\run.ps1`. If PowerShell refuses to run scripts, see the execution policy under Requirements.
3. Open `tests\linux\output\linux-window.png`.

The script builds the Linux version into `tests\linux\publish`. The log of the app is in `tests\linux\output\app.log`, and the screenshots of the start-up errors are `tests\linux\output\start-error-*.png`.

## Build the installers

The scripts in the folder `installer` build the Windows setup and the Linux package. They write both into `installer\out`. The version comes from `<Version>` in `Directory.Build.props`. Next to the requirements of the app build, you need Inno Setup 6.3 or later for the setup, and Podman or Docker for the Linux package. To install Inno Setup, run `winget install JRSoftware.InnoSetup`.

To build the Windows setup, run `installer\build-windows.ps1` in PowerShell. The script builds the server for Windows with its own .NET runtime, the window program with Rust, and the Outlook add-in. At the first run, it downloads the WebView2 bootstrapper from Microsoft and checks its signature. The result is `installer\out\JobManager-Setup-<version>.exe`, for example `installer\out\JobManager-Setup-1.0.4.0.exe`.

To build the Firefox add-on, run `node firefox/pack.mjs` on Windows or Linux. It needs Node.js 24. The result is `firefox/out/send-to-job-manager-firefox-<version>.xpi`. The version comes from `extension/manifest.json`. Each run of the GitHub workflow CI also builds the file, in its job Firefox add-on. This job does not wait for the other jobs. On the page of the run, under Artifacts, download `firefox-add-on`. GitHub packs it as a zip file, which holds the `.xpi` file. Firefox installs only an add-on that Mozilla has signed. To sign the file, upload it in the Developer Hub of addons.mozilla.org as an add-on that you distribute on your own. Mozilla checks it and offers the signed file for download. Attach the signed file to the release. To try the unsigned file, open `about:debugging` in Firefox, click This Firefox, click Load Temporary Add-on, and select the file. Firefox removes such an add-on when it closes.

To build and test the Linux package, do these steps in PowerShell. On Windows, start Docker Desktop first. On Linux, the scripts use Podman, or Docker if Podman is missing.

1. Run `installer\build-deb.ps1`. The script builds the server for Linux with its own .NET runtime, builds the window program in a container, and makes the package in a container. The package scripts have not been tested with the window program yet. A later change replaces them with the packages of the Tauri bundler. The result is `installer\out\job-manager_<version>_amd64.deb`.
2. Run `installer\test-deb.ps1`. The script installs the package with apt in a clean Ubuntu 24.04 container. It checks that apt installs every library. It starts the app on a virtual display and saves data. Then it removes the package and checks that the data stays.
3. To test an update, run `installer\test-deb.ps1 -PreviousPackage <path of an older package>`. The script installs the older package and saves data with it. Then it installs the new package over it. It checks that dpkg reports the new version, that the program files changed, and that the data is still there.

On Linux, `installer/build-appimage.sh installer/out/job-manager_<version>_amd64.deb` builds the x86-64 AppImage next to the Debian package. The build uses Bash, GNU ar and tar, zstd, curl and mksquashfs.

If PowerShell refuses to run scripts, see the execution policy under Requirements.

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

## Save a job ad

1. Start Job Manager.
2. Open a job ad in Chrome or Firefox.
3. Right-click the page and select Send to Job Manager. You can also click the extension button in the toolbar.
4. In the Job Manager window, make sure that the fields are correct.
5. Click Save.

If Job Manager does not run, the browser shows a notification. Start the app and try again.

## Install the Outlook add-in

The setup always installs the add-in into the program folder. Its page "Outlook add-in" decides whether the add-in is on, see "Install with the setup". After the install, you turn the add-in on or off in Job Manager. Open Settings, go to the section "Outlook add-in", and click Turn on or Turn off. The section names the supported Outlook versions and shows whether the add-in is on. If Job Manager does not find 64-bit classic Outlook, the section says so. Outlook loads or unloads the add-in at its next start, so restart Outlook after a change. If Outlook does not show the add-in after a restart, Outlook disabled it, for example after a crash. Then enable Job Manager in Outlook under File, Options, Add-ins, Manage: Disabled Items. Job Manager writes the same registry values as the setup and `outlook\install.ps1`, for your Windows user only.

On Linux there is no classic Outlook, so the section shows "Not available" and no button. Without the add-in files in the program folder, as in a build from the README, the section shows "Not available" with these notes:

- For an installation from the setup, it asks you to run the setup again.
- For a build from the README, it asks you to install the add-in with `outlook\install.ps1`. If another copy of the add-in is registered, it leaves out this step.
- If Outlook still has the add-in of this program registered, it offers Turn off.
- If another copy of the add-in is registered, for example from `outlook\install.ps1`, it names that copy and offers no button.

With the add-in files in the program folder, the section shows whether the add-in is on, and offers Turn on or Turn off. If another copy of the add-in is registered, the section names it and offers only Turn on, which replaces that copy. Settings never turns off another copy.

The steps below are for a build from the README. The add-in works with 64-bit classic Outlook. You do not need administrator rights.

1. Close Outlook.
2. In PowerShell, run `outlook\install.ps1`. If PowerShell refuses to run scripts, see the execution policy under Requirements.
3. Start Outlook.

After the restart, right-click a mail and select Job Manager: Attach. You can also use the Attach to Job Manager button on the Home tab, or in the toolbar of an open mail. The add-in sends a copy of the selected mails to Job Manager. The original mails stay in your mailbox. The add-in also accepts meeting requests, for example an interview invitation, and only stores a copy. It never answers them.

To see the changes of the install script without making them, run `outlook\install.ps1 -WhatIf`. To remove the add-in, run `outlook\uninstall.ps1` and restart Outlook.

If Job Manager does not run, the add-in shows a message. Start Job Manager and try again.

The add-in sends the mails to port 47811, the port of the app. If the environment of Outlook has the variable `JOBMANAGER_PORT`, the add-in uses that port instead, with the same rule as the app. If the value is not a number from 1 to 65535, the add-in shows a message and sends nothing. The variable is for tests with a development instance. Do not set it for your Windows user, because the app reads the same variable.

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
| Host `http://127.0.0.1:47811/*` | It lets the add-in send the mails to the app on your computer. Thunderbird does not apply a permission with a port by itself, so the app answers the check that Thunderbird sends before each mail, see "Security". |

The add-in always sends the mails to port 47811, the port of the app. It sends data to no other address.

## Data and backups

The database is `%LOCALAPPDATA%\JobManager\jobs.db` on Windows and `~/.local/share/JobManager/jobs.db` on Linux. The app shows the full path at the bottom of the window.

To make a backup while the app runs, open Settings with the gear button and click Export… under Database. The app writes a complete copy of the database and hands it to the window as a download, named for the time, for example `jobs-20261130-101530.db`. The app sees only that the download started, not where the window saved it. You can also close the app and copy `jobs.db`.

To restore a backup, click Import… under Database and choose the file. Before the import, the app shows: "You are overwriting the current jobs.db. If you want to keep the current db, export it first." Cancel keeps everything as it is. The import replaces the whole database with the file. Job Manager holds one database and never merges two. The app imports only a SQLite database that passes the integrity check of SQLite, has no entries that refer to missing entries, and has the tables of Job Manager at a schema version that the app knows. It refuses any other file with a message, and the current database stays as it is. A file of an older version is updated as at every start, with the backup that the next paragraphs describe. The import makes no other backup. After the import, the window loads again and shows the imported data. If the app cannot read the settings of a database, Settings still opens with Export… and Import…, so you can restore another file. Appearance and preferred locations then cannot change, so no save replaces the stored settings with defaults. If the app cannot read the stored theme when it starts, the window follows the theme of the system, so the app still opens. Settings stays open while an export or an import runs, so its answer is shown there.

Export and import use the backup API of SQLite. The import writes into the open database file in one transaction. If it fails halfway, the database stays as it was. Before it writes, the import waits until the requests that run have ended, and requests that arrive meanwhile wait until the import has ended. So each request works on one database from start to end. If the running requests do not end within 30 seconds, the app refuses the import, and the database stays as it was. Both keep their temporary copy in the temporary folder of the system and delete it when they are done.

Each answer of the server names the database that it came from in the header `X-Database-Generation`, and the event stream of the UI names it when it connects and after each import. The name changes with each import and each start of the app. The UI sends the name it read with each request. The server refuses a request with an older name with 412 and changes nothing, and the UI then loads again. A window that missed the import, for example while its connection was lost, therefore cannot save old data over the imported database.

The database stores its schema version in `PRAGMA user_version`. To change the schema, append a new SQL entry to the `_shippedMigrations` list in `src/JobManager.Infrastructure/Migrations/DatabaseMigrator.cs`. Do not edit entries that already exist. The app applies new entries at the next start. It runs each entry with foreign keys off, so an entry can rebuild a table. If an entry leaves a row that refers to a missing row, the app refuses that entry and does not start. The entries before it in the same start stay applied. So the database keeps the version of the last entry that succeeded.

Before the app applies a migration, it copies the database to the `backups` folder next to `jobs.db`. The file name contains the old schema version and the time, for example `jobs-v1-20261007-155454.db`. To undo a failed upgrade, close the app and copy this file back to `jobs.db`.

If the database has a newer schema version than the app knows, the app does not start. This prevents an old version of the app from changing data that it does not understand.

## Development

To keep your real data safe during development, use a separate instance with its own port and database. This instance can run at the same time as the real app. The Vite dev server forwards all `/api` requests to such an instance on port 47899. If `JOBMANAGER_API_URL` names port 47811, the real app, the Vite dev server refuses to start.

Hot reload updates the UI each time you save a frontend file. To work on the UI with hot reload, do these steps:

1. Build the app once: `dotnet build src/JobManager`, and on Windows `cargo build --locked --manifest-path shell/Cargo.toml`.
2. In the `frontend` folder, run `npm ci` and then `npm run dev`.
3. In a second PowerShell window, start a development instance that accepts the Vite dev server. If PowerShell refuses to run scripts, see the execution policy under Requirements.

   ```powershell
   tools\start-dev.ps1 -DataDir C:\Temp\JobManagerDev -UiUrl http://localhost:5173
   ```

4. Work in the window of the instance. You can also open `http://localhost:5173` in a normal browser.

To use another port, add `-Port <port>` to the command in step 3. Before you run `npm run dev`, set `JOBMANAGER_API_URL` to `http://127.0.0.1:<port>`. The extension always sends job ads to port 47811, which is the real app.

On Linux, build the window program with `pwsh shell/build-linux.ps1 -Out ~/JobManagerShell`, and run step 3 in PowerShell 7 with this program and the server of step 1:

```
pwsh tools/start-dev.ps1 -DataDir ~/JobManagerDev -UiUrl http://localhost:5173 -ExePath ~/JobManagerShell/job-manager -ServerPath src/JobManager/bin/Debug/net10.0/JobManager.Server
```

Without PowerShell 7, set the variables yourself and start the server alone, without a window. Then work at `http://localhost:5173` in a normal browser. Do not use port 47811 or the real data folder in this form, because it skips the checks of the script:

```
JOBMANAGER_PORT=47899 JOBMANAGER_DATA_DIR=~/JobManagerDev JOBMANAGER_UI_URL=http://localhost:5173 dotnet run --project src/JobManager
```

The export and the import of the database need the key of the window (see Security). A server without a window makes a new key at each start and tells nobody, so in a normal browser these two buttons fail with 403. To try them there, start the server with a key of your own in `JOBMANAGER_WINDOW_KEY` and open `http://localhost:5173/#windowKey=<the same key>`.

If `src/JobManager/wwwroot` is missing, a Debug build builds the UI. Otherwise it uses the existing files. If you change the frontend without the dev server, run `npm run build` in the `frontend` folder.

## Branches and pull requests

The repository uses git-flow. The branch `develop` is the default branch and holds the next version. The branch `main` holds the released versions. You change `develop` only through a pull request from a feature branch.

The steps below use the `git flow` commands. Git for Windows includes them. On Linux and macOS, install git-flow first. On Debian or Ubuntu, run `sudo apt install git-flow`. Without git-flow, use plain Git. Skip `git flow init -d`. Start a branch with `git checkout -b feature/<name> develop`. Push it with `git push -u origin feature/<name>`. If you work in a fork, start from `upstream/develop`, as [CONTRIBUTING.md](CONTRIBUTING.md) says.

After you clone the repository, run these commands once:

```powershell
git config core.hooksPath .githooks
git flow init -d
```

The first command turns on the hooks in `.githooks`. These hooks stop `git commit` and merge commits on `develop` and `main`. Other commands, for example `git cherry-pick` and `git revert`, can still make local commits there. The hooks also stop each push to `develop` or `main` after the first one, so such a commit cannot reach the server. A fast-forward merge makes no commit, so only the push hook stops it. If the hooks stop a merge, run `git merge --abort` to leave it. The second command sets up git-flow with the default names: `main`, `develop`, and the prefixes `feature/`, `bugfix/`, `release/`, and `hotfix/`.

To make a change, do these steps:

1. Start a feature branch: `git flow feature start <name>`.
2. Commit your changes on the feature branch, and raise the version as described under Versions below.
3. Push the branch: `git flow feature publish <name>`.
4. Open a pull request from `feature/<name>` into `develop`.
5. Wait for the maintainer to review the pull request. If the review finds a problem, fix it on the same branch and push again.
6. After the merge, run `git checkout develop` and then `git pull`.
7. Delete the local branch: `git branch -d feature/<name>`.

Do not use `git flow feature finish`. It merges into `develop` on your computer. The hooks stop a merge commit there. A fast-forward merge passes, but the hooks then stop the push of `develop`. Releases and hotfixes also go into `main` and `develop` through pull requests. They merge without a code review.

The hooks protect only your own clone. On the Git server, protect `develop` and `main` so that only pull requests can change them.

### Versions

The version has four numbers, Major.Minor.Feature.Patch, for example `1.0.4.0`. It is `<Version>` in `Directory.Build.props`, and the app and its packages take it from there. The Chrome extension and the Thunderbird add-in need the same number in `"version"` in `extension/manifest.json` and `thunderbird/manifest.json`. Chrome and Thunderbird accept up to four numbers there. If a number differs, the unit test `ProductVersionTests` fails, so raise all three together. The Firefox add-on takes its version from `extension/manifest.json` when `firefox/pack.mjs` builds it. The pre-push hook reads only `Directory.Build.props`, so only this test finds a forgotten manifest. The `package.json` files of `frontend`, `tests/extension`, `tests/extraction`, `tests/thunderbird` and `tests/ui` have no `version` field, because they are not published.

Each feature branch raises the version before its pull request. If the branch adds a feature, raise the third number by one and set the fourth to 0. For example, `1.0.4.0` becomes `1.0.5.0`. If the branch only fixes a bug or makes a small change, raise the fourth number by one. For example, `1.0.4.0` becomes `1.0.4.1`.

The pre-push hook compares the version of a feature branch with the version of `develop` on the remote. It uses `develop` as your clone last fetched it. If your clone has no copy of `develop` from the remote, the hook refuses the push. Then run `git remote set-branches --add <remote> develop` and `git fetch <remote>`. After that, each `git fetch` keeps your copy of `develop` up to date. If the remote has no `develop` yet, push `develop` alone first. If the branch version is not higher, the hook refuses the push. If another pull request raised the version of `develop` in the meantime, run `git fetch`, merge `develop` into your branch, and raise the version again.

Each new feature gets a new build of the packages. A fix gets a build only on request.

## Test the server

The folder `tests/JobManager.Tests` holds the xUnit tests of the server. The unit tests check the rules of the data model, the request checks, the mail parsing, and the matching of mails to applications. The integration tests send requests to the API of a real server with its own temporary SQLite database. They do not open a window and do not touch your real app or your data.

To run the tests, open a terminal in the repository folder and run this command:

```
dotnet test JobManager.slnx
```

## Test the job ad extraction

The folder `tests/extraction` holds small made-up job ad pages and the expected result for each page. Most pages test one extraction rule. The seven pages whose names start with `synthetic-` test a whole job ad. The test runs the extension's extraction code on every page in Chrome. Run it after each change to `extension/background.js`. This makes sure that a fix for one job site does not break another one.

1. In the `tests/extraction` folder, run `npm ci` once.
2. Run `npm test`.

If the extension reads a job site badly, do these steps:

1. Save the page: `npm run capture -- <name> <url>`. The command saves the page in `tests/extraction/captures` and prints what the extension extracts now.
2. Find the structure of the page that breaks the extraction. Examples are a list of cities in one field and an ad in a dialog. JSON-LD is job data in a `script` element of type `application/ld+json`. The saved page keeps a copy of it in a `template` element with the attribute `data-ld-json`.
3. Rebuild only that structure as a small page in `tests/extraction/fixtures`. Use made-up names, such as Contoso or Litware, and addresses that end in `.example`. Name the page and the case after the rule, not after the portal.
4. Add an entry with the correct values to `cases.json`. Name only the fields that this structure decides. A value of `null` means that the field must stay empty.
5. Change `extension/background.js` until `npm test` passes for all pages.

Each entry in `cases.json` has these keys:

- `name`: the name of the case. Use the name of the rule.
- `fixture`: the file name of the page.
- `expect`: the values that the extraction must give. Its fields are `title`, `company`, `location`, `employmentType` and `salary`. Its field `description` holds the text checks `startsWith`, `includes` and `excludes`.
- `select`: optional. A CSS selector of an element. The test selects the text of that element before the extraction, as a user does with the mouse.

The test fails an entry with another key or with an empty `expect`.

Do not commit a saved real page. It carries other people's data and content that the project has no right to publish. Git ignores the folder `tests/extraction/captures` and the `.mhtml` files in `tests/extraction/fixtures`. A saved page is only for reading. The test refuses a case whose page is not an `.html` file.

If a page needs a sign-in, add `--login` to the capture command. A Chrome window with a separate test profile opens. Sign in there. As soon as the job ad appears, the command saves the page. Some portals block sign-ins in such a window. For those pages, open the page in your normal Chrome. Press Ctrl+S. Save the page as "Webpage, Single File (*.mhtml)" in `tests/extraction/captures`. A page that you save this way has no copy of the JSON-LD job data. To see the job data, press Ctrl+U on the live page in Chrome. This opens its source.

## Test the extension

The folder `tests/extension` tests the background script of the extension. It runs the script once as Chrome loads it and once as Firefox loads it, with a made-up browser API and a made-up app. It also builds the Firefox add-on into a temporary folder and checks both manifests and the files of the add-on. Run it after each change to `extension` or `firefox`. The tests need no packages, so in the `tests/extension` folder, run `npm test`.

## Check the frontend code

The `frontend` folder has scripts that check the UI code. Run them in the `frontend` folder after `npm ci`:

- `npm run typecheck` checks the types.
- `npm run lint` reports problems that ESLint finds. It never changes files.
- `npm run format:check` reports files whose form differs from the Prettier style. `npm run format` reformats them.
- `npm test` runs the component tests with Vitest once.

## Test the user interface

The folder `tests/ui` holds Playwright tests for the user interface. The tests open every view and dialog in the light and in the dark theme. They make sure that the important elements are visible and not covered. They also run the axe color-contrast rule, which reports text below WCAG AA (4.5:1, or 3:1 for large text).

The tests start their own Job Manager server on port 47892 with an empty, temporary database. They do not touch your real app or your data. They start the server alone, without a window, so it does not take the keyboard focus while you work in another program. They give it a new key in `JOBMANAGER_WINDOW_KEY` and open the page with that key, as the window does with its own. The tests use the installed Google Chrome, so Playwright downloads no browser.

1. Build the UI and the app: run `npm run build` in the `frontend` folder, then `dotnet build src/JobManager`.
2. In the `tests/ui` folder, run `npm ci` once.
3. Run `npm test`.

To test another build of the app, set `JOBMANAGER_EXE` to its `JobManager.Server.exe`. To keep the screenshots of the views, set `JOBMANAGER_SCREENSHOTS` to a folder.

After you change a file in `tests/ui`, run `npm run typecheck`, `npm run lint` and `npm run format:check` in that folder. All three must finish without errors or warnings.

## Test the Outlook add-in

The program `outlook/TestHarness` tests the add-in without installing it. Build the solution first with `dotnet build JobManager.slnx`. Each test prints PASS or FAIL. If all tests pass, the exit code is 0.

To run only the tests that need no Outlook and no Job Manager, run this command:

```
outlook\TestHarness\bin\Debug\net48\TestHarness.exe --offline
```

The full run also tests the add-in with classic Outlook. It creates one unsaved mail in Outlook, sends it to Job Manager, and discards it. It reads no existing mail. To do the full run, do these steps:

1. Start classic Outlook.
2. Start a development instance on port 47898: `tools\start-dev.ps1 -DataDir C:\Temp\JobManagerHarness -Port 47898`.
3. Run `outlook\TestHarness\bin\Debug\net48\TestHarness.exe`.

To use another port, give the port as the first argument. The harness refuses port 47811, the port of the real app. To keep the exported mail, give a path for the `.msg` file as the second argument.

## Test the Thunderbird add-in

The folder `tests/thunderbird` tests the code of the add-in with Node.js. The tests replace Thunderbird and Job Manager with made-up versions. They check what the add-in sends for each mail and which notification it shows. They need no Thunderbird and no running app. In the `tests/thunderbird` folder, run `npm test`. The tests use only Node.js, so `npm ci` is not needed.

## Development tools

The `tools` folder holds three scripts that keep your real data safe during development:

- `tools/start-dev.ps1 -DataDir <folder> [-Port 47899] [-UiUrl http://localhost:5173] [-ExePath <window program>] [-ServerPath <server>]` starts a separate instance with its own port and database. Without `-ExePath`, it starts the debug builds `shell/target/debug/job-manager` and `src/JobManager/bin/Debug/net10.0/JobManager.Server`. With `-ExePath` alone, the window program starts the server next to itself. It refuses port 47811 and the real data folder. On Windows, it also refuses a data folder on a network path. With `-UiUrl`, the instance shows and accepts the Vite dev server. On Linux, run it in PowerShell 7: `pwsh tools/start-dev.ps1 -DataDir <folder>`.
- `python tools/db-copy.py <jobs.db> <new file>` copies a database without changing it, also while the app runs. It refuses a target that already exists or that is in the real data folder.
- `python tools/db-snapshot.py <jobs.db>` prints the schema version, the row counts, and a hash per table.

To test a migration, copy the real database, run `db-snapshot.py` on the copy, start a dev instance on the copy, and run `db-snapshot.py` again. Tables that the migration must not change keep the same hash.

## Security

The server listens only on 127.0.0.1, so other computers cannot connect to it. The Origin header of a request names the website or program that sends it. The server accepts a request with an Origin header only from the app UI, or from an extension for the two calls that the next paragraphs name. This stops other websites in your browser from changing your data. The export and the import of the database (`POST /api/database-exports` and `POST /api/database-imports`) need the Origin header of the app UI and the key of the window in the header `X-Window-Key`. The server makes a new random key at each start and gives it only to the window program, through the pipe between the two. The window opens its page with the key in the fragment of the address (`#windowKey=…`), which never leaves the window and which no browser extension can read, because extensions do not run in the window. The page sends the key with the export and the import. A request without the key, or with another one, gets 403, also when it carries the origin of the UI. A plain link sends GET, which these routes do not answer. The Host header of a request names the server that the sender wants to reach. The server rejects requests with a Host header other than `localhost` or `127.0.0.1`. This blocks DNS rebinding (a trick that makes a remote website look like a local one).

The browser adds the origin of an extension to each request that can read an answer or change data. A Chrome extension sends `chrome-extension://` with a random part, and a Firefox extension or a Thunderbird add-in sends `moz-extension://` with a random part. The server allows these origins by the call, not by the sender:

- `chrome-extension://` and `moz-extension://` may send a job ad, with `POST /api/captures`. The app opens it in the editor, and nothing is saved until you save it.
- `moz-extension://` may send a mail, with `POST /api/mail-imports` and without an application. The mail then waits in the app until you choose the application.

Firefox and Thunderbird do not apply a host permission that names a port, such as `http://127.0.0.1:47811/*`. So before each of these calls, they ask the server whether it accepts it, with a CORS preflight (an `OPTIONS` request). The server answers the preflight only for a `moz-extension://` origin, only for these two calls, and only for the headers that each call needs. Its answers to such an origin on these two calls carry `Access-Control-Allow-Origin` with that origin, also a refusal or an error, so that the add-in can read them. This lets the add-ins keep a permission for port 47811 alone. It allows no call that these origins could not make before.

The server rejects every other request with such an origin with 403, also a mail that names an application, because the app would store such a mail at once. So an extension that keeps to the rules of the browser cannot read or change your applications. Firefox and Thunderbird send the same kind of origin, so the server cannot tell them apart. A Firefox extension can send a mail, and a Thunderbird add-in can send a job ad. Any extension can still send a job ad, and any Firefox extension or Thunderbird add-in a mail. Both wait until you confirm them in the app.

These checks have a limit. An extension can have host access to `127.0.0.1`, which is the permission to read and change the requests and pages of that address. An extension that can read and change your data on all websites has this access too. Chrome lets such an extension remove the Origin header from its requests. A request without an Origin header looks like a request from a program on your computer, so it reaches the whole API. Such an extension can also run a script in a tab that shows the Job Manager UI. That script sends its requests with the origin of the UI. In both cases, the extension can read, change and delete all your data. With the permission `declarativeNetRequest`, such an extension can also set the Origin header of its requests to the origin of the UI. It still lacks the key of the window, so it cannot export the database or replace it: tested in Chromium on 2026-11-30, the export answered such a request with 403. A program of your own user is not stopped by this: it can read `jobs.db` directly. Install only extensions that you trust.

The server answers only the programs of the user who runs Job Manager. For each connection, it looks up which process opened it, and it refuses the processes of other users with 403. So the extension, the Outlook add-in and the other programs of another account cannot read or change your data. They also cannot turn your Outlook add-in on or off. A website cannot do this either. An extension with host access to `127.0.0.1` can do it. Only one user at a time can run Job Manager on a computer, because the app always uses port 47811. If another account or a system program uses that port, Job Manager says so in a message box and does not start. This can be Job Manager of another user.

## Change the port

The port number 47811 is in the code of the app and of its clients. It is also in the guards that keep development tools away from the real app. If you change it, change it in all of these places:

- `AppOptions.DefaultPort` in `src/JobManager.Application/AppOptions.cs`
- `DEFAULT_PORT` in `shell/src/instance.rs`, which keeps the window program to one instance per port
- `APP_URL` in `extension/background.js`
- `host_permissions` in `extension/manifest.json`. The Firefox manifest takes it from there.
- `MailImporter.DefaultPort` in `outlook/JobManager.OutlookAddin/Import/MailImporter.cs`
- `APP_URL` in `thunderbird/background.js`
- `host_permissions` in `thunderbird/manifest.json`
- the address in the tests of `tests/thunderbird/background.test.mjs`
- `realAppPort` in `frontend/vite.config.ts`, which stops the Vite dev server from using the real app
- the port guard in `tools/start-dev.ps1`, which refuses the real port
- the port guard in `tests/ui/server.ts`, which refuses the real port
- the port guard in `outlook/TestHarness/Program.cs`, which refuses the real port
- the real-port check in `tests/linux/inside.sh`, which expects `start-dev.ps1` to refuse the real port
- the shipped origins and hosts in `tests/JobManager.Tests/Integration/ApiPipelineTests.cs`
- the address of the app in `tests/extension/background.test.mjs` and the host permission in `tests/extension/pack.test.mjs`
- the shipped port in `tests/JobManager.Tests/Unit/Application/AppOptionsTests.cs` and the real-port refusal in `tests/JobManager.Tests/Integration/HostConfigurationTests.cs`

The text of this README and of `extension/README.md` also names the port.

## More documents

- [CONTRIBUTING.md](CONTRIBUTING.md) explains how to send a change.
- [SECURITY.md](SECURITY.md) explains how to report a vulnerability.
- [CHANGELOG.md](CHANGELOG.md) lists the changes of each version.
- [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) lists the third-party components that ship with the app.

## License

Job Manager is under the [PolyForm Noncommercial License 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0). The file `LICENSE` holds the text, with an additional permission at the top.

You can use and change Job Manager for any noncommercial purpose. Examples are personal study, a hobby project, or the use by a school, a charity, or a government institution. The additional permission also lets you use and change Job Manager for your own job search, although that search aims at paid work. The license calls it a "search for employment". If you share Job Manager, pass on the file `LICENSE`.

Commercial use needs a separate license, for example the use by a recruiter, by a staffing agency, or by a company for its hiring. For licensing inquiries, contact the maintainer through the [Job Manager repository](https://github.com/JustusTimmerer/job-manager).
