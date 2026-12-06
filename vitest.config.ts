import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@': `${rootDir}src`,
      '@components': `${rootDir}src/components`,
      '@layouts': `${rootDir}src/layouts`,
      '@styles': `${rootDir}src/styles`,
      'cloudflare:workers': `${rootDir}tests/mocks/cloudflare-workers.ts`,
      'cloudflare:sockets': `${rootDir}tests/mocks/cloudflare-sockets.ts`,
    },
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    clearMocks: true,
    restoreMocks: true,
  },
});
