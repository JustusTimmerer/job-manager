import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const realAppPort = '47811';
const apiUrl = process.env.JOBMANAGER_API_URL ?? 'http://127.0.0.1:47899';

export default defineConfig(({ command, mode }) => {
  if (command === 'serve' && mode !== 'test') {
    if (new URL(apiUrl).port === realAppPort) {
      throw new Error(
        `JOBMANAGER_API_URL ${apiUrl} is the real Job Manager. ` +
          'Start a development instance with tools/start-dev.ps1 ' +
          'and use its port.',
      );
    }
  }
  return {
    plugins: [react()],
    css: { transformer: 'lightningcss' },
    build: {
      outDir: '../src/JobManager/wwwroot',
      emptyOutDir: true,
    },
    server: {
      port: 5173,
      strictPort: true,
      proxy: { '/api': apiUrl },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/shared/testing/setup.ts'],
    },
  };
});
