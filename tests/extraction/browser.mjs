import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = path.dirname(fileURLToPath(import.meta.url));

const candidates = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].filter(Boolean);

// The login profile keeps cookies, so you sign in to a portal once and later captures reuse the session.
export const loginProfile = path.join(here, '.login-profile');

export function launch({ visible = false } = {}) {
  const executablePath = candidates.find((p) => fs.existsSync(p));
  if (!executablePath) throw new Error('Chrome or Edge was not found. Set CHROME_PATH to the browser program.');
  return puppeteer.launch({
    executablePath,
    headless: !visible,
    defaultViewport: visible ? null : undefined,
    userDataDir: visible ? loginProfile : undefined,
    // cases.json expects German number formats, such as "65.000" in a salary.
    args: ['--lang=de-DE', ...(visible ? ['--window-size=1400,950'] : [])],
  });
}

// The same function that the extension runs in a job ad page.
export function extractScript() {
  const source = fs.readFileSync(path.join(here, '../../extension/background.js'), 'utf8');
  return `(${source.slice(source.indexOf('function extractJob()'))})()`;
}

export const fixturePath = (name) => path.join(here, 'fixtures', name);
export const capturePath = (name) => path.join(here, 'captures', name);
