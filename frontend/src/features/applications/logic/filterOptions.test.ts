import { describe, expect, it } from 'vitest';

import { anApplication } from '../testing/builders';
import { columnByKey } from './columns';
import { filterOptions } from './filterOptions';

describe('filterOptions', () => {
  it('counts each value once per row and lists the empty value last', () => {
    const rows = [
      anApplication({ id: 1, location: 'Hamburg / Hamburg (DE) / Berlin' }),
      anApplication({ id: 2, location: 'Berlin' }),
      anApplication({ id: 3, location: null }),
    ];

    expect(filterOptions(columnByKey('location'), rows, undefined)).toEqual([
      { value: 'Berlin', count: 2, label: 'Berlin' },
      { value: 'Hamburg', count: 1, label: 'Hamburg' },
      { value: '', count: 1, label: '(Empty)' },
    ]);
  });

  it('keeps a selected value that no row has any more', () => {
    const rows = [anApplication({ status: 'inprogress' })];

    expect(
      filterOptions(columnByKey('status'), rows, ['rejected']).map((option) => [
        option.value,
        option.count,
      ]),
    ).toEqual([
      ['inprogress', 1],
      ['rejected', 0],
    ]);
  });

  it('labels stages for people', () => {
    const rows = [
      anApplication({ id: 1, stage: null }),
      anApplication({ id: 2, stage: 'interview1' }),
    ];

    expect(
      filterOptions(columnByKey('stage'), rows, undefined).map(
        (option) => option.label,
      ),
    ).toEqual(['1st interview', '(No stage)']);
  });
});
