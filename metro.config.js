const { withNativeWind } = require('nativewind/metro');
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

const config = getSentryExpoConfig(__dirname);

// ПК-версия: база SQLite в браузере работает через файл .wasm
config.resolver.assetExts.push('wasm');

// SQLite в браузере требует «изолированную» страницу (заголовки COOP/COEP).
// Это для `npm run web`; в программе .exe те же заголовки ставит desktop/main.js
config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  return middleware(req, res, next);
};

module.exports = withNativeWind(config, { input: './global.css' });
