import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    server: {
      deps: {
        // Same as @grafana/query-ui: run @grafana/* and their CJS-only deps
        // through Vite so their ESM/CJS mix and CSS imports load in tests.
        inline: [/@grafana\//, /moment/, /react-use/],
      },
    },
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
