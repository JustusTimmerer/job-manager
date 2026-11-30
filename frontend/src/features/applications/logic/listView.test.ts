import { describe, expect, it } from 'vitest';

import { anApplication } from '../testing/builders';
import { listView } from './listView';

const ids = (applications: { id: number }[]) =>
  applications.map((application) => application.id);

describe('listView', () => {
  const rows = [
    anApplication({ id: 1, company: 'Contoso', status: 'inprogress' }),
    anApplication({ id: 2, company: 'Contoso', status: 'rejected' }),
    anApplication({ id: 3, company: 'Fabrikam', status: 'inprogress' }),
  ];

  it('counts each tab as if its status were chosen', () => {
    const view = listView(
      rows,
      'contoso',
      { status: { kind: 'values', values: ['rejected'] } },
      null,
      [],
    );

    expect(ids(view.visible)).toEqual([2]);
    expect(view.tabCounts.inprogress).toBe(1);
    expect(view.tabCounts.rejected).toBe(1);
    expect(view.tabCounts.all).toBe(2);
    expect(ids(view.searched)).toEqual([1, 2]);
  });

  it('summarises the list only when a search or a filter narrows it', () => {
    expect(listView(rows, '  ', {}, null, []).summary).toBeNull();
    expect(listView(rows, 'contoso', {}, null, []).summary).toEqual({
      shown: 2,
      total: 3,
      clearLabel: 'Clear search',
    });
    const filtered = listView(
      rows,
      'contoso',
      { status: { kind: 'values', values: ['rejected'] } },
      null,
      [],
    );
    expect(filtered.summary).toEqual({
      shown: 1,
      total: 3,
      clearLabel: 'Clear filters',
    });
  });
});
