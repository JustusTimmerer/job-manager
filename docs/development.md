# Developing Job Manager

[Requirements](#requirements) · [Build and start the app](#build-and-start-the-app) · [Run a development instance](#development) · [Build the installers](#build-the-installers)

## Requirements

Install the .NET 10 SDK and the [project's Node.js version](../frontend/.nvmrc). The frontend also accepts Node.js 22 from 22.13 onward, Node.js 24, or Node.js 26 and later. The extraction and UI tests use Google Chrome.

- **Windows** needs the Microsoft Edge WebView2 Runtime to open the desktop window. To build it, install Rust with `winget install Rustlang.Rustup` and the Visual Studio Build Tools with the **Desktop development with C++** workload. Rustup installs the [project's Rust toolchain](../shell/rust-toolchain.toml) at the first build.
- **Linux** uses PowerShell 7 and Podman or Docker to build the window program. To run it, you need WebKitGTK 2.40 or later with its 4.1 interface, GTK 3.24, and glibc 2.34 or later. On Ubuntu 22.04 or Debian 12 and newer, install the libraries with `sudo apt install libwebkit2gtk-4.1-0 libgtk-3-0`.

If Windows blocks the repository's PowerShell scripts, allow them for the current PowerShell session with this command.

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
```

## Build and start the app

1. Open a terminal in the repository folder.
2. Run the command for your platform. The build also installs the frontend packages and builds the UI.

   On Windows, build the server and the window program, then copy the window program next to the server.

   ```
   dotnet publish src/JobManager -c Release -o publish
   cargo build --release --locked --manifest-path shell/Cargo.toml
   copy shell\target\release\job-manager.exe publish\JobManager.exe
   ```

   On Linux, build the server and use PowerShell 7 to build the window program in a container.

   ```
   dotnet publish src/JobManager -c Release -r linux-x64 --self-contained -o publish
   pwsh shell/build-linux.ps1 -Out publish
   ```

3. Start `publish\JobManager.exe` on Windows or `publish/job-manager` on Linux.

`shell/build-linux.ps1` uses Podman, or Docker if Podman is missing. Before it builds the window program, it runs rustfmt, clippy, and the unit tests of the window program, and clippy for Windows. A finding of one of them stops the build. The container is Ubuntu 22.04, so the program runs on that system and on newer ones.

For day-to-day work, [run a development instance with its own database](#development).

## How it works

The repository has the following components.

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

## Development

To keep your real data safe during development, use a separate instance with its own port and database. This instance can run at the same time as the real app. The Vite dev server forwards all `/api` requests to such an instance on port 47899. If `JOBMANAGER_API_URL` names port 47811, the real app, the Vite dev server refuses to start.

Hot reload updates the UI each time you save a frontend file. To work on the UI with hot reload, do these steps:

1. Build the app once: `dotnet build src/JobManager`, and on Windows `cargo build --locked --manifest-path shell/Cargo.toml`.
2. In the `frontend` folder, run `npm ci` and then `npm run dev`.
3. In a second PowerShell window, start a development instance that accepts the Vite dev server. If PowerShell refuses to run scripts, see [Requirements](#requirements).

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

### Run add-ons from a source checkout

- **Chrome.** Open `chrome://extensions`, enable **Developer mode**, and use **Load unpacked** to select the repository's `extension` folder.
- **Firefox.** Build the XPI and load it temporarily in `about:debugging` as described in [Build the installers](#build-the-installers).
- **Thunderbird.** Run `thunderbird\pack.ps1` in PowerShell on Windows or `pwsh thunderbird/pack.ps1` on Linux. Install the resulting `thunderbird/out/send-mail-to-job-manager-<version>.xpi` through [Add-ons and Themes](getting-started.md#install-the-thunderbird-add-in).
- **Classic Outlook for Windows.** Close Outlook, run `outlook\install.ps1` in PowerShell, and restart Outlook. The script registers the add-in for the current Windows user. Use `-WhatIf` to preview the changes. To remove this copy, close Outlook, run `outlook\uninstall.ps1`, and restart Outlook.

If you switch from the Outlook install script to the Windows installer, the setup shows that another copy of the add-in is active. Selecting **Turn on the Outlook add-in** transfers the registration to the installed copy. Running `outlook\uninstall.ps1` after that would also remove the new registration. Close Outlook before deleting the unused files in `%LOCALAPPDATA%\JobManager\OutlookAddin`.

The Outlook add-in uses port 47811 by default. When testing with a development instance, you can start Outlook with `JOBMANAGER_PORT` set to the instance's port (1–65535). Keep the setting local to the test process because Job Manager reads the same variable.

## Build the installers

The scripts in the folder `installer` build the Windows setup and the Linux package. They write both into `installer\out`. The version comes from `<Version>` in `Directory.Build.props`. Next to the requirements of the app build, you need Inno Setup 6.3 or later for the setup, and Podman or Docker for the Linux package. To install Inno Setup, run `winget install JRSoftware.InnoSetup`.

To build the Windows setup, run `installer\build-windows.ps1` in PowerShell. The script builds the server for Windows with its own .NET runtime, the window program with Rust, and the Outlook add-in. At the first run, it downloads the WebView2 bootstrapper from Microsoft and checks its signature. The result is `installer\out\JobManager-Setup-<version>.exe`, for example `installer\out\JobManager-Setup-1.0.4.0.exe`.

To package Chrome from the release commit, create `installer/out` and run `git archive --format=zip --output=installer/out/send-to-job-manager-chrome-<version>.zip HEAD:extension` with the version in the Chrome manifest. The extension folder includes the project license so the unpacked copy on users' computers also retains the required notices.

The desktop builds copy the bundled dependency notices from `installer/licenses` and the runtime notices from the exact NuGet packs selected by `dotnet publish`. When dependency versions change, update these bundled texts from the released packages and their upstream license and NOTICE files, together with the component table in `THIRD-PARTY-NOTICES.md`. The compressed Rust standard-library notices come from the pinned toolchain's `share/doc/rust/COPYRIGHT-library.html`. The AppImage also embeds the source and build instructions for its runtime. The Windows installer workflow tests the installed license files against the staging copies and saves the verified setup as an artifact.

To build the Firefox add-on, run `node firefox/pack.mjs` on Windows or Linux. It needs Node.js 24. The result is `firefox/out/send-to-job-manager-firefox-<version>.xpi`. The version comes from `firefox/VERSION`. Each run of the GitHub workflow CI also builds the file, in its job Firefox add-on. This job does not wait for the other jobs. On the page of the run, under Artifacts, download `firefox-add-on`. GitHub packs it as a zip file, which holds the `.xpi` file. Firefox installs only an add-on that Mozilla has signed. Publish the Firefox add-on through the [Mozilla Developer Hub](https://addons.mozilla.org/developers/) using **On this site**. Build the matching reviewer source as described in [the Firefox build guide](../firefox/BUILD.md). After approval, link the Mozilla listing from the desktop release. To try the unsigned file, open `about:debugging` in Firefox, click This Firefox, click Load Temporary Add-on, and select the file. Firefox removes such an add-on when it closes.

To build and test the Linux package, do these steps in PowerShell. On Windows, start Docker Desktop first. On Linux, the scripts use Podman, or Docker if Podman is missing.

1. Run `installer\build-deb.ps1`. The script builds the server for Linux with its own .NET runtime, builds the window program in a container, and makes the package in a container. The package scripts have not been tested with the window program yet. A later change replaces them with the packages of the Tauri bundler. The result is `installer\out\job-manager_<version>_amd64.deb`.
2. Run `installer\test-deb.ps1`. The script installs the package with apt in a clean Ubuntu 24.04 container. It checks that apt installs every library. It starts the app on a virtual display and saves data. Then it removes the package and checks that the data stays.
3. To test an update, run `installer\test-deb.ps1 -PreviousPackage <path of an older package>`. The script installs the older package and saves data with it. Then it installs the new package over it. It checks that dpkg reports the new version, that the program files changed, and that the data is still there.

On Linux, `installer/build-appimage.sh installer/out/job-manager_<version>_amd64.deb` builds the x86-64 AppImage next to the Debian package. The build uses Bash, GNU ar and tar, zstd, curl and mksquashfs.

If PowerShell refuses to run scripts, see [Requirements](#requirements).

## Branches and pull requests

The repository uses git-flow. Feature branches start from `develop`, which holds the next version. The branch `main` holds the released versions. You change `develop` only through a pull request from a feature branch.

The steps below use the `git flow` commands. Git for Windows includes them. On Linux and macOS, install git-flow first. On Debian or Ubuntu, run `sudo apt install git-flow`. Without git-flow, use plain Git. Skip `git flow init -d`. Start a branch with `git checkout -b feature/<name> develop`. Push it with `git push -u origin feature/<name>`. If you work in a fork, start from `upstream/develop`, as [CONTRIBUTING.md](../CONTRIBUTING.md) says.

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

Job Manager and its four add-ons use independent four-part versions. The first number identifies the API contract between the desktop app and its add-ons.

| Product | Release version |
| --- | --- |
| Job Manager desktop app and installers | `Directory.Build.props` (`Version`) |
| Chrome extension | `extension/manifest.json` (`version`) |
| Firefox add-on | `firefox/VERSION` |
| Thunderbird add-in | `thunderbird/manifest.json` (`version`) |
| Outlook add-in | `outlook/JobManager.OutlookAddin/JobManager.OutlookAddin.csproj` (`Version`) |

When the add-on API changes, including an addition to its contract, raise the major for all five products and release them together. This covers the capture and mail-import requests, responses and connection details used by the clients. Internal changes that preserve this contract can ship independently. Within the same major, desktop updates work with the existing add-ons. A desktop-only release needs no new browser or mail add-on submission. The Windows installer can continue to bundle the current Outlook add-in. Its file version follows its release version, while its assembly version stays at `1.0.0.0` for COM registration.

For each product you release, raise the third number for a feature and reset the fourth to zero, or raise the fourth for a fix. For example, a desktop fix can advance Job Manager from `1.0.5.2` to `1.0.5.3` while the add-ons stay at `1.0.5.2`. Chrome and Firefox use shared capture code. When you ship a fix to both browsers, bump both browser versions.

Before pushing a feature branch, fetch the remote's `develop`. The pre-push hook checks that a product's release version advanced. If another branch updated that product first, merge `develop` and adjust its version. The versioning test checks that all add-ons share the desktop API major.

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

The frontend and UI tests run the TypeScript 7 compiler through the `typescript-native` npm alias. npm installs the TypeScript 6 compiler API separately for type-aware ESLint rules.

## Test the user interface

The folder `tests/ui` holds Playwright tests for the user interface. The tests open every view and dialog in the light and in the dark theme. They make sure that the important elements are visible and not covered. They also run the axe color-contrast rule, which reports text below WCAG AA (4.5:1, or 3:1 for large text).

The tests start their own Job Manager server on port 47892 with an empty, temporary database. They do not touch your real app or your data. They start the server alone, without a window, so it does not take the keyboard focus while you work in another program. They give it a new key in `JOBMANAGER_WINDOW_KEY` and open the page with that key, as the window does with its own. The tests use the installed Google Chrome, so Playwright downloads no browser.

1. Build the UI and the app: run `npm run build` in the `frontend` folder, then `dotnet build src/JobManager`.
2. In the `tests/ui` folder, run `npm ci` once.
3. Run `npm test`.

To test another build of the app, set `JOBMANAGER_EXE` to its `JobManager.Server.exe`. To keep the screenshots of the views, set `JOBMANAGER_SCREENSHOTS` to a folder.

After you change a file in `tests/ui`, run `npm run typecheck`, `npm run lint` and `npm run format:check` in that folder. All three must finish without errors or warnings.

## Test on Linux in a container

The folder `tests/linux` starts the Linux version in a container with a virtual display. It adds sample data and checks the API and the link opening. It checks that the window program and its server end on SIGTERM, and that the server ends by itself when the window program is killed. It checks that a second start restores and focuses the minimized window of the running instance, and that WebKit keeps its data in the data folder of the instance. It checks that a download, such as Save .eml of a mail, asks for its place in a Save As dialog. A file at that place stays while the dialog asks whether to replace it, and also when you refuse. The download replaces it when you agree, and it stops when you close the dialog. It shows the message box of three start-up errors: a port that another program holds, a server that ends early, and a running instance that does not answer. It saves a screenshot of the window. Last, it runs `tools/start-dev.ps1` in PowerShell 7. It checks that the script refuses the real port and the real data folder, and that it starts a separate instance. It also checks that a new account without `~/.local/share` keeps its data in its home folder.

1. On Windows, start Docker Desktop. On Linux, the script uses Podman, or Docker if Podman is missing.
2. In PowerShell, run `tests\linux\run.ps1`. If PowerShell refuses to run scripts, see [Requirements](#requirements).
3. Open `tests\linux\output\linux-window.png`.

The script builds the Linux version into `tests\linux\publish`. The log of the app is in `tests\linux\output\app.log`, and the screenshots of the start-up errors are `tests\linux\output\start-error-*.png`.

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

This guide and of `extension/README.md` also names the port.
