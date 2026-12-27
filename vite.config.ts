import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative URLs, so the same build works on GitHub Pages and locally.
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
  test: { include: ['tests/**/*.test.ts'] },
});
