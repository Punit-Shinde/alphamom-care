// Builds on app.json. Release (production) builds refuse plain http, so login tokens and health
// data can only travel over https. Dev and preview builds keep http for testing on a LAN server.
const RELEASE = process.env.EAS_BUILD_PROFILE === 'production';

module.exports = ({ config }) => ({
  ...config,
  plugins: (config.plugins || []).map((plugin) =>
    Array.isArray(plugin) && plugin[0] === 'expo-build-properties'
      ? [plugin[0], { ...plugin[1], android: { ...plugin[1].android, usesCleartextTraffic: !RELEASE } }]
      : plugin
  ),
});
