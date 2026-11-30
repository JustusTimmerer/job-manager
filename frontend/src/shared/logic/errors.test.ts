import { describe, expect, it } from 'vitest';

import { errorMessage } from './errors';

describe('errorMessage', () => {
  it('reads the message of an error and the text of anything else', () => {
    expect(errorMessage(new Error('Broken.'))).toBe('Broken.');
    expect(errorMessage('Plain')).toBe('Plain');
  });
});
