// Saves a job ad page into the ignored captures folder and prints what the
// extension extracts from it. A captured page carries other people's data,
// so it never becomes a fixture.
// Usage: npm run capture -- <name> <url>
//        npm run capture -- <name> <url> --login
// With --login, a visible Chrome window opens. Sign in there. The script saves the page
// as soon as the job page is back, and waits up to 15 minutes for that.
import fs from 'node:fs';
import path from 'node:path';
import { capturePath, extractScript, launch } from './browser.mjs';

const args = process.argv.slice(2);
const login = args.includes('--login');
const [name, url] = args.filter((arg) => arg !== '--login');
if (!name || !url) {
  console.error('Usage: npm run capture -- <name> <url> [--login]');
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const target = new URL(url);

const browser = await launch({ visible: login });
try {
  const page = login ? (await browser.pages())[0] : await browser.newPage();
  if (!login) {
    await page.setViewport({ width: 1366, height: 900 });
    // Images, fonts and videos do not matter for the extraction and only make the fixture large.
    await page.setRequestInterception(true);
    page.on('request', (request) =>
      ['image', 'media', 'font'].includes(request.resourceType()) ? request.abort() : request.continue(),
    );
  }
  await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });

  if (login) {
    // Wait until the sign-in is done and the browser is back on the job page.
    const deadline = Date.now() + 15 * 60 * 1000;
    let lastNotice = 0;
    while (true) {
      const current = new URL(page.url());
      const back = current.host === target.host && current.pathname === target.pathname;
      if (back && (await page.$('h1, h2, h3'))) break;
      if (Date.now() > deadline) throw new Error('Nobody signed in within 15 minutes.');
      if (Date.now() - lastNotice > 60000) {
        console.log('Waiting for the sign-in in the Chrome window…');
        lastNotice = Date.now();
      }
      await sleep(1000);
    }
    // Single-page apps load the ad after the page itself.
    await page.waitForNetworkIdle({ idleTime: 1500, timeout: 30000 }).catch(() => undefined);
    await sleep(2000);
  }

  // Chrome leaves out all scripts when it saves a page, also the JSON-LD job data.
  // A template element keeps a copy for the developer who rebuilds the page.
  await page.evaluate(() => {
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
      const copy = document.createElement('template');
      copy.setAttribute('data-ld-json', '');
      copy.content.append(script.textContent);
      script.after(copy);
    }
  });

  const session = await page.createCDPSession();
  const { data } = await session.send('Page.captureSnapshot', { format: 'mhtml' });
  const file = capturePath(`${name}.mhtml`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
  console.log(`Saved ${file} (${Math.round(data.length / 1024)} KB)`);

  const result = await page.evaluate(extractScript());
  console.log(JSON.stringify({ ...result, description: result.description?.slice(0, 300) }, null, 2));
} finally {
  await browser.close();
}
