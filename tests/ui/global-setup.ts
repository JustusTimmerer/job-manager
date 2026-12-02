import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import {
  api,
  assertSafe,
  baseUrl,
  createApplication,
  eml,
  exePath,
  port,
  screenshotDir,
  sendPendingMail,
  statePath,
  trackerOrigin,
} from './server';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Until the server listens, fetch fails with a refused connection.
const isConnectionRefused = (error: unknown) =>
  error instanceof TypeError &&
  error.cause instanceof Error &&
  'code' in error.cause &&
  error.cause.code === 'ECONNREFUSED';
const at = (daysFromToday: number, hour: number, minute = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + daysFromToday);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
};

export default async function globalSetup() {
  if (!fs.existsSync(exePath)) {
    throw new Error(
      `Job Manager was not found at ${exePath}. Build it first, or set JOBMANAGER_EXE to the program.`,
    );
  }
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jobmanager-ui-'));
  assertSafe(dataDir);
  fs.mkdirSync(screenshotDir, { recursive: true });

  // The tests open the page with this key, as the window does with its own.
  const windowKey = randomUUID();
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    JOBMANAGER_PORT: String(port),
    JOBMANAGER_DATA_DIR: dataDir,
    JOBMANAGER_WINDOW_KEY: windowKey,
  };
  delete env.JOBMANAGER_UI_URL;
  // A separate server with an empty temporary database. Started without the
  // window program, it opens no window. The tests use only this server, never
  // port 47811 or %LOCALAPPDATA%\JobManager.
  const child = spawn(exePath, [], { env, stdio: 'ignore', windowsHide: true });
  fs.writeFileSync(
    statePath,
    JSON.stringify({ pid: child.pid, dataDir, windowKey }),
  );

  // A second instance on a busy port shows the first one and ends, so the
  // answer must come from this instance and its own database.
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(`${baseUrl}/api/info`);
      if (response.ok) {
        const { databasePath } = (await response.json()) as {
          databasePath?: unknown;
        };
        if (
          typeof databasePath === 'string' &&
          path.resolve(path.dirname(databasePath)) === path.resolve(dataDir)
        )
          break;
        throw new Error(
          `Another Job Manager answers on ${baseUrl}. Stop it, or set JOBMANAGER_TEST_PORT to a free port.`,
        );
      }
    } catch (error) {
      if (!isConnectionRefused(error)) throw error;
    }
    if (child.exitCode !== null || child.signalCode !== null)
      throw new Error(
        `Job Manager ended before it answered on ${baseUrl}. Another instance can hold that port.`,
      );
    if (attempt > 60)
      throw new Error(`Job Manager did not start on ${baseUrl}.`);
    await sleep(500);
  }

  await seed();

  // The API cannot set the time of the last change, so the setup writes it
  // into the test database. That makes the "No reply" hint visible.
  const db = new DatabaseSync(path.join(dataDir, 'jobs.db'));
  try {
    // The running app can hold the write lock.
    db.exec('PRAGMA busy_timeout = 10000');
    db.exec(
      'UPDATE applications ' +
        "SET status_changed_at = datetime('now', '-20 days') || '+00:00' " +
        "WHERE company = 'Fabrikam AG'",
    );
  } finally {
    db.close();
  }
}

