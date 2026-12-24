// Builds on app.json. Release (production) builds refuse plain http, so login tokens and health
// data can only travel over https. Dev and preview builds keep http for testing on a LAN server.
const RELEASE = process.env.EAS_BUILD_PROFILE === 'production';

// Several Expo projects build from this one repo. Each sets EAS_PROJECT_ID and APP_SLUG in its own
// environment variables on expo.dev (EAS checks both against the project it builds in). Without
// them, the values in app.json are used.
const PROJECT_ID = process.env.EAS_PROJECT_ID;
const SLUG = process.env.APP_SLUG;

module.exports = ({ config }) => ({
  ...config,
  ...(SLUG ? { slug: SLUG } : {}),
  extra: {
    ...config.extra,
    eas: { ...config.extra?.eas, ...(PROJECT_ID ? { projectId: PROJECT_ID } : {}) },
  },
  plugins: (config.plugins || []).map((plugin) =>
    Array.isArray(plugin) && plugin[0] === 'expo-build-properties'
      ? [plugin[0], { ...plugin[1], android: { ...plugin[1].android, usesCleartextTraffic: !RELEASE } }]
      : plugin
  ),
});
