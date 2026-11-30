import { type ApplicationResponse, type Status } from '../types';
import type { ColumnFilter, Filters } from './columns';
import { isStatus } from './guards';

export type StatusTab = Status | 'all';

export function countByStatus(
  applications: ApplicationResponse[],
): Record<StatusTab, number> {
  const counts: Record<StatusTab, number> = {
    all: 0,
    bookmarked: 0,
    inprogress: 0,
    accepted: 0,
    notapplied: 0,
    rejected: 0,
  };
  for (const application of applications) {
    counts.all++;
    counts[application.status]++;
  }
  return counts;
}

// A status filter with several values matches no single tab.
export function activeStatusTab(filters: Filters): StatusTab | null {
  const statusFilter =
    filters.status?.kind === 'values' ? filters.status.values : null;
  if (!statusFilter) return 'all';
  const [value] = statusFilter;
  return statusFilter.length === 1 && value !== undefined && isStatus(value)
    ? value
    : null;
}

export function statusTabFilter(tab: StatusTab): ColumnFilter | undefined {
  return tab === 'all' ? undefined : { kind: 'values', values: [tab] };
}