async function seed() {
  const applications = [
    {
      company: 'Contoso GmbH',
      title: 'Senior .NET Developer',
      location: 'Hamburg, DE / Berlin, DE / München',
      status: 'inprogress',
      stage: 'interview2',
      url: 'https://jobs.example/contoso',
      source: 'network.example',
      employmentType: 'Vollzeit',
      salary: '70.000 – 85.000 EUR',
      appliedOn: '2026-09-28',
      notes: 'Spoke with Anna from HR about the team.',
      description:
        'Wir suchen eine erfahrene Person für unser Team.\n\n• C# und .NET\n• Azure',
    },
    {
      company: 'Fabrikam AG',
      title: 'Backend Engineer (C#)',
      location: 'München',
      status: 'inprogress',
      stage: 'applied',
      source: 'vacancies.example',
    },
    {
      company: 'Northwind Traders',
      title: 'Fullstack Developer',
      location: null,
      status: 'bookmarked',
      stage: null,
      source: 'careers.example',
    },
    {
      company: 'Woodgrove Bank',
      title: 'Software Architect',
      location: 'Hamburg / Kiel',
      status: 'rejected',
      stage: 'assessment',
      appliedOn: '2026-09-02',
      source: 'jobs.example',
    },
    {
      company: 'Tailspin Toys',
      title: 'React Developer',
      location: 'Remote',
      status: 'notapplied',
      stage: null,
      source: 'vacancies.example',
    },
    {
      company: 'Adventure Works',
      title: 'Platform Engineer',
      location: 'Köln',
      status: 'accepted',
      stage: 'offer',
      appliedOn: '2026-08-20',
    },
    {
      company: 'Litware Inc',
      title: 'Data Engineer',
      location: 'Frankfurt am Main / Eschborn / Hamburg-Altona / Wien (AT)',
      status: 'inprogress',
      stage: 'interview1',
      appliedOn: '2026-09-15',
      source: 'network.example',
    },
  ];
  const ids = new Map<string, number>();
  for (const application of applications) {
    ids.set(application.company, await createApplication(application));
  }
  const idOf = (company: string) => {
    const id = ids.get(company);
    if (id === undefined) throw new Error(`${company} was not created.`);
    return String(id);
  };
  const activitiesOf = (company: string) =>
    `/api/applications/${idOf(company)}/activities`;

  await api('PUT', '/api/settings/preferredLocations', ['Hamburg']);

  const contoso = activitiesOf('Contoso GmbH');
  await api('POST', contoso, {
    kind: 'reminder',
    title: 'Follow up with HR',
    startsAt: at(-1, 9),
  });
  await api('POST', contoso, {
    kind: 'video',
    title: '2nd interview with the team lead',
    startsAt: at(2, 10),
    endsAt: at(2, 11),
    location: 'https://teams.example/meet',
    participants: 'Anna Schmidt, Max Weber',
  });
  await api('POST', contoso, {
    kind: 'phone',
    direction: 'incoming',
    title: 'First call',
    startsAt: at(-3, 14),
    participants: 'Anna Schmidt (HR)',
    notes: 'Salary range and remote days discussed.',
  });
  await api('POST', contoso, {
    kind: 'note',
    title: 'Prepare system design questions',
    startsAt: at(0, 8),
  });
  await api('POST', activitiesOf('Fabrikam AG'), {
    kind: 'reminder',
    title: 'Send references',
    startsAt: at(0, 23, 30),
  });
  await api('POST', activitiesOf('Litware Inc'), {
    kind: 'onsite',
    title: 'On-site day',
    startsAt: at(5, 9),
    location: 'Hafenstraße 1, Hamburg',
  });
  // More entries today than a day cell shows, so the cell offers all of them.
  const busyDay = [
    { kind: 'phone', direction: 'outgoing', title: 'Call about the offer' },
    { kind: 'video', title: 'Meet the team' },
    { kind: 'onsite', title: 'Office tour' },
    { kind: 'reminder', title: 'Send the signed contract' },
    { kind: 'phone', direction: 'incoming', title: 'Call from HR' },
  ];
  for (const [index, entry] of busyDay.entries()) {
    await api('POST', activitiesOf('Adventure Works'), {
      ...entry,
      startsAt: at(0, 7 + index),
    });
  }

  const invitation = eml({
    id: 'invitation-1@woodgrove.example',
    from: 'Woodgrove Recruiting <jobs@woodgrove.example>',
    subject: 'Einladung zum Assessment',
    html:
      '<html><body><p>Hallo Alex,</p>' +
      '<p>wir laden Sie zu unserem Assessment ein.</p>' +
      '<ul><li>Dauer: 3 Stunden</li></ul></body></html>',
  });
  await api(
    'POST',
    `/api/mail-imports?applicationId=${idOf('Woodgrove Bank')}`,
    invitation,
    'Einladung.eml',
  );

  const offer = eml({
    id: 'offer-1@litware.example',
    from: 'Litware Recruiting <jobs@litware.example>',
    subject: 'Ihre Bewerbung bei Litware',
    html:
      '<html><body><p>Hallo Alex,</p>' +
      `<img src="${trackerOrigin}/pixel.png" alt="">` +
      '<p><a href="https://jobs.example/litware">Stelle ansehen</a></p>' +
      '</body></html>',
  });
  await api(
    'POST',
    `/api/mail-imports?applicationId=${idOf('Litware Inc')}`,
    offer,
    'Angebot.eml',
  );

  await sendPendingMail();
  // Seed a mail deferred with “Later” so the list shows the pending-mail button.
  await api('POST', '/api/mail-captures/take');
}
