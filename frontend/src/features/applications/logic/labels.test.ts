import { describe, expect, it } from 'vitest';

import { historyLabel } from './labels';

const changedAt = '2026-10-01T09:00:00+00:00';

describe('historyLabel', () => {
  it.each([
    [{ field: 'status', value: 'notapplied' }, 'Not applied'],
    [{ field: 'stage', value: 'onsite' }, 'Stage: On-site interview'],
    [{ field: 'stage', value: '' }, 'Stage cleared'],
    [{ field: 'status', value: 'interview2' }, '2nd Interview'],
    [{ field: 'status', value: 'unknown' }, 'unknown'],
  ] as const)('labels %j as %s', (entry, label) => {
    expect(historyLabel({ ...entry, id: 1, changedAt })).toBe(label);
  });
});
