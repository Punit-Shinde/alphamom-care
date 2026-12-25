import { useFields, field } from '../stores/useFields';
import { useEffect } from 'react';
import { type BotPose } from '../components/bot/botAssets';

export interface BotContextState {
  isModelThinking: boolean; // True while LiteRT-LM runs SQLite tool calls
  isModelStreaming: boolean; // True while tokens are actively streaming
  hasOverdueMed: boolean; // True when dose banner (e.g. Progesterone) is unacknowledged
  hasUpcomingMed: boolean; // True within 15 mins of scheduled dose
  hasMissingDayLogs: boolean; // True when viewing an unlogged date detail sheet
  justSavedLog: boolean; // Flip true on +Log save
  justOpenedApp: boolean; // True on cold launch
}

export function useBotPose(ctx: BotContextState): BotPose {
  const [{ transientPose }, { transientPose: setTransientPose }] = useFields(() => ({ transientPose: field<BotPose | null>(null) }));

  // Trigger 2s celebratory hop when user saves a log
  useEffect(() => {
    if (!ctx.justSavedLog) return;
    setTransientPose('milestone');
    const timer = setTimeout(() => setTransientPose(null), 2000);
    return () => clearTimeout(timer);
  }, [ctx.justSavedLog, setTransientPose]);

  // Trigger 1.6s wave on app launch
  useEffect(() => {
    if (!ctx.justOpenedApp) return;
    setTransientPose('waving');
    const timer = setTimeout(() => setTransientPose(null), 1600);
    return () => clearTimeout(timer);
  }, [ctx.justOpenedApp, setTransientPose]);

  if (ctx.isModelStreaming) return 'analyzing';
  if (ctx.isModelThinking) return 'thinking';
  if (transientPose) return transientPose;
  if (ctx.hasOverdueMed) return 'reminder_alert';
  if (ctx.hasUpcomingMed) return 'med_reminder';
  if (ctx.hasMissingDayLogs) return 'question';

  const hour = new Date().getHours();
  if (hour >= 22 || hour < 6) return 'sleeping';

  return 'idle';
}
