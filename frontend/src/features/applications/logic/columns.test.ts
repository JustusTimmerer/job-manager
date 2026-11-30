import { describe, expect, it } from 'vitest';

import { anApplication } from '../testing/builders';
import {
  applyFilters,
  compareValues,
  type Filters,
  matchesFilter,
  nextHeaderSort,
  nextMenuSort,
  sortApplications,
} from './columns';

const ids = (applications: { id: number }[]) =>
  applications.map((application) => application.id);

describe('matchesFilter', () => {
  it('matches a row that has any of the chosen values', () => {
    const application = anApplication({ location: 'Berlin / Hamburg' });

    expect(
      matchesFilter(application, 'location', {
        kind: 'values',
        values: ['Hamburg'],
      }),
    ).toBe(true);
    expect(
      matchesFilter(application, 'location', {
        kind: 'values',
        values: ['Köln'],
      }),
    ).toBe(false);
  });

  it('matches an empty field through the empty value', () => {
    const application = anApplication({ source: null });

    expect(
      matchesFilter(application, 'source', { kind: 'values', values: [''] }),
    ).toBe(true);
  });

  it('includes both ends of a date range', () => {
    const range = {
      kind: 'date',
      from: '2026-10-01',
      to: '2026-10-05',
    } as const;
    const applied = (appliedOn: string) =>
      matchesFilter(anApplication({ appliedOn }), 'appliedOn', range);

    expect(applied('2026-10-01')).toBe(true);
    expect(applied('2026-10-05')).toBe(true);
    expect(applied('2026-09-30')).toBe(false);
    expect(applied('2026-10-06')).toBe(false);
  });

  it('leaves out a row without a date from any date range', () => {
    expect(
      matchesFilter(anApplication({ appliedOn: null }), 'appliedOn', {
        kind: 'date',
        from: '',
        to: '',
      }),
    ).toBe(false);
  });
});

describe('applyFilters', () => {
  const rows = [
    anApplication({ id: 1, status: 'inprogress', company: 'Contoso' }),
    anApplication({ id: 2, status: 'rejected', company: 'Contoso' }),
    anApplication({ id: 3, status: 'inprogress', company: 'Fabrikam' }),
  ];
  const filters: Filters = {
    status: { kind: 'values', values: ['inprogress'] },
    company: { kind: 'values', values: ['Contoso'] },
  };

  it('keeps the rows that pass every filter', () => {
    expect(ids(applyFilters(rows, filters))).toEqual([1]);
  });

  it('leaves out the filter of the excepted column', () => {
    expect(ids(applyFilters(rows, filters, 'status'))).toEqual([1, 2]);
  });
});

describe('sortApplications', () => {
  it('sorts by the newest status change by default', () => {
    const rows = [
      anApplication({ id: 1, statusChangedAt: '2026-10-01T09:00:00Z' }),
      anApplication({ id: 2, statusChangedAt: '2026-10-03T09:00:00Z' }),
      anApplication({ id: 3, statusChangedAt: '2026-10-02T09:00:00Z' }),
    ];

    expect(ids(sortApplications(rows, null))).toEqual([2, 3, 1]);
  });

  it('puts empty values last in both directions', () => {
    const rows = [
      anApplication({ id: 1, source: null }),
      anApplication({ id: 2, source: 'StepStone' }),
      anApplication({ id: 3, source: 'LinkedIn' }),
    ];

    expect(
      ids(sortApplications(rows, { key: 'source', direction: 'asc' })),
    ).toEqual([3, 2, 1]);
    expect(
      ids(sortApplications(rows, { key: 'source', direction: 'desc' })),
    ).toEqual([2, 3, 1]);
  });

  it('orders statuses by their place in the process, not by name', () => {
    const rows = [
      anApplication({ id: 1, status: 'rejected' }),
      anApplication({ id: 2, status: 'bookmarked' }),
      anApplication({ id: 3, status: 'accepted' }),
    ];

    expect(
      ids(sortApplications(rows, { key: 'status', direction: 'asc' })),
    ).toEqual([2, 3, 1]);
  });

  it('puts the newest created first among equal values', () => {
    const rows = [
      anApplication({ id: 1, createdAt: '2026-10-03T09:00:00Z' }),
      anApplication({ id: 2, createdAt: '2026-10-01T09:00:00Z' }),
      anApplication({ id: 3, createdAt: '2026-10-02T09:00:00Z' }),
    ];

    expect(
      ids(sortApplications(rows, { key: 'company', direction: 'asc' })),
    ).toEqual([1, 3, 2]);
  });

  it('sorts by a replacement value where the table shows one', () => {
    const rows = [
      anApplication({ id: 1, location: 'Berlin / Hamburg' }),
      anApplication({ id: 2, location: 'Dresden' }),
    ];
    const shown = (application: { id: number }) =>
      application.id === 1 ? 'Hamburg' : 'Dresden';

    expect(
      ids(
        sortApplications(
          rows,
          { key: 'location', direction: 'asc' },
          { location: shown },
        ),
      ),
    ).toEqual([2, 1]);
  });

  it('does not change the list it receives', () => {
    const rows = [
      anApplication({ id: 1, company: 'B' }),
      anApplication({ id: 2, company: 'A' }),
    ];

    sortApplications(rows, { key: 'company', direction: 'asc' });

    expect(ids(rows)).toEqual([1, 2]);
  });
});

describe('compareValues', () => {
  it('compares numbers in text by their value', () => {
    expect(compareValues('title', 'Level 10', 'Level 9')).toBeGreaterThan(0);
  });
});

describe('the sort of a header click', () => {
  it('sorts another column ascending', () => {
    expect(
      nextHeaderSort({ key: 'company', direction: 'desc' }, 'title'),
    ).toEqual({ key: 'title', direction: 'asc' });
  });

  it('turns ascending into descending, and descending into no sort', () => {
    expect(nextHeaderSort({ key: 'title', direction: 'asc' }, 'title')).toEqual(
      { key: 'title', direction: 'desc' },
    );
    expect(
      nextHeaderSort({ key: 'title', direction: 'desc' }, 'title'),
    ).toBeNull();
  });
});

describe('the sort of the filter menu', () => {
  it('clears the sort that is already active', () => {
    expect(
      nextMenuSort({ key: 'title', direction: 'desc' }, 'title', 'desc'),
    ).toBeNull();
  });

  it('sets the other direction of the same column', () => {
    expect(
      nextMenuSort({ key: 'title', direction: 'desc' }, 'title', 'asc'),
    ).toEqual({ key: 'title', direction: 'asc' });
  });
});
