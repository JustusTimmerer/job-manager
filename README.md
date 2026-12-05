# Job Manager

Job Manager is a Windows and Linux desktop app for tracking your own job search. Save a vacancy from your browser, keep the emails and notes with the application, and see which interviews and follow-ups are coming up. Your applications and saved mail stay in a SQLite database on your computer.

![Five fictional job applications in Job Manager, with two bookmarked and three at different stages of the interview process.](docs/applications.png)

## From job ad to interview

1. **Save the ad.** Right-click a vacancy in Chrome or Firefox and choose **Send to Job Manager**. Review the company, role, and description before saving. You can also enter a job by hand.
2. **Keep the conversation with the application.** Attach a message from Thunderbird or classic Outlook for Windows, or drop an `.eml` or `.msg` file into the app. The original email stays in your mailbox.
3. **Track the next step.** Change the application stage after you apply or hear back. Add an interview or a reminder to see it on the calendar alongside your other applications.

## Getting Started

1. Download the Windows installer (`.exe`), Ubuntu or Debian package (`.deb`), or x86-64 Linux AppImage from the [latest release](https://github.com/JustusTimmerer/job-manager/releases/latest). Fedora and Bazzite use the AppImage. Follow the [installation steps for your system](docs/getting-started.md#install-with-the-setup).
2. Open Job Manager and select **+ New application** to enter a job. A new database comes with one fictional application you can edit or delete. To make a backup, open **Settings → Database → Export**.

### Browser and mail add-ons

Keep Job Manager open when sending job ads or email from another app. Choose the add-on for the browser or mail program you use.

| Add-on | Where to get it | How to install it |
| --- | --- | --- |
| [Chrome](docs/getting-started.md#install-the-chrome-extension) | Included with Job Manager, or download `send-to-job-manager-chrome-<version>.zip` from the [latest release](https://github.com/JustusTimmerer/job-manager/releases/latest). | Copy the folder path from **Settings → Chrome extension** in Job Manager, or extract the ZIP. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and select the folder containing `manifest.json`. |
| [Firefox 140 or later](docs/getting-started.md#install-the-firefox-add-on) | [Send to Job Manager on Mozilla Add-ons](https://addons.mozilla.org/addon/send-to-job-manager/) | Open the listing in Firefox and click **Add to Firefox**. |
| [Thunderbird 128 or later](docs/getting-started.md#install-the-thunderbird-add-in) | Download `send-mail-to-job-manager-<version>.xpi` from the [latest release](https://github.com/JustusTimmerer/job-manager/releases/latest). | In **≡ → Add-ons and Themes**, open the gear menu, choose **Install Add-on From File**, select the downloaded `.xpi`, and click **Add**. |
| [64-bit classic Outlook for Windows](docs/getting-started.md#install-the-outlook-add-in) | Included in the Job Manager Windows installer. | Select **Turn on the Outlook add-in** during setup, or open **Settings → Outlook add-in → Turn on** in Job Manager. Restart Outlook. |

[User guide](docs/user-guide.md) · [Changelog](CHANGELOG.md)

## Contribute

- **Report a bug or suggest a feature.** For a bug, include your Job Manager version, operating system, and the steps that reproduce it. For a feature, describe what you want to do in your job search. [Open an issue](https://github.com/JustusTimmerer/job-manager/issues/new/choose)
- **Improve the code or documentation.** Fork the repository, make your change on a `feature/` branch from `develop`, and open a pull request back into `develop`. The [contribution guide](CONTRIBUTING.md) explains the workflow. The [development guide](docs/development.md) covers building from source and running the tests.

## License

Job Manager is free to use for your own job search. Commercial use requires a separate license. [License and job-search permission](LICENSE)
