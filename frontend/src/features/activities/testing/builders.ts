import type { ActivityResponse, AgendaItemResponse } from '../types';

export function anActivity(
  overrides: Partial<ActivityResponse> = {},
): ActivityResponse {
  return {
    id: 1,
    applicationId: 1,
    kind: 'note',
    direction: null,
    startsAt: '2026-10-01T09:00:00+00:00',
    endsAt: null,
    title: 'First note',
    participants: null,
    location: null,
    notes: null,
    body: null,
    done: false,
    emailFrom: null,
    emailTo: null,
    emailCc: null,
    emailAttachments: null,
    hasHtml: false,
    createdAt: '2026-10-01T09:00:00+00:00',
    updatedAt: '2026-10-01T09:00:00+00:00',
    files: [],
    ...overrides,
  };
}

export function anAgendaItem(
  overrides: Partial<AgendaItemResponse> = {},
): AgendaItemResponse {
  return {
    id: 1,
    applicationId: 1,
    company: 'Contoso GmbH',
    applicationTitle: 'Senior .NET Developer',
    applicationStatus: 'inprogress',
    kind: 'phone',
    title: 'First call',
    startsAt: '2026-10-01T09:00:00+00:00',
    endsAt: null,
    location: null,
    done: false,
    ...overrides,
  };
}
