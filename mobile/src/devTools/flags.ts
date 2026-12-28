/**
 * Tester tools (reset, fake date, snapshots, network faults...) sit under the admin unlock in
 * About, but they can damage real health data, so they exist only in dev and preview builds.
 * Store builds (eas "production") leave EXPO_PUBLIC_DEV_TOOLS unset and never show them.
 */
export const DEV_TOOLS_ALLOWED: boolean =
  (typeof __DEV__ !== 'undefined' && __DEV__) || process.env.EXPO_PUBLIC_DEV_TOOLS === '1';
