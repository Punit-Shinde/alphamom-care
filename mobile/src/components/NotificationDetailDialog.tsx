import { useFields, field } from '../stores/useFields';
import React, { useCallback, useEffect } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { apiRequest } from '../api/client';
import { DialogHeader, FormModal, ILLUSTRATIONS, InfoNotice, PillBadge, PrimaryButton } from './CommonUI';
import { DoseActionModals } from './DoseActionModals';
import { formatLocalizedNotification, t, translateCategoryLabel, type Language } from '../i18n/translations';
import { useDateTimePrefs } from '../preferences/dateTimePrefs';
import { applyDoseActionToLocalNotification } from '../services/localNotifications';
import { getNotificationPrefs } from '../preferences/notificationPrefs';
import { getTodayIstDate } from '@shared/dateUtils';
import { COLORS } from '../theme';
import { usePhaseProfile } from '../state/useActiveMode';
import { isModuleVisible } from '@shared/phaseProfile';

export type NotificationTarget =
  | { tab: 'medicines'; sub: 'today' | 'appointments' }
  | { tab: 'children' };

type DoseAction = 'taken' | 'snooze' | 'skip' | 'missed';

/** Pulls the dose / vaccine ids out of a notification (server rows and offline entries differ in shape). */
export function notificationRefs(n: any) {
  let payload: any = {};
  try {
    payload = typeof n?.payload_json === 'string' ? JSON.parse(n.payload_json) : n?.payload_json || {};
  } catch {
    payload = {};
  }
  const meta = n?.meta && typeof n.meta === 'object' ? n.meta : {};
  const key = String(n?.dedupe_key || n?.dedupeKey || '');
  const category = String(n?.category || '').toLowerCase();
  const fromKey = (prefix: string) => (key.startsWith(prefix) ? key.split(':')[1] : undefined);
  return {
    category,
    doseId: (payload.doseId || meta.doseId || fromKey('med:')) as string | undefined,
    vaccineId: (payload.vaccineId || meta.vaccineId || fromKey('vax:') || (category === 'vaccination' ? n?.ref_id : undefined)) as
      | string
      | undefined,
    childId: (payload.childId || meta.childId) as string | undefined,
    followUp: key.endsWith(':followup'),
    scheduledFor: (n?.scheduled_for || n?.created_at) as string | undefined,
  };
}

const istDate = (iso?: string) => {
  const ms = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(ms) ? new Date(ms + 330 * 60_000).toISOString().slice(0, 10) : null;
};

export async function findDose(doseId: string, hints: Array<string | undefined>) {
  const dates = [...new Set([...hints.map(istDate), getTodayIstDate()].filter(Boolean) as string[])];
  for (const date of dates) {
    const res = await apiRequest<{ doses: any[] }>(`/medicines/doses/today?date=${date}`);
    const hit = (res.doses || []).find((d) => d.id === doseId);
    if (hit) return hit;
  }
  return null;
}

async function findVaccine(vaccineId: string, childId?: string) {
  const childIds = childId
    ? [childId]
    : ((await apiRequest<{ children: any[] }>('/children')).children || []).map((c) => c.id);
  for (const cid of childIds) {
    const res = await apiRequest<any>(`/children/${cid}/vaccines`);
    const all = [...(res.governmentSchedule || []), ...(res.customVaccines || [])];
    const hit = all.find((v: any) => v.id === vaccineId);
    if (hit) return { ...hit, childId: cid };
  }
  return null;
}

/**
 * Opens one notification in full, with what can be done about it right there:
 * medicine -> Taken / Snooze / Skip (and Missed on a follow-up), vaccine -> mark given,
 * appointment -> open appointments. Shows the live status, so a dose already handled
 * elsewhere says so instead of offering stale buttons.
 */
