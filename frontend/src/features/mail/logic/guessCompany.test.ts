import { describe, expect, it } from 'vitest';

import { aPendingMail } from '../testing/builders';
import { guessCompany } from './guessCompany';

describe('guessCompany', () => {
  it('takes the sender name without platform words', () => {
    expect(
      guessCompany(aPendingMail({ fromName: 'Northwind Recruiting Team' })),
    ).toBe('Northwind');
    expect(
      guessCompany(aPendingMail({ fromName: 'Anna Schmidt via LinkedIn' })),
    ).toBe('Anna Schmidt');
  });

  it('drops a platform after "über" and keeps words with umlauts whole', () => {
    expect(
      guessCompany(aPendingMail({ fromName: 'Contoso GmbH über StepStone' })),
    ).toBe('Contoso GmbH');
    expect(
      guessCompany(aPendingMail({ fromName: 'Gebühr Consulting Team' })),
    ).toBe('Gebühr Consulting');
  });

  it('falls back to the mail domain', () => {
    expect(
      guessCompany(
        aPendingMail({
          fromName: 'jobs@fabrikam.example',
          from: 'jobs@fabrikam.example',
        }),
      ),
    ).toBe('Fabrikam');
    expect(
      guessCompany(
        aPendingMail({ fromName: null, from: 'hr@mail.contoso.example' }),
      ),
    ).toBe('Contoso');
  });

  it('gives nothing without name and address', () => {
    expect(guessCompany(aPendingMail({ fromName: null, from: null }))).toBe('');
  });
});
