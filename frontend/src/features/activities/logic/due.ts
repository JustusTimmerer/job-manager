import { addDays, startOfDay } from '../../../shared/logic/dates';
import type { AgendaItemResponse } from '../types';

export type DueLevel = 'overdue' | 'today' | 'soon';

export interface DueEntry {
  item: AgendaItemResponse;
  level: DueLevel;
}

export interface DueInfo {
  level: DueLevel;
  entries: [DueEntry, ...DueEntry[]];
}

export const SOON_DAYS = 7;

const LEVEL_RANK: Record<DueLevel, number> = { overdue: 0, today: 1, soon: 2 };

export function dueLevel(item: AgendaItemResponse, now: Date): DueLevel | null {
  const start = new Date(item.startsAt);
  const tomorrow = addDays(startOfDay(now), 1);
  const horizon = addDays(startOfDay(now), SOON_DAYS + 1);
  if (item.kind === 'reminder') {
    if (item.done) return null;
    if (start <= now) return 'overdue';
  } else if (start < startOfDay(now)) {
    return null;
  }
  if (start < tomorrow) return 'today';
  if (start < horizon) return 'soon';
  return null;
}

// The entries of each application come most urgent first.
export function dueByApplication(
  agenda: AgendaItemResponse[],
  now = new Date(),
): Map<number, DueInfo> {
  const result = new Map<number, DueInfo>();
  for (const item of agenda) {
    const level = dueLevel(item, now);
    if (!level) continue;
    const entry = { item, level };
    const info = result.get(item.applicationId);
    if (!info) {
      result.set(item.applicationId, { level, entries: [entry] });
      continue;
    }
    info.entries.push(entry);
    if (LEVEL_RANK[level] < LEVEL_RANK[info.level]) info.level = level;
  }
  for (const info of result.values()) {
    info.entries.sort(
      (first, second) =>
        LEVEL_RANK[first.level] - LEVEL_RANK[second.level] ||
        Date.parse(first.item.startsAt) - Date.parse(second.item.startsAt),
    );
  }
  return result;
}
