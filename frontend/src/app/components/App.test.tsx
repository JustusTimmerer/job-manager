import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import {
  anActivity,
  anAgendaItem,
} from '../../features/activities/testing/builders';
import { isStage, isStatus } from '../../features/applications/logic/guards';
import {
  anApplication,
  detailsOf,
} from '../../features/applications/testing/builders';
import type {
  ApplicationResponse,
  Stage,
  Status,
} from '../../features/applications/types';
import { aPendingMail } from '../../features/mail/testing/builders';
import { focusablesIn } from '../../shared/logic/focus';
import { deferred } from '../../shared/testing/deferred';
import { FakeEventSource } from '../../shared/testing/eventSource';
import { renderWithProviders } from '../../shared/testing/render';
import { requestField } from '../../shared/testing/requestField';
import { server } from '../../shared/testing/server';
import { App } from './App';

const isStatusValue = (value: unknown): value is Status =>
  typeof value === 'string' && isStatus(value);
const isStageValue = (value: unknown): value is Stage | null =>
  value === null || (typeof value === 'string' && isStage(value));

const contoso = anApplication();
const fabrikam = anApplication({
  id: 2,
  company: 'Fabrikam AG',
  title: 'Backend Engineer',
  status: 'bookmarked',
  stage: null,
});

function problem(status: number, detail: string) {
  return HttpResponse.json({ title: 'Refused', detail }, { status });
}

function serve({
  applications = [contoso, fabrikam],
  settings = {},
}: { applications?: ApplicationResponse[]; settings?: object } = {}) {
  server.use(
    http.get('/api/applications', () => HttpResponse.json(applications)),
    http.get('/api/settings', () => HttpResponse.json(settings)),
    http.get('/api/agenda', () => HttpResponse.json([])),
    http.get('/api/mail-captures', () => HttpResponse.json([])),
    http.get('/api/outlook-addin', () =>
      HttpResponse.json({
        state: 'missingFiles',
        supportedOutlookInstalled: true,
        registeredCopy: 'none',
        installedBySetup: false,
      }),
    ),
    http.get('/api/info', () =>
      HttpResponse.json({
        databasePath: 'C:\\Data\\jobs.db',
        extensionDirectory: null,
        systemDark: null,
      }),
    ),
    http.post(
      '/api/captures/take',
      () => new HttpResponse(null, { status: 204 }),
    ),
    http.post(
      '/api/mail-captures/take',
      () => new HttpResponse(null, { status: 204 }),
    ),
  );
}

const table = () => screen.findByRole('table', { name: 'Applications' });

const rowOf = async (company: string) =>
  within(await table()).findByRole('row', { name: new RegExp(company) });

function focused() {
  const element = document.activeElement;
  if (!(element instanceof HTMLElement)) throw new Error('Nothing is focused.');
  return element;
}

async function readySettingsButton() {
  const button = screen.getByRole('button', { name: 'Settings' });
  await waitFor(() =>
    expect(button).not.toHaveAttribute('aria-disabled', 'true'),
  );
  return button;
}

