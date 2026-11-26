const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    rules: {
      'react/display-name': 'off',
      // ESLint не понимает «подпути» пакетов вроде expo-router/drawer, хотя они работают
      'import/no-unresolved': ['error', { ignore: ['^expo-router/', '\\.css$'] }],
    },
  },
]);
