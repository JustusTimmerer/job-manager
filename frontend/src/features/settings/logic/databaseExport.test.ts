import { describe, expect, it } from 'vitest';

import { exportFileName } from './databaseExport';

describe('exportFileName', () => {
  it('names the export after the local day and second', () => {
    expect(exportFileName(new Date(2026, 0, 5, 9, 7, 3))).toBe(
      'jobs-20260105-090703.db',
    );
  });
});
