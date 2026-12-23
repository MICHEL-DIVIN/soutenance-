import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Fichiers e2e exécutés en séquence : ils partagent la même base Postgres (docker-compose.test.yml en
    // local, service Postgres en CI) - les lancer en parallèle multiplie les connexions simultanées à
    // l'amorçage de chaque app Nest et fait sporadiquement expirer les hooks.
    fileParallelism: false,
    // Un processus par fichier (pool « forks », par défaut) : sous Windows (Node 24), un processus de test meurt
    // parfois d'un arrêt natif (code 0xC0000409, sans erreur JavaScript), et seul son fichier est alors perdu.
    // Base photographiée au lancement, réservée à cette suite, puis remise dans cet état avant chaque fichier et à la
    // fin : un fichier arrêté avant son nettoyage ne laisse plus rien (une année oubliée faisait échouer en 409 tous
    // les fichiers suivants).
    globalSetup: ['./test/preparation-globale.e2e.ts'],
    setupFiles: ['./test/preparation-fichier.e2e.ts'],
    hookTimeout: 30_000,
    testTimeout: 15_000,
  },
});
