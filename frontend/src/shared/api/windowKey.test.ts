import { afterEach, describe, expect, it } from 'vitest';

import { windowKeyHeaders } from './windowKey';

describe('windowKeyHeaders', () => {
  afterEach(() => {
    window.location.hash = '';
  });

  it('reads back the key that the window encoded', () => {
    window.location.hash = '#windowKey=a%2Bb%26c%25d%3De%20f';

    expect(windowKeyHeaders()).toEqual({ 'X-Window-Key': 'a+b&c%d=e f' });
  });

  it('sends no key without one in the address', () => {
    expect(windowKeyHeaders()).toEqual({});
  });
});
