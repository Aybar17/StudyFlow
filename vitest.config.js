import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['web/tests/**/*.test.js'],
    environment: 'node',
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: ['web/js/**/*.js'],
      exclude: ['web/js/runners/python-worker.js', 'web/js/runners/r.js', 'web/js/demo.js'],
      reporter: ['text', 'html'],
    },
  },
});
