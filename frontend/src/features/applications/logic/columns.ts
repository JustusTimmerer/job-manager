import { localDateKey } from '../../../shared/logic/dates';
import { type ApplicationResponse, STAGES, STATUSES } from '../types';
import { isStage, isStatus } from './guards';
import { STAGE_LABELS, STATUS_LABELS } from './labels';
import { splitLocations } from './locations';

export type ColumnKey =
  | 'company'
  | 'title'
  | 'location'
  | 'stage'
  | 'status'
  | 'appliedOn'
  | 'statusChangedAt'
  | 'source';
export type SortDirection = 'asc' | 'desc';

export interface SortState {
  key: ColumnKey;
  direction: SortDirection;
}

export interface ValuesFilter {
  kind: 'values';
  values: string[];
}

// Dates are yyyy-MM-dd. An empty string means no limit on that side.
export interface DateFilter {
  kind: 'date';
  from: string;
  to: string;
}

export type ColumnFilter = ValuesFilter | DateFilter;
export type Filters = Partial<Record<ColumnKey, ColumnFilter>>;

export interface Column {
  key: ColumnKey;
  label: string;
  defaultWidth: number;
  filter: 'values' | 'date';
  // An empty string means that the field is empty.
  value: (application: ApplicationResponse) => string;
  // Set for columns with several values per row, such as locations.
  values?: (application: ApplicationResponse) => string[];
  optionLabel: (value: string) => string;
}

const plain = (value: string) => value || '(Empty)';

export const COLUMNS: Column[] = [
  {
    key: 'company',
    label: 'Company',
    defaultWidth: 180,
    filter: 'values',
    value: (a) => a.company,
    optionLabel: plain,
  },
  {
    key: 'title',
    label: 'Position',
    defaultWidth: 260,
    filter: 'values',
    value: (a) => a.title,
    optionLabel: plain,
  },
  {
    key: 'location',
    label: 'Location',
    defaultWidth: 170,
    filter: 'values',
    value: (a) => a.location ?? '',
    values: (a) => {
      const locations = splitLocations(a.location);
      return locations.length > 0 ? locations : [''];
    },
    optionLabel: plain,
  },
  {
    key: 'stage',
    label: 'Stage',
    defaultWidth: 150,
    filter: 'values',
    value: (a) => a.stage ?? '',
    optionLabel: (v) => (v ? (isStage(v) ? STAGE_LABELS[v] : v) : '(No stage)'),
  },
  {
    key: 'status',
    label: 'Status',
    defaultWidth: 160,
    filter: 'values',
    value: (a) => a.status,
    optionLabel: (v) => (isStatus(v) ? STATUS_LABELS[v] : v),
  },
  {
    key: 'appliedOn',
    label: 'Applied',
    defaultWidth: 120,
    filter: 'date',
    value: (a) => a.appliedOn ?? '',
    optionLabel: plain,
  },
  {
    key: 'statusChangedAt',
    label: 'Last change',
    defaultWidth: 160,
    filter: 'date',
    value: (a) => localDateKey(a.statusChangedAt),
    optionLabel: plain,
  },
  {
    key: 'source',
    label: 'Source',
    defaultWidth: 140,
    filter: 'values',
    value: (a) => a.source ?? '',
    optionLabel: plain,
  },
];

export type ColumnWidths = Partial<Record<ColumnKey, number>>;

export const MIN_COLUMN_WIDTH = 70;
export const MAX_COLUMN_WIDTH = 2000;

export const isColumnKey = (value: unknown): value is ColumnKey =>
  COLUMNS.some((c) => c.key === value);

// A header click sorts ascending, then descending, then not at all.
export function nextHeaderSort(
  sort: SortState | null,
  key: ColumnKey,
): SortState | null {
  if (sort?.key !== key) return { key, direction: 'asc' };
  return sort.direction === 'asc' ? { key, direction: 'desc' } : null;
}

