import { describe, expect, it } from 'vitest';

import { MIN_COLUMN_WIDTH } from './columns';
import { parseColumnWidths, parseSort } from './columnSettings';

describe('parseSort', () => {
  it('reads a stored sort order', () => {
    expect(parseSort({ key: 'company', direction: 'desc' })).toEqual({
      key: 'company',
      direction: 'desc',
    });
  });

  it.each([
    [null],
    [{ key: 'salary', direction: 'asc' }],
    [{ key: 'company', direction: 'up' }],
    ['company'],
  ])('falls back to the default for %j', (value) => {
    expect(parseSort(value)).toBeNull();
  });
});

describe('parseColumnWidths', () => {
  it('keeps the widths of known columns within the limits', () => {
    expect(
      parseColumnWidths({
        company: MIN_COLUMN_WIDTH,
        title: 2000,
        location: MIN_COLUMN_WIDTH - 1,
        status: 2001,
        salary: 200,
        source: '150',
      }),
    ).toEqual({ company: MIN_COLUMN_WIDTH, title: 2000 });
  });

  it('falls back to no widths for a value that is not an object', () => {
    expect(parseColumnWidths(null)).toEqual({});
    expect(parseColumnWidths(42)).toEqual({});
  });
});
