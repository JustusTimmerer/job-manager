const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

export function daysSince(timestamp: string, now = new Date()): number {
  const then = new Date(timestamp);
  const dayStart = (date: Date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  return Math.round((dayStart(now) - dayStart(then)) / MILLISECONDS_PER_DAY);
}

// yyyy-MM-dd in local time.
export function localDateKey(timestamp: string): string {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function relativeDays(timestamp: string): string {
  const days = daysSince(timestamp);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return `${days} days ago`;
}

export function formatDate(date: string): string {
  return new Date(
    date.length === 10 ? `${date}T00:00:00` : date,
  ).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateTime(timestamp: string): string {
  return new Date(timestamp).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

const pad = (value: number) => String(value).padStart(2, '0');

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date: Date, days: number): Date {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + days,
    date.getHours(),
    date.getMinutes(),
  );
}

export function sameDay(first: Date, second: Date): boolean {
  return (
    first.getFullYear() === second.getFullYear() &&
    first.getMonth() === second.getMonth() &&
    first.getDate() === second.getDate()
  );
}

// Value for <input type="datetime-local">, in local time.
export function toLocalInput(timestamp: string): string {
  return `${localDateKey(timestamp)}T${toLocalTimeInput(timestamp)}`;
}

export function toLocalTimeInput(timestamp: string): string {
  const date = new Date(timestamp);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromLocalInput(value: string): string {
  return new Date(value).toISOString();
}

export function nextQuarterHour(from = new Date()): Date {
  const next = new Date(from);
  next.setSeconds(0, 0);
  next.setMinutes(Math.ceil((next.getMinutes() + 1) / 15) * 15);
  return next;
}

export function formatTime(timestamp: string): string {
  return new Date(timestamp).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

// "Today", "Tomorrow", "Yesterday" or a short date with the weekday.
export function formatDay(timestamp: string, now = new Date()): string {
  const days = Math.round(
    (startOfDay(new Date(timestamp)).getTime() - startOfDay(now).getTime()) /
      MILLISECONDS_PER_DAY,
  );
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  return new Date(timestamp).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: days > 300 || days < -300 ? 'numeric' : undefined,
  });
}

export function formatWhen(startsAt: string, endsAt: string | null): string {
  const end = endsAt ? `–${formatTime(endsAt)}` : '';
  return `${formatDay(startsAt)}, ${formatTime(startsAt)}${end}`;
}
