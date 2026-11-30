import { addDays, formatDay, startOfDay } from '../../../shared/logic/dates';
import { dueLevel } from '../../activities/logic/due';
import { KIND_LABELS } from '../../activities/logic/labels';
import { type AgendaItemResponse } from '../../activities/types';

export const UPCOMING_DAYS = 30;

export const OVERDUE_GROUP = 'Overdue';

// Open reminders of any date, and everything in the next UPCOMING_DAYS days,
// grouped by day. Overdue entries share one group.
export function groupAgenda(
  agenda: AgendaItemResponse[],
  now: Date,
): Map<string, AgendaItemResponse[]> {
  const upcomingEnd = addDays(startOfDay(now), UPCOMING_DAYS + 1);
  const groups = new Map<string, AgendaItemResponse[]>();
  for (const item of agenda) {
    if (
      !(item.kind === 'reminder' && !item.done) &&
      new Date(item.startsAt) >= upcomingEnd
    )
      continue;
    const key =
      dueLevel(item, now) === 'overdue'
        ? OVERDUE_GROUP
        : formatDay(item.startsAt, now);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return groups;
}

export function agendaItemLabel(item: AgendaItemResponse) {
  return `${KIND_LABELS[item.kind]}: ${item.title} – ${item.company} (${item.applicationTitle})`;
}
