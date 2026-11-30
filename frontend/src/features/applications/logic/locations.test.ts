import { describe, expect, it } from 'vitest';

import {
  arrangeLocations,
  matchesPreferred,
  normalizeLocation,
  primaryLocation,
  splitLocations,
} from './locations';

describe('normalizeLocation', () => {
  it.each([
    ['Hamburg, de', 'Hamburg'],
    ['Hamburg (DE)', 'Hamburg'],
    ['Hamburg, Hamburg, DE', 'Hamburg'],
    ['Kiel, Schleswig-Holstein, Germany', 'Kiel'],
    ['Wien (AT)', 'Wien (AT)'],
    ['Zürich, CH', 'Zürich, CH'],
  ])('reads %s as %s', (location, expected) => {
    expect(normalizeLocation(location)).toBe(expected);
  });

  it('keeps a lone state, because nothing else names the place', () => {
    expect(normalizeLocation('Berlin')).toBe('Berlin');
  });
});

describe('splitLocations', () => {
  it('splits on slashes and similar marks, but not on commas', () => {
    expect(
      splitLocations('Hamburg / Kiel, Schleswig-Holstein; Remote'),
    ).toEqual(['Hamburg', 'Kiel', 'Remote']);
  });

  it('lists spelling variants of one city once, in the first spelling', () => {
    expect(splitLocations('Hamburg (DE) / hamburg, de / Berlin')).toEqual([
      'Hamburg',
      'Berlin',
    ]);
  });

  it('gives nothing for an empty value', () => {
    expect(splitLocations(null)).toEqual([]);
    expect(splitLocations(' / ')).toEqual([]);
  });
});

describe('matchesPreferred', () => {
  it.each([
    ['Hamburg (DE)', true],
    ['20354 Hamburg', true],
    ['Hamburg-Altona', true],
    ['Hamburger Hafen', false],
  ])('matches %s against Hamburg: %s', (location, expected) => {
    expect(matchesPreferred(location, ['Hamburg'])).toBe(expected);
  });

  it('ignores case and umlaut spellings', () => {
    expect(matchesPreferred('MUENCHEN', ['München'])).toBe(true);
    expect(matchesPreferred('München', ['muenchen'])).toBe(true);
  });

  it('treats a star as any text and other marks literally', () => {
    expect(matchesPreferred('Frankfurt am Main', ['Frank*'])).toBe(true);
    expect(matchesPreferred('Frankfurt', ['Fra.kfurt'])).toBe(false);
  });

  it('matches nothing for an empty preference', () => {
    expect(matchesPreferred('Hamburg', ['  '])).toBe(false);
  });
});

describe('arrangeLocations', () => {
  it('shows every preferred location and hides the others', () => {
    expect(
      arrangeLocations('Berlin / Hamburg / Köln / Remote', [
        'Remote',
        'Hamburg',
      ]),
    ).toEqual({
      preferred: ['Hamburg', 'Remote'],
      first: null,
      hidden: ['Berlin', 'Köln'],
    });
  });

  it('shows the first location when none is preferred', () => {
    expect(arrangeLocations('Berlin / Köln', ['Hamburg'])).toEqual({
      preferred: [],
      first: 'Berlin',
      hidden: ['Köln'],
    });
  });

  it('gives the preferred location as the primary one', () => {
    expect(primaryLocation('Berlin / Hamburg', ['Hamburg'])).toBe('Hamburg');
    expect(primaryLocation('Berlin / Köln', ['Hamburg'])).toBe('Berlin');
    expect(primaryLocation(null, ['Hamburg'])).toBe('');
  });
});
