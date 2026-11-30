import { describe, expect, it } from 'vitest';

import { anApplication } from '../testing/builders';
import { findDuplicate } from './duplicates';

describe('findDuplicate', () => {
  const contoso = anApplication({ id: 1, url: 'https://jobs.example/ad/7' });
  const fabrikam = anApplication({ id: 2, url: 'https://jobs.example/ad/8' });

  it('finds the application with the same job ad in another spelling', () => {
    expect(
      findDuplicate([contoso, fabrikam], 'https://Jobs.example/ad/8/#apply'),
    ).toBe(fabrikam);
  });

  it('finds nothing for another job ad', () => {
    expect(
      findDuplicate([contoso, fabrikam], 'https://jobs.example/ad/9'),
    ).toBeUndefined();
  });
});
