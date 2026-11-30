import { describe, expect, it } from 'vitest';

import { anApplication } from '../testing/builders';
import { activeStatusTab, countByStatus, statusTabFilter } from './statusTabs';

describe('statusTabs', () => {
  it('counts the applications per status and in total', () => {
    expect(
      countByStatus([
        anApplication({ status: 'rejected' }),
        anApplication({ status: 'rejected' }),
        anApplication({ status: 'bookmarked' }),
      ]),
    ).toEqual({
      all: 3,
      bookmarked: 1,
      inprogress: 0,
      accepted: 0,
      notapplied: 0,
      rejected: 2,
    });
  });

  it('marks the tab of a single chosen status', () => {
    expect(activeStatusTab({})).toBe('all');
    expect(
      activeStatusTab({ status: { kind: 'values', values: ['rejected'] } }),
    ).toBe('rejected');
    expect(
      activeStatusTab({
        status: { kind: 'values', values: ['rejected', 'accepted'] },
      }),
    ).toBeNull();
  });
});

describe('statusTabFilter', () => {
  it('filters by the status of a tab, and not at all for All', () => {
    expect(statusTabFilter('rejected')).toEqual({
      kind: 'values',
      values: ['rejected'],
    });
    expect(statusTabFilter('all')).toBeUndefined();
    expect(activeStatusTab({ status: statusTabFilter('accepted') })).toBe(
      'accepted',
    );
  });
});
