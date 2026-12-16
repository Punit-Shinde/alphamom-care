import { Image } from 'react-native';

export type BotPose =
  | 'idle'
  | 'waving'
  | 'med_reminder'
  | 'reminder_alert'
  | 'thinking'
  | 'analyzing'
  | 'milestone'
  | 'sleeping'
  | 'question';

export const BOT_IMAGES: Record<BotPose, number> = {
  idle: require('../../../assets/bot/optimized/idle.png'),
  waving: require('../../../assets/bot/optimized/waving.png'),
  med_reminder: require('../../../assets/bot/optimized/med_reminder.png'),
  reminder_alert: require('../../../assets/bot/optimized/reminder_alert.png'),
  thinking: require('../../../assets/bot/optimized/thinking.png'),
  analyzing: require('../../../assets/bot/optimized/analyzing.png'),
  milestone: require('../../../assets/bot/optimized/milestone.png'),
  sleeping: require('../../../assets/bot/optimized/sleeping.png'),
  question: require('../../../assets/bot/optimized/question.png'),
};

/** Pre-warms the native image cache for all 9 bot poses on app startup. */
export function preloadBotAssets(): void {
  if (typeof Image.resolveAssetSource !== 'function' || typeof Image.prefetch !== 'function') {
    return;
  }
  Object.values(BOT_IMAGES).forEach((assetId) => {
    const resolved = Image.resolveAssetSource(assetId);
    if (resolved?.uri) {
      Image.prefetch(resolved.uri).catch(() => {});
    }
  });
}
