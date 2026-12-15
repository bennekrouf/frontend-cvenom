// ESLint flat config, using eslint-config-next's flat exports directly.
//
// This used to go through FlatCompat:
//
//   ...compat.extends("next/core-web-vitals", "next/typescript")
//
// As of eslint-config-next 16 those entry points export flat config *arrays*
// (`Linter.Config[]`), not the eslintrc objects FlatCompat is for. So
// FlatCompat handed an array to the eslintrc schema validator, the validator
// rejected it, and then crashed while formatting its own error message —
// `JSON.stringify` on eslint-plugin-react's circular `plugins.react`
// reference. What came out was:
//
//   TypeError: Converting circular structure to JSON
//
// on every file, with no hint of the real cause, and no linting at all. It
// had been that way on master for a while: `next build --turbopack` does not
// run ESLint, so nothing surfaced it.
//
// Both imports are needed. `core-web-vitals` registers the TypeScript parser
// and plugin but carries no TypeScript rules; `typescript` is where the 48
// rules live. Dropping either silently loses coverage.

import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

const eslintConfig = [
  // Flat config ignores no longer come from .eslintignore.
  { ignores: ['.next/**', 'out/**', 'build/**', 'next-env.d.ts'] },
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    rules: {
      'react/no-unescaped-entities': 'off',
    },
  },
  {
    // Node-evaluated files, not app code: the build scripts and custom
    // server are CommonJS (no "type": "module" in package.json), and a
    // tailwind config loads its plugins with `require`, which is the
    // documented way to do it. The TypeScript rule that bans `require` does
    // not apply to any of them. Paths that do not exist in a given repo
    // simply match nothing — the three configs are kept identical on
    // purpose, so a file added later is covered without anyone remembering.
    files: ['scripts/**/*.js', 'server.js', '*.config.js', '*.config.mjs', '*.config.ts'],
    languageOptions: {
      globals: { __dirname: 'readonly', __filename: 'readonly', process: 'readonly', module: 'writable', require: 'readonly' },
    },
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
];

export default eslintConfig;
