import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Fichiers e2e exécutés en séquence : ils partagent la même base Postgres (docker-compose.test.yml en
    // local, service Postgres en CI) — les lancer en parallèle multiplie les connexions simultanées à
    // l'amorçage de chaque app Nest et fait sporadiquement expirer les hooks.
    fileParallelism: false,
    hookTimeout: 30_000,
    testTimeout: 15_000,
  },
});
