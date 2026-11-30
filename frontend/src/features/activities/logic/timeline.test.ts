import { describe, expect, it } from 'vitest';

import { anActivity } from '../testing/builders';
import { splitTimeline } from './timeline';

describe('splitTimeline', () => {
  const now = new Date('2026-10-08T12:00:00Z');

  it('puts open reminders and future calls first, soonest first', () => {
    const later = anActivity({
      id: 1,
      kind: 'video',
      startsAt: '2026-10-20T09:00:00Z',
    });
    const sooner = anActivity({
      id: 2,
      kind: 'phone',
      startsAt: '2026-10-10T09:00:00Z',
    });
    const openReminder = anActivity({
      id: 3,
      kind: 'reminder',
      startsAt: '2026-10-01T09:00:00Z',
    });
    const doneReminder = anActivity({
      id: 4,
      kind: 'reminder',
      done: true,
      startsAt: '2026-10-02T09:00:00Z',
    });
    const futureNote = anActivity({
      id: 5,
      kind: 'note',
      startsAt: '2026-10-30T09:00:00Z',
    });
    const pastCall = anActivity({
      id: 6,
      kind: 'phone',
      startsAt: '2026-10-05T09:00:00Z',
    });

    const { upcoming, history } = splitTimeline(
      [later, futureNote, sooner, pastCall, openReminder, doneReminder],
      now,
    );

    expect(upcoming.map((entry) => entry.id)).toEqual([3, 2, 1]);
    expect(history.map((entry) => entry.id)).toEqual([5, 6, 4]);
  });

  it('keeps the kept entry upcoming after its start passed', () => {
    const startedCall = anActivity({
      id: 1,
      kind: 'phone',
      startsAt: '2026-10-08T11:59:00Z',
    });
    const pastCall = anActivity({
      id: 2,
      kind: 'phone',
      startsAt: '2026-10-08T11:58:00Z',
    });

    const { upcoming, history } = splitTimeline([startedCall, pastCall], now, {
      id: 1,
      section: 'upcoming',
    });

    expect(upcoming.map((entry) => entry.id)).toEqual([1]);
    expect(history.map((entry) => entry.id)).toEqual([2]);
  });

  it('keeps the kept entry in the history while it is due', () => {
    const openReminder = anActivity({
      id: 1,
      kind: 'reminder',
      startsAt: '2026-10-01T09:00:00Z',
    });

    const { upcoming, history } = splitTimeline([openReminder], now, {
      id: 1,
      section: 'history',
    });

    expect(upcoming).toEqual([]);
    expect(history.map((entry) => entry.id)).toEqual([1]);
  });
});
