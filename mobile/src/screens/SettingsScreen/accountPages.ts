export const accountPages = {
  account: { title: 'tab_settings', parent: null },
  settings: { title: 'accountSettings', parent: 'account', icon: 'settings-outline' },
  prefs: { title: 'prefsAndProfile', parent: 'settings', icon: 'options-outline' },
  phase: { title: 'myPhaseTitle', parent: 'settings', icon: 'layers-outline' },
  notifications: { title: 'notificationSettingsTitle', parent: 'settings', icon: 'notifications-outline' },
  privacy: { title: 'privacyBackupTitle', parent: 'account', icon: 'shield-checkmark-outline' },
  advanced: { title: 'advancedSetup', parent: 'account', icon: 'construct-outline' },
  about: { title: 'aboutTitle', parent: 'account', icon: 'information-circle-outline' },
  help: { title: 'helpTitle', parent: 'account', icon: 'help-circle-outline' },
} as const;

export type Page = keyof typeof accountPages;
