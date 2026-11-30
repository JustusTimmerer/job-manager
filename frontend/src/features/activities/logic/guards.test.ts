import { describe, expect, it } from 'vitest';

import { isDirection } from './guards';

describe('isDirection', () => {
  it('accepts the two directions of the server and nothing else', () => {
    expect(
      ['incoming', 'outgoing', 'Incoming', 'internal', ''].map(isDirection),
    ).toEqual([true, true, false, false, false]);
  });
});
