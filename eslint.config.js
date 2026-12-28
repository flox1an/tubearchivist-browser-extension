'use strict';

const js = require('@eslint/js');
const globals = require('globals');
const eslintConfigPrettier = require('eslint-config-prettier');

const rules = {
  'no-unused-vars': ['error', { vars: 'local' }],
  eqeqeq: ['error', 'always', { null: 'ignore' }],
  curly: ['error', 'multi-line'],
  'no-var': 'error',
};

const extensionGlobals = {
  ...globals.browser,
  browser: 'readonly',
  chrome: 'readonly',
};

module.exports = [
  // extension/script.js is generated from src/content-script by build.js
  { ignores: ['extension/script.js', 'release/**'] },
  js.configs.recommended,
  eslintConfigPrettier,
  { rules },
  {
    files: ['src/**/*.js', 'extension/popup.js', 'extension/popup/**/*.js'],
    languageOptions: { sourceType: 'module', globals: extensionGlobals },
  },
  {
    files: ['extension/background.js'],
    languageOptions: { sourceType: 'script', globals: extensionGlobals },
    rules: { strict: ['error', 'global'] },
  },
  {
    files: ['*.js'],
    languageOptions: { sourceType: 'commonjs', globals: globals.node },
  },
  {
    files: ['tests/**/*.js'],
    languageOptions: {
      sourceType: 'module',
      globals: { ...globals.node, ...extensionGlobals },
    },
  },
];
