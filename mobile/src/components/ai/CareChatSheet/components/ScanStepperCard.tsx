import { useFields, field } from '../../../../stores/useFields';
import React, { useRef } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { MedicineDraftData, PendingDraft } from '../../../../ai/actions/draftTypes';
import { medicineBodyFromDraft, medicineDraftProblem } from '../../../../ai/actions/saveMedicines';
import { openAppPage } from '../../../../ai/store';
import { invalidateHealthSnapshot } from '../../../../ai/tools/snapshot';
import { apiRequest } from '../../../../api/client';
import { diffDays } from '@shared/dateUtils';
import { t, translateFoodInstruction, type Language } from '../../../../i18n/translations';
import { scheduleUpcomingMedicineDoses } from '../../../../services/localNotifications';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../../../theme';
import { draftCardStyles, MedicineDetailsEditor } from './ActionPreviewCard';
import { DraftOwnerChips } from './DraftOwnerChips';
import { ScanSourceStrip } from '../../ScanStudio/ScanSourceStrip';
import { medicineSummaryParts } from '../../../../utils/doseDisplay';

/** Time-of-day chips and the reminder time each one sets (same times the parser uses). */
const SLOTS = [
  { key: 'slotMorning', time: '08:00' },
  { key: 'slotAfternoon', time: '14:00' },
  { key: 'slotEvening', time: '18:00' },
  { key: 'slotNight', time: '21:00' },
] as const;
const MAX_SLOTS = 3;

const DAILY: MedicineDraftData['frequencyType'][] = ['once_daily', 'twice_daily', 'three_times_daily'];
/** Picking times changes how many a day, but never turns a weekly or alternate-day medicine daily */
const freqFor = (n: number, current: MedicineDraftData['frequencyType']): MedicineDraftData['frequencyType'] =>
  current && !DAILY.includes(current) ? current : n >= 3 ? 'three_times_daily' : n === 2 ? 'twice_daily' : 'once_daily';

/**
 * Several medicines from one scan, one at a time ("1 of 7"): check the name, pick when to take
 * it, then Save & Next or Skip. Nothing is written until Save & Finish, which saves every
 * confirmed medicine together in one write (/medicines/batch), so the list is never half added.
 */
