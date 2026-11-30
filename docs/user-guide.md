# Using Job Manager

[Save a job ad](#save-a-job-ad) · [Status and stage](#status-and-stage) · [Sort, filter, and resize the list](#sort-filter-and-resize-the-list)

## Save a job ad

1. Start Job Manager.
2. Open a job ad in Chrome or Firefox.
3. Right-click the page and select Send to Job Manager. You can also click the extension button in the toolbar.
4. In the Job Manager window, make sure that the fields are correct.
5. Click Save.

If Job Manager does not run, the browser shows a notification. Start the app and try again.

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

## Data and backups

The database is `%LOCALAPPDATA%\JobManager\jobs.db` on Windows and `~/.local/share/JobManager/jobs.db` on Linux. The app shows the full path at the bottom of the window.

To make a backup while the app runs, open Settings with the gear button and click Export… under Database. The app writes a complete copy of the database and hands it to the window as a download, named for the time, for example `jobs-20261130-101530.db`. The app sees only that the download started, not where the window saved it. You can also close the app and copy `jobs.db`.

To restore a backup, click Import… under Database and choose the file. Before the import, the app shows: "You are overwriting the current jobs.db. If you want to keep the current db, export it first." Cancel keeps everything as it is. The import replaces the whole database with the file. Job Manager holds one database and never merges two. The app imports only a SQLite database that passes the integrity check of SQLite, has no entries that refer to missing entries, and has the tables of Job Manager at a schema version that the app knows. It refuses any other file with a message, and the current database stays as it is. A file of an older version is updated as at every start, with the backup that the next paragraphs describe. The import makes no other backup. After the import, the window loads again and shows the imported data. If the app cannot read the settings of a database, Settings still opens with Export… and Import…, so you can restore another file. Appearance and preferred locations then cannot change, so no save replaces the stored settings with defaults. If the app cannot read the stored theme when it starts, the window follows the theme of the system, so the app still opens. Settings stays open while an export or an import runs, so its answer is shown there.

Export and import use the backup API of SQLite. The import writes into the open database file in one transaction. If it fails halfway, the database stays as it was. Before it writes, the import waits until the requests that run have ended, and requests that arrive meanwhile wait until the import has ended. So each request works on one database from start to end. If the running requests do not end within 30 seconds, the app refuses the import, and the database stays as it was. Both keep their temporary copy in the temporary folder of the system and delete it when they are done.

Each answer of the server names the database that it came from in the header `X-Database-Generation`, and the event stream of the UI names it when it connects and after each import. The name changes with each import and each start of the app. The UI sends the name it read with each request. The server refuses a request with an older name with 412 and changes nothing, and the UI then loads again. A window that missed the import, for example while its connection was lost, therefore cannot save old data over the imported database.

The database stores its schema version in `PRAGMA user_version`. To change the schema, append a new SQL entry to the `_shippedMigrations` list in `src/JobManager.Infrastructure/Migrations/DatabaseMigrator.cs`. Do not edit entries that already exist. The app applies new entries at the next start. It runs each entry with foreign keys off, so an entry can rebuild a table. If an entry leaves a row that refers to a missing row, the app refuses that entry and does not start. The entries before it in the same start stay applied. So the database keeps the version of the last entry that succeeded.

Before the app applies a migration, it copies the database to the `backups` folder next to `jobs.db`. The file name contains the old schema version and the time, for example `jobs-v1-20261007-155454.db`. To undo a failed upgrade, close the app and copy this file back to `jobs.db`.

If the database has a newer schema version than the app knows, the app does not start. This prevents an old version of the app from changing data that it does not understand.
