import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

/**
 * Tests d'intégration : contre un vrai Postgres (Docker local via docker-compose.test.yml, jamais le Supabase
 * réel — voir le plan de migration). `passWithNoTests` reste vrai tant qu'aucune phase n'a encore de spec
 * d'intégration (à partir de la Phase 1 : séquences atomiques, contrainte de conflit d'emploi du temps, etc.).
 */
export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: "./",
    include: ["**/*.integration-spec.ts"],
    passWithNoTests: true,
  },
});
