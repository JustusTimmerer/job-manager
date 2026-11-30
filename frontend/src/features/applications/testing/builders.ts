import type { ApplicationDetailsResponse, ApplicationResponse } from '../types';

export function anApplication(
  overrides: Partial<ApplicationResponse> = {},
): ApplicationResponse {
  return {
    id: 1,
    company: 'Contoso GmbH',
    title: 'Senior .NET Developer',
    location: 'Hamburg',
    url: null,
    source: null,
    employmentType: null,
    salary: null,
    description: null,
    notes: null,
    status: 'inprogress',
    stage: 'applied',
    appliedOn: '2026-10-01',
    statusChangedAt: '2026-10-01T09:00:00+00:00',
    createdAt: '2026-09-30T09:00:00+00:00',
    updatedAt: '2026-10-01T09:00:00+00:00',
    ...overrides,
  };
}

export function detailsOf(
  application: ApplicationResponse,
  history: ApplicationDetailsResponse['history'] = [],
): ApplicationDetailsResponse {
  return { application, history };
}
