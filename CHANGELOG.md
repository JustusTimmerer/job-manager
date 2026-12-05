# Changelog

All notable changes to this project appear in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). The version has four numbers, as described under [Versions](docs/development.md#versions).

## [Unreleased]

### Added

- Export and import of the whole database in the Settings dialog, while the app runs. Export offers a complete copy as a download. Import replaces the database with a chosen file after a warning, refuses any file that is not a Job Manager database at a known schema version, and updates an older one as at a start. Requests that run finish before the import, and a window that still shows the replaced database loads again instead of saving old data. Only the window of Job Manager can export or import: both need a key that the server gives only to the window program.
- A Firefox add-on for Firefox 140 or later, built from the same code as the Chrome extension. `node firefox/pack.mjs` builds the add-on file, which Mozilla signs. Install [Send to Job Manager from Mozilla Add-ons](https://addons.mozilla.org/addon/send-to-job-manager/).
- An add-in for Thunderbird 128 or later on Windows and Linux. It sends a copy of the selected mails to the app, from the right-click menu of the mail list or from the toolbar of an open mail. A notification tells when a mail did not reach the app. The script `thunderbird/pack.ps1` packs the add-in as an `.xpi` file.

### Changed

- Installer downloads now carry the bundled license texts and notices. The standalone add-ons include the project license, and the AppImage includes sources and instructions for rebuilding its runtime.

- Job Manager and its Chrome, Firefox, Thunderbird and Outlook add-ons can ship independently within the same API major. Desktop-only updates no longer require a new add-on release.

- The server allows an extension by the call, not by the sender. A `chrome-extension://` or a `moz-extension://` origin may send a job ad with `POST /api/captures`. A `moz-extension://` origin, which Firefox and Thunderbird both send, may also send a mail with `POST /api/mail-imports`, as long as the request names no application. For a `moz-extension://` origin, the server answers the CORS preflight of these two calls and adds `Access-Control-Allow-Origin` to their answers, because Firefox and Thunderbird do not apply a host permission that names a port. A request from a refused origin now gets a problem document with the reason.
- Job Manager no longer saves your own mail addresses. The Outlook add-in and the Thunderbird add-in send them with each mail, and the app uses them only for that mail. A mail file that you drop or import counts as received until you change its direction. The update deletes the addresses that earlier versions saved.

## [1.0.4.16] - 2026-10-30

This first public release describes what Job Manager does.

### Added

- A desktop app for Windows and Linux that tracks job applications. It keeps the data in a local SQLite database.
- A Chrome extension that saves the job ad of the current page. It reads the job data of the page and falls back to the page text. The app shows a form with the data, and nothing is saved until you click Save.
- A status and a stage for each application, with a timestamp for each change. A "No reply" hint marks an application in progress after 14 days at the stage Applied or without a stage.
- A list that you can sort, filter, and resize. The app saves the sort order and the column widths.
- Light and dark mode, and preferred locations that the list shows first.
- A Communication tab with a timeline of mails, phone calls, video interviews, on-site interviews, notes, and reminders.
- Mail import from `.msg` and `.eml` files. The app suggests the application that a mail belongs to. It blocks images from the internet in formatted mails.
- A calendar view with an upcoming list, and markers in the list for due reminders and interviews.
- An add-in for classic Outlook on Windows that sends a copy of a mail to the app.
- A Windows setup and a Linux package for Ubuntu 24.04 and Debian. Both install the license and the third-party notices.
- Backups of the database before each schema migration.
- A local server on `127.0.0.1` that checks the origin, the host, and the user of each request.
