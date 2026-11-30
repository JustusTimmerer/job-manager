import { sameJobUrl } from '../../../shared/logic/urls';
import type { ApplicationResponse } from '../types';

// The saved application with the same job ad, if any.
export function findDuplicate(
  applications: ApplicationResponse[],
  url: string,
): ApplicationResponse | undefined {
  return applications.find((application) => sameJobUrl(application.url, url));
}
