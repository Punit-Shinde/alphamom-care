import React, { useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { diffDays, addDays } from '@shared/dateUtils';
import { DRAFT_LIMITS, defaultTimesForFrequency } from '../../../../ai/actions/draftParser';
import type { MedicineDraftData, PendingDraft } from '../../../../ai/actions/draftTypes';
import { invalidateHealthSnapshot } from '../../../../ai/tools/snapshot';
import { apiRequest } from '../../../../api/client';
import { t, translateFoodInstruction, translateRouteOfAdmin, type Language } from '../../../../i18n/translations';
import { useDateTimePrefs } from '../../../../preferences/dateTimePrefs';
import { scheduleUpcomingMedicineDoses } from '../../../../services/localNotifications';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../../../theme';
import { useVoiceDictation, VoiceMicButton } from '../../../CommonUI';
import { CalendarPickerModal, ClockPickerModal } from '../../../DateTimePickers';

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s);

const MED_FREQS: MedicineDraftData['frequencyType'][] = ['once_daily', 'twice_daily', 'three_times_daily'];
const MED_FOODS: MedicineDraftData['foodInstruction'][] = ['before_food', 'after_food', 'no_instruction'];
const MED_FORMS: MedicineDraftData['form'][] = ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Drops'];
const UNIT_FOR_FORM: Record<string, string> = {
  Tablet: 'Tablet',
  Capsule: 'Capsules',
  Syrup: 'ml',
  Injection: 'Injections',
  Drops: 'Drops',
};
const ROUTE_FOR_FORM: Record<string, string> = { Injection: 'injection', Drops: 'eye_ear_nose_drops' };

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
  /** Set at once on the first tap: state only changes on the next render, so two quick taps would both save. */
  const savingRef = useRef(false);
  const [err, setErr] = useState('');
  /** Which picker is open: a medicine reminder time, the appointment time, or the entry's date. */
  const [picker, setPicker] = useState<null | 'medTime' | 'apptTime' | 'date'>(null);

  const isDone = draft.status !== 'pending';

  /** The one date each kind of entry has; the parser guesses it, the user can change it here. */
  const entryDate =
    draft.period?.startDate ?? draft.health?.date ?? draft.appointment?.appointmentDate ?? draft.note?.date ?? draft.medicine?.startDate ?? '';
  const setEntryDate = (iso: string) => {
    setErr('');
    if (draft.kind === 'period' && draft.period) onUpdate({ ...draft, period: { ...draft.period, startDate: iso } });
    else if (draft.kind === 'health' && draft.health) onUpdate({ ...draft, health: { ...draft.health, date: iso } });
    else if (draft.kind === 'appointment' && draft.appointment)
      onUpdate({ ...draft, appointment: { ...draft.appointment, appointmentDate: iso } });
    else if (draft.kind === 'note' && draft.note) onUpdate({ ...draft, note: { ...draft.note, date: iso } });
    else if (draft.kind === 'medicine' && draft.medicine) {
      // Moving the start keeps the same number of days
      const span = diffDays(draft.medicine.startDate, draft.medicine.endDate);
      onUpdate({ ...draft, medicine: { ...draft.medicine, startDate: iso, endDate: addDays(iso, Math.max(0, span)) } });
    }
  };
  /** Free text kept with the entry, editable for the kinds that store it. */
  const extraNotes = draft.period?.notes ?? draft.health?.notes ?? draft.appointment?.notes;
  const setExtraNotes = (v: string) => {
    if (draft.period) onUpdate({ ...draft, period: { ...draft.period, notes: v } });
    else if (draft.health) onUpdate({ ...draft, health: { ...draft.health, notes: v } });
    else if (draft.appointment) onUpdate({ ...draft, appointment: { ...draft.appointment, notes: v } });
  };
  const fail = (msg: string) => {
    setErr(msg);
    setEditing(true);
  };

  const confirmAndSave = async () => {
    if (isDone || savingRef.current) return;
    savingRef.current = true;
    setErr('');
    let saved = false;

    try {
      setSaving(true);
      if (draft.kind === 'medicine' && draft.medicine) {
        const m = draft.medicine;
        if (!m.medicineName.trim()) return fail(t(lang, 'errMedicineNameRequired'));
        const minTimes = m.frequencyType === 'twice_daily' ? 2 : m.frequencyType === 'three_times_daily' ? 3 : 1;
        if (m.reminderTimes.length < minTimes) return setErr(t(lang, 'draftMissingTimeHint'));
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
        if (!n.content.trim()) return fail(t(lang, 'errNoteRequired'));
        await apiRequest('/notes', {
          method: 'POST',
          body: {
            category: n.category,
            date: n.date,
            moodTag: n.moodTag,
            title: n.title,
            content: clip(n.content.trim(), DRAFT_LIMITS.noteContent),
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
            notes: clip(p.notes.trim(), DRAFT_LIMITS.periodNotes),
          },
        });
      } else if (draft.kind === 'health' && draft.health) {
        const h = draft.health;
        if (!h.weightKg.trim() && !h.bloodPressure.trim() && !h.bloodSugar.trim()) return fail(t(lang, 'draftNeedVitals'));
        await apiRequest('/health-records', {
          method: 'POST',
          body: {
            date: h.date,
            weightKg: h.weightKg,
            bloodPressure: h.bloodPressure,
            bloodSugar: h.bloodSugar,
            notes: clip(h.notes.trim(), DRAFT_LIMITS.healthNotes),
          },
        });
      } else if (draft.kind === 'appointment' && draft.appointment) {
        const a = draft.appointment;
        if (!a.doctorName.trim()) return fail(t(lang, 'draftNeedDoctor'));
        if (!/^\d{2}:\d{2}$/.test(a.appointmentTime)) return setErr(t(lang, 'draftNeedApptTime'));
        await apiRequest('/appointments', {
          method: 'POST',
          body: {
            appointmentType: a.appointmentType || 'Gynecologist',
            doctorName: a.doctorName.trim(),
            clinicOrHospital: a.clinicOrHospital,
            appointmentDate: a.appointmentDate,
            appointmentTime: a.appointmentTime,
            purpose: a.purpose,
            notes: clip(a.notes.trim(), DRAFT_LIMITS.appointmentNotes),
          },
        });
      }
      saved = true;
      invalidateHealthSnapshot();
      setEditing(false);
      onUpdate({ ...draft, status: 'added', warnings: undefined });
    } catch (e: any) {
      setErr(e?.message || t(lang, 'errSaveEntry'));
    } finally {
      setSaving(false);
      // A saved card stays locked; a failed or rejected one can be tried again
      if (!saved) savingRef.current = false;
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
            {draft.medicine.quantityValue} {draft.medicine.quantityUnit} • {t(lang, (`medForm_${draft.medicine.form}`) as any)}
            {draft.medicine.routeOfAdministration
              ? ` • ${translateRouteOfAdmin(lang, draft.medicine.routeOfAdministration)}`
              : ''}
          </Text>
          <Text style={styles.meta}>
            {t(lang, (`freq_${draft.medicine.frequencyType}`) as any)} • {translateFoodInstruction(lang, draft.medicine.foodInstruction)} • {formatDate(draft.medicine.startDate)} → {formatDate(draft.medicine.endDate)}
          </Text>
          {draft.medicine.doctorName ? (
            <Text style={styles.meta}>
              {t(lang, 'doctorName')}: Dr. {draft.medicine.doctorName}
            </Text>
          ) : null}

          {!isDone ? (
            <MedicineDetailsEditor
              lang={lang}
              med={draft.medicine}
              onChange={(next) => onUpdate({ ...draft, medicine: next })}
            />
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
              <TouchableOpacity onPress={() => setPicker('medTime')} style={styles.miniChip}>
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
            <NotesBox
              value={draft.note.content}
              onChangeText={(v) => onUpdate({ ...draft, note: { ...draft.note!, content: v } })}
              maxLength={DRAFT_LIMITS.noteContent}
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
          {editing ? (
            <View style={styles.inlineRow}>
              {(
                [
                  ['weightKg', 'weightKgLabel', '62'],
                  ['bloodPressure', 'bloodPressureLabel', '120/80'],
                  ['bloodSugar', 'bloodSugarLabel', '95'],
                ] as const
              ).map(([field, label, hint]) => (
                <TextInput
                  key={field}
                  value={draft.health![field]}
                  onChangeText={(v) => onUpdate({ ...draft, health: { ...draft.health!, [field]: v } })}
                  placeholder={`${t(lang, label)} (${hint})`}
                  keyboardType={field === 'bloodPressure' ? 'numbers-and-punctuation' : 'decimal-pad'}
                  style={[styles.input, { flex: 1 }]}
                />
              ))}
            </View>
          ) : (
            <Text style={styles.meta}>
              {t(lang, 'weightKgLabel')}: {draft.health.weightKg || '—'} • {t(lang, 'bloodPressureLabel')}: {draft.health.bloodPressure || '—'} • {t(lang, 'bloodSugarLabel')}: {draft.health.bloodSugar || '—'}
            </Text>
          )}
        </View>
      ) : null}

      {draft.kind === 'appointment' && draft.appointment ? (
        <View style={styles.body}>
          {editing ? (
            <TextInput
              value={draft.appointment.doctorName}
              onChangeText={(v) => onUpdate({ ...draft, appointment: { ...draft.appointment!, doctorName: v } })}
              placeholder={t(lang, 'doctorName')}
              style={styles.input}
            />
          ) : (
            <Text style={styles.mainVal}>{draft.appointment.doctorName ? `Dr. ${draft.appointment.doctorName}` : `${t(lang, 'doctorName')}: —`}</Text>
          )}
          <Text style={styles.meta}>
            {formatDate(draft.appointment.appointmentDate)}
            {draft.appointment.appointmentTime ? ` • ${formatTimeWithSlot(draft.appointment.appointmentTime, lang)}` : ''}
          </Text>
          {!isDone && !draft.appointment.doctorName.trim() ? <Text style={styles.warnTxt}>{t(lang, 'draftNeedDoctor')}</Text> : null}
        </View>
      ) : null}

      {!isDone ? (
        <View style={styles.timesWrap}>
          <TouchableOpacity onPress={() => setPicker('date')} style={styles.miniChip} accessibilityRole="button">
            <Text style={styles.miniChipTxt}>
              {t(lang, 'date')}: {entryDate ? formatDate(entryDate) : '—'} ✎
            </Text>
          </TouchableOpacity>
          {draft.kind === 'appointment' && draft.appointment ? (
            <TouchableOpacity
              onPress={() => setPicker('apptTime')}
              style={[styles.miniChip, !draft.appointment.appointmentTime && styles.miniChipWarn]}
              accessibilityRole="button"
            >
              <Text style={styles.miniChipTxt}>
                {t(lang, 'time')}: {draft.appointment.appointmentTime ? formatTimeWithSlot(draft.appointment.appointmentTime, lang) : '—'} ✎
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      {editing && extraNotes !== undefined ? (
        <NotesBox value={extraNotes} onChangeText={setExtraNotes} placeholder={t(lang, 'notes')} />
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

      <CalendarPickerModal
        visible={picker === 'date'}
        value={entryDate || undefined}
        title={t(lang, 'date')}
        onSelect={setEntryDate}
        onClose={() => setPicker(null)}
      />
      <ClockPickerModal
        visible={picker === 'apptTime'}
        value={draft.appointment?.appointmentTime || '10:30'}
        title={t(lang, 'time')}
        onSelect={(hhmm) => {
          if (draft.appointment) onUpdate({ ...draft, appointment: { ...draft.appointment, appointmentTime: hhmm } });
          setErr('');
        }}
        onClose={() => setPicker(null)}
      />
      <ClockPickerModal
        visible={picker === 'medTime'}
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
        onClose={() => setPicker(null)}
      />
    </View>
  );
}

/** Multi-line notes box on a save card, with the mic end icon for speech-to-text. */
function NotesBox({
  value,
  onChangeText,
  placeholder,
  maxLength,
}: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  maxLength?: number;
}) {
  const dictation = useVoiceDictation();
  return (
    <View>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        maxLength={maxLength}
        multiline
        style={[styles.input, { paddingRight: 40 }]}
      />
      <VoiceMicButton
        listening={dictation.listening}
        size={18}
        style={styles.notesMic}
        onPress={() => dictation.toggle(value, onChangeText, { maxLength })}
      />
    </View>
  );
}

/** How often, when (food), form and quantity, and course length, editable on the save card. */
function MedicineDetailsEditor({
  lang,
  med,
  onChange,
}: {
  lang: Language;
  med: MedicineDraftData;
  onChange: (next: MedicineDraftData) => void;
}) {
  const courseDays = Math.max(1, diffDays(med.startDate, med.endDate) + 1);
  const chip = (active: boolean, label: string, onPress: () => void, key: string) => (
    <TouchableOpacity
      key={key}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.miniChip, active && styles.miniChipActive]}
    >
      <Text style={active ? styles.miniChipTxtActive : styles.miniChipTxt}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.detailsWrap}>
      <Text style={styles.detailLabel}>{t(lang, 'reminderFrequency')}</Text>
      <View style={styles.timesWrap}>
        {MED_FREQS.map((f) =>
          chip(med.frequencyType === f, t(lang, (`freq_${f}`) as any), () => {
            // Fill in usual times when the new frequency needs more than are set
            const need = f === 'three_times_daily' ? 3 : f === 'twice_daily' ? 2 : 1;
            const times = med.reminderTimes.length >= need ? med.reminderTimes : defaultTimesForFrequency(f);
            onChange({ ...med, frequencyType: f, reminderTimes: f === 'once_daily' ? med.reminderTimes.slice(0, 1) : times });
          }, f)
        )}
      </View>

      <Text style={styles.detailLabel}>{t(lang, 'draftWhenToTake')}</Text>
      <View style={styles.timesWrap}>
        {MED_FOODS.map((fd) =>
          chip(med.foodInstruction === fd, translateFoodInstruction(lang, fd), () => onChange({ ...med, foodInstruction: fd }), fd)
        )}
      </View>

      <Text style={styles.detailLabel}>{t(lang, 'medicineForm')}</Text>
      <View style={styles.timesWrap}>
        {MED_FORMS.map((fm) =>
          chip(med.form === fm, t(lang, (`medForm_${fm}`) as any), () =>
            onChange({
              ...med,
              form: fm,
              quantityUnit: UNIT_FOR_FORM[fm] || fm,
              routeOfAdministration: ROUTE_FOR_FORM[fm] || 'by_mouth',
            }), fm)
        )}
      </View>

      <View style={[styles.inlineRow, { marginTop: 6 }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.detailLabel}>{t(lang, 'quantityPerDose')}</Text>
          <View style={styles.inlineRow}>
            <TextInput
              value={med.quantityValue}
              onChangeText={(v) => onChange({ ...med, quantityValue: v.replace(/[^0-9.]/g, '').slice(0, 5) })}
              keyboardType="decimal-pad"
              style={[styles.input, { flex: 1 }]}
            />
            <Text style={styles.meta}>{med.quantityUnit}</Text>
          </View>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.detailLabel}>{t(lang, 'draftCourseDays')}</Text>
          <TextInput
            value={String(courseDays)}
            onChangeText={(v) => {
              const n = Math.max(1, Math.min(180, Number(v.replace(/[^0-9]/g, '')) || 1));
              onChange({ ...med, endDate: addDays(med.startDate, n - 1) });
            }}
            keyboardType="number-pad"
            style={styles.input}
          />
        </View>
      </View>
      <Text style={styles.detailLabel}>{t(lang, 'reminderTimes')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  notesMic: { position: 'absolute', right: 3, top: 2 },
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
  detailsWrap: { marginTop: 6 },
  detailLabel: { fontFamily: FONT_FAMILY.bold, fontSize: 11.5, color: PALETTE.grey[700], marginTop: 8 },
  miniChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    backgroundColor: COLORS.softAqua,
  },
  miniChipWarn: { borderColor: PALETTE.warning.main },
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
  btnOutline: { borderWidth: 1, borderColor: COLORS.deepTeal, backgroundColor: '#FFFFFF' },
  btnOutlineTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.deepTeal },
  btnCancel: { backgroundColor: PALETTE.grey[200] },
  btnCancelTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: PALETTE.grey[700] },
  btnPrimary: { flex: 1, backgroundColor: COLORS.deepTeal },
  btnPrimaryTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: '#FFFFFF' },
});
