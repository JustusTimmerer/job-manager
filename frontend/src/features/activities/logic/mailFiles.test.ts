import { describe, expect, it } from 'vitest';

import { isMailFileName, leftOutFiles } from './mailFiles';

const fileNamed = (name: string) => new File(['x'], name);

describe('isMailFileName', () => {
  it('accepts .msg and .eml in any case and nothing else', () => {
    expect(
      ['a.msg', 'b.EML', 'c.eml.pdf', 'd.emlx'].map(isMailFileName),
    ).toEqual([true, true, false, false]);
  });
});

describe('leftOutFiles', () => {
  it('names nothing when every file is a mail', () => {
    expect(leftOutFiles([fileNamed('a.msg'), fileNamed('b.eml')])).toBeNull();
  });

  it('names only the files that are not mails', () => {
    expect(leftOutFiles([fileNamed('a.msg'), fileNamed('cv.pdf')])).toBe(
      'cv.pdf is not a mail file and was left out.',
    );
    expect(
      leftOutFiles([
        fileNamed('cv.pdf'),
        fileNamed('a.msg'),
        fileNamed('photo.png'),
      ]),
    ).toBe('cv.pdf, photo.png are not mail files and were left out.');
  });
});
