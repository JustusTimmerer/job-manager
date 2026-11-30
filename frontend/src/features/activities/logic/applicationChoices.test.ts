import { describe, expect, it } from 'vitest';

import { anApplication } from '../../applications/testing/builders';
import { applicationChoices } from './applicationChoices';

describe('applicationChoices', () => {
  it('orders by company, then by title, and leaves the list as it was', () => {
    const applications = [
      anApplication({ id: 1, company: 'Woodgrove', title: 'Architect' }),
      anApplication({ id: 2, company: 'Contoso', title: 'Tester' }),
      anApplication({ id: 3, company: 'Contoso', title: 'Developer' }),
    ];

    expect(applicationChoices(applications).map(({ id }) => id)).toEqual([
      3, 2, 1,
    ]);
    expect(applications.map(({ id }) => id)).toEqual([1, 2, 3]);
  });
});
