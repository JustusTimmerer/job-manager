import { describe, expect, it } from 'vitest';

import {
  firstOfMonth,
  GRID_DAYS,
  gridDays,
  gridStart,
  newEntryStart,
} from './monthGrid';

describe('monthGrid', () => {
  it('starts the grid on the Monday before the first of the month', () => {
    const october = firstOfMonth(new Date(2026, 9, 17));

    expect(october).toEqual(new Date(2026, 9, 1));
    expect(gridStart(october)).toEqual(new Date(2026, 8, 28));
  });

  it('starts on the first itself when the first is a Monday', () => {
    expect(gridStart(new Date(2026, 5, 1))).toEqual(new Date(2026, 5, 1));
  });

  it('shows six full weeks', () => {
    const days = gridDays(new Date(2026, 9, 1));

    expect(days).toHaveLength(GRID_DAYS);
    expect(days.at(-1)).toEqual(new Date(2026, 10, 8));
  });
});

describe('newEntryStart', () => {
  it('starts a new entry of a day at 09:00 on that day', () => {
    const day = new Date(2026, 9, 17, 23, 30, 15);

    expect(newEntryStart(day)).toEqual(new Date(2026, 9, 17, 9, 0, 0, 0));
    expect(day).toEqual(new Date(2026, 9, 17, 23, 30, 15));
  });
});
