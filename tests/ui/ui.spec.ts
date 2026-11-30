// Checks every view in the light and the dark theme: the important elements
// are visible and not covered, and axe finds no text below the WCAG AA
// contrast of 4.5:1 (3:1 for large text).
import fs from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';

import {
  api,
  createApplication,
  readState,
  screenshotDir,
  sendPendingMail,
  storedTheme,
  trackerOrigin,
} from './server';

async function expectUncovered(
  locator: Locator,
  { receivesPointer = true } = {},
) {
  await expect(locator).toBeVisible();
  await locator.scrollIntoViewIfNeeded();
  const problem = await locator.evaluate((element, checkHit) => {
    const box = element.getBoundingClientRect();
    if (box.width < 1 || box.height < 1) return 'has no size';
    if (!checkHit) return null;
    const top = document.elementFromPoint(
      box.left + box.width / 2,
      box.top + box.height / 2,
    );
    if (!top) return 'is outside the window';
    if (top === element || element.contains(top)) return null;
    return `is covered by <${top.tagName.toLowerCase()} class="${top.getAttribute('class') ?? ''}">`;
  }, receivesPointer);
  expect(
    problem,
    await locator.evaluate((e) => e.outerHTML.slice(0, 140)),
  ).toBeNull();
}

async function expectAllUncovered(locator: Locator) {
  const all = await locator.all();
  expect(all.length, 'expected at least one element').toBeGreaterThan(0);
  for (const element of all) await expectUncovered(element);
}

async function expectEachUncovered(locators: Locator[]) {
  for (const locator of locators) await expectUncovered(locator);
}

// The mail body in the iframe is the sender's design, so axe leaves it out.
async function expectReadable(page: Page, view: string) {
  const results = await new AxeBuilder({ page })
    .withRules(['color-contrast'])
    .exclude('iframe')
    .analyze();
  const problems = results.violations.flatMap((violation) =>
    violation.nodes.map(
      (node) =>
        `${node.target.join(' ')}: ${node.any.map((check) => check.message).join(' ')}`,
    ),
  );
  expect(problems, `contrast problems in ${view}`).toEqual([]);
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: path.join(screenshotDir, `${name}.png`) });
}

const buttons = (scope: Locator, names: string[]) =>
  names.map((name) => scope.getByRole('button', { name, exact: true }));

const applicationTable = (page: Page) =>
  page.getByRole('table', { name: 'Applications' });

const row = (page: Page, title: string) =>
  applicationTable(page)
    .getByRole('row')
    .filter({ has: page.getByRole('cell', { name: title, exact: true }) });

const editDialog = (page: Page) =>
  page.getByRole('dialog', { name: 'Edit application' });

const pendingMailButton = (page: Page) =>
  page.getByRole('button', { name: /mails? to attach$/ });

const dueMarkers = (scope: Locator) =>
  scope.getByRole('button', { name: /, \d+ due$/ });

const locationToggles = (scope: Locator) =>
  scope.getByRole('button', { name: /^\+\d+ more locations of / });

// The dialog remounts when its record arrives, so wait for it.
async function openApplication(page: Page, title: string) {
  await row(page, title)
    .getByRole('cell', { name: title, exact: true })
    .click();
  await expect(
    editDialog(page).getByRole('textbox', { name: 'Job title *' }),
  ).toHaveValue(title);
}

async function openCommunication(page: Page, title: string) {
  await openApplication(page, title);
  await editDialog(page).getByRole('tab', { name: 'Communication' }).click();
}

