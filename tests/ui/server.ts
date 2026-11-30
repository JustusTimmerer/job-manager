// The port, the paths, the safety check and the request helpers of the Job
// Manager instance that global-setup.ts starts for the UI tests.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export const port = Number(process.env.JOBMANAGER_TEST_PORT ?? 47892);
export const baseUrl = `http://127.0.0.1:${String(port)}`;
// No server listens here. A mail image from this origin must never load.
export const trackerOrigin = 'http://127.0.0.1:47999';
export const statePath = path.join(here, '.state.json');
export const screenshotDir =
  process.env.JOBMANAGER_SCREENSHOTS ??
  path.join(here, 'test-results', 'screenshots');

export const exePath =
  process.env.JOBMANAGER_EXE ??
  path.join(
    here,
    '..',
    '..',
    'src',
    'JobManager',
    'bin',
    'Debug',
    'net10.0',
    'JobManager.Server.exe',
  );

export interface ServerState {
  pid: number;
  dataDir: string;
  windowKey: string;
}

export function assertSafe(dataDir: string) {
  if (port === 47811)
    throw new Error(
      'Port 47811 belongs to the real Job Manager. ' +
        'Use another JOBMANAGER_TEST_PORT.',
    );
  const real = path
    .resolve(process.env.LOCALAPPDATA ?? os.homedir(), 'JobManager')
    .toLowerCase();
  if (path.resolve(dataDir).toLowerCase().startsWith(real))
    throw new Error('The test data folder must not be the real data folder.');
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

export async function api(
  method: string,
  url: string,
  body?: unknown,
  fileName?: string,
): Promise<unknown> {
  const headers: Record<string, string> = {};
  let content: string | undefined;
  if (fileName !== undefined && typeof body === 'string') {
    headers['Content-Type'] = 'application/octet-stream';
    headers['X-File-Name'] = fileName;
    content = body;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    content = JSON.stringify(body);
  }
  const response = await fetch(`${baseUrl}${url}`, {
    method,
    headers,
    body: content,
  });
  if (!response.ok)
    throw new Error(
      `${method} ${url}: ${String(response.status)} ${await response.text()}`,
    );
  return response.status === 204 ? null : ((await response.json()) as unknown);
}

export async function createApplication(input: object): Promise<number> {
  const created = await api('POST', '/api/applications', input);
  const application = isRecord(created) ? created.application : undefined;
  if (!isRecord(application) || typeof application.id !== 'number')
    throw new Error('The created application has no id.');
  return application.id;
}

export async function storedTheme(): Promise<unknown> {
  const settings = await api('GET', '/api/settings');
  return isRecord(settings) ? settings.theme : undefined;
}

const CRLF = String.fromCharCode(13, 10);

interface Mail {
  id: string;
  from: string;
  subject: string;
  html?: string;
  text?: string;
}

export function eml({ id, from, subject, html, text }: Mail) {
  const lines = [
    `From: ${from}`,
    'To: Alex <alex@example.com>',
    `Subject: ${subject}`,
    'Date: Wed, 07 Oct 2026 10:15:00 +0200',
    `Message-ID: <${id}>`,
    'MIME-Version: 1.0',
  ];
  if (html) {
    lines.push(
      'Content-Type: multipart/mixed; boundary="b1"',
      '',
      '--b1',
      'Content-Type: text/html; charset=utf-8',
      '',
      html,
    );
    lines.push(
      '--b1',
      'Content-Type: application/pdf; name="Agenda.pdf"',
      'Content-Disposition: attachment; filename="Agenda.pdf"',
    );
    lines.push(
      'Content-Transfer-Encoding: base64',
      '',
      'JVBERi0xLjQK',
      '--b1--',
      '',
    );
  } else {
    lines.push('Content-Type: text/plain; charset=utf-8', '', text ?? '', '');
  }
  return lines.join(CRLF);
}

let mailCounter = 0;

// A mail from Outlook that waits for the user to pick an application.
export async function sendPendingMail() {
  mailCounter++;
  const mail = eml({
    id: `pending-${String(Date.now())}-${String(mailCounter)}@contoso-gmbh.example`,
    from: 'Anna Schmidt <anna.schmidt@contoso-gmbh.example>',
    subject: 'Termin bestätigt',
    text: 'Wir freuen uns auf das Gespräch am Montag.',
  });
  return api('POST', '/api/mail-imports', mail, 'Termin.eml');
}

export function readState(): ServerState {
  const state: unknown = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  if (
    !isRecord(state) ||
    typeof state.pid !== 'number' ||
    typeof state.dataDir !== 'string' ||
    typeof state.windowKey !== 'string'
  )
    throw new Error(`${statePath} does not hold a test server state.`);
  return {
    pid: state.pid,
    dataDir: state.dataDir,
    windowKey: state.windowKey,
  };
}
