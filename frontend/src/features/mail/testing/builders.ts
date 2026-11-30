import type { PendingMailResponse } from '../types';

export function aPendingMail(
  overrides: Partial<PendingMailResponse> = {},
): PendingMailResponse {
  return {
    id: 'mail-1',
    subject: 'Termin bestätigt',
    from: 'anna.schmidt@contoso-gmbh.example',
    fromName: 'Anna Schmidt',
    to: 'alex@example.com',
    cc: null,
    date: '2026-10-07T08:15:00+00:00',
    direction: 'incoming',
    bodyText: 'Wir freuen uns auf das Gespräch am Montag.',
    attachmentNames: [],
    fileName: 'Termin.eml',
    size: 420,
    suggestions: [],
    attachedTo: [],
    ...overrides,
  };
}
