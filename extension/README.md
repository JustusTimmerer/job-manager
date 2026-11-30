# Send to Job Manager (Chrome extension and Firefox add-on)

This extension sends the job ad on the current page to the Job Manager desktop app. It reads the job data and the page text, and the app shows a form with the result. Nothing is saved until you click Save in the app.

## Use it

1. Start Job Manager.
2. Open a job ad in Chrome or Firefox.
3. Right-click the page and select Send to Job Manager. You can also click the extension button in the toolbar.

If you select text before you right-click, the selected text becomes the description. If Job Manager does not run, the browser shows a notification.

## Load it

The extension is not in the Chrome Web Store. Load it as an unpacked extension. The main README has the steps in the section [Install the Chrome extension](../README.md#install-the-chrome-extension).

Firefox uses the same code. The script `firefox/pack.mjs` builds the Firefox add-on from this folder. It writes the manifest for Firefox and adds `firefox/namespace.js`, which gives the Firefox API the name that `background.js` uses. The main README has the steps in the sections [Install the Firefox add-on](../README.md#install-the-firefox-add-on) and [Build the installers](../README.md#build-the-installers).

## Permissions

The file `manifest.json` asks for these permissions:

| Permission | Why |
| --- | --- |
| `contextMenus` | It adds the entry Send to Job Manager to the right-click menu. |
| `activeTab` | It lets the extension read the page that you act on. It gives no access to other tabs. |
| `scripting` | It runs the code that reads the job ad in the current page. |
| `notifications` | If the app does not run or does not accept the job ad, it shows a notification. |
| Host `http://127.0.0.1:47811/*` | It lets the extension send the job ad to the app on your computer. Firefox asks the app with a preflight request before it sends, and the app answers it. |

## Where the data goes

The extension sends data only to `http://127.0.0.1:47811`. This address is the Job Manager app on the same computer. The extension has no other server, no account, and no tracking. It only sends a job ad (`POST /api/captures`). The app rejects every other request from an extension. See the README section [Security](../README.md#security).

The Firefox add-on declares the data that it sends: browsing activity (the address of the page) and website content (the text of the job ad). Firefox shows both before the install.

## Test it

The tests in `tests/extraction` run the extraction code on small made-up job ad pages. See the README section [Test the job ad extraction](../README.md#test-the-job-ad-extraction). The tests in `tests/extension` run the background script as Chrome and as Firefox load it, and check the Firefox build. See the README section [Test the extension](../README.md#test-the-extension).
