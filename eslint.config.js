const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'desktop/app/*', 'desktop/dist/*', 'desktop/release/*', 'desktop/node_modules/*'],
  },
  {
    // desktop/main.js — это Node.js (Electron), там свои глобальные переменные
    files: ['desktop/**/*.js'],
    languageOptions: { globals: { __dirname: 'readonly', require: 'readonly', process: 'readonly' } },
  },
  {
    rules: {
      'react/display-name': 'off',
      // ESLint не понимает «подпути» пакетов вроде expo-router/drawer, хотя они работают
      'import/no-unresolved': ['error', { ignore: ['^expo-router/', '\\.css$'] }],
    },
  },
]);
