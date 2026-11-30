import { describe, expect, it } from 'vitest';

import { classNames } from './classNames';

describe('classNames', () => {
  it('joins the names that are set and leaves out the others', () => {
    expect(classNames('row', false, null, 'done', undefined, '')).toBe(
      'row done',
    );
  });
});
