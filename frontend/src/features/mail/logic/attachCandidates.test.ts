import { describe, expect, it } from 'vitest';

import { anApplication } from '../../applications/testing/builders';
import { aPendingMail } from '../testing/builders';
import { attachCandidates } from './attachCandidates';

describe('attachCandidates', () => {
  const contoso = anApplication({
    id: 1,
    statusChangedAt: '2026-10-01T09:00:00Z',
  });
  const fabrikam = anApplication({
    id: 2,
    company: 'Fabrikam',
    statusChangedAt: '2026-10-03T09:00:00Z',
  });
  const northwind = anApplication({
    id: 3,
    company: 'Northwind',
    location: 'Kiel',
    statusChangedAt: '2026-10-02T09:00:00Z',
  });
  const applications = [contoso, fabrikam, northwind];

  it('lists the suggestions in their order and the others newest first', () => {
    const mail = aPendingMail({
      suggestions: [
        { applicationId: 3, score: 90, reason: 'Matches subject' },
        { applicationId: 99, score: 80, reason: 'Gone' },
      ],
    });

    const candidates = attachCandidates(mail, applications, '');

    expect(
      candidates.suggested.map(({ application }) => application.id),
    ).toEqual([3]);
    expect(candidates.others.map((application) => application.id)).toEqual([
      2, 1,
    ]);
  });

  it('searches the others by company, title and location', () => {
    const candidates = attachCandidates(aPendingMail(), applications, ' KIEL ');

    expect(candidates.others.map((application) => application.id)).toEqual([3]);
  });

  it('names the applications that already hold the mail', () => {
    const candidates = attachCandidates(
      aPendingMail({ attachedTo: [2, 99] }),
      applications,
      '',
    );

    expect(candidates.alreadyAttached).toEqual([fabrikam]);
  });
});
