import { describe, expect, it } from 'vitest';

import { addDays, startOfDay } from '../../../shared/logic/dates';
import { anAgendaItem } from '../testing/builders';
import { dueByApplication, dueLevel } from './due';

describe('due', () => {
  const now = new Date(2026, 9, 8, 12, 0);
  const at = (days: number, hour: number) =>
    new Date(addDays(startOfDay(now), days).setHours(hour)).toISOString();

  it('rates a reminder by its date and ignores a done one', () => {
    expect(
      dueLevel(anAgendaItem({ kind: 'reminder', startsAt: at(0, 11) }), now),
    ).toBe('overdue');
    expect(
      dueLevel(anAgendaItem({ kind: 'reminder', startsAt: at(0, 13) }), now),
    ).toBe('today');
    expect(
      dueLevel(
        anAgendaItem({ kind: 'reminder', done: true, startsAt: at(-1, 9) }),
        now,
      ),
    ).toBeNull();
  });

  it('rates calls by day and forgets past days', () => {
    expect(dueLevel(anAgendaItem({ startsAt: at(0, 8) }), now)).toBe('today');
    expect(dueLevel(anAgendaItem({ startsAt: at(7, 9) }), now)).toBe('soon');
    expect(dueLevel(anAgendaItem({ startsAt: at(8, 9) }), now)).toBeNull();
    expect(dueLevel(anAgendaItem({ startsAt: at(-1, 9) }), now)).toBeNull();
  });

  it('groups by application with the most urgent level and entry first', () => {
    const soon = anAgendaItem({ id: 1, startsAt: at(3, 9) });
    const overdue = anAgendaItem({
      id: 2,
      kind: 'reminder',
      startsAt: at(-2, 9),
    });
    const today = anAgendaItem({ id: 3, startsAt: at(0, 15) });
    const other = anAgendaItem({ id: 4, applicationId: 2, startsAt: at(1, 9) });

    const due = dueByApplication([soon, today, overdue, other], now);

    expect(due.get(1)?.level).toBe('overdue');
    expect(due.get(1)?.entries.map((entry) => entry.item.id)).toEqual([
      2, 3, 1,
    ]);
    expect(due.get(2)?.level).toBe('soon');
  });
});
