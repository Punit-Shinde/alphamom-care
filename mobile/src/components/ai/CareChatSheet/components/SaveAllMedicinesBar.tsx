import React, { useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { PendingDraft } from '../../../../ai/actions/draftTypes';
import {
  medicineBodyFromDraft,
  medicineDraftProblem,
  pendingMedicineDrafts,
  type MedicineDraftProblem,
} from '../../../../ai/actions/saveMedicines';
import { invalidateHealthSnapshot } from '../../../../ai/tools/snapshot';
import { apiRequest } from '../../../../api/client';
import { t, type Language } from '../../../../i18n/translations';
import { scheduleUpcomingMedicineDoses } from '../../../../services/localNotifications';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../../../theme';

const PROBLEM_KEY: Record<MedicineDraftProblem, 'draftLowOcrName' | 'errMedicineNameRequired' | 'draftMissingTimeHint' | 'draftAnswerQuestions'> = {
  low_ocr: 'draftLowOcrName',
  name: 'errMedicineNameRequired',
  times: 'draftMissingTimeHint',
  questions: 'draftAnswerQuestions',
};

/**
 * "Save all" under a scanned prescription with several medicines. Every card is checked first;
 * if one still needs attention nothing is saved, and the message says which one. Otherwise all
 * are written together in one save, so the list is never left half added.
 */
export function SaveAllMedicinesBar({
  drafts,
  lang,
  onUpdate,
}: {
  drafts: PendingDraft[] | undefined;
  lang: Language;
  onUpdate: (next: PendingDraft) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const busy = useRef(false);
  const pending = pendingMedicineDrafts(drafts);
  if (pending.length < 2) return null;

  const saveAll = async () => {
    if (busy.current) return;
    setErr('');
    const all = pendingMedicineDrafts(drafts);
    for (let i = 0; i < all.length; i++) {
      const problem = medicineDraftProblem(all[i]);
      if (problem) {
        const pos = (drafts ?? []).indexOf(all[i]) + 1;
        setErr(`${t(lang, 'draftMedicineNo')} ${pos} (${all[i].medicine!.medicineName || '—'}): ${t(lang, PROBLEM_KEY[problem])}`);
        return;
      }
    }
    busy.current = true;
    setSaving(true);
    try {
      const res = await apiRequest<{ medicines: { medicine: any; upcomingDoses: any[] }[] }>('/medicines/batch', {
        method: 'POST',
        body: { medicines: all.map((d) => medicineBodyFromDraft(d.medicine!)) },
      });
      for (const r of res.medicines || []) {
        await scheduleUpcomingMedicineDoses(r.medicine, r.upcomingDoses).catch(() => {});
      }
      invalidateHealthSnapshot();
      all.forEach((d) => onUpdate({ ...d, status: 'added', warnings: undefined }));
    } catch (e: any) {
      setErr(e?.message || t(lang, 'errSaveEntry'));
      busy.current = false;
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.wrap}>
      {err ? <Text style={styles.err}>{err}</Text> : null}
      <TouchableOpacity
        onPress={saveAll}
        disabled={saving}
        accessibilityRole="button"
        style={[styles.btn, saving && { opacity: 0.6 }]}
      >
        <Ionicons name="checkmark-done" size={16} color="#FFFFFF" />
        <Text style={styles.btnTxt}>
          {saving ? t(lang, 'loading') : `${t(lang, 'draftSaveAll')} (${pending.length})`}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 10, gap: 6 },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.deepTeal,
    paddingHorizontal: 16,
  },
  btnTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 14, color: '#FFFFFF' },
  err: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12.5, color: PALETTE.error.dark },
});
