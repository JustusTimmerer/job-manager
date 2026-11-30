import type { ApplicationResponse } from '../../applications/types';

export function applicationChoices(
  applications: ApplicationResponse[],
): ApplicationResponse[] {
  return [...applications].sort(
    (first, second) =>
      first.company.localeCompare(second.company) ||
      first.title.localeCompare(second.title),
  );
}