export function NotificationDetailDialog({
  lang,
  notification,
  onClose,
  onOpen,
  onChanged,
}: {
  lang: Language;
  notification: any | null;
  onClose: () => void;
  onOpen: (target: NotificationTarget) => void;
  onChanged: () => void | Promise<void>;
}) {
  const { formatDate, formatTimeWithSlot, formatDateTime } = useDateTimePrefs();
  const profile = usePhaseProfile();
  const [{ loading, loadFailed, dose, vaccine, safetyMsg, snoozeTarget, skipTarget, missedTarget }, {
    loading: setLoading,
    loadFailed: setLoadFailed,
    dose: setDose,
    vaccine: setVaccine,
    safetyMsg: setSafetyMsg,
    snoozeTarget: setSnoozeTarget,
    skipTarget: setSkipTarget,
    missedTarget: setMissedTarget,
  }] = useFields(() => ({
    loading: false,
    loadFailed: false,
    dose: field<any | null>(null),
    vaccine: field<any | null>(null),
    safetyMsg: field<string | null>(null),
    snoozeTarget: field<any | null>(null),
    skipTarget: field<any | null>(null),
    missedTarget: field<any | null>(null),
  }));

  const refs = notification ? notificationRefs(notification) : null;

  const load = useCallback(async () => {
    if (!notification) return;
    const r = notificationRefs(notification);
    setLoading(true);
    setLoadFailed(false);
    try {
      if (r.category === 'medicine' && r.doseId) setDose(await findDose(r.doseId, [r.scheduledFor, notification.created_at]));
      if (r.category === 'vaccination' && r.vaccineId) setVaccine(await findVaccine(r.vaccineId, r.childId));
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [notification, setDose, setLoadFailed, setLoading, setVaccine]);

  useEffect(() => {
    setDose(null);
    setVaccine(null);
    setSafetyMsg(null);
    void load();
  }, [load, setDose, setSafetyMsg, setVaccine]);

  if (!notification || !refs) return null;

  const loc = formatLocalizedNotification(notification, lang, formatDate, (tm) => formatTimeWithSlot(tm, lang));
  const catLabel = translateCategoryLabel(lang, notification.category);
  const when = notification.created_at ? formatDateTime(String(notification.created_at)) : '';

  const doseOpen = dose && (dose.status === 'pending' || dose.status === 'snoozed');
  const vaccineOpen = vaccine && !vaccine.actualDate;

  const runDoseAction = async (
    action: DoseAction,
    opts?: { snoozeMinutes?: number; notes?: string; skipScope?: 'single' | 'today' | 'until_date'; skipUntilDate?: string; skipUntilTime?: string }
  ) => {
    if (!dose) return;
    const snoozeMins = action === 'snooze' ? (opts?.snoozeMinutes ?? (await getNotificationPrefs()).snoozeMinutes) : 15;
    const res = await apiRequest<{ safetyGuidance?: string; skippedIds?: string[] }>(`/medicines/doses/${dose.id}/action`, {
      method: 'POST',
      body: {
        action,
        snoozeMinutes: snoozeMins,
        ...(opts?.notes?.trim() ? { notes: opts.notes.trim() } : {}),
        ...(opts?.skipScope ? { skipScope: opts.skipScope } : {}),
        ...(opts?.skipUntilDate ? { skipUntilDate: opts.skipUntilDate } : {}),
        ...(opts?.skipUntilTime ? { skipUntilTime: opts.skipUntilTime } : {}),
      },
    });
    if (res.safetyGuidance) setSafetyMsg(res.safetyGuidance);
    await applyDoseActionToLocalNotification(dose, action, snoozeMins).catch(() => {});
    for (const extraId of res.skippedIds || []) {
      if (extraId !== dose.id) {
        await applyDoseActionToLocalNotification({ ...dose, id: extraId }, 'skip', snoozeMins).catch(() => {});
      }
    }
    await load();
    await onChanged();
  };

  const markVaccineGiven = async () => {
    if (!vaccine) return;
    await apiRequest(`/children/${vaccine.childId}/vaccines/${vaccine.id}/complete`, {
      method: 'POST',
      body: { actualDate: getTodayIstDate() },
    });
    await load();
    await onChanged();
  };

  const statusBadge = () => {
    const st = dose?.status || (vaccine ? (vaccine.actualDate ? 'given' : vaccine.status === 'missed' ? 'missed' : 'pending') : null);
    if (!st) return null;
    const label = st === 'given' ? t(lang, 'notifVaccineGiven') : t(lang, `status_${st}` as any) || String(st).toUpperCase();
    const tone = st === 'taken' || st === 'given' ? 'success' : st === 'missed' ? 'danger' : st === 'skipped' ? 'warning' : 'teal';
    return (
      <View style={styles.statusRow}>
        <Text style={styles.statusLabel}>{t(lang, 'notifStatusLabel')}</Text>
        <PillBadge label={label} tone={tone as any} />
      </View>
    );
  };

  const actionsFor = () => {
    if (loading) return <ActivityIndicator color={COLORS.deepTeal} style={{ marginVertical: 6 }} />;
    if (refs.category === 'medicine' && dose) {
      if (!doseOpen) return null;
      return (
        <>
          <PrimaryButton label={`✓ ${t(lang, 'taken')}`} onPress={() => runDoseAction('taken')} />
          <View style={styles.row}>
            <PrimaryButton label={t(lang, 'snooze')} tone="outline" onPress={() => setSnoozeTarget(dose)} style={styles.flex} />
            <PrimaryButton label={t(lang, 'skip')} tone="outline" onPress={() => setSkipTarget(dose)} style={styles.flex} />
            {refs.followUp ? (
              <PrimaryButton label={t(lang, 'missed')} tone="outline" onPress={() => setMissedTarget(dose)} style={styles.flex} />
            ) : null}
          </View>
        </>
      );
    }
    if (refs.category === 'vaccination' && vaccineOpen) {
      return <PrimaryButton label={`✓ ${t(lang, 'notifMarkVaccineGiven')}`} onPress={markVaccineGiven} />;
    }
    return null;
  };

  const openLink = () => {
    if (refs.category === 'medicine')
      return <PrimaryButton label={t(lang, 'openMedicinesTab')} tone="outline" onPress={() => onOpen({ tab: 'medicines', sub: 'today' })} />;
    // No link into a hidden module (the Child tab is off without a child)
    if (refs.category === 'vaccination' && isModuleVisible(profile, 'children'))
      return <PrimaryButton label={t(lang, 'openChildCareTab')} tone="outline" onPress={() => onOpen({ tab: 'children' })} />;
    if (refs.category === 'appointment')
      return (
        <PrimaryButton label={t(lang, 'openAppointmentsBtn')} tone="outline" onPress={() => onOpen({ tab: 'medicines', sub: 'appointments' })} />
      );
    return null;
  };

  const handled = !loading && ((dose && !doseOpen) || (vaccine && !vaccineOpen));
  const subDialogOpen = Boolean(snoozeTarget || skipTarget || missedTarget);

  return (
    <>
      <FormModal
        visible={!subDialogOpen}
        onRequestClose={onClose}
        header={<DialogHeader title={loc.title} subtitle={[catLabel, when].filter(Boolean).join(' • ')} />}
        footer={
          <View style={{ gap: 10 }}>
            {actionsFor()}
            {openLink()}
            <PrimaryButton label={t(lang, 'close')} tone="cancel" onPress={onClose} />
          </View>
        }
      >
        <View style={styles.bodyRow}>
          <Image source={illustration(refs.category)} style={styles.illus} resizeMode="cover" />
          <Text style={styles.body}>{loc.body}</Text>
        </View>
        {statusBadge()}
        {handled ? <InfoNotice text={t(lang, 'notifAlreadyHandled')} /> : null}
        {loadFailed ? <InfoNotice text={t(lang, 'notifLoadFailed')} tone="warning" /> : null}
        {safetyMsg ? <InfoNotice text={safetyMsg} tone="warning" /> : null}
      </FormModal>

      <DoseActionModals
        lang={lang}
        snoozeTarget={snoozeTarget}
        skipTarget={skipTarget}
        missedTarget={missedTarget}
        onCloseSnooze={() => setSnoozeTarget(null)}
        onCloseSkip={() => setSkipTarget(null)}
        onCloseMissed={() => setMissedTarget(null)}
        onConfirmSnooze={async (_d, minutes) => {
          setSnoozeTarget(null);
          await runDoseAction('snooze', { snoozeMinutes: minutes });
        }}
        onConfirmSkip={async (_d, reason, opts) => {
          setSkipTarget(null);
          await runDoseAction('skip', { notes: reason, ...opts });
        }}
        onConfirmMissed={async (_d, reason) => {
          setMissedTarget(null);
          await runDoseAction('missed', { notes: reason });
        }}
      />
    </>
  );
}

function illustration(category: string) {
  if (category === 'medicine') return ILLUSTRATIONS.medicine;
  if (category === 'vaccination') return ILLUSTRATIONS.childCare;
  if (category === 'appointment') return ILLUSTRATIONS.doctorAvatar;
  return ILLUSTRATIONS.heroMotherBaby;
}

const styles = StyleSheet.create({
  bodyRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginBottom: 12 },
  illus: { width: 56, height: 56, borderRadius: 14, backgroundColor: COLORS.softAqua },
  body: { flex: 1, fontSize: 14, lineHeight: 21, color: COLORS.ink },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  statusLabel: { fontSize: 13, fontWeight: '700', color: COLORS.inkMuted },
  row: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
});
