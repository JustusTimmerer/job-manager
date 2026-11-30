import { describe, expect, it } from 'vitest';

import { addDays, startOfDay } from '../../../shared/logic/dates';
import { anAgendaItem } from '../../activities/testing/builders';
import { groupAgenda, OVERDUE_GROUP } from './agendaGroups';

describe('groupAgenda', () => {
  const now = new Date(2026, 9, 8, 12, 0);
  const at = (days: number) =>
    new Date(addDays(startOfDay(now), days).setHours(10)).toISOString();

  it('groups by day and puts overdue reminders into one group', () => {
    const groups = groupAgenda(
      [
        anAgendaItem({ id: 1, kind: 'reminder', startsAt: at(-3) }),
        anAgendaItem({ id: 2, kind: 'reminder', startsAt: at(-1) }),
        anAgendaItem({ id: 3, startsAt: at(0) }),
        anAgendaItem({ id: 4, startsAt: at(1) }),
      ],
      now,
    );

    expect([...groups.keys()]).toEqual([OVERDUE_GROUP, 'Today', 'Tomorrow']);
    expect(groups.get(OVERDUE_GROUP)?.map((item) => item.id)).toEqual([1, 2]);
  });

  it('leaves out calls after 30 days but keeps open reminders of any date', () => {
    const groups = groupAgenda(
      [
        anAgendaItem({ id: 1, startsAt: at(30) }),
        anAgendaItem({ id: 2, startsAt: at(31) }),
        anAgendaItem({ id: 3, kind: 'reminder', startsAt: at(60) }),
      ],
      now,
    );

    const ids = [...groups.values()].flat().map((item) => item.id);
    expect(ids).toEqual([1, 3]);
  });
});
