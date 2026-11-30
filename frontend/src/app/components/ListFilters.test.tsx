import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { applicationKeys } from '../../features/applications/hooks/applicationKeys';
import { anApplication } from '../../features/applications/testing/builders';
import type { ApplicationResponse } from '../../features/applications/types';
import { renderWithProviders } from '../../shared/testing/render';
import { server } from '../../shared/testing/server';
import { App } from './App';

const contoso = anApplication();
const fabrikam = anApplication({
  id: 2,
  company: 'Fabrikam AG',
  title: 'Backend Engineer',
  status: 'bookmarked',
  stage: null,
  appliedOn: null,
});
const woodgrove = anApplication({
  id: 3,
  company: 'Woodgrove Bank',
  title: 'Software Architect',
  status: 'rejected',
  appliedOn: '2026-09-01',
});

function serve(applications: ApplicationResponse[]) {
  server.use(
    http.get('/api/applications', () => HttpResponse.json(applications)),
    http.get('/api/settings', () => HttpResponse.json({})),
    http.get('/api/agenda', () => HttpResponse.json([])),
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

async function shownCompanies() {
  const table = await screen.findByRole('table', { name: 'Applications' });
  const rows = within(table).getAllByRole('row').slice(1);
  return rows
    .filter((row) =>
      within(row).queryByRole('combobox', { name: /^Status of / }),
    )
    .map((row) => within(row).getAllByRole('cell')[0]?.textContent)
    .sort();
}

async function openFilter(column: string) {
  const table = await screen.findByRole('table', { name: 'Applications' });
  const header = within(table).getByRole('columnheader', {
    name: new RegExp(`^${column}`),
  });
  await userEvent.click(
    within(header).getByRole('button', { name: `Filter ${column}` }),
  );
  return screen.getByRole('dialog', { name: `Sort and filter ${column}` });
}

const valueBox = (menu: HTMLElement, value: string) =>
  within(menu).getByRole('checkbox', { name: new RegExp(value) });

describe('the filters of the list', () => {
  it('hides an unticked value and shows it again with Select all', async () => {
    serve([contoso, fabrikam, woodgrove]);
    renderWithProviders(<App />);
    const menu = await openFilter('Company');

    await userEvent.click(valueBox(menu, 'Fabrikam AG'));

    expect(await shownCompanies()).toEqual(['Contoso GmbH', 'Woodgrove Bank']);
    await userEvent.click(
      within(menu).getByRole('checkbox', { name: 'Select all' }),
    );
    expect(await shownCompanies()).toHaveLength(3);
  });

  it('stores no filter once every value is ticked again, so new values show', async () => {
    serve([contoso, fabrikam]);
    const { queryClient } = renderWithProviders(<App />);
    const menu = await openFilter('Company');
    await userEvent.click(valueBox(menu, 'Fabrikam AG'));
    await userEvent.click(valueBox(menu, 'Fabrikam AG'));

    queryClient.setQueryData(applicationKeys.list(), [
      contoso,
      fabrikam,
      woodgrove,
    ]);

    await waitFor(async () =>
      expect(await shownCompanies()).toContain('Woodgrove Bank'),
    );
  });

  it('keeps one value with only, and clears the filter of the column', async () => {
    serve([contoso, fabrikam, woodgrove]);
    renderWithProviders(<App />);
    const menu = await openFilter('Company');

    await userEvent.click(
      within(menu).getByRole('button', { name: 'Only Contoso GmbH' }),
    );

    expect(await shownCompanies()).toEqual(['Contoso GmbH']);
    await userEvent.click(
      within(menu).getByRole('button', { name: 'Clear filter' }),
    );
    expect(await shownCompanies()).toHaveLength(3);
    expect(
      within(menu).getByRole('button', { name: 'Clear filter' }),
    ).toBeDisabled();
  });

  it('ticks only the values that match the search with Select all results', async () => {
    const many = [
      'Adatum',
      'Contoso',
      'Fabrikam',
      'Litware',
      'Northwind',
      'Tailspin',
      'Woodgrove',
    ].map((company, index) =>
      anApplication({ id: index + 1, company, title: `Job ${index}` }),
    );
    serve(many);
    renderWithProviders(<App />);
    const menu = await openFilter('Company');
    await userEvent.click(
      within(menu).getByRole('checkbox', { name: 'Select all' }),
    );
    expect(await shownCompanies()).toEqual([]);

    await userEvent.type(
      within(menu).getByRole('searchbox', { name: 'Search values' }),
      'o',
    );
    await userEvent.click(
      within(menu).getByRole('checkbox', { name: 'Select all results' }),
    );

    expect(await shownCompanies()).toEqual([
      'Contoso',
      'Northwind',
      'Woodgrove',
    ]);
  });

  it('keeps the dates of a range and hides entries without a date', async () => {
    serve([contoso, fabrikam, woodgrove]);
    renderWithProviders(<App />);
    const menu = await openFilter('Applied');

    fireEvent.change(within(menu).getByLabelText('From'), {
      target: { value: '2026-09-15' },
    });

    expect(await shownCompanies()).toEqual(['Contoso GmbH']);
    fireEvent.change(within(menu).getByLabelText('From'), {
      target: { value: '' },
    });
    fireEvent.change(within(menu).getByLabelText('To'), {
      target: { value: '2026-09-15' },
    });
    expect(await shownCompanies()).toEqual(['Woodgrove Bank']);
  });

  it('closes the menu on a click outside, a scroll and a resize', async () => {
    serve([contoso, fabrikam]);
    renderWithProviders(<App />);
    const name = { name: 'Sort and filter Company' };

    await openFilter('Company');
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('dialog', name)).toBeNull();

    await openFilter('Company');
    fireEvent.scroll(window);
    expect(screen.queryByRole('dialog', name)).toBeNull();

    await openFilter('Company');
    fireEvent(window, new Event('resize'));
    expect(screen.queryByRole('dialog', name)).toBeNull();
  });

  it('searches company, title and notes from the top bar', async () => {
    serve([
      contoso,
      fabrikam,
      anApplication({ ...woodgrove, notes: 'Compare with the Fabrikam offer' }),
    ]);
    renderWithProviders(<App />);
    await shownCompanies();

    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Search applications' }),
      'fab',
    );

    expect(await shownCompanies()).toEqual(['Fabrikam AG', 'Woodgrove Bank']);
  });

  it('announces the count of shown applications in a region that was already there', async () => {
    serve([contoso, fabrikam, woodgrove]);
    renderWithProviders(<App />);
    await shownCompanies();
    const regionsBefore = screen.getAllByRole('status');

    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Search applications' }),
      'fab',
    );

    const region = screen
      .getAllByRole('status')
      .find((candidate) => candidate.textContent.includes('Showing 1 of 3'));
    expect(region).toBeDefined();
    expect(regionsBefore).toContain(region);
  });

  it('filters by a status tab and clears every filter again', async () => {
    serve([contoso, fabrikam, woodgrove]);
    renderWithProviders(<App />);
    const tabs = await screen.findByRole('group', { name: 'Filter by status' });

    await userEvent.click(
      within(tabs).getByRole('button', { name: /Rejected/ }),
    );

    expect(await shownCompanies()).toEqual(['Woodgrove Bank']);
    expect(screen.getByText('Showing 1 of 3')).toBeVisible();
    await userEvent.click(
      screen.getByRole('button', { name: 'Clear filters' }),
    );
    expect(await shownCompanies()).toHaveLength(3);
  });

  it('offers to clear the filters when nothing matches', async () => {
    serve([contoso, fabrikam]);
    renderWithProviders(<App />);
    await shownCompanies();
    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Search applications' }),
      'nothing like this',
    );

    await userEvent.click(
      await screen.findByRole('button', { name: 'Clear all filters' }),
    );

    expect(await shownCompanies()).toHaveLength(2);
  });
});
