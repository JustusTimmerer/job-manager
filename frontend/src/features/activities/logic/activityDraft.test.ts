import { describe, expect, it } from 'vitest';

import { anActivity } from '../testing/builders';
import { draftToRequest, initialDraft } from './activityDraft';

describe('activityDraft', () => {
  const start = new Date(2026, 9, 8, 14, 0);

  it('starts a new entry at the given time with an empty title', () => {
    const draft = initialDraft('phone', undefined, start, 4);

    expect(draft).toMatchObject({
      kind: 'phone',
      start: '2026-10-08T14:00',
      title: '',
      direction: 'incoming',
      applicationId: 4,
    });
  });

  it('starts an edit from the stored entry', () => {
    const stored = anActivity({
      kind: 'video',
      startsAt: start.toISOString(),
      endsAt: new Date(2026, 9, 8, 15, 30).toISOString(),
      title: 'Interview',
    });

    expect(initialDraft('note', stored, undefined, undefined)).toMatchObject({
      kind: 'video',
      start: '2026-10-08T14:00',
      endTime: '15:30',
      title: 'Interview',
    });
  });

  it('places the end time on the day of the start', () => {
    const draft = {
      ...initialDraft('video', undefined, start, 1),
      endTime: '15:30',
    };

    const result = draftToRequest(draft, false);

    expect(result).toEqual({
      applicationId: 1,
      request: expect.objectContaining({
        startsAt: start.toISOString(),
        endsAt: new Date(2026, 9, 8, 15, 30).toISOString(),
      }) as unknown,
    });
  });

  it('keeps the seconds of a stored start that the user did not change', () => {
    const stored = anActivity({
      kind: 'email',
      startsAt: '2026-10-07T08:15:37+00:00',
    });
    const draft = {
      ...initialDraft('email', stored, undefined, 1),
      title: 'Renamed',
    };

    const result = draftToRequest(draft, false, stored);

    expect(result).toMatchObject({
      request: { startsAt: '2026-10-07T08:15:37+00:00', title: 'Renamed' },
    });
  });

  it('sends a changed start of a stored entry', () => {
    const stored = anActivity({ startsAt: '2026-10-07T08:15:37+00:00' });
    const draft = {
      ...initialDraft('note', stored, undefined, 1),
      start: '2026-10-09T10:00',
    };

    const result = draftToRequest(draft, false, stored);

    expect(result).toMatchObject({
      request: { startsAt: new Date(2026, 9, 9, 10, 0).toISOString() },
    });
  });

  it('refuses a start that is not a date', () => {
    const draft = { ...initialDraft('note', undefined, start, 1), start: '' };

    expect(draftToRequest(draft, false)).toEqual({
      error: 'Enter a valid start date and time.',
    });
  });

  it('refuses an end before the start', () => {
    const draft = {
      ...initialDraft('video', undefined, start, 1),
      endTime: '13:59',
    };

    expect(draftToRequest(draft, false)).toEqual({
      error: 'The end time must be after the start time.',
    });
  });

  it('uses the kind as the title and drops what the kind does not have', () => {
    const draft = {
      ...initialDraft('note', undefined, start, 1),
      endTime: '15:00',
      direction: 'outgoing' as const,
    };

    const result = draftToRequest(draft, false);

    expect(result).toEqual({
      applicationId: 1,
      request: expect.objectContaining({
        title: 'Note',
        direction: null,
        endsAt: null,
      }) as unknown,
    });
  });

  it('sends blank text as null and keeps the application apart', () => {
    const draft = {
      ...initialDraft('phone', undefined, start, 7),
      participants: '  ',
      location: 'Room 2',
      notes: '',
    };

    const result = draftToRequest(draft, true);

    if (!('request' in result)) throw new Error(result.error);
    expect(result.applicationId).toBe(7);
    expect(result.request).not.toHaveProperty('applicationId');
    expect(result.request).toMatchObject({
      participants: null,
      location: 'Room 2',
      notes: null,
    });
  });

  it('needs an application when the form offers a choice', () => {
    const draft = initialDraft('note', undefined, start, undefined);

    expect(draftToRequest(draft, true)).toEqual({
      error: 'Choose an application.',
    });
    expect('request' in draftToRequest(draft, false)).toBe(true);
  });
});
