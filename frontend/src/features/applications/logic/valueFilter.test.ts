import { describe, expect, it } from 'vitest';

import { onlyValue, toggleShownValues, toggleValue } from './valueFilter';

const values = ['Hamburg', 'Berlin', 'Köln'];

describe('toggleValue', () => {
  it('unchecks one value of an unfiltered column and keeps the others', () => {
    expect(toggleValue(values, undefined, 'Berlin')).toEqual({
      kind: 'values',
      values: ['Hamburg', 'Köln'],
    });
  });

  it('stores no filter once every value is checked again', () => {
    expect(toggleValue(values, ['Hamburg', 'Köln'], 'Berlin')).toBeUndefined();
  });
});

describe('toggleShownValues', () => {
  it('checks every shown value when one of them is unchecked', () => {
    expect(
      toggleShownValues(values, ['Hamburg'], ['Berlin', 'Hamburg']),
    ).toEqual({ kind: 'values', values: ['Hamburg', 'Berlin'] });
  });

  it('unchecks only the shown values when all of them are checked', () => {
    expect(toggleShownValues(values, undefined, ['Hamburg', 'Köln'])).toEqual({
      kind: 'values',
      values: ['Berlin'],
    });
  });
});

describe('onlyValue', () => {
  it('keeps one value and drops the others', () => {
    expect(onlyValue(values, 'Köln')).toEqual({
      kind: 'values',
      values: ['Köln'],
    });
  });

  it('stores no filter when that value is the only one', () => {
    expect(onlyValue(['Köln'], 'Köln')).toBeUndefined();
  });
});