const longDate = (date: Date) =>
  date.toLocaleDateString('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

for (const theme of ['light', 'dark'] as const) {
  test.describe(`${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await api('PUT', '/api/settings/theme', theme);
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(
        applicationTable(page).getByRole('row').nth(1),
      ).toBeVisible();
    });

    test('application list', async ({ page }) => {
      await expectEachUncovered([
        page.getByRole('heading', { name: 'Job Manager', level: 1 }),
        page.getByRole('tab', { name: 'Applications' }),
        page.getByRole('tab', { name: 'Calendar' }),
        page.getByRole('searchbox', { name: 'Search applications' }),
        page.getByRole('button', { name: 'Settings' }),
        page.getByRole('button', { name: '+ New application' }),
      ]);
      await expectUncovered(pendingMailButton(page));
      await expectAllUncovered(
        page
          .getByRole('group', { name: 'Filter by status' })
          .getByRole('button'),
      );
      const table = applicationTable(page);
      await expectAllUncovered(
        table
          .getByRole('columnheader')
          .getByRole('button', { name: /^(?!Filter )/ }),
      );
      await expectAllUncovered(table.getByRole('combobox', { name: 'Stage' }));
      await expectAllUncovered(table.getByRole('combobox', { name: 'Status' }));
      await expectAllUncovered(dueMarkers(table));
      await expectAllUncovered(table.getByTitle('Preferred location'));
      await expectAllUncovered(locationToggles(table));
      await expectUncovered(page.getByText(/^No reply for \d+ days$/));
      await expectUncovered(page.getByText(/^Database: /));

      const contoso = row(page, 'Senior .NET Developer');
      const toggle = locationToggles(contoso);
      const hidden = (await toggle.getAttribute('title'))?.split('\n') ?? [];
      expect(
        hidden.length,
        'the toggle names the hidden locations',
      ).toBeGreaterThan(0);
      await toggle.click();
      await expectEachUncovered(
        hidden.map((location) => contoso.getByText(location, { exact: true })),
      );
      await shot(page, `${theme}-list`);
      await expectReadable(page, 'the application list');
    });

    test('filter menu', async ({ page }) => {
      await page.getByRole('button', { name: 'Filter Location' }).click();
      const menu = page.getByRole('dialog', {
        name: 'Sort and filter Location',
      });
      await expectUncovered(menu);
      await expectAllUncovered(menu.getByRole('button'));
      await expectUncovered(
        menu.getByRole('searchbox', { name: 'Search values' }),
      );
      await expectUncovered(menu.getByRole('checkbox', { name: 'Select all' }));
      await shot(page, `${theme}-filter-menu`);
      await expectReadable(page, 'the filter menu');
    });

    test('due marker details', async ({ page }) => {
      await dueMarkers(row(page, 'Senior .NET Developer')).hover();
      const tooltip = page.getByRole('tooltip');
      await expectUncovered(tooltip, { receivesPointer: false });
      await expect(tooltip).toContainText('Follow up with HR');
      await expectReadable(page, 'the due marker details');
    });

    test('application details', async ({ page }) => {
      await openApplication(page, 'Senior .NET Developer');
      const dialog = editDialog(page);
      await expectAllUncovered(dialog.getByRole('tab'));
      await expectAllUncovered(dialog.getByRole('textbox'));
      await expectUncovered(dialog.getByLabel('Applied on', { exact: true }));
      await expectUncovered(dialog.getByRole('combobox', { name: 'Stage' }));
      await expectUncovered(dialog.getByRole('combobox', { name: 'Status' }));
      await expectAllUncovered(dialog.getByRole('listitem'));
      await expectEachUncovered(buttons(dialog, ['Delete', 'Cancel', 'Save']));
      await shot(page, `${theme}-details`);
      await expectReadable(page, 'the application details');
    });

    test('communication tab', async ({ page }) => {
      await openCommunication(page, 'Senior .NET Developer');
      const dialog = editDialog(page);
      const cards = dialog.getByRole('article');
      await expect(cards.first()).toBeVisible();
      await expectEachUncovered(
        buttons(dialog, [
          '+ Phone call',
          '+ Video interview',
          '+ On-site interview',
          '+ Email',
          '+ Note',
          '+ Reminder',
          'Import mail file…',
        ]),
      );
      await expectAllUncovered(cards);
      await expectAllUncovered(
        cards.getByRole('button', { name: /^(Edit|Delete) / }),
      );
      await expectUncovered(dialog.getByRole('checkbox', { name: 'Done' }));
      await shot(page, `${theme}-communication`);
      await expectReadable(page, 'the communication tab');

      await dialog
        .getByRole('button', { name: '+ Phone call', exact: true })
        .click();
      const form = dialog.getByRole('form', { name: 'New entry' });
      await expectAllUncovered(form.getByRole('radio'));
      await expectEachUncovered([
        form.getByLabel('When', { exact: true }),
        form.getByLabel('Until (optional)', { exact: true }),
        form.getByRole('combobox', { name: 'Direction' }),
        form.getByRole('textbox', { name: 'Title' }),
        form.getByRole('textbox', { name: 'With' }),
        form.getByRole('textbox', { name: 'Phone number' }),
        form.getByRole('textbox', { name: 'Notes' }),
      ]);
      await expectEachUncovered(buttons(form, ['Cancel', 'Add entry']));
      await expectReadable(page, 'the entry form');
      await form.getByRole('button', { name: 'Cancel', exact: true }).click();
    });

    test('imported mail', async ({ page }) => {
      await openCommunication(page, 'Software Architect');
      const card = editDialog(page)
        .getByRole('article')
        .filter({ hasText: 'Einladung zum Assessment' });
      await expectUncovered(card);
      await expectEachUncovered([
        ...buttons(card, ['Text', 'Formatted', 'Open original mail']),
        card.getByRole('link', { name: 'Save .eml', exact: true }),
      ]);
      await card
        .getByRole('button', { name: 'Formatted', exact: true })
        .click();
      const frame = card.getByTitle('Mail: Einladung zum Assessment');
      await expectUncovered(frame);
      await expect(frame.contentFrame().locator('body')).toContainText(
        'Assessment',
      );
      await shot(page, `${theme}-mail`);
      await expectReadable(page, 'the imported mail');
    });

    test('empty communication and error notice', async ({ page }) => {
      await openCommunication(page, 'Fullstack Developer');
      await expectUncovered(page.getByText(/^No communication yet/));
      const fileChooser = page.waitForEvent('filechooser');
      await editDialog(page)
        .getByRole('button', { name: 'Import mail file…', exact: true })
        .click();
      await (
        await fileChooser
      ).setFiles({
        name: 'notes.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('not a mail'),
      });
      await expectUncovered(
        page.getByText('Only mail files (.msg or .eml) can be added here.'),
      );
      await expectReadable(page, 'the empty communication tab with an error');
    });

    test('attach mail dialog and success notice', async ({ page }) => {
      await sendPendingMail();
      await page.reload();
      const dialog = page.getByRole('dialog', { name: 'Attach mail' });
      await pendingMailButton(page).or(dialog).first().waitFor();
      if (!(await dialog.isVisible())) await pendingMailButton(page).click();
      await expectUncovered(
        dialog.getByRole('region', { name: 'Mail preview' }),
      );
      await expectAllUncovered(dialog.getByRole('radio'));
      await expectAllUncovered(dialog.getByRole('combobox'));
      await expectEachUncovered(
        buttons(dialog, ['Discard', 'Later', 'Attach']),
      );
      await shot(page, `${theme}-attach`);
      await expectReadable(page, 'the attach mail dialog');

      await dialog.getByRole('button', { name: 'Attach', exact: true }).click();
      const outsideAnnouncement = page.locator(':not([role="status"] *)');
      await expectUncovered(
        page.getByText(/^Mail attached to /).and(outsideAnnouncement),
      );
      await expect(
        page.getByRole('status', { name: 'Announcements' }),
      ).toHaveText(/^Mail attached to /);
      await expectReadable(page, 'the success notice');
    });

    test('calendar and agenda', async ({ page }) => {
      await page.getByRole('tab', { name: 'Calendar' }).click();
      const today = new Date();
      const month = page.getByRole('region', {
        name: today.toLocaleDateString('en-US', {
          month: 'long',
          year: 'numeric',
        }),
      });
      await expect(month).toBeVisible();
      await expectEachUncovered([
        ...buttons(month, [
          'Previous month',
          'Next month',
          'Today',
          '+ New entry',
        ]),
        month.getByRole('heading', { level: 2 }),
      ]);
      const weekdays = Array.from({ length: 7 }, (_, index) =>
        new Date(2024, 0, 1 + index).toLocaleDateString('en-US', {
          weekday: 'short',
        }),
      );
      await expectEachUncovered(
        weekdays.map((weekday) => month.getByText(weekday, { exact: true })),
      );
      await expectAllUncovered(
        month.getByRole('button', { name: /^\d{1,2}:\d{2}/ }),
      );
      await expectAllUncovered(
        page
          .getByRole('complementary', { name: 'Upcoming' })
          .getByRole('button'),
      );
      await shot(page, `${theme}-calendar`);
      await expectReadable(page, 'the calendar');

      const fifteenth = new Date(today.getFullYear(), today.getMonth(), 15);
      await month
        .getByRole('button', { name: `Add an entry on ${longDate(fifteenth)}` })
        .click();
      const form = page
        .getByRole('dialog', { name: 'New calendar entry' })
        .getByRole('form', { name: 'New entry' });
      await expectAllUncovered(form.getByRole('radio'));
      await expectEachUncovered([
        form.getByRole('combobox', { name: 'Application *' }),
        form.getByLabel('When', { exact: true }),
        form.getByLabel('Until (optional)', { exact: true }),
        form.getByRole('textbox', { name: 'Title' }),
        form.getByRole('textbox', { name: 'With' }),
        form.getByRole('textbox', { name: 'Meeting link' }),
        form.getByRole('textbox', { name: 'Notes' }),
        ...buttons(form, ['Cancel', 'Add entry']),
      ]);
      await expectReadable(page, 'the new calendar entry');
    });

    test('day entries dialog', async ({ page }) => {
      await page.getByRole('tab', { name: 'Calendar' }).click();
      const today = longDate(new Date());
      await page.getByRole('button', { name: `more on ${today}` }).click();
      const dialog = page.getByRole('dialog', { name: `Entries on ${today}` });
      await expectUncovered(dialog.getByRole('heading', { level: 2 }));
      await expectAllUncovered(
        dialog.getByRole('listitem').getByRole('button'),
      );
      await expectAllUncovered(dialog.getByRole('button', { name: 'Close' }));
      await shot(page, `${theme}-day`);
      await expectReadable(page, 'the day entries dialog');
    });

    // The hidden app window takes job ads from the server as well, so the page
    // gets its own answer.
    test('job ad from the browser', async ({ page }) => {
      await page.route(
        '**/api/captures/take',
        (route) =>
          route.fulfill({
            json: {
              company: 'Contoso GmbH',
              title: 'Lead .NET Developer',
              location: 'Hamburg',
              url: 'https://jobs.example/contoso',
              source: 'jobs.example',
              employmentType: 'Vollzeit',
              description: 'Wir suchen eine Person, die unser Team leitet.',
            },
          }),
        { times: 1 },
      );
      await page.reload();
      const dialog = page.getByRole('dialog', { name: 'New application' });
      await expectEachUncovered([
        dialog.getByRole('heading', { name: 'New application' }),
        dialog.getByText(/^Sent from jobs\.example\./),
        dialog.getByText(/^You already saved this job ad/),
        dialog.getByRole('button', { name: 'Open the existing entry' }),
      ]);
      await expectAllUncovered(dialog.getByRole('textbox'));
      await expectUncovered(dialog.getByLabel('Applied on', { exact: true }));
      await expectUncovered(dialog.getByRole('combobox', { name: 'Stage' }));
      await expectUncovered(dialog.getByRole('combobox', { name: 'Status' }));
      await expectEachUncovered(buttons(dialog, ['Cancel', 'Save']));
      await shot(page, `${theme}-job-ad`);
      await expectReadable(page, 'the job ad from the browser');

      await dialog
        .getByRole('textbox', { name: 'Job title *' })
        .fill('Lead .NET Developer (m/f/d)');
      await page.keyboard.press('Escape');
      await expectUncovered(
        dialog.getByText('Unsaved changes. Save them or click Cancel.'),
      );
      await expectReadable(page, 'the job ad with unsaved changes');
      await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
      await expect(dialog).toBeHidden();
    });

    test('settings dialog', async ({ page }) => {
      await page.getByRole('button', { name: 'Settings' }).click();
      const dialog = page.getByRole('dialog', { name: 'Settings' });
      await expectAllUncovered(dialog.getByRole('radio'));
      await expectAllUncovered(
        dialog.getByRole('button', { name: /^Remove / }),
      );
      await expectEachUncovered([
        dialog.getByRole('textbox', { name: 'Add a preferred location' }),
        ...buttons(dialog, ['Add', 'Cancel', 'Save', 'Export…', 'Import…']),
      ]);
      await shot(page, `${theme}-settings`);
      await expectReadable(page, 'the settings dialog');
    });

    test('empty filter result', async ({ page }) => {
      await page
        .getByRole('searchbox', { name: 'Search applications' })
        .fill('no such application');
      await expectUncovered(
        page.getByRole('cell', { name: /^No application matches the filters/ }),
      );
      await expectUncovered(page.getByText(/^Showing \d+ of \d+/));
      await expectReadable(page, 'the empty filter result');
    });
  });
}

test('the theme setting is saved and survives a reload', async ({ page }) => {
  await api('PUT', '/api/settings/theme', 'light');
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  const settings = page.getByRole('dialog', { name: 'Settings' });
  const openSettings = () =>
    page.getByRole('button', { name: 'Settings' }).click();
  const chooseTheme = (name: string) =>
    settings.getByRole('radio', { name }).click();
  const clickFooter = (name: string) =>
    settings.getByRole('button', { name, exact: true }).click();

  await openSettings();
  await chooseTheme('Dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await clickFooter('Cancel');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await openSettings();
  await chooseTheme('Dark');
  await clickFooter('Save');
  await expect(settings).toBeHidden();
  expect(await storedTheme()).toBe('dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.emulateMedia({ colorScheme: 'light' });
  await openSettings();
  await chooseTheme('System');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await clickFooter('Save');
  await expect(settings).toBeHidden();
  expect(await storedTheme()).toBe('system');
});

test('an exported database can be imported again', async ({
  page,
}, testInfo) => {
  await page.goto(`/#windowKey=${readState().windowKey}`);
  await expect(applicationTable(page).getByRole('row').nth(1)).toBeVisible();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  const settingsButton = (name: string) =>
    settings.getByRole('button', { name, exact: true });
  await page.getByRole('button', { name: 'Settings' }).click();

  const downloading = page.waitForEvent('download');
  await settingsButton('Export…').click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^jobs-\d{8}-\d{6}\.db$/);
  const exported = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(exported);
  await settingsButton('Cancel').click();

  const added = 'Litware Export Check';
  await createApplication({ company: added, title: 'Tester' });
  await page.reload();
  await expect(page.getByRole('cell', { name: added })).toBeVisible();

  await page.getByRole('button', { name: 'Settings' }).click();
  const choosing = page.waitForEvent('filechooser');
  await settingsButton('Import…').click();
  await (await choosing).setFiles(exported);
  await expect(
    settings.getByText(
      'You are overwriting the current jobs.db. If you want to keep the ' +
        'current db, export it first.',
    ),
  ).toBeVisible();
  await settingsButton(`Import ${download.suggestedFilename()}`).click();

  await expect(settings).toBeHidden();
  await expect(applicationTable(page).getByRole('row').nth(1)).toBeVisible();
  await expect(page.getByRole('cell', { name: added })).toHaveCount(0);
});

