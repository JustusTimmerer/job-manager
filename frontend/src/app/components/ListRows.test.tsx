import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { anAgendaItem } from '../../features/activities/testing/builders';
import {
  anApplication,
  detailsOf,
} from '../../features/applications/testing/builders';
import { renderWithProviders } from '../../shared/testing/render';
import { server } from '../../shared/testing/server';
import { App } from './App';

const contoso = anApplication({
  location: 'Hamburg / Berlin / Köln',
  url: 'https://jobs.example/contoso',
});

function serve({ agenda = [] as unknown[], settings = {} } = {}) {
  server.use(
    http.get('/api/applications', () => HttpResponse.json([contoso])),
    http.get('/api/settings', () => HttpResponse.json(settings)),
    http.get('/api/agenda', () => HttpResponse.json(agenda)),
    http.get('/api/mail-captures', () => HttpResponse.json([])),
    http.get('/api/info', () =>
      HttpResponse.json({ databasePath: 'C:\\Data\\jobs.db' }),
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

async function contosoRow() {
  const table = await screen.findByRole('table', { name: 'Applications' });
  return within(table).findByRole('row', { name: /Contoso GmbH/ });
}

describe('a row of the list', () => {
  it('saves a new stage and announces it', async () => {
    serve();
    let sent: unknown = null;
    server.use(
      http.put('/api/applications/1/stage', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json(detailsOf({ ...contoso, stage: 'offer' }));
      }),
    );
    renderWithProviders(<App />);
    const stage = within(await contosoRow()).getByRole('combobox', {
      name: 'Stage of Contoso GmbH',
    });

    await userEvent.selectOptions(stage, 'offer');
    await userEvent.tab();

    expect(
      await screen.findByRole('status', { name: 'Announcements' }),
    ).toHaveTextContent('Contoso GmbH: stage Offer.');
    expect(sent).toEqual({ stage: 'offer' });
    expect(stage).toHaveValue('offer');
  });

  it('names the controls of a row by its company', async () => {
    serve();
    renderWithProviders(<App />);
    const row = within(await contosoRow());

    expect(
      row.getByRole('combobox', { name: 'Status of Contoso GmbH' }),
    ).toBeVisible();
    expect(
      row.getByRole('combobox', { name: 'Stage of Contoso GmbH' }),
    ).toBeVisible();
    expect(
      row.getByRole('link', { name: 'Open job ad of Contoso GmbH' }),
    ).toBeVisible();
  });

  it('shows the other locations on request and hides them again', async () => {
    serve({ settings: { preferredLocations: ['Berlin'] } });
    renderWithProviders(<App />);
    const row = await contosoRow();
    await within(row).findByTitle('Preferred location');
    const more = within(row).getByRole('button', {
      name: '+2 more locations of Contoso GmbH',
    });
    expect(within(row).queryByText('Köln')).toBeNull();

    await userEvent.click(more);

    expect(within(row).getByText('Hamburg')).toBeVisible();
    expect(within(row).getByText('Köln')).toBeVisible();
    expect(more).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(
      within(row).getByRole('button', {
        name: 'Show less of the locations of Contoso GmbH',
      }),
    );
    expect(within(row).queryByText('Köln')).toBeNull();
  });

  it('describes what is due on focus and opens it on click', async () => {
    const overdue = anAgendaItem({
      id: 7,
      kind: 'reminder',
      title: 'Send references',
      startsAt: '2026-01-05T09:00:00+00:00',
    });
    serve({ agenda: [overdue] });
    server.use(
      http.get('/api/applications/1', () =>
        HttpResponse.json(detailsOf(contoso)),
      ),
      http.get('/api/applications/1/activities', () => HttpResponse.json([])),
    );
    renderWithProviders(<App />);
    const marker = await within(await contosoRow()).findByRole('button', {
      name: 'Contoso GmbH: overdue, 1 due',
    });

    fireEvent.focus(marker);

    expect(screen.getByRole('tooltip')).toHaveTextContent(
      'Reminder: Send references',
    );
    expect(marker).toHaveAccessibleDescription(/Reminder: Send references/);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).toBeNull();
    await userEvent.click(marker);
    const editor = await screen.findByRole('dialog', {
      name: 'Edit application',
    });
    expect(
      within(editor).getByRole('tab', { name: 'Communication' }),
    ).toHaveAttribute('aria-selected', 'true');
  });

  it('saves the width of a dragged column', async () => {
    serve();
    let sent: unknown = null;
    server.use(
      http.put('/api/settings/columnWidths', async ({ request }) => {
        sent = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderWithProviders(<App />);
    const table = await screen.findByRole('table', { name: 'Applications' });
    const company = within(table).getByRole('columnheader', {
      name: /^Company/,
    });
    await waitFor(() =>
      expect(
        within(company).getByRole('button', { name: 'Company' }),
      ).toBeEnabled(),
    );
    const handle = within(company).getByRole('separator', {
      name: 'Resize Company',
    });

    fireEvent.pointerDown(handle, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 160, pointerId: 1 });
    fireEvent.pointerUp(handle, { clientX: 160, pointerId: 1 });

    await waitFor(() => expect(sent).toEqual({ company: 240 }));
    expect(
      table.querySelector('col')?.style.getPropertyValue('--column-width'),
    ).toBe('240px');
  });

  async function companyHandle() {
    const table = await screen.findByRole('table', { name: 'Applications' });
    const company = within(table).getByRole('columnheader', {
      name: /^Company/,
    });
    await waitFor(() =>
      expect(
        within(company).getByRole('button', { name: 'Company' }),
      ).toBeEnabled(),
    );
    return within(company).getByRole('separator', { name: 'Resize Company' });
  }

  function recordWidthSaves() {
    const saves: unknown[] = [];
    server.use(
      http.put('/api/settings/columnWidths', async ({ request }) => {
        saves.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    return saves;
  }

  it('saves nothing for a reset of a column without a stored width', async () => {
    serve({ settings: { columnWidths: { title: 300 } } });
    const saves = recordWidthSaves();
    renderWithProviders(<App />);
    const handle = await companyHandle();

    fireEvent.doubleClick(handle);
    fireEvent.pointerDown(handle, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 110, pointerId: 1 });
    fireEvent.pointerUp(handle, { clientX: 110, pointerId: 1 });

    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves).toEqual([{ title: 300, company: 190 }]);
  });

  it('stops a dragged width at the widest width that is kept', async () => {
    serve();
    const saves = recordWidthSaves();
    renderWithProviders(<App />);
    const handle = await companyHandle();

    fireEvent.pointerDown(handle, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 3100, pointerId: 1 });
    fireEvent.pointerUp(handle, { clientX: 3100, pointerId: 1 });

    await waitFor(() => expect(saves).toEqual([{ company: 2000 }]));
  });
});
