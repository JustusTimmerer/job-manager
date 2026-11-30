import type { ApplicationResponse } from '../types';
import { type Column, compareValues, filterValues } from './columns';

export interface FilterOption {
  value: string;
  count: number;
  label: string;
}

// The empty value sorts last.
export function filterOptions(
  column: Column,
  rows: ApplicationResponse[],
  selected: string[] | undefined,
): FilterOption[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    for (const value of new Set(filterValues(column, row)))
      counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  // A selected value that no row has any more stays listed, so it can be
  // cleared.
  for (const value of selected ?? [])
    if (!counts.has(value)) counts.set(value, 0);
  return [...counts.entries()]
    .map(([value, count]) => ({
      value,
      count,
      label: column.optionLabel(value),
    }))
    .sort((first, second) =>
      !first.value || !second.value
        ? first.value
          ? -1
          : 1
        : compareValues(column.key, first.value, second.value),
    );
}