test('a clean export restores a database whose settings cannot be read', async ({
  page,
}, testInfo) => {
  await page.goto(`/#windowKey=${readState().windowKey}`);
  await expect(applicationTable(page).getByRole('row').nth(1)).toBeVisible();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  const settingsButton = (name: string) =>
    settings.getByRole('button', { name, exact: true });
  const importFile = async (file: string, name: string) => {
    const choosing = page.waitForEvent('filechooser');
    await settingsButton('Import…').click();
    await (await choosing).setFiles(file);
    await settingsButton(`Import ${name}`).click();
    await expect(settings).toBeHidden();
  };
  await page.getByRole('button', { name: 'Settings' }).click();
  const downloading = page.waitForEvent('download');
  await settingsButton('Export…').click();
  const download = await downloading;
  const clean = testInfo.outputPath('clean.db');
  await download.saveAs(clean);
  const broken = testInfo.outputPath('broken.db');
  fs.copyFileSync(clean, broken);
  const database = new DatabaseSync(broken);
  database
    .prepare(
      'INSERT OR REPLACE INTO settings (key, value, updated_at) ' +
        "VALUES ('theme', 'not-json', '2026-10-01 09:00:00+00:00')",
    )
    .run();
  database.close();

  await importFile(broken, 'broken.db');
  await expect(
    page
      .getByRole('alert')
      .filter({ hasText: 'The settings could not be loaded' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(
    settings.getByText(/The settings could not be loaded/),
  ).toBeVisible();
  await expect(settingsButton('Save')).toHaveCount(0);
  await importFile(clean, 'clean.db');

  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(settings.getByRole('radio', { name: 'Light' })).toBeVisible();
  await expect(settingsButton('Save')).toBeVisible();
  await settingsButton('Cancel').click();
});

test('an open dialog keeps the keyboard focus and gives it back', async ({
  page,
}) => {
  await page.goto('/');
  await expect(applicationTable(page).getByRole('row').nth(1)).toBeVisible();
  const opener = page.getByRole('button', { name: 'Settings' });
  await expect(opener).toBeEnabled();
  await opener.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await expect(dialog).toBeVisible();

  const morePressesThanTabStops = 20;
  for (let step = 0; step < 2 * morePressesThanTabStops; step++) {
    await page.keyboard.press(
      step < morePressesThanTabStops ? 'Tab' : 'Shift+Tab',
    );
    expect(
      await dialog.evaluate((element) =>
        element.contains(document.activeElement),
      ),
    ).toBe(true);
  }

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test('a mail keeps remote images out and opens its links through the app', async ({
  page,
}) => {
  const arrived: string[] = [];
  const tracker = createServer((request, response) => {
    arrived.push(request.url ?? '');
    response.end();
  });
  const { hostname, port } = new URL(trackerOrigin);
  await new Promise<void>((resolve) => {
    tracker.listen(Number(port), hostname, resolve);
  });
  const opened: unknown[] = [];
  await page.route('**/api/open-external', async (route) => {
    opened.push(route.request().postDataJSON());
    await route.fulfill({ status: 204 });
  });
  await page.goto('/');
  await openCommunication(page, 'Data Engineer');
  const card = editDialog(page)
    .getByRole('article')
    .filter({ hasText: 'Ihre Bewerbung bei Litware' });
  await card.getByRole('button', { name: 'Formatted', exact: true }).click();
  const frame = card
    .getByTitle('Mail: Ihre Bewerbung bei Litware')
    .contentFrame();
  const link = frame.getByRole('link', { name: 'Stelle ansehen' });
  await expect(link).toBeVisible();

  await link.click();

  await expect
    .poll(() => opened)
    .toEqual([{ url: 'https://jobs.example/litware' }]);
  await expect(page.getByRole('status', { name: 'Announcements' })).toHaveText(
    'Opened in your browser.',
  );
  await expect(link).toBeVisible();
  await new Promise<void>((resolve) =>
    tracker.close(() => {
      resolve();
    }),
  );
  expect(arrived).toEqual([]);
});

test('an application is created, changed and deleted', async ({ page }) => {
  await page.goto('/');
  await expect(applicationTable(page).getByRole('row').nth(1)).toBeVisible();
  await page.getByRole('button', { name: '+ New application' }).click();
  const created = page.getByRole('dialog', { name: 'New application' });
  await created.getByRole('textbox', { name: 'Company *' }).fill('Proseware');
  await created
    .getByRole('textbox', { name: 'Job title *' })
    .fill('QA Engineer');
  await created.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(created).toBeHidden();
  const status = row(page, 'QA Engineer').getByRole('combobox', {
    name: 'Status of Proseware',
  });
  await expect(status).toHaveValue('bookmarked');

  await openApplication(page, 'QA Engineer');
  await editDialog(page)
    .getByRole('combobox', { name: 'Status', exact: true })
    .selectOption('In progress');
  await editDialog(page)
    .getByRole('button', { name: 'Save', exact: true })
    .click();
  await expect(editDialog(page)).toBeHidden();
  await expect(status).toHaveValue('inprogress');

  await openApplication(page, 'QA Engineer');
  page.once('dialog', (question) => void question.accept());
  await editDialog(page)
    .getByRole('button', { name: 'Delete', exact: true })
    .click();
  await expect(editDialog(page)).toBeHidden();
  await expect(row(page, 'QA Engineer')).toHaveCount(0);
});

test('a row status saves what Enter selects, not the walk to it', async ({
  page,
}) => {
  const id = await createApplication({
    company: 'Wingtip Toys',
    title: 'Row Select Probe',
    status: 'bookmarked',
  });
  const isStatusSave = (method: string, url: string) =>
    method === 'PUT' && url.endsWith(`/api/applications/${String(id)}/status`);
  const saves: string[] = [];
  const answers: number[] = [];
  page.on('request', (request) => {
    if (isStatusSave(request.method(), request.url()))
      saves.push(request.postData() ?? '');
  });
  page.on('response', (response) => {
    const request = response.request();
    if (isStatusSave(request.method(), request.url()))
      answers.push(response.status());
  });
  const status = () =>
    row(page, 'Row Select Probe').getByRole('combobox', {
      name: 'Status of Wingtip Toys',
    });
  try {
    await page.goto('/');
    await status().focus();
    for (const press of ['ArrowDown', 'ArrowDown', 'ArrowDown'])
      await page.keyboard.press(press);
    const walked = await status().inputValue();
    expect(walked).not.toBe('bookmarked');

    await page.keyboard.press('Enter');

    await expect.poll(() => answers).toEqual([200]);
    expect(saves).toHaveLength(1);
    expect(saves[0]).toContain(walked);
    await page.reload();
    await expect(status()).toHaveValue(walked);
  } finally {
    await api('DELETE', `/api/applications/${String(id)}`);
  }
});

test('a row status opens its list at the stored value after a walk', async ({
  page,
}) => {
  const id = await createApplication({
    company: 'Litware Inc',
    title: 'Row List Probe',
    status: 'bookmarked',
  });
  const isStatusSave = (method: string, url: string) =>
    method === 'PUT' && url.endsWith(`/api/applications/${String(id)}/status`);
  const saves: string[] = [];
  const answers: number[] = [];
  page.on('request', (request) => {
    if (isStatusSave(request.method(), request.url()))
      saves.push(request.postData() ?? '');
  });
  page.on('response', (response) => {
    const request = response.request();
    if (isStatusSave(request.method(), request.url()))
      answers.push(response.status());
  });
  const status = () =>
    row(page, 'Row List Probe').getByRole('combobox', {
      name: 'Status of Litware Inc',
    });
  try {
    await page.goto('/');
    await status().focus();
    for (const press of ['ArrowDown', 'ArrowDown'])
      await page.keyboard.press(press);
    const walked = await status().inputValue();
    expect(walked).not.toBe('bookmarked');

    await page.keyboard.press('Alt+ArrowDown');
    for (const press of ['ArrowDown', 'ArrowDown', 'Enter'])
      await page.keyboard.press(press);

    await expect.poll(() => answers).toEqual([200]);
    expect(saves).toHaveLength(1);
    expect(saves[0]).toContain(walked);
  } finally {
    await api('DELETE', `/api/applications/${String(id)}`);
  }
});

test('a row status saves nothing while type-ahead walks over a space', async ({
  page,
}) => {
  const id = await createApplication({
    company: 'Lucerne Publishing',
    title: 'Row Search Probe',
    status: 'bookmarked',
  });
  const saves: string[] = [];
  page.on('request', (request) => {
    if (
      request.method() === 'PUT' &&
      request.url().endsWith(`/api/applications/${String(id)}/status`)
    )
      saves.push(request.postData() ?? '');
  });
  const status = () =>
    row(page, 'Row Search Probe').getByRole('combobox', {
      name: 'Status of Lucerne Publishing',
    });
  try {
    await page.goto('/');
    await status().focus();

    await page.keyboard.type('not a');
    await page.waitForTimeout(2000);

    expect(saves).toEqual([]);
    await expect(status()).toHaveValue('notapplied');
  } finally {
    await api('DELETE', `/api/applications/${String(id)}`);
  }
});

test('a long company name wraps inside its column', async ({ page }) => {
  const company = 'Donaudampfschifffahrtsgesellschaftskapitänsmützen GmbH';
  const id = await createApplication({
    company,
    title: 'Wrap Probe',
    status: 'bookmarked',
  });
  const rightEdge = async (locator: Locator) => {
    const box = await locator.boundingBox();
    if (box === null) throw new Error('The element is not visible.');
    return box.x + box.width;
  };
  try {
    await page.goto('/');
    const probe = row(page, 'Wrap Probe');
    const name = probe.getByRole('button', { name: company });
    await expect(name).toBeVisible();

    expect(await rightEdge(name)).toBeLessThanOrEqual(
      await rightEdge(probe.getByRole('cell').first()),
    );
  } finally {
    await api('DELETE', `/api/applications/${String(id)}`);
  }
});

test('the window has no outer scrollbar next to the list', async ({ page }) => {
  await page.goto('/');
  await expect(applicationTable(page).getByRole('row').nth(1)).toBeVisible();

  const heights = await page.evaluate(() => ({
    document: document.documentElement.scrollHeight,
    window: document.documentElement.clientHeight,
  }));

  expect(heights.document).toBe(heights.window);
});
