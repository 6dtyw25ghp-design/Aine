import js from '@eslint/js';
import globals from 'globals';

// Lint de Áine: sin reglas de estilo (el código tiene voz propia); solo
// bugs reales — variables no definidas o sin usar, código duplicado y
// patrones peligrosos. legacy/ está fuera: es código muerto conservado.
export default [
  { ignores: ['legacy/**', 'node_modules/**'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.worker,
        // Service worker (sw.js): no están en el worker de serie.
        caches: 'readonly',
        clients: 'readonly',
      },
    },
    rules: {
      // args: 'none' — los parámetros a menudo documentan la firma.
      // ignoreRestSiblings: `const { clave, ...rest }` es la forma
      // canónica de omitir una clave, no código muerto.
      'no-unused-vars': ['error', {
        args: 'none', varsIgnorePattern: '^_', ignoreRestSiblings: true,
      }],
    },
  },
  {
    files: ['**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: {
        ...globals.node,
        // Los evaluate() de Playwright corren en el navegador.
        ...globals.browser,
        ...globals.worker,
        caches: 'readonly',
        clients: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': ['error', {
        args: 'none', varsIgnorePattern: '^_', ignoreRestSiblings: true,
      }],
      // Los tests comparan contra el texto fuente: los espacios literales
      // (sangría tras \n) son la aserción, no un fallo de tipeo.
      'no-regex-spaces': 'off',
    },
  },
];
