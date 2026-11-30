import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { readState, statePath } from './server';

// process.kill reports a process that no longer exists with ESRCH.
const hasExited = (error: unknown) =>
  error instanceof Error && 'code' in error && error.code === 'ESRCH';

export default async function globalTeardown() {
  if (!fs.existsSync(statePath)) return;
  const { pid, dataDir } = readState();
  try {
    process.kill(pid);
  } catch (error) {
    if (!hasExited(error)) throw error;
  }
  await new Promise((resolve) => setTimeout(resolve, 1000));
  // Only the temporary folder that the setup created is removed.
  const temp = path.resolve(os.tmpdir()).toLowerCase();
  if (
    path.resolve(dataDir).toLowerCase().startsWith(temp) &&
    path.basename(dataDir).startsWith('jobmanager-ui-')
  ) {
    fs.rmSync(dataDir, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 500,
    });
  }
  fs.rmSync(statePath, { force: true });
}
