import { addDays } from '../../../shared/logic/dates';

export const GRID_DAYS = 42;

export function firstOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

// Weeks start on Monday.
export function gridStart(month: Date) {
  const offset = (month.getDay() + 6) % 7;
  return addDays(month, -offset);
}

export function gridDays(month: Date): Date[] {
  const start = gridStart(month);
  return Array.from({ length: GRID_DAYS }, (_, index) => addDays(start, index));
}

export function newEntryStart(day: Date) {
  const start = new Date(day);
  start.setHours(9, 0, 0, 0);
  return start;
}

export function weekdayLabels(): string[] {
  return Array.from({ length: 7 }, (_, index) =>
    addDays(new Date(2024, 0, 1), index).toLocaleDateString(undefined, {
      weekday: 'short',
    }),
  );
}

export function formatLongDate(day: Date) {
  return day.toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}
