import {
  matchesPreferred,
  splitLocations,
} from '../../applications/logic/locations';
import type { ApplicationResponse } from '../../applications/types';

const sameEntry = (first: string, second: string) =>
  first.toLowerCase() === second.toLowerCase();

// Commas separate the entries. An entry already in the list, in any case, is
// left out.
export function addLocationEntries(
  locations: string[],
  draft: string,
): string[] {
  const entries = draft
    .split(',')
    .map((entry) => entry.trim())
    .filter(
      (entry) =>
        entry && !locations.some((location) => sameEntry(location, entry)),
    );
  return entries.length > 0 ? [...locations, ...entries] : locations;
}

// The first spelling of an entry wins.
export function uniqueLocations(entries: string[]): string[] {
  return entries.filter(
    (entry, index) =>
      entries.findIndex((other) => sameEntry(other, entry)) === index,
  );
}

export const sameLocations = (first: string[], second: string[]) =>
  first.length === second.length &&
  first.every((location, index) => location === second[index]);

export function countWithPreferredLocation(
  applications: ApplicationResponse[],
  preferred: string[],
): number {
  return applications.filter((application) =>
    splitLocations(application.location).some((location) =>
      matchesPreferred(location, preferred),
    ),
  ).length;
}

export function parsePreferredLocations(value: unknown): string[] {
  return Array.isArray(value)
    ? value
        .filter((v): v is string => typeof v === 'string' && v.trim() !== '')
        .map((v) => v.trim())
    : [];
}
