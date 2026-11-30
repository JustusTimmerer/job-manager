import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { anActivity } from '../../features/activities/testing/builders';
import { anApplication } from '../../features/applications/testing/builders';
import { aPendingMail } from '../../features/mail/testing/builders';
import { deferred } from '../../shared/testing/deferred';
import { FakeEventSource } from '../../shared/testing/eventSource';
import { renderWithProviders } from '../../shared/testing/render';
import { server } from '../../shared/testing/server';
import { App } from './App';

const contoso = anApplication();
const pendingMail = {
  id: 'mail-1',
  subject: 'Termin bestätigt',
  from: 'anna@contoso.example',
  fromName: 'Anna',
  date: '2026-10-07T08:15:00+00:00',
};

function serve() {
  server.use(
    http.get('/api/applications', () => HttpResponse.json([contoso])),
    http.get('/api/settings', () => HttpResponse.json({})),
    http.get('/api/agenda', () => HttpResponse.json([])),
    http.get('/api/calendar', () => HttpResponse.json([])),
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

const refused = (detail: string) =>
  HttpResponse.json({ title: 'Refused', detail }, { status: 500 });

describe('the regions of the window', () => {
  it('says that the waiting mails could not be read and reads them on retry', async () => {
    serve();
    let attempts = 0;
    server.use(
      http.get('/api/mail-captures', () => {
        attempts++;
        return attempts === 1
          ? refused('Disk busy.')
          : HttpResponse.json([pendingMail]);
      }),
    );
    renderWithProviders(<App />);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'The waiting mails could not be loaded. Disk busy.',
    );

    await userEvent.click(within(alert).getByRole('button', { name: 'Retry' }));

    expect(
      await screen.findByRole('button', { name: '1 mail to attach' }),
    ).toBeVisible();
  });

  it('says that the due entries could not be read and reads them on retry', async () => {
    serve();
    let attempts = 0;
    server.use(
      http.get('/api/agenda', () => {
        attempts++;
        return attempts === 1 ? refused('Disk busy.') : HttpResponse.json([]);
      }),
    );
    renderWithProviders(<App />);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'The due entries could not be loaded. Disk busy.',
    );

    await userEvent.click(within(alert).getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  it('keeps the settings unavailable while they load and says why', async () => {
    serve();
    const answer = deferred();
    server.use(
      http.get('/api/settings', async () => {
        await answer.promise;
        return HttpResponse.json({});
      }),
    );
    renderWithProviders(<App />);
    const settings = screen.getByRole('button', { name: 'Settings' });

    expect(settings).toHaveAttribute('aria-disabled', 'true');
    expect(settings).toHaveAccessibleDescription('The settings are loading.');
    expect(
      within(screen.getByRole('banner')).getByText('The settings are loading.'),
    ).toBeVisible();
    settings.focus();
    expect(settings).toHaveFocus();
    await userEvent.click(settings);
    expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull();
    answer.resolve(undefined);
    await waitFor(() =>
      expect(settings).not.toHaveAttribute('aria-disabled', 'true'),
    );
  });

  it('adds a calendar entry to the chosen application and announces it', async () => {
    serve();
    let sent: unknown = null;
    server.use(
      http.post('/api/applications/1/activities', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json(
          anActivity({ id: 9, kind: 'video', title: 'Interview' }),
          { status: 201 },
        );
      }),
      http.get('/api/applications/1/activities', () => HttpResponse.json([])),
    );
    renderWithProviders(<App />);
    await screen.findByRole('table', { name: 'Applications' });
    await userEvent.click(screen.getByRole('tab', { name: 'Calendar' }));
    await userEvent.click(screen.getByRole('button', { name: '+ New entry' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'New calendar entry',
    });

    await userEvent.selectOptions(
      within(dialog).getByRole('combobox', { name: 'Application *' }),
      '1',
    );
    await userEvent.type(within(dialog).getByLabelText('Title'), 'Interview');
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Add entry' }),
    );

    expect(
      await screen.findByRole('status', { name: 'Announcements' }),
    ).toHaveTextContent('Interview added.');
    expect(
      screen.queryByRole('dialog', { name: 'New calendar entry' }),
    ).toBeNull();
    expect(sent).toMatchObject({ kind: 'video', title: 'Interview' });
  });

  it('names a dropped file that is not a mail and imports the mail', async () => {
    serve();
    const imported: (string | null)[] = [];
    server.use(
      http.post('/api/mail-imports', ({ request }) => {
        imported.push(request.headers.get('X-File-Name'));
        return HttpResponse.json({ id: 'mail-1' }, { status: 202 });
      }),
    );
    renderWithProviders(<App />);
    await screen.findByRole('table', { name: 'Applications' });
    const root = screen.getByRole('main');

    fireEvent.drop(root, {
      dataTransfer: {
        files: [
          new File(['Subject: Hi'], 'Termin.eml'),
          new File(['%'], 'CV.pdf'),
        ],
        types: ['Files'],
      },
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'CV.pdf is not a mail file and was left out.',
    );
    await waitFor(() => expect(imported).toEqual(['Termin.eml']));
  });

  it('shows a dropped mail as waiting without a server event', async () => {
    serve();
    let imported = false;
    server.use(
      http.post('/api/mail-imports', () => {
        imported = true;
        return HttpResponse.json({ id: 'mail-1' }, { status: 202 });
      }),
      http.get('/api/mail-captures', () =>
        HttpResponse.json(imported ? [pendingMail] : []),
      ),
    );
    renderWithProviders(<App />);
    await screen.findByRole('table', { name: 'Applications' });
    const root = screen.getByRole('main');

    fireEvent.drop(root, {
      dataTransfer: {
        files: [new File(['Subject: Hi'], 'Termin.eml')],
        types: ['Files'],
      },
    });

    expect(
      await screen.findByRole('button', { name: '1 mail to attach' }),
    ).toBeVisible();
  });

  it('sends a dropped mail to the server, which hands it back to attach', async () => {
    serve();
    let imported: string | null = null;
    let taken = false;
    server.use(
      http.post('/api/mail-imports', ({ request }) => {
        imported = request.headers.get('X-File-Name');
        return HttpResponse.json({ id: 'mail-1' }, { status: 202 });
      }),
      http.post('/api/mail-captures/take', () => {
        if (taken || imported === null)
          return new HttpResponse(null, { status: 204 });
        taken = true;
        return HttpResponse.json(aPendingMail());
      }),
    );
    renderWithProviders(<App />);
    await screen.findByRole('table', { name: 'Applications' });
    const root = screen.getByRole('main');

    fireEvent.drop(root, {
      dataTransfer: {
        files: [new File(['Subject: Hi'], 'Termin.eml')],
        types: ['Files'],
      },
    });

    expect(
      await screen.findByRole('status', { name: 'Announcements' }),
    ).toHaveTextContent('Termin.eml waits for its application.');
    expect(imported).toBe('Termin.eml');
    FakeEventSource.emit('mail');
    expect(
      await screen.findByRole('dialog', { name: 'Attach mail' }),
    ).toBeVisible();
  });
});