export function ScanStepperCard({
  drafts,
  lang,
  onUpdate,
}: {
  drafts: PendingDraft[];
  lang: Language;
  onUpdate: (next: PendingDraft) => void;
}) {
  const [{ idx }, { idx: setIdx }] = useFields(() => ({ idx: Math.max(0, drafts.findIndex((d) => d.status === 'pending')) }));
  /** Decision per draft id: confirmed in the stepper or skipped. */
  const [{ decided, err, saving }, { decided: setDecided, err: setErr, saving: setSaving }] = useFields(() => ({ decided: field<Record<string, 'ok' | 'skip'>>({}), err: '', saving: false }));
  /** Full details open for the current medicine */
  const [{ editingDetails }, { editingDetails: setEditingDetails }] = useFields(() => ({ editingDetails: false }));
  const busy = useRef(false);

  const total = drafts.length;
  const done = drafts.every((d) => d.status !== 'pending');
  if (done) {
    const added = drafts.filter((d) => d.status === 'added').length;
    // After Save & Finish: a short list of what was added and what was skipped
    return (
      <View style={styles.card}>
        <Text style={styles.headerTitle}>{t(lang, 'scanStepDoneTitle')}</Text>
        <Text style={styles.meta}>
          {added} {t(lang, 'scanStepAdded')} {'/'} {total - added} {t(lang, 'scanStepSkipped')}
        </Text>
        <View style={styles.headerDivider} />
        {added > 0 && (
          <TouchableOpacity
            onPress={() => openAppPage('medList')}
            style={[styles.btn, styles.btnPrimary]}
            accessibilityRole="button"
          >
            <Ionicons name="open-outline" size={16} color="#FFFFFF" />
            <Text style={styles.btnPrimaryTxt}>{t(lang, 'redirectOpen').replace('{page}', t(lang, 'allMedicinesTab'))}</Text>
          </TouchableOpacity>
        )}
        {drafts.map((d) => (
          <View key={d.id} style={st.doneRow}>
            <Ionicons
              name={d.status === 'added' ? 'checkmark-circle' : 'remove-circle-outline'}
              size={16}
              color={d.status === 'added' ? PALETTE.success.dark : PALETTE.grey[500]}
            />
            <Text style={styles.meta} numberOfLines={1}>
              {d.medicine?.medicineName || '—'} • {t(lang, d.status === 'added' ? 'scanStepAdded' : 'scanStepSkipped')}
            </Text>
          </View>
        ))}
      </View>
    );
  }

  const draft = drafts[Math.min(idx, total - 1)];
  const m = draft.medicine!;
  const lowOcr = Boolean(draft.warnings?.includes('low_ocr'));
  const isLast = idx >= total - 1;

  const setMed = (patch: Partial<MedicineDraftData>, extra?: Partial<PendingDraft>) =>
    onUpdate({ ...draft, ...extra, medicine: { ...m, ...patch } });

  const toggleSlot = (time: string) => {
    const has = m.reminderTimes.includes(time);
    if (!has && m.reminderTimes.length >= MAX_SLOTS) return;
    const times = (has ? m.reminderTimes.filter((x) => x !== time) : [...m.reminderTimes, time]).sort();
    setMed(
      { reminderTimes: times, frequencyType: freqFor(times.length, m.frequencyType) },
      { warnings: draft.warnings?.filter((w) => w !== 'missing_time') }
    );
  };

  const finish = async (nextDecided: Record<string, 'ok' | 'skip'>) => {
    if (busy.current) return;
    const toSave = drafts.filter((d) => d.status === 'pending' && nextDecided[d.id] === 'ok');
    busy.current = true;
    setSaving(true);
    try {
      if (toSave.length) {
        const res = await apiRequest<{ medicines: { medicine: any; upcomingDoses: any[] }[] }>('/medicines/batch', {
          method: 'POST',
          body: { medicines: toSave.map((d) => medicineBodyFromDraft(d.medicine!)) },
        });
        for (const r of res.medicines || []) {
          await scheduleUpcomingMedicineDoses(r.medicine, r.upcomingDoses).catch(() => {});
        }
        invalidateHealthSnapshot();
      }
      drafts.forEach((d) => {
        if (d.status !== 'pending') return;
        onUpdate({ ...d, status: nextDecided[d.id] === 'ok' ? 'added' : 'cancelled', warnings: undefined });
      });
    } catch (e: any) {
      setErr(e?.message || t(lang, 'errSaveEntry'));
      busy.current = false;
    } finally {
      setSaving(false);
    }
  };

  const advance = (decision: 'ok' | 'skip') => {
    setErr('');
    if (decision === 'ok') {
      // The stepper answers the timing itself, so open questions do not block this card
      const problem = medicineDraftProblem({ ...draft, asks: [] });
      if (problem) {
        setErr(
          t(
            lang,
            problem === 'low_ocr'
              ? 'draftLowOcrName'
              : problem === 'times'
                ? 'scanStepPickTime'
                : problem === 'quantity'
                  ? ('scanQtyFix' as any)
                  : 'errMedicineNameRequired'
          )
        );
        return;
      }
      if (draft.asks?.length) onUpdate({ ...draft, asks: [] });
    }
    const next = { ...decided, [draft.id]: decision };
    setDecided(next);
    if (isLast) void finish(next);
    else {
      setEditingDetails(false);
      setIdx(idx + 1);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>{t(lang, 'scanStepTitle')}</Text>
        <Text style={st.counter}>
          {idx + 1} {t(lang, 'scanStepOf')} {total}
        </Text>
      </View>
      <Text style={styles.meta}>{t(lang, 'scanReviewSub')}</Text>
      <View style={styles.headerDivider} />
      <View style={st.track}>
        <View style={[st.fill, { width: `${((idx + 1) / total) * 100}%` }]} />
      </View>

      {/* The line on the photo this card was read from, to check against */}
      {draft.scanSource ? <ScanSourceStrip source={draft.scanSource} lang={lang} /> : null}
      <TextInput
        value={m.medicineName}
        onChangeText={(v) => setMed({ medicineName: v }, { warnings: draft.warnings?.filter((w) => w !== 'low_ocr') })}
        style={[styles.input, st.name, lowOcr && { borderColor: PALETTE.warning.main }]}
        accessibilityLabel={t(lang, 'medicineName')}
      />
      <DraftOwnerChips lang={lang} medicine={m} onChange={(next) => setMed(next)} />
      {lowOcr ? (
        <View style={st.warnRow}>
          <View style={st.lowBadge}>
            <Ionicons name="alert-circle-outline" size={13} color={PALETTE.warning.darker} />
            <Text style={st.lowBadgeTxt}>{t(lang, 'scanStepLowConfidence')}</Text>
          </View>
          <TouchableOpacity
            onPress={() => onUpdate({ ...draft, warnings: draft.warnings?.filter((w) => w !== 'low_ocr') })}
            style={styles.miniChip}
            accessibilityRole="button"
          >
            <Text style={styles.miniChipTxt}>✓ {t(lang, 'draftLowOcrNameOk')}</Text>
          </TouchableOpacity>
        </View>
      ) : null}
      {/* Strength, then the rest of the details read from the slip, all editable */}
      <View style={styles.inlineRow}>
        <TextInput
          value={m.strengthUnknown ? '' : m.strength}
          onChangeText={(v) => setMed({ strength: v, strengthUnknown: false })}
          placeholder="5 mg"
          style={[styles.input, { flex: 1 }, m.strengthUnknown && { opacity: 0.45 }]}
          accessibilityLabel={t(lang, 'draftStrength')}
        />
        <TouchableOpacity
          onPress={() => setMed({ strengthUnknown: !m.strengthUnknown, strength: !m.strengthUnknown ? "Don't know" : '' })}
          style={[styles.miniChip, m.strengthUnknown && styles.miniChipActive]}
          accessibilityRole="button"
        >
          <Text style={m.strengthUnknown ? styles.miniChipTxtActive : styles.miniChipTxt}>{t(lang, 'strengthDontKnow')}</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.detailLabel}>{t(lang, 'scanStepWhen')}</Text>
      <View style={styles.timesWrap}>
        {SLOTS.map((s) => {
          const on = m.reminderTimes.includes(s.time);
          return (
            <TouchableOpacity
              key={s.time}
              onPress={() => toggleSlot(s.time)}
              style={[styles.miniChip, on && styles.miniChipActive]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
            >
              <Text style={on ? styles.miniChipTxtActive : styles.miniChipTxt}>{t(lang, s.key)}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {editingDetails ? (
        <MedicineDetailsEditor lang={lang} med={m} onChange={(next) => setMed(next)} timesChosenElsewhere showExtras />
      ) : (
        // Everything read from the slip (or defaulted) in one line; Edit details changes it
        <Text style={styles.meta}>
          {[
            translateFoodInstruction(lang, m.foodInstruction),
            // "1 Injection", not "Injection • Injection • 1 Injections"
            ...medicineSummaryParts(lang, { ...m, displayForm: m.form }),
            `${Math.max(1, diffDays(m.startDate, m.endDate) + 1)} ${t(lang, 'daysWord')}`,
          ]
            .filter(Boolean)
            .join(' • ')}
        </Text>
      )}
      <TouchableOpacity
        onPress={() => setEditingDetails((e) => !e)}
        style={[styles.btn, styles.btnOutline, { alignSelf: 'flex-start', marginTop: 4 }]}
        accessibilityRole="button"
      >
        <Ionicons name={editingDetails ? 'checkmark' : 'create-outline'} size={14} color={COLORS.deepTeal} />
        <Text style={styles.btnOutlineTxt}>{editingDetails ? t(lang, 'done') : t(lang, 'editDetailsBtn')}</Text>
      </TouchableOpacity>

      {err ? <Text style={styles.errTxt}>{err}</Text> : null}

      <View style={styles.actions}>
        {idx > 0 ? (
          <TouchableOpacity onPress={() => {
            setEditingDetails(false);
            setIdx(idx - 1);
          }} disabled={saving} style={[styles.btn, styles.btnCancel]} accessibilityRole="button">
            <Text style={styles.btnCancelTxt}>← {t(lang, 'back')}</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity onPress={() => advance('skip')} disabled={saving} style={[styles.btn, styles.btnOutline]} accessibilityRole="button">
          <Text style={styles.btnOutlineTxt}>{t(lang, 'skip')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => advance('ok')}
          disabled={saving}
          style={[styles.btn, styles.btnPrimary, saving && { opacity: 0.6 }]}
          accessibilityRole="button"
        >
          <Text style={styles.btnPrimaryTxt}>
            {saving ? t(lang, 'loading') : isLast ? t(lang, 'scanStepFinish') : `${t(lang, 'scanStepNext')} →`}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = draftCardStyles;

const st = StyleSheet.create({
  counter: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: PALETTE.grey[700] },
  track: { height: 4, borderRadius: 2, backgroundColor: PALETTE.grey[200], overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2, backgroundColor: COLORS.deepTeal },
  name: { fontFamily: FONT_FAMILY.bold, fontSize: 14 },
  warnRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  lowBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    backgroundColor: PALETTE.warning.lighter,
  },
  lowBadgeTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 11, color: PALETTE.warning.darker },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
