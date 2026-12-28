export const accountPages = {
  account: { title: 'tab_settings', parent: null },
  settings: { title: 'accountSettings', parent: 'account', icon: 'settings-outline' },
  privacy: { title: 'privacyBackupTitle', parent: 'account', icon: 'shield-checkmark-outline' },
  advanced: { title: 'advancedSetup', parent: 'account', icon: 'construct-outline' },
  about: { title: 'aboutTitle', parent: 'account', icon: 'information-circle-outline' },
  help: { title: 'helpTitle', parent: 'account', icon: 'help-circle-outline' },
} as const;

export type Page = keyof typeof accountPages;

/**
 * Account goes at most one page deep: what Settings holds opens in place, one card at a time,
 * instead of leading to a third level.
 */
export const settingsSections = {
  prefs: { title: 'prefsAndProfile', icon: 'options-outline' },
  phase: { title: 'myPhaseTitle', icon: 'layers-outline' },
  notifications: { title: 'notificationSettingsTitle', icon: 'notifications-outline' },
} as const;

export type SettingsSection = keyof typeof settingsSections;
