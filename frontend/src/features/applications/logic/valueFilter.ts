import type { ColumnFilter } from './columns';

// With every value selected no filter is stored, so new values stay visible.
function filterOf(
  values: string[],
  selected: Set<string>,
): ColumnFilter | undefined {
  return values.every((value) => selected.has(value))
    ? undefined
    : { kind: 'values', values: [...selected] };
}

export function toggleValue(
  values: string[],
  selected: string[] | undefined,
  value: string,
): ColumnFilter | undefined {
  const next = new Set(selected ?? values);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return filterOf(values, next);
}

// Checks every shown value when one of them is unchecked, else unchecks them.
export function toggleShownValues(
  values: string[],
  selected: string[] | undefined,
  shown: string[],
): ColumnFilter | undefined {
  const next = new Set(selected ?? values);
  const check = shown.some((value) => !next.has(value));
  for (const value of shown) {
    if (check) next.add(value);
    else next.delete(value);
  }
  return filterOf(values, next);
}

export function onlyValue(
  values: string[],
  value: string,
): ColumnFilter | undefined {
  return filterOf(values, new Set([value]));
}
