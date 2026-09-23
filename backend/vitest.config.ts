import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  // Resolves the path aliases declared in tsconfig.json, including the ones
  // added by `nest g library`.
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    include: ['**/*.spec.ts'],
    coverage: {
      // Plancher de couverture pour les fichiers réellement couverts par des tests unitaires (logique pure :
      // validation d'env, dérivation de rôles, règles de sécurité...). Les contrôleurs/modules Nest sont
      // couverts par les specs e2e (vitest.config.e2e.ts), pas ici — `all: false` (par défaut) évite de les
      // compter à tort comme du code non testé dans ce rapport.
      provider: 'v8',
      thresholds: { statements: 80, branches: 75, functions: 80, lines: 80 },
    },
  },
});
