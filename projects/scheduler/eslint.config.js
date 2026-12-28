// @ts-check
const tseslint = require('typescript-eslint');
const rootConfig = require('../../eslint.config.js');

// This library may import @clingrove/ui and @clingrove/i18n, never another workspace project
// (above all, never code from an app). \x2F is "/", which an ESLint selector cannot hold as is.
const FORBIDDEN_IMPORT =
  '^@clingrove\\x2F(?!(ui|i18n)$)|(^|\\x2F)(auth|clinic|platform|intake)\\x2F(src|public)\\x2F';
const FORBIDDEN_MESSAGE =
  'The scheduler library may only import @clingrove/ui and @clingrove/i18n, never code from an app.';

// The testing entry point also builds on the library itself, through its public API.
const TESTING_FORBIDDEN_IMPORT = FORBIDDEN_IMPORT.replace('(ui|i18n)', '(ui|i18n|scheduler)');

module.exports = tseslint.config(
  ...rootConfig,
  {
    files: ['**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ regex: FORBIDDEN_IMPORT, message: FORBIDDEN_MESSAGE }] },
      ],
      // no-restricted-imports does not check lazy import() calls.
      'no-restricted-syntax': [
        'error',
        {
          selector: `ImportExpression[source.value=/${FORBIDDEN_IMPORT}/]`,
          message: FORBIDDEN_MESSAGE,
        },
      ],
      '@angular-eslint/directive-selector': [
        'error',
        {
          type: 'attribute',
          prefix: 'clg',
          style: 'camelCase',
        },
      ],
      '@angular-eslint/component-selector': [
        'error',
        {
          type: 'element',
          prefix: 'clg',
          style: 'kebab-case',
        },
      ],
    },
  },
  {
    files: ['testing/**/*.ts', '**/scheduler/testing/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ regex: TESTING_FORBIDDEN_IMPORT, message: FORBIDDEN_MESSAGE }] },
      ],
    },
  },
  {
    files: ['**/*.html'],
    rules: {},
  },
);
