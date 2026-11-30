import { describe, expect, it } from 'vitest';

import { anApplication } from '../../applications/testing/builders';
import {
  addLocationEntries,
  countWithPreferredLocation,
  parsePreferredLocations,
  uniqueLocations,
} from './preferredLocations';

describe('preferredLocations', () => {
  it('adds each comma-separated entry that is new in any case', () => {
    expect(
      addLocationEntries(['Hamburg'], ' remote , hamburg, Kiel ,'),
    ).toEqual(['Hamburg', 'remote', 'Kiel']);
  });

  it('returns the same list when nothing is new', () => {
    const locations = ['Hamburg'];

    expect(addLocationEntries(locations, 'HAMBURG')).toBe(locations);
  });

  it('keeps the first spelling of an entry', () => {
    expect(uniqueLocations(['Remote', 'Hamburg', 'remote'])).toEqual([
      'Remote',
      'Hamburg',
    ]);
  });

  it('counts the applications with any preferred location', () => {
    const applications = [
      anApplication({ id: 1, location: 'Berlin / Hamburg-Altona' }),
      anApplication({ id: 2, location: 'Hamburger Hafen' }),
      anApplication({ id: 3, location: null }),
    ];

    expect(countWithPreferredLocation(applications, ['Hamburg'])).toBe(1);
  });
});

describe('parsePreferredLocations', () => {
  it('keeps trimmed text entries only', () => {
    expect(
      parsePreferredLocations([' Hamburg ', '', 7, null, 'Remote']),
    ).toEqual(['Hamburg', 'Remote']);
  });

  it('falls back to none for a value that is not a list', () => {
    expect(parsePreferredLocations('Hamburg')).toEqual([]);
    expect(parsePreferredLocations(undefined)).toEqual([]);
  });
});
