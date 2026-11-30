import { describe, expect, it } from 'vitest';

import { isStage, isStatus } from './guards';

describe('isStatus', () => {
  it('accepts the statuses of the server and nothing else', () => {
    expect(
      ['inprogress', 'rejected', 'In progress', 'applied'].map(isStatus),
    ).toEqual([true, true, false, false]);
  });
});

describe('isStage', () => {
  it('accepts the stages of the server and not a status', () => {
    expect(['applied', 'offer', 'inprogress', 'Applied'].map(isStage)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
});
