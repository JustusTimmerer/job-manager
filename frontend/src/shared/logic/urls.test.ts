import { describe, expect, it } from 'vitest';

import { isWebUrl, sameJobUrl } from './urls';

describe('urls', () => {
  it('accepts only http and https as web links', () => {
    expect(isWebUrl(' https://jobs.example ')).toBe(true);
    expect(isWebUrl('HTTP://jobs.example')).toBe(true);
    expect(isWebUrl('file:///etc/passwd')).toBe(false);
    expect(isWebUrl(null)).toBe(false);
  });

  it('treats a job ad link with another case, anchor or slash as the same', () => {
    expect(
      sameJobUrl(
        'https://Jobs.example/ad/7/#apply',
        'https://jobs.example/ad/7',
      ),
    ).toBe(true);
    expect(
      sameJobUrl('https://jobs.example/ad/7', 'https://jobs.example/ad/8'),
    ).toBe(false);
    expect(sameJobUrl(null, null)).toBe(false);
  });
});
