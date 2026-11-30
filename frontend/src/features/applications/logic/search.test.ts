import { describe, expect, it } from 'vitest';

import { anApplication } from '../testing/builders';
import { matchesSearch } from './search';

describe('matchesSearch', () => {
  it('finds the text in company, title, location, source and notes', () => {
    const application = anApplication({ notes: 'Asked about Remote work' });

    expect(matchesSearch(application, 'remote')).toBe(true);
    expect(matchesSearch(application, 'senior .net')).toBe(true);
    expect(matchesSearch(application, 'salary')).toBe(false);
  });
});
