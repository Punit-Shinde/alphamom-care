import { isPending } from '../../../stores/operations';
import { useFields, field } from '../../../stores/useFields';

import { } from 'react-native';
import { apiRequest } from '../../../api/client';
import { t, type Language } from '../../../i18n/translations';
import { getNotificationPrefs } from '../../../preferences/notificationPrefs';
import { applyDoseActionToLocalNotification } from '../../../services/localNotifications';
import { showAppAlert } from '../../../components/CommonUI';

export function useDoseActions(lang: Language, loadAll: () => Promise<void>) {
  const [{ safetyMsg, skipTarget, missedTarget, snoozeTarget, lateTakenTarget }, {
    safetyMsg: setSafetyMsg,
    skipTarget: setSkipTarget,
    missedTarget: setMissedTarget,
    snoozeTarget: setSnoozeTarget,
    lateTakenTarget: setLateTakenTarget,
  }] = useFields(() => ({
    safetyMsg: field<string | null>(null),
    skipTarget: field<any | null>(null),
    missedTarget: field<any | null>(null),
    snoozeTarget: field<any | null>(null),
    lateTakenTarget: field<any | null>(null),
  }));

  const runSafely = async (fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (err: any) {
      showAppAlert({ title: t(lang, 'actionFailed'), message: err?.message || '' });
    }
  };

  const handleDoseAction = (
    dose: any,
    action: 'taken' | 'snooze' | 'skip' | 'missed',
    opts?: { snoozeMinutes?: number; notes?: string; skipScope?: 'single' | 'today' | 'until_date'; skipUntilDate?: string; skipUntilTime?: string; takenAt?: string }
  ) =>
    runSafely(async () => {
      setSafetyMsg(null);
      const snoozeMins =
        action === 'snooze'
          ? (opts?.snoozeMinutes ?? (await getNotificationPrefs()).snoozeMinutes)
          : 15;
      if (isPending('POST', `/medicines/doses/${dose.id}/action`)) return;
      const res = await apiRequest<{ safetyGuidance?: string; skippedIds?: string[] }>(`/medicines/doses/${dose.id}/action`, {
        method: 'POST',
        body: {
          action,
          snoozeMinutes: snoozeMins,
          ...(typeof opts?.notes === 'string' && opts.notes.trim() ? { notes: opts.notes.trim() } : {}),
          ...(opts?.skipScope ? { skipScope: opts.skipScope } : {}),
          ...(opts?.skipUntilDate ? { skipUntilDate: opts.skipUntilDate } : {}),
          ...(opts?.skipUntilTime ? { skipUntilTime: opts.skipUntilTime } : {}),
          ...(opts?.takenAt ? { takenAt: opts.takenAt } : {}),
        },
      });
      if (res.safetyGuidance) setSafetyMsg(res.safetyGuidance);
      await applyDoseActionToLocalNotification(dose, action, snoozeMins).catch(() => {});
      for (const extraId of res.skippedIds || []) {
        if (extraId !== dose.id) {
          await applyDoseActionToLocalNotification({ ...dose, id: extraId }, 'skip', snoozeMins).catch(() => {});
        }
      }
      await loadAll();
    });

  return {
    safetyMsg,
    skipTarget,
    setSkipTarget,
    missedTarget,
    setMissedTarget,
    snoozeTarget,
    setSnoozeTarget,
    lateTakenTarget,
    setLateTakenTarget,
    runSafely,
    handleDoseAction,
  };
}
