import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { PendingDraft } from '../../../../ai/actions/draftTypes';
import { invalidateHealthSnapshot } from '../../../../ai/tools/snapshot';
import { apiRequest } from '../../../../api/client';
import { t, translateFoodInstruction, translateRouteOfAdmin, type Language } from '../../../../i18n/translations';
import { useDateTimePrefs } from '../../../../preferences/dateTimePrefs';
import { scheduleUpcomingMedicineDoses } from '../../../../services/localNotifications';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../../../theme';
import { ClockPickerModal } from '../../../DateTimePickers';

export function ActionPreviewCard({
  draft,
  lang,
  onUpdate,
}: {
  draft: PendingDraft;
  lang: Language;
  onUpdate: (next: PendingDraft) => void;
}) {
  const { formatDate, formatTimeWithSlot } = useDateTimePrefs();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [clockOpen, setClockOpen] = useState(false);

  const isDone = draft.status !== 'pending';

  const confirmAndSave = async () => {
    if (isDone || saving) return;
    setErr('');

    try {
      setSaving(true);
      if (draft.kind === 'medicine' && draft.medicine) {
        const m = draft.medicine;
        if (!m.medicineName.trim()) {
          setErr('Medicine name is required.');
          setSaving(false);
          return;
        }
        const minTimes = m.frequencyType === 'twice_daily' ? 2 : m.frequencyType === 'three_times_daily' ? 3 : 1;
        if (m.reminderTimes.length < minTimes) {
          setErr(t(lang, 'draftMissingTimeHint'));
          setSaving(false);
          return;
        }
        const res = await apiRequest<{ upcomingDoses: any[]; medicine: any }>('/medicines', {
          method: 'POST',
          body: {
            medicineName: m.medicineName.trim(),
            strength: m.strengthUnknown ? "Don't know" : m.strength.trim() || "Don't know",
            form: m.form,
            quantityValue: m.quantityValue || '1',
            quantityUnit: m.quantityUnit || m.form,
            startDate: m.startDate,
            endDate: m.endDate,
            foodInstruction: m.foodInstruction,
            frequencyType: m.frequencyType,
            frequencyConfig: {},
            reminderTimes: m.reminderTimes,
            routeOfAdministration: m.routeOfAdministration || '',
            doctorName: m.doctorName || '',
            notes: m.notes || '',
            forMemberType: m.forMemberType || 'self',
          },
        });
        await scheduleUpcomingMedicineDoses(res.medicine, res.upcomingDoses).catch(() => {});
      } else if (draft.kind === 'note' && draft.note) {
        const n = draft.note;
        if (!n.content.trim()) {
          setErr('Note details are required.');
          setSaving(false);
          return;
        }
        await apiRequest('/notes', {
          method: 'POST',
          body: {
            category: n.category,
            date: n.date,
            moodTag: n.moodTag,
            title: n.title,
            content: n.content.trim(),
          },
        });
      } else if (draft.kind === 'period' && draft.period) {
        const p = draft.period;
        await apiRequest('/fertility/cycles', {
          method: 'POST',
          body: {
            startDate: p.startDate,
            endDate: p.endDate || null,
            flowIntensity: p.flowIntensity,
            symptoms: p.symptoms,
            notes: p.notes,
          },
        });
      } else if (draft.kind === 'health' && draft.health) {
        const h = draft.health;
        await apiRequest('/health-records', {
          method: 'POST',
          body: {
            date: h.date,
            weightKg: h.weightKg,
            bloodPressure: h.bloodPressure,
            bloodSugar: h.bloodSugar,
            notes: h.notes,
          },
        });
      } else if (draft.kind === 'appointment' && draft.appointment) {
        const a = draft.appointment;
        await apiRequest('/appointments', {
          method: 'POST',
          body: {
            appointmentType: a.appointmentType || 'Gynecologist',
            doctorName: a.doctorName,
            clinicOrHospital: a.clinicOrHospital,
            appointmentDate: a.appointmentDate,
            appointmentTime: a.appointmentTime,
            purpose: a.purpose,
            notes: a.notes,
          },
        });
      }
      invalidateHealthSnapshot();
      setEditing(false);
      onUpdate({ ...draft, status: 'added', warnings: undefined });
    } catch (e: any) {
      setErr(e?.message || 'Failed to save entry.');
    } finally {
      setSaving(false);
    }
  };

  const titleLabel =
    draft.kind === 'medicine'
      ? t(lang, 'mod_medicines')
      : draft.kind === 'note'
        ? t(lang, 'careNotesTitle')
        : draft.kind === 'period'
          ? t(lang, 'sub_fertility')
          : draft.kind === 'health'
            ? t(lang, 'globalHealthTitle')
            : t(lang, 'appointmentsTitle');

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>
          {t(lang, 'draftPreviewTitle')} • {titleLabel}
        </Text>
        {draft.status === 'added' ? (
          <View style={[styles.badge, { backgroundColor: PALETTE.success.lighter }]}>
            <Text style={[styles.badgeTxt, { color: PALETTE.success.darker }]}>✓ {t(lang, 'draftAddedBadge')}</Text>
          </View>
        ) : draft.status === 'cancelled' ? (
          <View style={[styles.badge, { backgroundColor: PALETTE.grey[200] }]}>
            <Text style={[styles.badgeTxt, { color: PALETTE.grey[700] }]}>{t(lang, 'draftCancelledBadge')}</Text>
          </View>
        ) : null}
      </View>

      {draft.kind === 'medicine' && draft.medicine ? (
        <View style={styles.body}>
          {editing ? (
            <>
              <TextInput
                value={draft.medicine.medicineName}
                onChangeText={(v) =>
                  onUpdate({ ...draft, medicine: { ...draft.medicine!, medicineName: v } })
                }
                placeholder={t(lang, 'medicineName')}
                style={styles.input}
              />
              <View style={styles.inlineRow}>
                <TextInput
                  value={draft.medicine.strengthUnknown ? '' : draft.medicine.strength}
                  editable={!draft.medicine.strengthUnknown}
                  onChangeText={(v) =>
                    onUpdate({ ...draft, medicine: { ...draft.medicine!, strength: v, strengthUnknown: false } })
                  }
                  placeholder="5 mg"
                  style={[styles.input, { flex: 1 }, draft.medicine.strengthUnknown && { opacity: 0.45 }]}
                />
                <TouchableOpacity
                  onPress={() =>
                    onUpdate({
                      ...draft,
                      medicine: {
                        ...draft.medicine!,
                        strengthUnknown: !draft.medicine!.strengthUnknown,
                        strength: !draft.medicine!.strengthUnknown ? "Don't know" : '',
                      },
                    })
                  }
                  style={[styles.miniChip, draft.medicine.strengthUnknown && styles.miniChipActive]}
                >
                  <Text style={[styles.miniChipTxt, draft.medicine.strengthUnknown && styles.miniChipTxtActive]}>
                    {t(lang, 'strengthDontKnow')}
                  </Text>
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <Text style={styles.mainVal}>
              {draft.medicine.medicineName} ({draft.medicine.strengthUnknown ? t(lang, 'strengthDontKnow') : draft.medicine.strength})
            </Text>
          )}
          <Text style={styles.meta}>
            {draft.medicine.quantityValue} {draft.medicine.quantityUnit} • {draft.medicine.form}
            {draft.medicine.routeOfAdministration
              ? ` • ${translateRouteOfAdmin(lang, draft.medicine.routeOfAdministration)}`
              : ''}
          </Text>
          <Text style={styles.meta}>
            {translateFoodInstruction(lang, draft.medicine.foodInstruction)} • {formatDate(draft.medicine.startDate)} → {formatDate(draft.medicine.endDate)}
          </Text>
          {draft.medicine.doctorName ? (
            <Text style={styles.meta}>
              {t(lang, 'doctorName')}: Dr. {draft.medicine.doctorName}
            </Text>
          ) : null}

          <View style={styles.timesWrap}>
            {draft.medicine.reminderTimes.map((rt) => (
              <TouchableOpacity
                key={rt}
                disabled={isDone}
                onPress={() =>
                  onUpdate({
                    ...draft,
                    medicine: {
                      ...draft.medicine!,
                      reminderTimes: draft.medicine!.reminderTimes.filter((x) => x !== rt),
                    },
                  })
                }
                style={[styles.miniChip, styles.miniChipActive]}
              >
                <Text style={styles.miniChipTxtActive}>{formatTimeWithSlot(rt, lang)} {!isDone ? '✕' : ''}</Text>
              </TouchableOpacity>
            ))}
            {!isDone ? (
              <TouchableOpacity onPress={() => setClockOpen(true)} style={styles.miniChip}>
                <Text style={styles.miniChipTxt}>+ {t(lang, 'addTime')}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          {!isDone && draft.medicine.reminderTimes.length === 0 ? (
            <Text style={styles.warnTxt}>{t(lang, 'draftMissingTimeHint')}</Text>
          ) : null}
        </View>
      ) : null}

      {draft.kind === 'note' && draft.note ? (
        <View style={styles.body}>
          <Text style={styles.meta}>{formatDate(draft.note.date)} • {draft.note.category}</Text>
          {editing ? (
            <TextInput
              value={draft.note.content}
              onChangeText={(v) => onUpdate({ ...draft, note: { ...draft.note!, content: v } })}
              multiline
              style={styles.input}
            />
          ) : (
            <Text style={styles.mainVal}>{draft.note.content}</Text>
          )}
        </View>
      ) : null}

      {draft.kind === 'period' && draft.period ? (
        <View style={styles.body}>
          <Text style={styles.mainVal}>{t(lang, 'periodStartDateReq').replace(' *', '')}: {formatDate(draft.period.startDate)}</Text>
          {draft.period.flowIntensity ? <Text style={styles.meta}>{t(lang, 'periodFlowLabel')}: {draft.period.flowIntensity}</Text> : null}
          {draft.period.symptoms.length > 0 ? <Text style={styles.meta}>{draft.period.symptoms.join(', ')}</Text> : null}
        </View>
      ) : null}

      {draft.kind === 'health' && draft.health ? (
        <View style={styles.body}>
          <Text style={styles.mainVal}>{formatDate(draft.health.date)}</Text>
          <Text style={styles.meta}>
            {t(lang, 'weightKgLabel')}: {draft.health.weightKg || '—'} • {t(lang, 'bloodPressureLabel')}: {draft.health.bloodPressure || '—'} • {t(lang, 'bloodSugarLabel')}: {draft.health.bloodSugar || '—'}
          </Text>
        </View>
      ) : null}

      {draft.kind === 'appointment' && draft.appointment ? (
        <View style={styles.body}>
          <Text style={styles.mainVal}>Dr. {draft.appointment.doctorName}</Text>
          <Text style={styles.meta}>
            {formatDate(draft.appointment.appointmentDate)} • {formatTimeWithSlot(draft.appointment.appointmentTime, lang)}
          </Text>
        </View>
      ) : null}

      {err ? <Text style={styles.errTxt}>{err}</Text> : null}

      {!isDone ? (
        <View style={styles.actions}>
          <TouchableOpacity
            onPress={() => setEditing((e) => !e)}
            style={[styles.btn, styles.btnOutline]}
          >
            <Ionicons name="create-outline" size={14} color={COLORS.deepTeal} />
            <Text style={styles.btnOutlineTxt}>{editing ? t(lang, 'done') : t(lang, 'draftEditBtn')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => onUpdate({ ...draft, status: 'cancelled' })}
            style={[styles.btn, styles.btnCancel]}
          >
            <Text style={styles.btnCancelTxt}>{t(lang, 'draftCancelBtn')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            disabled={saving}
            onPress={confirmAndSave}
            style={[styles.btn, styles.btnPrimary]}
          >
            <Text style={styles.btnPrimaryTxt}>{saving ? t(lang, 'loading') : t(lang, 'draftConfirmAdd')}</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <ClockPickerModal
        visible={clockOpen}
        value="09:00"
        title={t(lang, 'addTime')}
        onSelect={(hhmm) => {
          if (draft.medicine && !draft.medicine.reminderTimes.includes(hhmm)) {
            onUpdate({
              ...draft,
              medicine: {
                ...draft.medicine,
                reminderTimes: [...draft.medicine.reminderTimes, hhmm].sort(),
              },
            });
            setErr('');
          }
        }}
        onClose={() => setClockOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.md,
    borderWidth: 1.5,
    borderColor: COLORS.aquaBorder,
    padding: 12,
    gap: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  headerTitle: {
    fontFamily: FONT_FAMILY.extraBold,
    fontSize: 12,
    color: COLORS.deepTeal,
    flex: 1,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADII.pill,
  },
  badgeTxt: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 11,
  },
  body: { gap: 4 },
  mainVal: { fontFamily: FONT_FAMILY.bold, fontSize: 14, color: COLORS.ink },
  meta: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: PALETTE.grey[700] },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  input: {
    borderWidth: 1,
    borderColor: PALETTE.grey[300],
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13,
    color: COLORS.ink,
    backgroundColor: PALETTE.grey[50],
  },
  timesWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  miniChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    backgroundColor: COLORS.softAqua,
  },
  miniChipActive: {
    backgroundColor: COLORS.deepTeal,
    borderColor: COLORS.deepTeal,
  },
  miniChipTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 11.5, color: COLORS.deepTeal },
  miniChipTxtActive: { fontFamily: FONT_FAMILY.bold, fontSize: 11.5, color: '#FFFFFF' },
  warnTxt: { fontFamily: FONT_FAMILY.semiBold, fontSize: 11.5, color: PALETTE.warning.darker, marginTop: 2 },
  errTxt: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: PALETTE.error.darker },
  actions: { flexDirection: 'row', gap: 6, marginTop: 4 },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: RADII.sm,
  },
  btnOutline: { borderWidth: 1, borderColor: COLORS.deepTeal, backgroundColor: '#F0F8FF' },
  btnOutlineTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.deepTeal },
  btnCancel: { backgroundColor: PALETTE.grey[200] },
  btnCancelTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: PALETTE.grey[700] },
  btnPrimary: { flex: 1, backgroundColor: COLORS.deepTeal },
  btnPrimaryTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: '#FFFFFF' },
});
