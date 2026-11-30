import { describe, expect, it } from 'vitest';

import { anActivity } from '../testing/builders';
import { activityFiles } from './activityFiles';

const file = (id: number, fileName: string) => ({
  id,
  activityId: 1,
  fileName,
  contentType: 'application/octet-stream',
  size: 1,
});

describe('activityFiles', () => {
  it('finds the stored mail among the files and lists the attachment names', () => {
    const activity = anActivity({
      kind: 'email',
      files: [file(1, 'Notes.txt'), file(2, 'Termin.EML')],
      emailAttachments: 'CV.pdf\n\nZeugnis.pdf',
    });

    expect(activityFiles(activity)).toEqual({
      original: file(2, 'Termin.EML'),
      attachments: ['CV.pdf', 'Zeugnis.pdf'],
    });
  });

  it('finds nothing for an entry without files', () => {
    expect(
      activityFiles(anActivity({ files: [], emailAttachments: null })),
    ).toEqual({ original: undefined, attachments: [] });
  });
});