// A second click on the active sort of the filter menu clears it.
export function nextMenuSort(
  sort: SortState | null,
  key: ColumnKey,
  direction: SortDirection,
): SortState | null {
  return sort?.key === key && sort.direction === direction
    ? null
    : { key, direction };
}

export function columnByKey(key: ColumnKey): Column {
  const column = COLUMNS.find((c) => c.key === key);
  if (!column) throw new Error(`No column has the key ${key}.`);
  return column;
}

export const DEFAULT_SORT: SortState = {
  key: 'statusChangedAt',
  direction: 'desc',
};

const collator = new Intl.Collator(undefined, {
  sensitivity: 'base',
  numeric: true,
});

export function compareValues(
  key: ColumnKey,
  first: string,
  second: string,
): number {
  if (key === 'status')
    return (
      STATUSES.findIndex((status) => status === first) -
      STATUSES.findIndex((status) => status === second)
    );
  if (key === 'stage')
    return (
      STAGES.findIndex((stage) => stage === first) -
      STAGES.findIndex((stage) => stage === second)
    );
  return collator.compare(first, second);
}

export const filterValues = (
  column: Column,
  application: ApplicationResponse,
): string[] => column.values?.(application) ?? [column.value(application)];

// Sorts a column by what the table shows instead of the stored value.
export type SortOverrides = Partial<
  Record<ColumnKey, (application: ApplicationResponse) => string>
>;

function sortValue(
  application: ApplicationResponse,
  key: ColumnKey,
  overrides: SortOverrides,
): string {
  if (key === 'statusChangedAt') return application.statusChangedAt;
  return overrides[key]?.(application) ?? columnByKey(key).value(application);
}

function compareTimestamps(
  first: ApplicationResponse,
  second: ApplicationResponse,
): number {
  return (
    Date.parse(first.statusChangedAt) - Date.parse(second.statusChangedAt) ||
    first.id - second.id
  );
}

// Equal values keep their order across edits: the creation time never changes.
function compareCreated(
  first: ApplicationResponse,
  second: ApplicationResponse,
): number {
  return (
    Date.parse(first.createdAt) - Date.parse(second.createdAt) ||
    first.id - second.id
  );
}

// Empty values always go last, in both directions.
export function sortApplications(
  applications: ApplicationResponse[],
  sort: SortState | null,
  overrides: SortOverrides = {},
): ApplicationResponse[] {
  const { key, direction } = sort ?? DEFAULT_SORT;
  const factor = direction === 'asc' ? 1 : -1;
  return [...applications].sort((first, second) => {
    if (key === 'statusChangedAt')
      return factor * compareTimestamps(first, second);
    const firstValue = sortValue(first, key, overrides);
    const secondValue = sortValue(second, key, overrides);
    if (!firstValue || !secondValue)
      return firstValue === secondValue
        ? -compareCreated(first, second)
        : firstValue
          ? -1
          : 1;
    return (
      factor * compareValues(key, firstValue, secondValue) ||
      -compareCreated(first, second)
    );
  });
}

export function matchesFilter(
  application: ApplicationResponse,
  key: ColumnKey,
  filter: ColumnFilter,
): boolean {
  const column = columnByKey(key);
  if (filter.kind === 'values')
    return filterValues(column, application).some((value) =>
      filter.values.includes(value),
    );
  const value = column.value(application);
  if (!value) return false;
  return (
    (!filter.from || value >= filter.from) && (!filter.to || value <= filter.to)
  );
}

// `except` leaves one column's filter out, as Excel does for its filter lists.
export function applyFilters(
  applications: ApplicationResponse[],
  filters: Filters,
  except?: ColumnKey,
): ApplicationResponse[] {
  const active = COLUMNS.flatMap(({ key }) => {
    const filter = filters[key];
    return filter && key !== except ? [{ key, filter }] : [];
  });
  return applications.filter((application) =>
    active.every(({ key, filter }) => matchesFilter(application, key, filter)),
  );
}
