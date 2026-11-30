import {
  type ColumnWidths,
  isColumnKey,
  MAX_COLUMN_WIDTH,
  MIN_COLUMN_WIDTH,
  type SortState,
} from './columns';

// Settings come from the database. Anything unexpected falls back to the
// default.
export function parseSort(value: unknown): SortState | null {
  const sort = value as Partial<SortState> | null;
  return sort &&
    isColumnKey(sort.key) &&
    (sort.direction === 'asc' || sort.direction === 'desc')
    ? { key: sort.key, direction: sort.direction }
    : null;
}

export function parseColumnWidths(value: unknown): ColumnWidths {
  if (!value || typeof value !== 'object') return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      ([key, width]) =>
        isColumnKey(key) &&
        typeof width === 'number' &&
        width >= MIN_COLUMN_WIDTH &&
        width <= MAX_COLUMN_WIDTH,
    ),
  );
}
