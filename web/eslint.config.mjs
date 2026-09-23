import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Browser smoke-test script, run independently from the application lint rules.
    "test-*.js",
    // Ancien front remplacé par l'alignement sur les cas d'utilisation, conservé hors compilation.
    "_ancien-front/**",
    // Application mobile : projet Expo distinct, avec sa propre configuration.
    "mobile/**",
  ]),
]);

export default eslintConfig;
