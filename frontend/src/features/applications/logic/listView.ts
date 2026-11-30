import type { ApplicationResponse } from '../types';
import {
  applyFilters,
  type Filters,
  sortApplications,
  type SortState,
} from './columns';
import { primaryLocation } from './locations';
import { matchesSearch } from './search';
import { countByStatus } from './statusTabs';

export function listView(
  applications: ApplicationResponse[],
  search: string,
  filters: Filters,
  sort: SortState | null,
  preferredLocations: string[],
) {
  const trimmed = search.trim();
  const searched = applications.filter((application) =>
    matchesSearch(application, trimmed),
  );
  const filterCount = Object.keys(filters).length;
  const visible = sortApplications(applyFilters(searched, filters), sort, {
    location: (application) =>
      primaryLocation(application.location, preferredLocations),
  });
  return {
    searched,
    // Each tab counts what it would show, so the status filter is left out.
    tabCounts: countByStatus(applyFilters(searched, filters, 'status')),
    visible,
    summary:
      filterCount > 0 || trimmed !== ''
        ? {
            shown: visible.length,
            total: applications.length,
            clearLabel: filterCount > 0 ? 'Clear filters' : 'Clear search',
          }
        : null,
  };
}
