import { describe, expect, it } from 'vitest';

import {
  daysSince,
  formatDay,
  fromLocalInput,
  nextQuarterHour,
  toLocalInput,
} from './dates';

describe('dates', () => {
  it('counts calendar days, not periods of 24 hours', () => {
    const now = new Date(2026, 9, 8, 0, 30);

    expect(daysSince(new Date(2026, 9, 7, 23, 30).toISOString(), now)).toBe(1);
    expect(daysSince(new Date(2026, 9, 8, 0, 10).toISOString(), now)).toBe(0);
  });

  it('rounds up to the next quarter hour, also on the quarter itself', () => {
    expect(nextQuarterHour(new Date(2026, 9, 8, 9, 1))).toEqual(
      new Date(2026, 9, 8, 9, 15),
    );
    expect(nextQuarterHour(new Date(2026, 9, 8, 9, 15))).toEqual(
      new Date(2026, 9, 8, 9, 30),
    );
    expect(nextQuarterHour(new Date(2026, 9, 8, 9, 50))).toEqual(
      new Date(2026, 9, 8, 10, 0),
    );
  });

  it('names the days next to today', () => {
    const now = new Date(2026, 9, 8, 12);

    expect(formatDay(new Date(2026, 9, 8, 23).toISOString(), now)).toBe(
      'Today',
    );
    expect(formatDay(new Date(2026, 9, 9, 1).toISOString(), now)).toBe(
      'Tomorrow',
    );
    expect(formatDay(new Date(2026, 9, 7, 1).toISOString(), now)).toBe(
      'Yesterday',
    );
  });

  it('reads an input value as local time and gives it in UTC', () => {
    const sent = fromLocalInput('2026-10-08T14:45');

    expect(sent).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:00\.000Z$/);
    expect(new Date(sent)).toEqual(new Date(2026, 9, 8, 14, 45));
    expect(toLocalInput(sent)).toBe('2026-10-08T14:45');
  });
});
