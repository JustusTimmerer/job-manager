import type { ApplicationResponse } from '../types';

export function matchesSearch(
  application: ApplicationResponse,
  search: string,
): boolean {
  if (!search) return true;
  const needle = search.toLowerCase();
  return [
    application.company,
    application.title,
    application.location,
    application.source,
    application.notes,
  ].some((value) => value?.toLowerCase().includes(needle));
}