describe('App', () => {
  describe('the application list', () => {
    it('shows a loading state, then the applications', async () => {
      serve();
      server.use(
        http.get('/api/applications', async () => {
          await delay(50);
          return HttpResponse.json([contoso]);
        }),
      );

      renderWithProviders(<App />);

      expect(screen.getByText('Loading applications…')).toBeVisible();
      expect(await rowOf('Contoso GmbH')).toBeVisible();
      expect(screen.queryByText('Loading applications…')).toBeNull();
    });

    it('opens an application from the keyboard, once', async () => {
      serve();
      server.use(
        http.get('/api/applications/1', () =>
          HttpResponse.json(detailsOf(contoso)),
        ),
      );
      renderWithProviders(<App />);
      const open = within(await rowOf('Contoso GmbH')).getByRole('button', {
        name: 'Contoso GmbH',
      });

      open.focus();
      await userEvent.keyboard('{Enter}');

      const editor = await screen.findByRole('dialog', {
        name: 'Edit application',
      });
      await userEvent.click(
        within(editor).getByRole('button', { name: 'Close' }),
      );
      await userEvent.click(open);
      await userEvent.click(
        within(
          await screen.findByRole('dialog', { name: 'Edit application' }),
        ).getByRole('button', { name: 'Close' }),
      );
      await delay(20);
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('shows the empty state when no application exists', async () => {
      serve({ applications: [] });

      renderWithProviders(<App />);

      expect(
        await screen.findByRole('heading', { name: 'No applications yet' }),
      ).toBeVisible();
    });

    it('shows why the list failed and loads it again on retry', async () => {
      serve();
      let attempts = 0;
      server.use(
        http.get('/api/applications', () => {
          attempts++;
          return attempts === 1
            ? problem(500, 'The database is locked.')
            : HttpResponse.json([contoso]);
        }),
      );

      renderWithProviders(<App />);

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(
        'The applications could not be loaded. The database is locked.',
      );
      await userEvent.click(
        within(alert).getByRole('button', { name: 'Retry' }),
      );
      expect(await rowOf('Contoso GmbH')).toBeVisible();
    });

    it('keeps the rows when a later read of the list fails', async () => {
      serve();
      let reads = 0;
      server.use(
        http.get('/api/applications', () => {
          reads++;
          return reads === 1
            ? HttpResponse.json([contoso, fabrikam])
            : problem(503, 'The disk is busy.');
        }),
      );
      const { queryClient } = renderWithProviders(<App />);
      await rowOf('Contoso GmbH');

      await queryClient.invalidateQueries({
        queryKey: ['applications', 'list'],
      });

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'The applications could not be loaded. The disk is busy.',
      );
      expect(await rowOf('Fabrikam AG')).toBeVisible();
    });

    it('opens Settings for a database import when the settings cannot be read', async () => {
      serve();
      let reads = 0;
      const imported: string[] = [];
      server.use(
        http.get('/api/settings', () => {
          reads++;
          return reads === 1
            ? problem(500, 'A setting is not valid JSON.')
            : HttpResponse.json({ theme: 'dark' });
        }),
        http.post('/api/database-imports', async ({ request }) => {
          imported.push(await request.text());
          return new HttpResponse(null, { status: 204 });
        }),
      );
      renderWithProviders(<App />);
      await screen.findByRole('alert');

      await userEvent.click(screen.getByRole('button', { name: 'Settings' }));
      const dialog = await screen.findByRole('dialog', { name: 'Settings' });
      expect(within(dialog).getByRole('alert')).toHaveTextContent(
        'The settings could not be loaded. A setting is not valid JSON.',
      );
      expect(within(dialog).queryByRole('button', { name: 'Save' })).toBeNull();
      fireEvent.change(
        within(dialog).getByLabelText('Database file to import'),
        {
          target: { files: [new File(['clean export'], 'jobs-clean.db')] },
        },
      );
      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Import jobs-clean.db' }),
      );
      await waitFor(() => expect(imported).toEqual(['clean export']));

      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Retry' }),
      );
      const reopened = await screen.findByRole('dialog', { name: 'Settings' });
      expect(
        await within(reopened).findByRole('radio', { name: 'Dark' }),
      ).toBeChecked();
      expect(
        within(reopened).getByRole('button', { name: 'Save' }),
      ).toBeVisible();
    });

    const refusal =
      'Import failed. The file is not a SQLite database. ' +
      'The current database stays as it is.';

    function serveDelayedRefusal(answer: Promise<unknown>) {
      const saved: string[] = [];
      server.use(
        http.post('/api/database-imports', async () => {
          await answer;
          return problem(
            422,
            'The file is not a SQLite database. ' +
              'The current database stays as it is.',
          );
        }),
        http.put('/api/settings/:key', ({ params }) => {
          saved.push(String(params.key));
          return new HttpResponse(null, { status: 204 });
        }),
      );
      return saved;
    }

    async function startImport() {
      await userEvent.click(await readySettingsButton());
      const dialog = await screen.findByRole('dialog', { name: 'Settings' });
      fireEvent.change(
        within(dialog).getByLabelText('Database file to import'),
        { target: { files: [new File(['not sqlite'], 'notes.db')] } },
      );
      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Import notes.db' }),
      );
      return dialog;
    }

    it('keeps Settings open when Save is clicked during an import', async () => {
      serve();
      const answer = deferred();
      const saved = serveDelayedRefusal(answer.promise);
      renderWithProviders(<App />);
      await rowOf('Contoso GmbH');
      const dialog = await startImport();

      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Save' }),
      );
      answer.resolve(undefined);

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        refusal,
      );
      expect(screen.getByRole('dialog', { name: 'Settings' })).toBe(dialog);
      expect(
        screen.getByRole('status', { name: 'Announcements' }),
      ).toHaveTextContent(refusal);
      expect(saved).toEqual([]);
    });

    it('keeps a pending import and its refusal through a settings retry', async () => {
      serve();
      const answer = deferred();
      serveDelayedRefusal(answer.promise);
      let reads = 0;
      server.use(
        http.get('/api/settings', () => {
          reads++;
          return reads === 1
            ? problem(500, 'A setting is not valid JSON.')
            : HttpResponse.json({ theme: 'dark' });
        }),
      );
      renderWithProviders(<App />);
      await rowOf('Contoso GmbH');
      await screen.findByRole('alert');
      const dialog = await startImport();

      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Retry' }),
      );
      expect(
        await within(dialog).findByRole('radio', { name: 'Dark' }),
      ).toBeChecked();
      expect(
        within(dialog).getByRole('button', { name: 'Importing…' }),
      ).toBeVisible();
      answer.resolve(undefined);

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        refusal,
      );
      expect(screen.getByRole('dialog', { name: 'Settings' })).toBe(dialog);
      expect(
        screen.getByRole('status', { name: 'Announcements' }),
      ).toHaveTextContent(refusal);
    });

    it('lets no export or import start while the settings save', async () => {
      serve();
      const saveAnswer = deferred();
      const started: string[] = [];
      server.use(
        http.put('/api/settings/:key', async () => {
          await saveAnswer.promise;
          return new HttpResponse(null, { status: 204 });
        }),
        http.post('/api/database-exports', () => {
          started.push('export');
          return HttpResponse.arrayBuffer(new ArrayBuffer(1));
        }),
        http.post('/api/database-imports', () => {
          started.push('import');
          return new HttpResponse(null, { status: 204 });
        }),
      );
      renderWithProviders(<App />);
      await rowOf('Contoso GmbH');
      await userEvent.click(await readySettingsButton());
      const dialog = await screen.findByRole('dialog', { name: 'Settings' });
      fireEvent.change(
        within(dialog).getByLabelText('Database file to import'),
        { target: { files: [new File(['not sqlite'], 'notes.db')] } },
      );

      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Save' }),
      );
      const exportButton = within(dialog).getByRole('button', {
        name: 'Export…',
      });
      const confirm = within(dialog).getByRole('button', {
        name: 'Import notes.db',
      });
      expect(exportButton).toHaveAttribute('aria-disabled', 'true');
      expect(confirm).toHaveAttribute('aria-disabled', 'true');
      await userEvent.click(exportButton);
      await userEvent.click(confirm);
      expect(
        within(dialog).getByText(
          'Export and import work once the settings are saved.',
        ),
      ).toBeVisible();
      saveAnswer.resolve(undefined);

      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull(),
      );
      expect(started).toEqual([]);
    });

    it('keeps the list working when the settings cannot be read', async () => {
      serve();
      let attempts = 0;
      server.use(
        http.get('/api/settings', () => {
          attempts++;
          return attempts === 1
            ? problem(500, 'The settings table is missing.')
            : HttpResponse.json({});
        }),
      );

      renderWithProviders(<App />);

      expect(await rowOf('Fabrikam AG')).toBeVisible();
      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('The settings could not be loaded.');
      expect(alert).toHaveTextContent('The settings table is missing.');
      const settingsButton = screen.getByRole('button', { name: 'Settings' });
      expect(settingsButton).not.toHaveAttribute('aria-disabled', 'true');

      await userEvent.click(
        within(alert).getByRole('button', { name: 'Retry' }),
      );

      await readySettingsButton();
      expect(screen.queryByText(/The settings could not be loaded/)).toBeNull();
    });
  });

  describe('changing a status in the list', () => {
    it('shows the new status at once and announces the saved change', async () => {
      serve();
      const answer = deferred();
      let sent: unknown = null;
      server.use(
        http.put('/api/applications/1/status', async ({ request }) => {
          sent = await request.json();
          await answer.promise;
          return HttpResponse.json(
            detailsOf({ ...contoso, status: 'rejected' }),
          );
        }),
      );
      renderWithProviders(<App />);
      const status = within(await rowOf('Contoso GmbH')).getByRole('combobox', {
        name: 'Status of Contoso GmbH',
      });

      await userEvent.selectOptions(status, 'Rejected');
      await userEvent.tab();

      expect(status).toHaveValue('rejected');
      await waitFor(() => expect(sent).toEqual({ status: 'rejected' }));
      answer.resolve(undefined);
      expect(
        await screen.findByRole('status', { name: 'Announcements' }),
      ).toHaveTextContent('Contoso GmbH: status Rejected.');
      expect(status).toHaveValue('rejected');
    });

    it('shows the stored status again and the reason when the change fails', async () => {
      serve();
      server.use(
        http.put('/api/applications/1/status', () =>
          problem(409, 'The application changed meanwhile.'),
        ),
      );
      renderWithProviders(<App />);
      const status = within(await rowOf('Contoso GmbH')).getByRole('combobox', {
        name: 'Status of Contoso GmbH',
      });

      await userEvent.selectOptions(status, 'Rejected');
      await userEvent.tab();

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'The application changed meanwhile.',
      );
      expect(status).toHaveValue('inprogress');
    });
  });

  describe('changing a stage in the list', () => {
    it('shows the new stage at once and the stored one again when it fails', async () => {
      serve();
      const answer = deferred();
      server.use(
        http.put('/api/applications/1/stage', async () => {
          await answer.promise;
          return problem(409, 'The application changed meanwhile.');
        }),
      );
      renderWithProviders(<App />);
      const stage = within(await rowOf('Contoso GmbH')).getByRole('combobox', {
        name: 'Stage of Contoso GmbH',
      });
      if (!(stage instanceof HTMLSelectElement)) throw new Error('No select.');
      const stored = stage.value;

      await userEvent.selectOptions(stage, 'offer');
      await userEvent.tab();

      expect(stage).toHaveValue('offer');
      answer.resolve(undefined);
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'The application changed meanwhile.',
      );
      expect(stage).toHaveValue(stored);
    });
  });

  describe('two quick changes to one application', () => {
    it('sends the second after the first answered, so the later record stays', async () => {
      serve();
      let record: ApplicationResponse = { ...contoso };
      const statusAnswer = deferred();
      let stageRequests = 0;
      server.use(
        http.put('/api/applications/1/status', async ({ request }) => {
          const status = await requestField(request, 'status', isStatusValue);
          record = { ...record, status };
          const answer = detailsOf(record);
          await statusAnswer.promise;
          return HttpResponse.json(answer);
        }),
        http.put('/api/applications/1/stage', async ({ request }) => {
          stageRequests++;
          const stage = await requestField(request, 'stage', isStageValue);
          record = { ...record, stage };
          return HttpResponse.json(detailsOf(record));
        }),
      );
      renderWithProviders(<App />);
      const row = within(await rowOf('Contoso GmbH'));
      const status = row.getByRole('combobox', {
        name: 'Status of Contoso GmbH',
      });
      const stage = row.getByRole('combobox', {
        name: 'Stage of Contoso GmbH',
      });

      await userEvent.selectOptions(status, 'rejected');
      await userEvent.selectOptions(stage, 'offer');
      await userEvent.tab();

      expect(stageRequests).toBe(0);
      statusAnswer.resolve(undefined);
      await waitFor(() => expect(stageRequests).toBe(1));
      await waitFor(() =>
        expect(
          screen
            .getAllByRole('status')
            .some((region) => region.textContent.includes('stage Offer')),
        ).toBe(true),
      );
      expect(status).toHaveValue('rejected');
      expect(stage).toHaveValue('offer');
    });
  });

  describe('refreshing the agenda and the calendar', () => {
    function countReads(path: string) {
      const reads = { count: 0 };
      server.use(
        http.get(path, () => {
          reads.count++;
          return HttpResponse.json([]);
        }),
      );
      return reads;
    }

    it('reads the agenda again after a status change in the list', async () => {
      serve();
      const agenda = countReads('/api/agenda');
      server.use(
        http.put('/api/applications/1/status', () =>
          HttpResponse.json(detailsOf({ ...contoso, status: 'rejected' })),
        ),
      );
      renderWithProviders(<App />);
      const status = within(await rowOf('Contoso GmbH')).getByRole('combobox', {
        name: 'Status of Contoso GmbH',
      });
      await waitFor(() => expect(agenda.count).toBeGreaterThan(0));
      const readsBefore = agenda.count;

      await userEvent.selectOptions(status, 'Rejected');
      await userEvent.tab();

      await waitFor(() => expect(agenda.count).toBe(readsBefore + 1));
    });

    it('reads the agenda again after an application is deleted', async () => {
      serve();
      const agenda = countReads('/api/agenda');
      server.use(
        http.get('/api/applications/1', () =>
          HttpResponse.json(detailsOf(contoso)),
        ),
        http.get('/api/applications/1/activities', () => HttpResponse.json([])),
        http.delete(
          '/api/applications/1',
          () => new HttpResponse(null, { status: 204 }),
        ),
      );
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      renderWithProviders(<App />);
      await userEvent.click(
        within(await rowOf('Contoso GmbH')).getByRole('cell', {
          name: 'Senior .NET Developer',
        }),
      );
      const editor = await screen.findByRole('dialog', {
        name: 'Edit application',
      });
      const remove = within(editor).getByRole('button', { name: 'Delete' });
      await waitFor(() => expect(remove).toBeEnabled());
      const readsBefore = agenda.count;

      await userEvent.click(remove);

      await waitFor(() => expect(agenda.count).toBe(readsBefore + 1));
    });

    it('reads the calendar again after a reminder is marked as done', async () => {
      serve();
      const reminder = anAgendaItem({ kind: 'reminder', title: 'Send CV' });
      const calendar = countReads('/api/calendar');
      server.use(
        http.get('/api/agenda', () => HttpResponse.json([reminder])),
        http.put('/api/activities/1/done', () =>
          HttpResponse.json(
            anActivity({ id: 1, kind: 'reminder', done: true }),
          ),
        ),
      );
      renderWithProviders(<App />);
      await rowOf('Contoso GmbH');
      await userEvent.click(screen.getByRole('tab', { name: 'Calendar' }));
      const panel = screen.getByRole('tabpanel', { name: 'Calendar' });
      const done = await within(panel).findByRole('checkbox', {
        name: 'Mark Send CV as done',
      });
      await waitFor(() => expect(calendar.count).toBeGreaterThan(0));
      const readsBefore = calendar.count;

      await userEvent.click(done);

      await waitFor(() => expect(calendar.count).toBe(readsBefore + 1));
    });
  });

  describe('saving an application from the editor', () => {
    it('keeps a status that changed while the editor was open', async () => {
      serve();
      let sent: unknown = null;
      server.use(
        http.get('/api/applications/1', () =>
          HttpResponse.json(detailsOf(contoso)),
        ),
        http.put('/api/applications/1/status', () =>
          HttpResponse.json(detailsOf({ ...contoso, status: 'rejected' })),
        ),
        http.put('/api/applications/1', async ({ request }) => {
          sent = await request.json();
          return HttpResponse.json(detailsOf({ ...contoso, notes: 'Call' }));
        }),
      );
      renderWithProviders(<App />);
      const row = await rowOf('Contoso GmbH');
      await userEvent.click(
        within(row).getByRole('button', { name: 'Contoso GmbH' }),
      );
      const editor = await screen.findByRole('dialog', {
        name: 'Edit application',
      });
      const notes = within(editor).getByRole('textbox', { name: 'Notes' });
      await waitFor(() => expect(notes).toBeEnabled());

      await userEvent.selectOptions(
        within(row).getByRole('combobox', { name: 'Status of Contoso GmbH' }),
        'Rejected',
      );
      await userEvent.type(notes, 'Call');
      await userEvent.click(
        within(editor).getByRole('button', { name: 'Save' }),
      );

      await waitFor(() =>
        expect(sent).toMatchObject({ status: 'rejected', notes: 'Call' }),
      );
    });
  });

  describe('the sort order', () => {
    it('saves the sort order of a clicked column', async () => {
      serve();
      let sent: unknown = null;
      server.use(
        http.put('/api/settings/sort', async ({ request }) => {
          sent = await request.json();
          return new HttpResponse(null, { status: 204 });
        }),
      );
      renderWithProviders(<App />);
      const header = within(await table()).getByRole('columnheader', {
        name: /Company/,
      });

      await userEvent.click(
        within(header).getByRole('button', { name: 'Company' }),
      );

      await waitFor(() =>
        expect(sent).toEqual({ key: 'company', direction: 'asc' }),
      );
      expect(header).toHaveAttribute('aria-sort', 'ascending');
    });

    it('goes back to the stored order when saving it fails', async () => {
      serve({ settings: { sort: { key: 'title', direction: 'desc' } } });
      server.use(
        http.put('/api/settings/sort', () => problem(500, 'Disk full.')),
      );
      renderWithProviders(<App />);
      const company = within(await table()).getByRole('columnheader', {
        name: /Company/,
      });

      await userEvent.click(
        within(company).getByRole('button', { name: 'Company' }),
      );

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Could not save the sort setting: Disk full.',
      );
      expect(company).not.toHaveAttribute('aria-sort');
      expect(
        within(await table()).getByRole('columnheader', { name: /Position/ }),
      ).toHaveAttribute('aria-sort', 'descending');
    });
    it('shows a reset width at once and the stored width again when saving fails', async () => {
      serve({ settings: { columnWidths: { company: 300 } } });
      const answer = deferred();
      server.use(
        http.put('/api/settings/columnWidths', async () => {
          await answer.promise;
          return problem(500, 'Disk full.');
        }),
      );
      renderWithProviders(<App />);
      const applications = await table();
      const companyWidth = () =>
        applications
          .querySelector('col')
          ?.style.getPropertyValue('--column-width');
      await waitFor(() => expect(companyWidth()).toBe('300px'));
      const company = within(applications).getByRole('columnheader', {
        name: /Company/,
      });
      await waitFor(() =>
        expect(
          within(company).getByRole('button', { name: 'Company' }),
        ).toBeEnabled(),
      );

      fireEvent.doubleClick(
        within(company).getByRole('separator', { name: 'Resize Company' }),
      );

      await waitFor(() => expect(companyWidth()).toBe('180px'));
      answer.resolve(undefined);
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Could not save the columnWidths setting: Disk full.',
      );
      expect(companyWidth()).toBe('300px');
    });

    it('keeps the column layout unchangeable until the settings load', async () => {
      serve();
      const settingsAnswer = deferred();
      const saved: string[] = [];
      server.use(
        http.get('/api/settings', async () => {
          await settingsAnswer.promise;
          return HttpResponse.json({ columnWidths: { company: 300 } });
        }),
        http.put('/api/settings/:key', ({ params }) => {
          saved.push(String(params.key));
          return new HttpResponse(null, { status: 204 });
        }),
      );
      renderWithProviders(<App />);
      const company = within(await table()).getByRole('columnheader', {
        name: /Company/,
      });
      const sortButton = within(company).getByRole('button', {
        name: 'Company',
      });

      const reason =
        'Sorting and column widths cannot change now. The settings are loading.';
      expect(screen.getByText(reason)).toBeVisible();
      expect(sortButton).toHaveAttribute('aria-disabled', 'true');
      expect(sortButton).toHaveAccessibleDescription(reason);
      await userEvent.click(sortButton);
      fireEvent.doubleClick(
        within(company).getByRole('separator', { name: 'Resize Company' }),
      );
      await userEvent.click(
        within(company).getByRole('button', { name: 'Filter Company' }),
      );
      const menuSort = screen.getByRole('button', { name: 'Sort A → Z' });
      expect(menuSort).toHaveAttribute('aria-disabled', 'true');
      expect(menuSort).toHaveAccessibleDescription(
        'Sorting cannot change now. The settings are loading.',
      );
      await userEvent.click(menuSort);
      await delay(20);
      expect(saved).toEqual([]);

      settingsAnswer.resolve(undefined);
      await waitFor(() =>
        expect(sortButton).toHaveAttribute('aria-disabled', 'false'),
      );
      expect(screen.queryByText(reason)).toBeNull();
    });
  });

  describe('job ads and mails that wait on the server', () => {
    it('opens a waiting job ad in a new application form', async () => {
      serve();
      let taken = false;
      server.use(
        http.post('/api/captures/take', () => {
          if (taken) return new HttpResponse(null, { status: 204 });
          taken = true;
          return HttpResponse.json({
            company: 'Northwind',
            title: 'Architect',
          });
        }),
      );

      renderWithProviders(<App />);

      const dialog = await screen.findByRole('dialog', {
        name: 'New application',
      });
      expect(
        within(dialog).getByRole('textbox', { name: 'Company *' }),
      ).toHaveValue('Northwind');
    });

    it('lets a job ad wait while a dialog is open', async () => {
      serve();
      let takes = 0;
      server.use(
        http.post('/api/captures/take', () => {
          takes++;
          return takes === 2
            ? HttpResponse.json({ company: 'Northwind', title: 'Architect' })
            : new HttpResponse(null, { status: 204 });
        }),
      );
      renderWithProviders(<App />);
      await rowOf('Contoso GmbH');
      await waitFor(() => expect(takes).toBe(1));
      await userEvent.click(
        screen.getByRole('button', { name: '+ New application' }),
      );
      const manual = await screen.findByRole('dialog', {
        name: 'New application',
      });

      FakeEventSource.emit('capture');
      await delay(20);
      expect(takes).toBe(1);

      await userEvent.click(
        within(manual).getByRole('button', { name: 'Cancel' }),
      );

      const fromExtension = await screen.findByRole('dialog', {
        name: 'New application',
      });
      expect(
        within(fromExtension).getByRole('textbox', { name: 'Company *' }),
      ).toHaveValue('Northwind');
      expect(takes).toBe(2);
    });

    it('takes what arrived while the event stream reconnected', async () => {
      serve();
      let takes = 0;
      let pendingReads = 0;
      server.use(
        http.post('/api/captures/take', () => {
          takes++;
          return new HttpResponse(null, { status: 204 });
        }),
        http.get('/api/mail-captures', () => {
          pendingReads++;
          return HttpResponse.json([]);
        }),
      );
      renderWithProviders(<App />);
      await rowOf('Contoso GmbH');
      await waitFor(() => expect(takes).toBe(1));
      FakeEventSource.emit('open');
      const readsBefore = pendingReads;

      FakeEventSource.emit('error');
      FakeEventSource.emit('open');

      await waitFor(() => expect(takes).toBe(2));
      await waitFor(() => expect(pendingReads).toBe(readsBefore + 1));
    });

    it('takes one at a time and runs a check requested meanwhile after it', async () => {
      serve();
      const firstTake = deferred();
      let takes = 0;
      let running = 0;
      let mostAtOnce = 0;
      server.use(
        http.post('/api/captures/take', async () => {
          takes++;
          running++;
          mostAtOnce = Math.max(mostAtOnce, running);
          if (takes === 1) await firstTake.promise;
          running--;
          return new HttpResponse(null, { status: 204 });
        }),
      );
      renderWithProviders(<App />);
      await waitFor(() => expect(takes).toBe(1));

      FakeEventSource.emit('capture');
      FakeEventSource.emit('capture');
      await delay(20);
      firstTake.resolve(undefined);

      await waitFor(() => expect(takes).toBe(2));
      await delay(20);
      expect(takes).toBe(2);
      expect(mostAtOnce).toBe(1);
    });

    it('attaches a waiting mail and announces where it went', async () => {
      serve();
      let mailTaken = false;
      let listReads = 0;
      server.use(
        http.get('/api/applications', () => {
          listReads++;
          return HttpResponse.json([contoso, fabrikam]);
        }),
        http.post('/api/mail-captures/take', () => {
          if (mailTaken) return new HttpResponse(null, { status: 204 });
          mailTaken = true;
          return HttpResponse.json(
            aPendingMail({
              suggestions: [
                { applicationId: 1, score: 100, reason: 'Matches subject' },
              ],
            }),
          );
        }),
        http.post('/api/mail-captures/:id/attach', () =>
          HttpResponse.json({ applicationId: 1, activity: {} }),
        ),
      );
      renderWithProviders(<App />);
      const dialog = await screen.findByRole('dialog', { name: 'Attach mail' });
      const readsBefore = listReads;

      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Attach' }),
      );

      expect(
        await screen.findByRole('status', { name: 'Announcements' }),
      ).toHaveTextContent(
        'Mail attached to Contoso GmbH – Senior .NET Developer.',
      );
      expect(screen.queryByRole('dialog', { name: 'Attach mail' })).toBeNull();
      await waitFor(() => expect(listReads).toBe(readsBefore + 1));
    });

    it('marks the record and the timeline of the chosen application as stale', async () => {
      serve();
      let mailTaken = false;
      server.use(
        http.post('/api/mail-captures/take', () => {
          if (mailTaken) return new HttpResponse(null, { status: 204 });
          mailTaken = true;
          return HttpResponse.json(
            aPendingMail({
              suggestions: [
                { applicationId: 1, score: 100, reason: 'Matches subject' },
              ],
            }),
          );
        }),
        http.post('/api/mail-captures/:id/attach', () =>
          HttpResponse.json({ applicationId: 1, activity: {} }),
        ),
      );
      const { queryClient } = renderWithProviders(<App />);
      queryClient.setQueryData(
        ['applications', 'detail', 1],
        detailsOf(contoso),
      );
      queryClient.setQueryData(['activities', 'application', 1], []);
      const dialog = await screen.findByRole('dialog', { name: 'Attach mail' });

      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Attach' }),
      );

      await waitFor(() =>
        expect(
          queryClient.getQueryState(['applications', 'detail', 1])
            ?.isInvalidated,
        ).toBe(true),
      );
      expect(
        queryClient.getQueryState(['activities', 'application', 1])
          ?.isInvalidated,
      ).toBe(true);
    });

    it('reads the waiting mails once after an attach', async () => {
      serve();
      let mailTaken = false;
      let pendingReads = 0;
      server.use(
        http.get('/api/mail-captures', () => {
          pendingReads++;
          return HttpResponse.json([]);
        }),
        http.post('/api/mail-captures/take', () => {
          if (mailTaken) return new HttpResponse(null, { status: 204 });
          mailTaken = true;
          return HttpResponse.json(
            aPendingMail({
              suggestions: [
                { applicationId: 1, score: 100, reason: 'Matches subject' },
              ],
            }),
          );
        }),
        http.post('/api/mail-captures/:id/attach', () =>
          HttpResponse.json({ applicationId: 1, activity: {} }),
        ),
      );
      renderWithProviders(<App />);
      const dialog = await screen.findByRole('dialog', { name: 'Attach mail' });
      await waitFor(() => expect(pendingReads).toBe(1));

      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Attach' }),
      );
      await waitFor(() => expect(pendingReads).toBe(2));
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(pendingReads).toBe(2);
    });

    it('opens a mail from the waiting list in the top bar', async () => {
      serve();
      server.use(
        http.get('/api/mail-captures', () =>
          HttpResponse.json([
            {
              id: 'mail-1',
              subject: 'Termin bestätigt',
              from: null,
              fromName: null,
              date: '2026-10-07T08:15:00+00:00',
            },
          ]),
        ),
        http.get('/api/mail-captures/mail-1', () =>
          HttpResponse.json(aPendingMail()),
        ),
      );
      renderWithProviders(<App />);

      await userEvent.click(
        await screen.findByRole('button', { name: '1 mail to attach' }),
      );

      expect(
        await screen.findByRole('dialog', { name: 'Attach mail' }),
      ).toBeVisible();
    });

    it('opens a waiting mail once on a double click', async () => {
      serve();
      const answer = deferred();
      let reads = 0;
      server.use(
        http.get('/api/mail-captures', () =>
          HttpResponse.json([
            {
              id: 'mail-1',
              subject: 'Termin bestätigt',
              from: null,
              fromName: null,
              date: '2026-10-07T08:15:00+00:00',
            },
          ]),
        ),
        http.get('/api/mail-captures/mail-1', async () => {
          reads++;
          await answer.promise;
          return HttpResponse.json(aPendingMail());
        }),
      );
      renderWithProviders(<App />);
      const button = await screen.findByRole('button', {
        name: '1 mail to attach',
      });

      await userEvent.dblClick(button);
      answer.resolve(undefined);
      const dialog = await screen.findByRole('dialog', { name: 'Attach mail' });
      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Later' }),
      );

      expect(screen.queryByRole('dialog', { name: 'Attach mail' })).toBeNull();
      expect(reads).toBe(1);
    });

    it('says why a waiting mail could not be opened', async () => {
      serve();
      server.use(
        http.get('/api/mail-captures', () =>
          HttpResponse.json([
            {
              id: 'gone',
              subject: 'Old mail',
              from: null,
              fromName: null,
              date: '2026-10-07T08:15:00+00:00',
            },
          ]),
        ),
        http.get('/api/mail-captures/gone', () =>
          problem(404, 'This mail is no longer waiting.'),
        ),
      );
      renderWithProviders(<App />);

      await userEvent.click(
        await screen.findByRole('button', { name: '1 mail to attach' }),
      );

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'This mail is no longer waiting.',
      );
    });

    it('keeps an open job ad when a waiting mail finishes loading', async () => {
      serve();
      const mailAnswer = deferred();
      let takes = 0;
      server.use(
        http.get('/api/mail-captures', () =>
          HttpResponse.json([
            {
              id: 'mail-1',
              subject: 'Termin bestätigt',
              from: null,
              fromName: null,
              date: '2026-10-07T08:15:00+00:00',
            },
          ]),
        ),
        http.get('/api/mail-captures/mail-1', async () => {
          await mailAnswer.promise;
          return HttpResponse.json(aPendingMail());
        }),
        http.post('/api/captures/take', () => {
          takes++;
          return takes === 2
            ? HttpResponse.json({ company: 'Northwind', title: 'Architect' })
            : new HttpResponse(null, { status: 204 });
        }),
      );
      renderWithProviders(<App />);
      await waitFor(() => expect(takes).toBe(1));

      await userEvent.click(
        await screen.findByRole('button', { name: '1 mail to attach' }),
      );
      FakeEventSource.emit('capture');
      const jobAd = await screen.findByRole('dialog', {
        name: 'New application',
      });
      mailAnswer.resolve(undefined);
      await delay(50);

      expect(
        within(jobAd).getByRole('textbox', { name: 'Company *' }),
      ).toHaveValue('Northwind');
      expect(screen.queryByRole('dialog', { name: 'Attach mail' })).toBeNull();
      await userEvent.click(
        within(jobAd).getByRole('button', { name: 'Cancel' }),
      );
      expect(
        await screen.findByRole('dialog', { name: 'Attach mail' }),
      ).toBeVisible();
    });

    it('keeps the dialog the user opened when a taken job ad arrives', async () => {
      serve();
      const takeAnswer = deferred();
      let takes = 0;
      server.use(
        http.post('/api/captures/take', async () => {
          takes++;
          if (takes > 1) return new HttpResponse(null, { status: 204 });
          await takeAnswer.promise;
          return HttpResponse.json({
            company: 'Northwind',
            title: 'Architect',
          });
        }),
      );
      renderWithProviders(<App />);
      await rowOf('Contoso GmbH');
      await waitFor(() => expect(takes).toBe(1));

      await userEvent.click(
        screen.getByRole('button', { name: '+ New application' }),
      );
      const manual = await screen.findByRole('dialog', {
        name: 'New application',
      });
      await userEvent.type(
        within(manual).getByRole('textbox', { name: 'Company *' }),
        'Tailspin',
      );
      takeAnswer.resolve(undefined);
      await delay(50);

      expect(
        within(
          screen.getByRole('dialog', { name: 'New application' }),
        ).getByRole('textbox', { name: 'Company *' }),
      ).toHaveValue('Tailspin');
      await userEvent.click(
        within(manual).getByRole('button', { name: 'Cancel' }),
      );
      const fromExtension = await screen.findByRole('dialog', {
        name: 'New application',
      });
      expect(
        within(fromExtension).getByRole('textbox', { name: 'Company *' }),
      ).toHaveValue('Northwind');
    });

    it('keeps a job ad open when a closed dialog gets its late answer', async () => {
      serve();
      const createAnswer = deferred();
      let takes = 0;
      server.use(
        http.get('/api/calendar', () => HttpResponse.json([])),
        http.get('/api/applications/1/activities', () => HttpResponse.json([])),
        http.post('/api/captures/take', () => {
          takes++;
          return takes === 2
            ? HttpResponse.json({ company: 'Northwind', title: 'Architect' })
            : new HttpResponse(null, { status: 204 });
        }),
        http.post('/api/applications/1/activities', async () => {
          await createAnswer.promise;
          return HttpResponse.json(anActivity(), { status: 201 });
        }),
      );
      renderWithProviders(<App />);
      await rowOf('Contoso GmbH');
      await waitFor(() => expect(takes).toBe(1));
      await userEvent.click(screen.getByRole('tab', { name: 'Calendar' }));
      await userEvent.click(
        screen.getByRole('button', { name: '+ New entry' }),
      );
      const entry = await screen.findByRole('dialog', {
        name: 'New calendar entry',
      });
      await userEvent.selectOptions(
        within(entry).getByRole('combobox', { name: 'Application *' }),
        String(contoso.id),
      );
      FakeEventSource.emit('capture');
      await userEvent.click(
        within(entry).getByRole('button', { name: 'Add entry' }),
      );
      await userEvent.click(
        within(entry).getByRole('button', { name: 'Close' }),
      );
      const jobAd = await screen.findByRole('dialog', {
        name: 'New application',
      });

      createAnswer.resolve(undefined);
      await delay(50);

      expect(jobAd).toBeInTheDocument();
      expect(
        within(jobAd).getByRole('textbox', { name: 'Company *' }),
      ).toHaveValue('Northwind');
      expect(takes).toBe(2);
    });

    it('reports and refreshes an attach whose dialog closed before the answer', async () => {
      serve();
      const attachAnswer = deferred();
      let mailTaken = false;
      let listReads = 0;
      server.use(
        http.get('/api/applications', () => {
          listReads++;
          return HttpResponse.json([contoso, fabrikam]);
        }),
        http.post('/api/mail-captures/take', () => {
          if (mailTaken) return new HttpResponse(null, { status: 204 });
          mailTaken = true;
          return HttpResponse.json(
            aPendingMail({
              suggestions: [
                { applicationId: 1, score: 100, reason: 'Matches subject' },
              ],
            }),
          );
        }),
        http.post('/api/mail-captures/:id/attach', async () => {
          await attachAnswer.promise;
          return HttpResponse.json({ applicationId: 1, activity: {} });
        }),
      );
      renderWithProviders(<App />);
      const dialog = await screen.findByRole('dialog', { name: 'Attach mail' });
      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Attach' }),
      );
      expect(
        within(dialog).getByRole('button', { name: 'Discard' }),
      ).toBeDisabled();
      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Later' }),
      );
      expect(screen.queryByRole('dialog', { name: 'Attach mail' })).toBeNull();
      const readsBefore = listReads;

      attachAnswer.resolve(undefined);

      await waitFor(() => expect(listReads).toBe(readsBefore + 1));
      expect(
        await screen.findByRole('status', { name: 'Announcements' }),
      ).toHaveTextContent(
        'Mail attached to Contoso GmbH – Senior .NET Developer.',
      );
    });

    it('refreshes the due entries when the editor closed before its save answered', async () => {
      serve();
      const saveAnswer = deferred();
      let agendaReads = 0;
      server.use(
        http.get('/api/agenda', () => {
          agendaReads++;
          return HttpResponse.json([]);
        }),
        http.get('/api/applications/1', () =>
          HttpResponse.json(detailsOf(contoso)),
        ),
        http.get('/api/applications/1/activities', () => HttpResponse.json([])),
        http.put('/api/applications/1', async () => {
          await saveAnswer.promise;
          return HttpResponse.json(detailsOf({ ...contoso, notes: 'Call' }));
        }),
      );
      renderWithProviders(<App />);
      await userEvent.click(
        within(await rowOf('Contoso GmbH')).getByRole('cell', {
          name: 'Senior .NET Developer',
        }),
      );
      const editor = await screen.findByRole('dialog', {
        name: 'Edit application',
      });
      const notes = within(editor).getByRole('textbox', { name: 'Notes' });
      await waitFor(() => expect(notes).toBeEnabled());
      await userEvent.type(notes, 'Call');
      await userEvent.click(
        within(editor).getByRole('button', { name: 'Save' }),
      );
      await userEvent.click(
        within(editor).getByRole('button', { name: 'Cancel' }),
      );
      expect(
        screen.queryByRole('dialog', { name: 'Edit application' }),
      ).toBeNull();
      const readsBefore = agendaReads;

      saveAnswer.resolve(undefined);

      await waitFor(() => expect(agendaReads).toBe(readsBefore + 1));
      expect(
        await screen.findByRole('status', { name: 'Announcements' }),
      ).toHaveTextContent('Contoso GmbH – Senior .NET Developer saved.');
    });
  });

  describe('the keyboard focus', () => {
    it('moves into a dialog and back to the control that opened it', async () => {
      serve();
      renderWithProviders(<App />);
      await rowOf('Contoso GmbH');
      const settingsButton = await readySettingsButton();

      await userEvent.click(settingsButton);
      const dialog = await screen.findByRole('dialog', { name: 'Settings' });
      expect(dialog).toContainElement(focused());

      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Cancel' }),
      );
      expect(settingsButton).toHaveFocus();
    });

    it('keeps Tab inside an open dialog', async () => {
      serve();
      renderWithProviders(<App />);
      await rowOf('Contoso GmbH');
      const settingsButton = await readySettingsButton();
      await userEvent.click(settingsButton);
      const dialog = await screen.findByRole('dialog', { name: 'Settings' });
      const stops = focusablesIn(dialog);
      const first = stops.at(0);
      const last = stops.at(-1);

      await userEvent.tab({ shift: true });
      expect(focused()).toBe(last);
      await userEvent.tab();
      expect(focused()).toBe(first);
      await userEvent.tab({ shift: true });
      expect(focused()).toBe(last);
    });

    it('moves into a dialog that the queue opens', async () => {
      serve();
      server.use(
        http.post('/api/mail-captures/take', () =>
          HttpResponse.json(aPendingMail()),
        ),
      );
      renderWithProviders(<App />);

      const dialog = await screen.findByRole('dialog', { name: 'Attach mail' });
      await waitFor(() => expect(dialog).toContainElement(focused()));
    });

    it('moves to the main region when the deleted application closes its dialog', async () => {
      serve();
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      server.use(
        http.get('/api/applications/1', () =>
          HttpResponse.json(detailsOf(contoso)),
        ),
        http.delete(
          '/api/applications/1',
          () => new HttpResponse(null, { status: 204 }),
        ),
      );
      renderWithProviders(<App />);
      await userEvent.click(
        within(await rowOf('Contoso GmbH')).getByRole('cell', {
          name: 'Senior .NET Developer',
        }),
      );
      const editor = await screen.findByRole('dialog', {
        name: 'Edit application',
      });
      const deleteButton = within(editor).getByRole('button', {
        name: 'Delete',
      });
      await waitFor(() => expect(deleteButton).toBeEnabled());

      await userEvent.click(deleteButton);

      await waitFor(() =>
        expect(
          screen.queryByRole('dialog', { name: 'Edit application' }),
        ).toBeNull(),
      );
      expect(screen.getByRole('main')).toHaveFocus();
    });

    it('stays in the dialog when a removed location takes the focus with it', async () => {
      serve({ settings: { preferredLocations: ['Hamburg', 'Remote'] } });
      renderWithProviders(<App />);
      await rowOf('Contoso GmbH');
      const settingsButton = await readySettingsButton();
      await userEvent.click(settingsButton);
      const dialog = await screen.findByRole('dialog', { name: 'Settings' });

      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Remove Hamburg' }),
      );

      await waitFor(() => expect(document.body).not.toHaveFocus());
      expect(dialog).toContainElement(focused());
    });

    it('moves into a filter menu, stays there on Tab and returns on Escape', async () => {
      serve();
      renderWithProviders(<App />);
      const filterButton = within(await table()).getByRole('button', {
        name: 'Filter Applied',
      });

      filterButton.focus();
      await userEvent.keyboard('{Enter}');
      const menu = await screen.findByRole('dialog', {
        name: 'Sort and filter Applied',
      });
      expect(menu).toContainElement(focused());
      for (let step = 0; step < 8; step++) await userEvent.tab();
      expect(menu).toContainElement(focused());

      await userEvent.keyboard('{Escape}');
      expect(
        screen.queryByRole('dialog', { name: 'Sort and filter Applied' }),
      ).toBeNull();
      expect(filterButton).toHaveFocus();
    });

    it('closes only the dialog that opened over a filter menu on Escape', async () => {
      serve();
      let offered = false;
      server.use(
        http.post('/api/captures/take', () => {
          if (!offered) return new HttpResponse(null, { status: 204 });
          offered = false;
          return HttpResponse.json({
            company: 'Northwind',
            title: 'Architect',
          });
        }),
      );
      renderWithProviders(<App />);
      const filterButton = within(await table()).getByRole('button', {
        name: 'Filter Applied',
      });
      await userEvent.click(filterButton);
      const menuName = { name: 'Sort and filter Applied' };
      await screen.findByRole('dialog', menuName);
      offered = true;
      FakeEventSource.emit('capture');
      await screen.findByRole('dialog', { name: 'New application' });

      await userEvent.keyboard('{Escape}');

      expect(
        screen.queryByRole('dialog', { name: 'New application' }),
      ).toBeNull();
      expect(screen.getByRole('dialog', menuName)).toBeVisible();
      await userEvent.keyboard('{Escape}');
      expect(screen.queryByRole('dialog', menuName)).toBeNull();
      expect(filterButton).toHaveFocus();
    });

    it('moves to the main region when a dismissed notice takes the focus with it', async () => {
      serve();
      renderWithProviders(<App />);
      await rowOf('Contoso GmbH');
      fireEvent.drop(screen.getByRole('main'), {
        dataTransfer: {
          files: [new File(['text'], 'notes.txt')],
          types: ['Files'],
        },
      });
      const alert = await screen.findByRole('alert');

      await userEvent.click(
        within(alert).getByRole('button', { name: 'Dismiss' }),
      );

      await waitFor(() => expect(screen.getByRole('main')).toHaveFocus());
    });
  });

  describe('an entry form in the editor', () => {
    it('closes only the form on Escape and keeps the editor open', async () => {
      serve();
      server.use(
        http.get('/api/applications/1', () =>
          HttpResponse.json(detailsOf(contoso)),
        ),
        http.get('/api/applications/1/activities', () => HttpResponse.json([])),
      );
      renderWithProviders(<App />);
      await userEvent.click(
        within(await rowOf('Contoso GmbH')).getByRole('button', {
          name: 'Contoso GmbH',
        }),
      );
      const editor = await screen.findByRole('dialog', {
        name: 'Edit application',
      });
      await userEvent.click(
        within(editor).getByRole('tab', { name: 'Communication' }),
      );
      await userEvent.click(
        await within(editor).findByRole('button', { name: '+ Note' }),
      );
      const form = within(editor).getByRole('form', { name: 'New entry' });

      await userEvent.type(
        within(form).getByRole('textbox', { name: 'Title' }),
        '{Escape}',
      );

      expect(
        within(editor).queryByRole('form', { name: 'New entry' }),
      ).toBeNull();
      expect(
        screen.getByRole('dialog', { name: 'Edit application' }),
      ).toBeVisible();
    });

    it('keeps the editor open on the backdrop while the form has changes', async () => {
      serve();
      server.use(
        http.get('/api/applications/1', () =>
          HttpResponse.json(detailsOf(contoso)),
        ),
        http.get('/api/applications/1/activities', () => HttpResponse.json([])),
      );
      renderWithProviders(<App />);
      await userEvent.click(
        within(await rowOf('Contoso GmbH')).getByRole('button', {
          name: 'Contoso GmbH',
        }),
      );
      const editor = await screen.findByRole('dialog', {
        name: 'Edit application',
      });
      await userEvent.click(
        within(editor).getByRole('tab', { name: 'Communication' }),
      );
      await userEvent.click(
        await within(editor).findByRole('button', { name: '+ Note' }),
      );
      const form = within(editor).getByRole('form', { name: 'New entry' });
      await userEvent.type(
        within(form).getByRole('textbox', { name: 'Title' }),
        'Call back',
      );

      fireEvent.mouseDown(editor);

      expect(
        screen.getByRole('dialog', { name: 'Edit application' }),
      ).toBeVisible();
      expect(
        within(editor).getByText('An entry in Communication is not saved.'),
      ).toBeVisible();
      expect(within(form).getByRole('textbox', { name: 'Title' })).toHaveValue(
        'Call back',
      );
    });

    it('keeps the editor and the entry open after a save of the details', async () => {
      serve();
      let saves = 0;
      server.use(
        http.get('/api/applications/1', () =>
          HttpResponse.json(detailsOf(contoso)),
        ),
        http.get('/api/applications/1/activities', () => HttpResponse.json([])),
        http.put('/api/applications/1', () => {
          saves++;
          return HttpResponse.json(detailsOf({ ...contoso, notes: 'Call' }));
        }),
      );
      renderWithProviders(<App />);
      await userEvent.click(
        within(await rowOf('Contoso GmbH')).getByRole('button', {
          name: 'Contoso GmbH',
        }),
      );
      const editor = await screen.findByRole('dialog', {
        name: 'Edit application',
      });
      await userEvent.click(
        within(editor).getByRole('tab', { name: 'Communication' }),
      );
      await userEvent.click(
        await within(editor).findByRole('button', { name: '+ Note' }),
      );
      await userEvent.type(
        within(editor).getByRole('textbox', { name: 'Title' }),
        'Call back',
      );
      await userEvent.click(
        within(editor).getByRole('tab', { name: 'Details' }),
      );
      const notes = within(editor).getByRole('textbox', { name: 'Notes' });
      await userEvent.type(notes, 'Call');

      await userEvent.click(
        within(editor).getByRole('button', { name: 'Save' }),
      );

      expect(
        await within(editor).findByText(
          'An entry in Communication is not saved.',
        ),
      ).toBeVisible();
      expect(saves).toBe(1);
      expect(
        screen.getByRole('status', { name: 'Announcements' }),
      ).toHaveTextContent('Contoso GmbH – Senior .NET Developer saved.');
      expect(
        screen.getByRole('dialog', { name: 'Edit application' }),
      ).toBeVisible();
      await userEvent.click(
        within(editor).getByRole('tab', { name: 'Communication' }),
      );
      expect(
        within(
          within(editor).getByRole('form', { name: 'New entry' }),
        ).getByRole('textbox', { name: 'Title' }),
      ).toHaveValue('Call back');
    });
  });

  describe('choices from the keyboard', () => {
    it('switches the view with the arrow keys and names its panel', async () => {
      serve();
      server.use(http.get('/api/calendar', () => HttpResponse.json([])));
      renderWithProviders(<App />);
      await rowOf('Contoso GmbH');
      const list = screen.getByRole('tab', { name: 'Applications' });
      const calendar = screen.getByRole('tab', { name: 'Calendar' });
      expect(list).toHaveAttribute('tabindex', '0');
      expect(calendar).toHaveAttribute('tabindex', '-1');

      list.focus();
      await userEvent.keyboard('{ArrowRight}');

      expect(calendar).toHaveFocus();
      expect(calendar).toHaveAttribute('aria-selected', 'true');
      const panel = screen.getByRole('tabpanel', { name: 'Calendar' });
      expect(calendar).toHaveAttribute('aria-controls', panel.id);
      await userEvent.keyboard('{Home}');
      expect(list).toHaveFocus();
      expect(screen.getByRole('tabpanel', { name: 'Applications' })).toBe(
        panel,
      );
    });

    it('picks the theme with native radios', async () => {
      serve();
      renderWithProviders(<App />);
      await rowOf('Contoso GmbH');
      const settingsButton = await readySettingsButton();
      await userEvent.click(settingsButton);
      const appearance = within(
        await screen.findByRole('dialog', { name: 'Settings' }),
      ).getByRole('group', { name: 'Appearance' });
      const system = within(appearance).getByRole('radio', { name: 'System' });
      expect(system).toBeChecked();
      expect(system.tagName).toBe('INPUT');

      await userEvent.click(
        within(appearance).getByRole('radio', { name: 'Dark' }),
      );

      expect(
        within(appearance).getByRole('radio', { name: 'Dark' }),
      ).toBeChecked();
    });

    it('says which status filter and which sort are active', async () => {
      serve();
      renderWithProviders(<App />);
      await rowOf('Contoso GmbH');
      const filters = screen.getByRole('group', { name: 'Filter by status' });
      expect(
        within(filters).getByRole('button', { name: /^All/ }),
      ).toHaveAttribute('aria-pressed', 'true');

      await userEvent.click(
        within(filters).getByRole('button', { name: /^In progress/ }),
      );

      expect(
        within(filters).getByRole('button', { name: /^In progress/ }),
      ).toHaveAttribute('aria-pressed', 'true');
      expect(
        within(filters).getByRole('button', { name: /^All/ }),
      ).toHaveAttribute('aria-pressed', 'false');
      await userEvent.click(
        within(await table()).getByRole('button', { name: 'Filter Applied' }),
      );
      const menu = await screen.findByRole('dialog', {
        name: 'Sort and filter Applied',
      });
      expect(
        within(menu).getByRole('button', { name: 'Oldest first' }),
      ).toHaveAttribute('aria-pressed', 'false');
    });
  });

  describe('a full day in the calendar', () => {
    it('lists every entry of the day and opens the chosen one', async () => {
      serve();
      const today = new Date();
      const busyDay = new Date(today.getFullYear(), today.getMonth(), 15);
      const entries = [8, 9, 10, 11, 12, 13].map((hour) =>
        anAgendaItem({
          id: hour,
          title: `Call ${String(hour)}`,
          startsAt: new Date(
            busyDay.getFullYear(),
            busyDay.getMonth(),
            15,
            hour,
          ).toISOString(),
        }),
      );
      server.use(
        http.get('/api/calendar', () => HttpResponse.json(entries)),
        http.get('/api/applications/1', () =>
          HttpResponse.json(detailsOf(contoso)),
        ),
        http.get('/api/applications/1/activities', () => HttpResponse.json([])),
      );
      renderWithProviders(<App />);
      await rowOf('Contoso GmbH');
      await userEvent.click(screen.getByRole('tab', { name: 'Calendar' }));

      await userEvent.click(
        await screen.findByRole('button', { name: /^\+2 more on / }),
      );
      const day = await screen.findByRole('dialog', { name: /^Entries on / });
      expect(
        within(day).getAllByRole('button', { name: /Call \d+/ }),
      ).toHaveLength(6);
      await userEvent.click(
        within(day).getByRole('button', { name: /Call 13/ }),
      );

      const editor = await screen.findByRole('dialog', {
        name: 'Edit application',
      });
      expect(
        within(editor).getByRole('tab', { name: 'Communication' }),
      ).toHaveAttribute('aria-selected', 'true');
    });
  });

  describe('errors next to what failed', () => {
    it('shows a failed status change at its row and names the application', async () => {
      serve();
      server.use(
        http.put('/api/applications/1/status', () =>
          problem(409, 'The application changed meanwhile.'),
        ),
      );
      renderWithProviders(<App />);
      const status = within(await rowOf('Contoso GmbH')).getByRole('combobox', {
        name: 'Status of Contoso GmbH',
      });

      await userEvent.selectOptions(status, 'Rejected');
      await userEvent.tab();

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(
        'Contoso GmbH: the status could not be changed. The application changed meanwhile.',
      );
      expect(status).toHaveAttribute('aria-describedby', alert.id);
    });

    it('keeps an earlier error when a second one arrives', async () => {
      serve();
      server.use(
        http.post('/api/mail-imports', () =>
          problem(422, 'The mail file is empty.'),
        ),
      );
      renderWithProviders(<App />);
      await rowOf('Contoso GmbH');
      const root = screen.getByRole('main');

      fireEvent.drop(root, {
        dataTransfer: {
          files: [new File(['x'], 'notes.txt')],
          types: ['Files'],
        },
      });
      await screen.findByRole('alert');
      fireEvent.drop(root, {
        dataTransfer: {
          files: [new File([''], 'Termin.eml')],
          types: ['Files'],
        },
      });

      await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2));
      expect(screen.getAllByRole('alert')[1]).toHaveTextContent(
        'Termin.eml: The mail file is empty.',
      );
    });

    it('shows a failed reminder in the calendar and names it', async () => {
      serve();
      const reminder = anAgendaItem({
        kind: 'reminder',
        title: 'Send references',
      });
      server.use(
        http.get('/api/agenda', () => HttpResponse.json([reminder])),
        http.get('/api/calendar', () => HttpResponse.json([])),
        http.put('/api/activities/1/done', () => problem(404, 'Gone.')),
      );
      renderWithProviders(<App />);
      await rowOf('Contoso GmbH');
      await userEvent.click(screen.getByRole('tab', { name: 'Calendar' }));
      const panel = screen.getByRole('tabpanel', { name: 'Calendar' });

      await userEvent.click(
        await within(panel).findByRole('checkbox', {
          name: 'Mark Send references as done',
        }),
      );

      expect(await within(panel).findByRole('alert')).toHaveTextContent(
        'Send references could not be marked as done. Gone.',
      );
    });

    it('shows a failed reminder although a later done change followed', async () => {
      serve();
      const firstAnswer = deferred();
      const references = anAgendaItem({
        id: 1,
        kind: 'reminder',
        title: 'Send references',
      });
      const callBack = anAgendaItem({
        id: 2,
        kind: 'reminder',
        title: 'Call back',
      });
      server.use(
        http.get('/api/agenda', () =>
          HttpResponse.json([references, callBack]),
        ),
        http.get('/api/calendar', () => HttpResponse.json([])),
        http.put('/api/activities/1/done', async () => {
          await firstAnswer.promise;
          return problem(404, 'Gone.');
        }),
        http.put('/api/activities/2/done', () =>
          HttpResponse.json(anActivity({ id: 2, done: true })),
        ),
      );
      renderWithProviders(<App />);
      await rowOf('Contoso GmbH');
      await userEvent.click(screen.getByRole('tab', { name: 'Calendar' }));
      const panel = screen.getByRole('tabpanel', { name: 'Calendar' });

      await userEvent.click(
        await within(panel).findByRole('checkbox', {
          name: 'Mark Send references as done',
        }),
      );
      await userEvent.click(
        within(panel).getByRole('checkbox', { name: 'Mark Call back as done' }),
      );
      firstAnswer.resolve(undefined);

      expect(await within(panel).findByRole('alert')).toHaveTextContent(
        'Send references could not be marked as done. Gone.',
      );
    });
  });

  it('announces an opened link and shows why a link failed', async () => {
    const withAd = { ...contoso, url: 'https://jobs.example/contoso' };
    serve({ applications: [withAd] });
    let attempts = 0;
    server.use(
      http.post('/api/open-external', () => {
        attempts++;
        return attempts === 1
          ? new HttpResponse(null, { status: 204 })
          : problem(503, 'No browser is set up.');
      }),
    );
    renderWithProviders(<App />);
    const link = within(await rowOf('Contoso GmbH')).getByRole('link', {
      name: 'Open job ad of Contoso GmbH',
    });

    await userEvent.click(link);
    expect(
      await screen.findByRole('status', { name: 'Announcements' }),
    ).toHaveTextContent('Opened in your browser.');
    await userEvent.click(link);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The link could not be opened. No browser is set up.',
    );
  });

  it('shows a failed link inside the dialog that holds it', async () => {
    serve();
    server.use(
      http.get('/api/applications/1', () =>
        HttpResponse.json(detailsOf(contoso)),
      ),
      http.get('/api/applications/1/activities', () =>
        HttpResponse.json([
          anActivity({
            kind: 'video',
            title: 'Interview',
            location: 'https://meet.example/room',
          }),
        ]),
      ),
      http.post('/api/open-external', () =>
        problem(503, 'No browser is set up.'),
      ),
    );
    renderWithProviders(<App />);
    await userEvent.click(
      within(await rowOf('Contoso GmbH')).getByRole('button', {
        name: 'Contoso GmbH',
      }),
    );
    const editor = await screen.findByRole('dialog', {
      name: 'Edit application',
    });
    await userEvent.click(
      within(editor).getByRole('tab', { name: 'Communication' }),
    );

    await userEvent.click(
      await within(editor).findByRole('link', {
        name: 'https://meet.example/room',
      }),
    );

    expect(await within(editor).findByRole('alert')).toHaveTextContent(
      'The link could not be opened. No browser is set up.',
    );
  });

  it('refuses a file dropped on an open dialog and says why', async () => {
    serve();
    let imports = 0;
    server.use(
      http.post('/api/mail-imports', () => {
        imports++;
        return HttpResponse.json({ id: 'mail-1' }, { status: 202 });
      }),
    );
    renderWithProviders(<App />);
    const settingsButton = await readySettingsButton();
    await userEvent.click(settingsButton);
    const dialog = await screen.findByRole('dialog', { name: 'Settings' });
    const drag = {
      dataTransfer: {
        files: [new File(['Subject: Hi'], 'Termin.eml')],
        types: ['Files'],
        dropEffect: 'copy',
      },
    };

    fireEvent.dragOver(dialog, drag);
    const dropped = fireEvent.drop(dialog, drag);

    expect(dropped).toBe(false);
    expect(drag.dataTransfer.dropEffect).toBe('none');
    expect(
      within(dialog).getByText('Close the dialog to drop mail files here.'),
    ).toBeVisible();
    expect(
      within(dialog)
        .getAllByRole('status')
        .some((region) =>
          region.textContent.includes(
            'Close the dialog to drop mail files here.',
          ),
        ),
    ).toBe(true);
    expect(imports).toBe(0);
  });

  it('refuses dropped files that are not mails', async () => {
    serve();
    renderWithProviders(<App />);
    await rowOf('Contoso GmbH');
    const root = screen.getByRole('main');

    fireEvent.drop(root, {
      dataTransfer: {
        files: [new File(['text'], 'notes.txt')],
        types: ['Files'],
      },
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Only mail files (.msg or .eml) can be dropped here.',
    );
  });

  it('asks for an application before a calendar entry', async () => {
    serve({ applications: [] });
    server.use(http.get('/api/calendar', () => HttpResponse.json([])));
    renderWithProviders(<App />);
    await screen.findByRole('heading', { name: 'No applications yet' });

    await userEvent.click(screen.getByRole('tab', { name: 'Calendar' }));
    await userEvent.click(screen.getByRole('button', { name: '+ New entry' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Add an application first.',
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('reads the system theme of the window again after a save of Settings', async () => {
    serve({ settings: { theme: 'system' } });
    let systemDark: boolean | null = null;
    let reads = 0;
    server.use(
      http.get('/api/info', () => {
        reads++;
        return HttpResponse.json({
          databasePath: 'C:\\Data\\jobs.db',
          extensionDirectory: null,
          systemDark,
        });
      }),
      http.put('/api/settings/:key', () => {
        systemDark = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderWithProviders(<App />);
    await rowOf('Contoso GmbH');
    await waitFor(() => expect(reads).toBe(1));

    await userEvent.click(await readySettingsButton());
    const settings = await screen.findByRole('dialog', { name: 'Settings' });
    await userEvent.click(
      within(settings).getByRole('radio', { name: 'Light' }),
    );
    const readsBeforeTheSave = reads;
    await userEvent.click(
      within(settings).getByRole('button', { name: 'Save' }),
    );
    await waitFor(() => expect(reads).toBe(readsBeforeTheSave + 1));

    await userEvent.click(await readySettingsButton());
    const reopened = await screen.findByRole('dialog', { name: 'Settings' });
    await userEvent.click(
      within(reopened).getByRole('radio', { name: 'System' }),
    );

    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('shows the extension folder of the app info in Settings', async () => {
    serve();
    const folder = String.raw`C:\Programs\JobManager\extension`;
    server.use(
      http.get('/api/info', () =>
        HttpResponse.json({
          databasePath: 'C:\\Data\\jobs.db',
          extensionDirectory: folder,
          systemDark: null,
        }),
      ),
    );
    renderWithProviders(<App />);
    await rowOf('Contoso GmbH');

    await userEvent.click(await readySettingsButton());

    const dialog = await screen.findByRole('dialog', { name: 'Settings' });
    expect(
      within(dialog).getByRole('heading', { name: 'Chrome extension' }),
    ).toBeVisible();
    expect(
      within(dialog).getByRole('heading', { name: 'Outlook add-in' }),
    ).toBeVisible();
    expect(await within(dialog).findByText(folder)).toBeVisible();
  });

  it('says that the database path is loading', async () => {
    serve();
    const answer = deferred();
    server.use(
      http.get('/api/info', async () => {
        await answer.promise;
        return HttpResponse.json({
          databasePath: 'C:\\Data\\jobs.db',
          extensionDirectory: null,
          systemDark: null,
        });
      }),
    );
    renderWithProviders(<App />);

    expect(await screen.findByRole('contentinfo')).toHaveTextContent(
      'Loading the database path…',
    );
    answer.resolve(undefined);
    await waitFor(() =>
      expect(screen.getByRole('contentinfo')).toHaveTextContent(
        'Database: C:\\Data\\jobs.db',
      ),
    );
  });

  it('shows the database path and why it could not be read', async () => {
    serve();
    let attempts = 0;
    server.use(
      http.get('/api/info', () => {
        attempts++;
        return attempts === 1
          ? problem(500, 'No database.')
          : HttpResponse.json({
              databasePath: 'C:\\Data\\jobs.db',
              extensionDirectory: null,
              systemDark: null,
            });
      }),
    );
    renderWithProviders(<App />);

    const footer = await screen.findByRole('contentinfo');
    expect(await within(footer).findByRole('alert')).toHaveTextContent(
      'The database path could not be read. No database.',
    );
    await userEvent.click(
      within(footer).getByRole('button', { name: 'Retry' }),
    );

    await waitFor(() =>
      expect(footer).toHaveTextContent('Database: C:\\Data\\jobs.db'),
    );
  });

  it('applies the stored theme', async () => {
    serve({ settings: { theme: 'dark' } });

    renderWithProviders(<App />);

    await waitFor(() =>
      expect(document.documentElement.dataset.theme).toBe('dark'),
    );
  });
});
