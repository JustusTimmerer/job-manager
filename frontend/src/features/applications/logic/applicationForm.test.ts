import { describe, expect, it } from 'vitest';

import { anApplication } from '../testing/builders';
import {
  applicationToDraft,
  captureToDraft,
  draftToRequest,
  EMPTY_APPLICATION_DRAFT,
  rebaseDraft,
} from './applicationForm';

const read = {
  ...EMPTY_APPLICATION_DRAFT,
  company: 'Contoso GmbH',
  status: 'inprogress' as const,
  notes: 'Old',
};

describe('rebaseDraft', () => {
  it('takes the stored value of every field the draft did not change', () => {
    const draft = { ...read, notes: 'New' };
    const latest = { ...read, status: 'rejected' as const, salary: '90k' };

    expect(rebaseDraft(draft, read, latest)).toEqual({
      ...read,
      status: 'rejected',
      salary: '90k',
      notes: 'New',
    });
  });

  it('keeps a change of the draft over a different stored change', () => {
    const draft = { ...read, status: 'accepted' as const };
    const latest = { ...read, status: 'rejected' as const };

    expect(rebaseDraft(draft, read, latest).status).toBe('accepted');
  });
});

describe('draftToRequest', () => {
  it('sends an empty or blank field as null and keeps every other value', () => {
    const request = draftToRequest({
      ...EMPTY_APPLICATION_DRAFT,
      company: 'Contoso GmbH',
      title: 'Architect',
      location: 'Hamburg',
      salary: '   ',
      appliedOn: '2026-10-01',
    });

    expect(request).toEqual({
      company: 'Contoso GmbH',
      title: 'Architect',
      location: 'Hamburg',
      url: null,
      source: null,
      employmentType: null,
      salary: null,
      description: null,
      notes: null,
      status: 'bookmarked',
      stage: null,
      appliedOn: '2026-10-01',
    });
  });

  it('keeps a chosen stage', () => {
    const request = draftToRequest({
      ...EMPTY_APPLICATION_DRAFT,
      stage: 'interview1',
    });

    expect(request.stage).toBe('interview1');
  });
});

describe('applicationForm', () => {
  it('turns empty fields of a record into empty form fields', () => {
    const input = applicationToDraft(
      anApplication({ location: null, stage: null, appliedOn: null }),
    );

    expect(input).toMatchObject({
      company: 'Contoso GmbH',
      location: '',
      stage: '',
      appliedOn: '',
      status: 'inprogress',
    });
  });

  it('fills a new form from a capture and keeps the defaults', () => {
    expect(
      captureToDraft({ company: 'Northwind', location: null }),
    ).toMatchObject({
      company: 'Northwind',
      location: '',
      title: '',
      status: 'bookmarked',
    });
  });
});
