// Sentry's Metro config adds debug ids to bundles so crash stack traces can be
// matched with uploaded source maps (#36). Otherwise the same as Expo's default.
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

module.exports = getSentryExpoConfig(__dirname);
