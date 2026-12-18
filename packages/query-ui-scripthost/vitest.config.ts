import react from '@vitejs/plugin-react';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// The @grafana/ui that query-ui resolves, for the TimeRangeSelector alias below
const grafanaUiDir = path.dirname(
  createRequire(
    path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      '../query-ui/package.json',
    ),
  ).resolve('@grafana/ui/package.json'),
);

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      // The unstable entry of @grafana/ui 13.4.0 imports @grafana/data/internal,
      // which @grafana/data doesn't export, so it can't load. Point query-ui's
      // only import from it at the TimeRangeSelector module. Remove this once
      // @grafana/ui 13.4.1 is out (grafana/grafana#140059).
      {
        find: /^@grafana\/ui\/unstable$/,
        replacement: path.join(
          grafanaUiDir,
          'dist/esm/components/DateTimePickers/TimeRangePicker/TimeRangeSelector.mjs',
        ),
      },
    ],
  },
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
