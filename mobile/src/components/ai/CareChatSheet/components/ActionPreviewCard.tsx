import { useFields, field } from '../../../../stores/useFields';
import React, { useRef } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { diffDays, addDays, getTodayIstDate } from '@shared/dateUtils';
import { InputError, checkVitals, isValidPhone } from '@shared/inputRules';
import { ALLOWED_ROUTES_OF_ADMINISTRATION } from '@shared/medicineSchedule';
import { DRAFT_LIMITS, defaultTimesForFrequency } from '../../../../ai/actions/draftParser';
import { PAST_ONLY_KINDS, type EditField, type MedicineDraftData, type NoteDraftData, type PendingDraft } from '../../../../ai/actions/draftTypes';
import { medicineBodyFromDraft } from '../../../../ai/actions/saveMedicines';
import { invalidateHealthSnapshot } from '../../../../ai/tools/snapshot';
import { apiRequest } from '../../../../api/client';
import {
  t,
  translateAppointmentType,
  translateFoodInstruction,
  translateRouteOfAdmin,
  type Language,
} from '../../../../i18n/translations';
import { PERIOD_FLOW_OPTIONS, PERIOD_SYMPTOM_KEYS, formatPeriodMarkingsLine } from '../../../PeriodMarkingsFields';
import { APPOINTMENT_TYPES } from '../../../AppointmentsModal/utils';
import { useDateTimePrefs } from '../../../../preferences/dateTimePrefs';
import {
  cancelDoseLocalNotification,
  cancelMedicineLocalNotifications,
  markDoseHandled,
  scheduleUpcomingMedicineDoses,
} from '../../../../services/localNotifications';
import { editFieldLabel, relationLabel } from '../../../../ai/actions/draftQuestions';
import { ai } from '../../../../ai/i18n';
import { hiddenModuleFor, moduleOffReply } from '../../../../ai/chat/phaseGate';
import { usePhaseProfile } from '../../../../state/useActiveMode';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../../../theme';
import { useVoiceDictation, VoiceMicButton } from '../../../CommonUI';
import { CalendarPickerModal, ClockPickerModal } from '../../../DateTimePickers';
import { CourseDaysInput } from './CourseDaysInput';
import { DraftOwnerChips } from './DraftOwnerChips';
import { ScanSourceStrip } from '../../ScanStudio/ScanSourceStrip';
import { medicineSummaryParts } from '../../../../utils/doseDisplay';

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s);

const NOTE_CAT_KEY: Record<NoteDraftData['category'], 'noteCatPeriod' | 'noteCatMood' | 'noteCatDoctor' | 'noteCatGeneral'> = {
  period: 'noteCatPeriod',
  mood: 'noteCatMood',
  doctor_visit: 'noteCatDoctor',
  general: 'noteCatGeneral',
};
const MOOD_KEYS = ['calm', 'happy', 'tired', 'anxious', 'irritable', 'emotional'] as const;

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
  const profile = usePhaseProfile();
  const [{ editing, saving }, { editing: setEditing, saving: setSaving }] = useFields(() => ({ editing: false, saving: false }));
  /** Set at once on the first tap: state only changes on the next render, so two quick taps would both save. */
  const savingRef = useRef(false);
  const [{ err }, { err: setErr }] = useFields(() => ({ err: '' }));
  /** Which picker is open: a medicine reminder time, the appointment time, or the entry's date. */
  const [{ picker }, { picker: setPicker }] = useFields(() => ({ picker: field<null | 'medTime' | 'apptTime' | 'date' | 'periodEnd'>(null) }));
  /** A small on/off choice chip, the same look as the medicine details chips */
  const choice = (active: boolean, label: string, onPress: () => void, key: string) => (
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

  const isDone = draft.status !== 'pending';
  /** A change on an edit card, in the user's words and formats. */
  const showChange = (f: EditField, v: string, start: string) => {
    if (f === 'times') return v.split(',').map((x) => formatTimeWithSlot(x, lang)).join(', ');
    if (f === 'time') return formatTimeWithSlot(v, lang);
    if (f === 'food') return translateFoodInstruction(lang, v);
    if (f === 'date') return formatDate(v);
    if (f === 'endDate') return formatDate(resolveEndDate(v, start));
    return v;
  };

  /** The one date each kind of entry has; the parser guesses it, the user can change it here. */
  const entryDate =
    draft.vaccine?.actualDate ??
    draft.dailyLog?.date ?? draft.period?.startDate ?? draft.health?.date ?? draft.appointment?.appointmentDate ?? draft.note?.date ?? draft.medicine?.startDate ?? '';
  const setEntryDate = (iso: string) => {
    setErr('');
    if (draft.kind === 'vaccine' && draft.vaccine) onUpdate({ ...draft, vaccine: { ...draft.vaccine, actualDate: iso } });
    else if (draft.kind === 'dailyLog' && draft.dailyLog) onUpdate({ ...draft, dailyLog: { ...draft.dailyLog, date: iso } });
    else if (draft.kind === 'period' && draft.period) onUpdate({ ...draft, period: { ...draft.period, startDate: iso } });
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
      // A card from an older chat for a module that is now off: nothing is saved
      const offModule = hiddenModuleFor([draft], profile);
      if (offModule) {
        setErr(moduleOffReply(lang, offModule));
        return;
      }
      // A misread scan must be checked by the user first: never saved as it was read
      if (draft.warnings?.includes('low_ocr')) {
        setEditing(true);
        return fail(t(lang, 'draftLowOcrBlock'));
      }
      setSaving(true);
      if (draft.kind === 'medicine' && draft.medicine) {
        const m = draft.medicine;
        if (!m.medicineName.trim()) return fail(t(lang, 'errMedicineNameRequired'));
        const minTimes = m.frequencyType === 'twice_daily' ? 2 : m.frequencyType === 'three_times_daily' ? 3 : 1;
        if (m.reminderTimes.length < minTimes) return setErr(t(lang, 'draftMissingTimeHint'));
        const res = await apiRequest<{ upcomingDoses: any[]; medicine: any }>('/medicines', {
          method: 'POST',
          body: medicineBodyFromDraft(m),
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
            ...(n.photoUri ? { photoUri: n.photoUri } : {}),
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
        // Same ranges as the Health Vitals form and the API: shown here before anything is sent
        try {
          checkVitals(h);
        } catch (ve) {
          if (ve instanceof InputError) return fail(t(lang, ve.code));
          throw ve;
        }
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
      } else if (draft.kind === 'dailyLog' && draft.dailyLog) {
        const l = draft.dailyLog;
        const body: Record<string, number> = {};
        if (Number(l.sleepHours) > 0) body.sleepHours = Number(l.sleepHours);
        if (Number(l.waterGlasses) > 0) body.waterGlasses = Number(l.waterGlasses);
        if (Number(l.kickCount) > 0) body.kickCount = Number(l.kickCount);
        if (!Object.keys(body).length) return fail(t(lang, 'draftNeedDailyValue'));
        await apiRequest(`/daily-logs/${l.date}`, { method: 'PUT', body });
      } else if (draft.kind === 'doctor' && draft.doctor) {
        const d = draft.doctor;
        if (!d.doctorName.trim()) return fail(t(lang, 'draftNeedDoctor'));
        if (d.phone.trim() && !isValidPhone(d.phone.trim())) return fail(t(lang, 'inputPhoneInvalid'));
        await apiRequest('/doctors', {
          method: 'POST',
          body: {
            doctorName: d.doctorName.trim().replace(/^dr\.?\s+/i, ''),
            specialty: d.specialty.trim(),
            clinicOrHospital: d.clinicOrHospital.trim(),
            phone: d.phone.trim(),
          },
        });
      } else if (draft.kind === 'vaccine' && draft.vaccine) {
        const v = draft.vaccine;
        if (!v.vaccineId || !v.childId) return setErr(t(lang, 'draftPickVaccine'));
        await apiRequest(`/children/${v.childId}/vaccines/${v.vaccineId}/complete`, {
          method: 'POST',
          body: { actualDate: v.actualDate },
        });
      } else if (draft.kind === 'family' && draft.family) {
        const f = draft.family;
        if (!f.name.trim()) return fail(t(lang, 'draftNeedFamilyName'));
        await apiRequest('/family/profiles', {
          method: 'POST',
          body: { name: f.name.trim(), relationship: f.relationship.trim(), mobile: f.mobile.trim() },
        });
      } else if (draft.kind === 'edit' && draft.edit) {
        const e = draft.edit;
        if (!e.recordId) return setErr(t(lang, 'draftNeedEditRecord'));
        const c = e.changes;
        if (!Object.keys(c).length) return setErr(t(lang, 'draftNeedEditChange'));
        if (e.target === 'medicine') {
          const body: Record<string, unknown> = {};
          if (c.times) {
            const times = c.times.split(',').filter(Boolean);
            body.reminderTimes = times;
            body.frequencyType = times.length >= 3 ? 'three_times_daily' : times.length === 2 ? 'twice_daily' : 'once_daily';
          }
          if (c.food) body.foodInstruction = c.food;
          if (c.endDate) body.endDate = resolveEndDate(c.endDate, e.recordStart);
          const res = await apiRequest<{ medicine: any; upcomingDoses: any[] }>(`/medicines/${e.recordId}`, { method: 'PUT', body });
          // Old reminders go, the new schedule is armed
          await cancelMedicineLocalNotifications(e.recordId).catch(() => {});
          await scheduleUpcomingMedicineDoses(res.medicine, res.upcomingDoses).catch(() => {});
        } else if (e.target === 'appointment') {
          await apiRequest(`/appointments/${e.recordId}`, {
            method: 'PUT',
            body: { ...(c.date ? { appointmentDate: c.date } : {}), ...(c.time ? { appointmentTime: c.time } : {}) },
          });
        } else {
          await apiRequest(`/doctors/${e.recordId}`, { method: 'PUT', body: { phone: c.phone ?? '' } });
        }
      } else if (draft.kind === 'dose' && draft.dose) {
        const d = draft.dose;
        if (!d.doseId) return setErr(t(lang, 'draftPickDose'));
        if (d.action === 'taken') markDoseHandled(d.doseId);
        // Taken late at a stated time: saved as that time on the dose's day (IST); the server keeps it within the dose window
        const takenAt = d.action === 'taken' && d.takenTime ? `${d.date || getTodayIstDate()}T${d.takenTime}:00+05:30` : undefined;
        await apiRequest(`/medicines/doses/${d.doseId}/action`, { method: 'POST', body: { action: d.action, ...(takenAt ? { takenAt } : {}) } });
        await cancelDoseLocalNotification(d.doseId).catch(() => {});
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
            : draft.kind === 'dailyLog'
              ? t(lang, 'dailyLogTitle')
              : draft.kind === 'doctor'
                ? t(lang, 'doctorContactsTitle')
                : draft.kind === 'dose'
                  ? t(lang, 'draftDoseTitle')
                  : draft.kind === 'vaccine'
                    ? t(lang, 'draftVaccineTitle')
                    : draft.kind === 'family'
                      ? t(lang, 'draftFamilyTitle')
                      : draft.kind === 'edit'
                        ? t(lang, 'draftEditTitle')
                        : t(lang, 'appointmentsTitle');

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>{titleLabel}</Text>
          <Text style={styles.meta}>{t(lang, 'draftPreviewTitle')}</Text>
        </View>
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
      <View style={styles.headerDivider} />

      {draft.kind === 'medicine' && draft.medicine ? (
        <View style={styles.body}>
          {draft.scanSource && draft.status === 'pending' ? <ScanSourceStrip source={draft.scanSource} lang={lang} /> : null}
          {editing ? (
            <>
              <TextInput
                value={draft.medicine.medicineName}
                onChangeText={(v) =>
                  onUpdate({ ...draft, warnings: dropLowOcr(draft.warnings), medicine: { ...draft.medicine!, medicineName: v } })
                }
                placeholder={t(lang, 'medicineName')}
                style={styles.input}
              />
              <View style={styles.inlineRow}>
                <TextInput
                  value={draft.medicine.strengthUnknown ? '' : draft.medicine.strength}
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
              {draft.medicine.medicineName}
              {draft.medicine.strengthUnknown
                ? ` (${t(lang, 'strengthDontKnow')})`
                : draft.medicine.strength.trim()
                  ? ` (${draft.medicine.strength.trim()})`
                  : ''}
            </Text>
          )}
          <DraftOwnerChips
            lang={lang}
            medicine={draft.medicine}
            disabled={draft.status !== 'pending'}
            onChange={(medicine) => onUpdate({ ...draft, medicine })}
          />
          <Text style={styles.meta}>
            {medicineSummaryParts(lang, { ...draft.medicine, displayForm: draft.medicine.form }).join(' • ')}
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
              showExtras={editing}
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
          <Text style={styles.meta}>
            {formatDate(draft.note.date)} • {t(lang, NOTE_CAT_KEY[draft.note.category] ?? 'noteCatGeneral')}
            {draft.note.moodTag ? ` • ${t(lang, (`mood_${draft.note.moodTag}`) as any)}` : ''}
          </Text>
          {editing ? (
            <>
              <TextInput
                value={draft.note.title}
                onChangeText={(v) => onUpdate({ ...draft, note: { ...draft.note!, title: v.slice(0, 120) } })}
                placeholder={t(lang, 'noteTitleLabel')}
                style={styles.input}
              />
              <Text style={styles.detailLabel}>{t(lang, 'noteCategoryLabel')}</Text>
              <View style={styles.timesWrap}>
                {(Object.keys(NOTE_CAT_KEY) as NoteDraftData['category'][]).map((c) =>
                  choice(draft.note!.category === c, t(lang, NOTE_CAT_KEY[c]), () =>
                    onUpdate({ ...draft, note: { ...draft.note!, category: c, moodTag: c === 'mood' || c === 'period' ? draft.note!.moodTag : '' } }), c)
                )}
              </View>
              {draft.note.category === 'mood' || draft.note.category === 'period' ? (
                <>
                  <Text style={styles.detailLabel}>{t(lang, 'moodTagLabel')}</Text>
                  <View style={styles.timesWrap}>
                    {MOOD_KEYS.map((mk) =>
                      choice(draft.note!.moodTag === mk, t(lang, (`mood_${mk}`) as any), () =>
                        onUpdate({ ...draft, note: { ...draft.note!, moodTag: draft.note!.moodTag === mk ? '' : mk } }), mk)
                    )}
                  </View>
                </>
              ) : null}
            </>
          ) : null}
          {editing ? (
            <NotesBox
              value={draft.note.content}
              onChangeText={(v) => onUpdate({ ...draft, note: { ...draft.note!, content: v } })}
              maxLength={DRAFT_LIMITS.noteContent}
            />
          ) : (
            <>
              {draft.note.title.trim() ? <Text style={styles.mainVal}>{draft.note.title}</Text> : null}
              <Text style={draft.note.title.trim() ? styles.meta : styles.mainVal}>{draft.note.content}</Text>
            </>
          )}
        </View>
      ) : null}

      {draft.kind === 'period' && draft.period ? (
        <View style={styles.body}>
          <Text style={styles.mainVal}>{t(lang, 'periodStartDateReq').replace(' *', '')}: {formatDate(draft.period.startDate)}</Text>
          {draft.period.endDate ? (
            <Text style={styles.meta}>{t(lang, 'periodEndDateOpt').replace(/\s*\(.*\)/, '')}: {formatDate(draft.period.endDate)}</Text>
          ) : null}
          {editing ? (
            <>
              <TouchableOpacity onPress={() => setPicker('periodEnd')} style={[styles.miniChip, { alignSelf: 'flex-start' }]} accessibilityRole="button">
                <Text style={styles.miniChipTxt}>
                  {t(lang, 'periodEndDateOpt')}: {draft.period.endDate ? formatDate(draft.period.endDate) : '—'} ✎
                </Text>
              </TouchableOpacity>
              <Text style={styles.detailLabel}>{t(lang, 'periodFlowLabel')}</Text>
              <View style={styles.timesWrap}>
                {PERIOD_FLOW_OPTIONS.map((f) =>
                  choice(draft.period!.flowIntensity === f.value, t(lang, f.labelKey), () =>
                    onUpdate({ ...draft, period: { ...draft.period!, flowIntensity: draft.period!.flowIntensity === f.value ? '' : f.value } }), f.value)
                )}
              </View>
              <Text style={styles.detailLabel}>{t(lang, 'periodSymptomsLabel')}</Text>
              <View style={styles.timesWrap}>
                {PERIOD_SYMPTOM_KEYS.map((k) => {
                  const on = draft.period!.symptoms.includes(k);
                  return choice(on, t(lang, (`symp_${k}`) as any), () =>
                    onUpdate({
                      ...draft,
                      period: { ...draft.period!, symptoms: on ? draft.period!.symptoms.filter((x) => x !== k) : [...draft.period!.symptoms, k] },
                    }), k);
                })}
              </View>
            </>
          ) : formatPeriodMarkingsLine(lang, draft.period) ? (
            <Text style={styles.meta}>{formatPeriodMarkingsLine(lang, draft.period)}</Text>
          ) : null}
        </View>
      ) : null}

      {draft.kind === 'health' && draft.health ? (
        <View style={styles.body}>
          <Text style={styles.mainVal}>{formatDate(draft.health.date)}</Text>
          {editing ? (
            // One labelled box per line: three side by side cannot fit their labels on a phone
            (
              [
                ['weightKg', 'weightKgLabel', '62'],
                ['bloodPressure', 'bloodPressureLabel', '120/80'],
                ['bloodSugar', 'bloodSugarLabel', '95'],
              ] as const
            ).map(([field, label, hint]) => (
              <View key={field}>
                <Text style={styles.detailLabel}>{t(lang, label)}</Text>
                <TextInput
                  value={draft.health![field]}
                  onChangeText={(v) => {
                    setErr('');
                    onUpdate({ ...draft, health: { ...draft.health!, [field]: v.slice(0, 12) } });
                  }}
                  placeholder={hint}
                  accessibilityLabel={t(lang, label)}
                  keyboardType={field === 'bloodPressure' ? 'numbers-and-punctuation' : 'decimal-pad'}
                  style={styles.input}
                />
              </View>
            ))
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
          {editing ? (
            <>
              <Text style={styles.detailLabel}>{t(lang, 'appointmentTypeLabel')}</Text>
              <View style={styles.timesWrap}>
                {APPOINTMENT_TYPES.map((ty) =>
                  choice(draft.appointment!.appointmentType === ty, translateAppointmentType(lang, ty), () =>
                    onUpdate({ ...draft, appointment: { ...draft.appointment!, appointmentType: ty } }), ty)
                )}
              </View>
              <TextInput
                value={draft.appointment.clinicOrHospital}
                onChangeText={(v) => onUpdate({ ...draft, appointment: { ...draft.appointment!, clinicOrHospital: v.slice(0, 120) } })}
                placeholder={t(lang, 'clinicName')}
                style={styles.input}
              />
              <TextInput
                value={draft.appointment.purpose}
                onChangeText={(v) => onUpdate({ ...draft, appointment: { ...draft.appointment!, purpose: v.slice(0, 200) } })}
                placeholder={t(lang, 'purposeLabel')}
                style={styles.input}
              />
            </>
          ) : (
            <Text style={styles.meta}>
              {[
                draft.appointment.appointmentType ? translateAppointmentType(lang, draft.appointment.appointmentType) : '',
                draft.appointment.clinicOrHospital,
                draft.appointment.purpose,
              ]
                .filter(Boolean)
                .join(' • ')}
            </Text>
          )}
          {!isDone && !draft.appointment.doctorName.trim() ? <Text style={styles.warnTxt}>{t(lang, 'draftNeedDoctor')}</Text> : null}
        </View>
      ) : null}

      {draft.kind === 'dailyLog' && draft.dailyLog ? (
        <View style={styles.body}>
          {editing ? (
            <View style={styles.inlineRow}>
              {(
                [
                  ['sleepHours', 'sleepWord'],
                  ['waterGlasses', 'waterWord'],
                  ['kickCount', 'kicksWord'],
                ] as const
              ).map(([field, label]) => (
                <TextInput
                  key={field}
                  value={draft.dailyLog![field]}
                  onChangeText={(v) =>
                    onUpdate({ ...draft, dailyLog: { ...draft.dailyLog!, [field]: v.replace(/[^0-9.]/g, '').slice(0, 4) } })
                  }
                  placeholder={ai(lang, label)}
                  keyboardType="decimal-pad"
                  style={[styles.input, styles.rowInput]}
                />
              ))}
            </View>
          ) : (
            <>
              {draft.dailyLog.sleepHours ? <Text style={styles.mainVal}>{ai(lang, 'sleepWord')}: {draft.dailyLog.sleepHours}</Text> : null}
              {draft.dailyLog.waterGlasses ? <Text style={styles.mainVal}>{ai(lang, 'waterWord')}: {draft.dailyLog.waterGlasses}</Text> : null}
              {draft.dailyLog.kickCount ? <Text style={styles.mainVal}>{ai(lang, 'kicksWord')}: {draft.dailyLog.kickCount}</Text> : null}
            </>
          )}
        </View>
      ) : null}

      {draft.kind === 'doctor' && draft.doctor ? (
        <View style={styles.body}>
          {editing ? (
            <>
              {(
                [
                  ['doctorName', t(lang, 'doctorName'), 'default'],
                  ['specialty', t(lang, 'draftSpecialty'), 'default'],
                  ['clinicOrHospital', t(lang, 'clinicName'), 'default'],
                  ['phone', t(lang, 'draftPhone'), 'phone-pad'],
                ] as const
              ).map(([field, label, kb]) => (
                <TextInput
                  key={field}
                  value={draft.doctor![field]}
                  onChangeText={(v) => onUpdate({ ...draft, doctor: { ...draft.doctor!, [field]: v.slice(0, 60) } })}
                  placeholder={label}
                  keyboardType={kb}
                  style={styles.input}
                />
              ))}
            </>
          ) : (
            <>
              <Text style={styles.mainVal}>{draft.doctor.doctorName ? `Dr. ${draft.doctor.doctorName.replace(/^dr\.?\s+/i, '')}` : `${t(lang, 'doctorName')}: —`}</Text>
              {draft.doctor.specialty ? <Text style={styles.meta}>{draft.doctor.specialty}</Text> : null}
              {draft.doctor.clinicOrHospital ? <Text style={styles.meta}>{draft.doctor.clinicOrHospital}</Text> : null}
              <Text style={styles.meta}>{t(lang, 'draftPhone')}: {draft.doctor.phone || '—'}</Text>
            </>
          )}
          {!isDone && !draft.doctor.doctorName.trim() ? <Text style={styles.warnTxt}>{t(lang, 'draftNeedDoctor')}</Text> : null}
        </View>
      ) : null}

      {draft.kind === 'dose' && draft.dose ? (
        <View style={styles.body}>
          <Text style={styles.mainVal}>
            {draft.dose.medicineName}
            {draft.dose.scheduledTime ? ` • ${formatTimeWithSlot(draft.dose.scheduledTime, lang)}` : ''}
          </Text>
          <Text style={styles.meta}>
            {t(lang, draft.dose.action === 'taken' ? 'draftDoseTaken' : 'draftDoseSkip')}
            {draft.dose.date ? ` • ${formatDate(draft.dose.date)}` : ''}
          </Text>
        </View>
      ) : null}

      {draft.kind === 'vaccine' && draft.vaccine ? (
        <View style={styles.body}>
          <Text style={styles.mainVal}>{draft.vaccine.vaccineName || '—'}</Text>
          {draft.vaccine.childName ? <Text style={styles.meta}>{draft.vaccine.childName}</Text> : null}
        </View>
      ) : null}

      {draft.kind === 'family' && draft.family ? (
        <View style={styles.body}>
          {editing ? (
            <>
              {(
                [
                  ['name', t(lang, 'familyMemberName'), 'default'],
                  ['relationship', t(lang, 'relationship'), 'default'],
                  ['mobile', t(lang, 'draftPhone'), 'phone-pad'],
                ] as const
              ).map(([field, label, kb]) => (
                <TextInput
                  key={field}
                  value={draft.family![field]}
                  onChangeText={(v) => onUpdate({ ...draft, family: { ...draft.family!, [field]: v.slice(0, 60) } })}
                  placeholder={label}
                  keyboardType={kb}
                  style={styles.input}
                />
              ))}
            </>
          ) : (
            <>
              <Text style={styles.mainVal}>{draft.family.name || '—'}</Text>
              {draft.family.relationship ? <Text style={styles.meta}>{relationLabel(lang, draft.family.relationship)}</Text> : null}
              <Text style={styles.meta}>{t(lang, 'draftPhone')}: {draft.family.mobile || '—'}</Text>
            </>
          )}
        </View>
      ) : null}

      {draft.kind === 'edit' && draft.edit ? (
        <View style={styles.body}>
          <Text style={styles.mainVal}>{draft.edit.recordLabel || '—'}</Text>
          {(Object.entries(draft.edit.changes) as [EditField, string][]).map(([f, v]) => (
            <Text key={f} style={styles.meta}>
              {editFieldLabel(lang, f)} → {showChange(f, v, draft.edit!.recordStart)}
            </Text>
          ))}
        </View>
      ) : null}

      {draft.warnings?.includes('dose_none') ? <Text style={styles.warnTxt}>{t(lang, 'draftDoseNone')}</Text> : null}
      {!isDone && draft.warnings?.includes('low_ocr') ? (
        <View style={styles.timesWrap}>
          <Text style={styles.warnTxt}>
            {t(lang, draft.kind === 'medicine' ? 'draftLowOcrName' : 'draftLowOcrText')}
          </Text>
          <TouchableOpacity
            onPress={() => {
              setErr('');
              onUpdate({ ...draft, warnings: dropLowOcr(draft.warnings) });
            }}
            style={[styles.miniChip, styles.miniChipWarn]}
            accessibilityRole="button"
          >
            <Text style={styles.miniChipTxt}>✓ {t(lang, draft.kind === 'medicine' ? 'draftLowOcrNameOk' : 'draftLowOcrTextOk')}</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {!isDone && !['dose', 'doctor', 'family', 'edit'].includes(draft.kind) ? (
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
          {!['dose', 'vaccine', 'edit'].includes(draft.kind) ? (
            <TouchableOpacity
              onPress={() => setEditing((e) => !e)}
              style={[styles.btn, styles.btnOutline]}
            >
              <Ionicons name="create-outline" size={14} color={COLORS.deepTeal} />
              <Text style={styles.btnOutlineTxt}>{editing ? t(lang, 'done') : t(lang, 'draftEditBtn')}</Text>
            </TouchableOpacity>
          ) : null}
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

      {/* Pickers mount only while open: a scan with many cards used to hold three or four each */}
      {draft.period && picker === 'periodEnd' ? (
        <CalendarPickerModal
          visible
          value={draft.period.endDate || undefined}
          minDate={draft.period.startDate}
          maxDate={getTodayIstDate()}
          title={t(lang, 'periodEndDateOpt')}
          optional
          onSelect={(iso) => onUpdate({ ...draft, period: { ...draft.period!, endDate: iso } })}
          onClose={() => setPicker(null)}
        />
      ) : null}
      {picker === 'date' ? <CalendarPickerModal
        visible
        value={entryDate || undefined}
        // Things that already happened cannot be in the future, as in their own forms
        maxDate={PAST_ONLY_KINDS.includes(draft.kind) ? getTodayIstDate() : undefined}
        title={t(lang, 'date')}
        onSelect={setEntryDate}
        onClose={() => setPicker(null)}
      /> : null}
      {picker === 'apptTime' ? <ClockPickerModal
        visible
        value={draft.appointment?.appointmentTime || '10:30'}
        title={t(lang, 'time')}
        onSelect={(hhmm) => {
          if (draft.appointment) onUpdate({ ...draft, appointment: { ...draft.appointment, appointmentTime: hhmm } });
          setErr('');
        }}
        onClose={() => setPicker(null)}
      /> : null}
      {picker === 'medTime' ? <ClockPickerModal
        visible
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
      /> : null}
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
        onChangeText={(v) => {
          if (dictation.listening) dictation.cancel();
          onChangeText(v);
        }}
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
export function MedicineDetailsEditor({
  lang,
  med,
  onChange,
  timesChosenElsewhere = false,
  showExtras = false,
}: {
  lang: Language;
  med: MedicineDraftData;
  onChange: (next: MedicineDraftData) => void;
  /** The scan stepper sets frequency with its own time-of-day chips: hide frequency here */
  timesChosenElsewhere?: boolean;
  /** Edit mode: also doctor and notes */
  showExtras?: boolean;
}) {
  const courseDays = Math.max(1, diffDays(med.startDate, med.endDate) + 1);
  // A route typed in her own words is shown under "Other way"
  const route = med.routeOfAdministration || '';
  const routeChoice = !route || (ALLOWED_ROUTES_OF_ADMINISTRATION as readonly string[]).includes(route) ? route : 'other';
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
      {timesChosenElsewhere ? null : <Text style={styles.detailLabel}>{t(lang, 'reminderFrequency')}</Text>}
      {timesChosenElsewhere ? null : <View style={styles.timesWrap}>
        {(MED_FREQS.includes(med.frequencyType) ? MED_FREQS : [...MED_FREQS, med.frequencyType]).map((f) =>
          chip(med.frequencyType === f, t(lang, (`freq_${f}`) as any), () => {
            // Fill in usual times when the new frequency needs more than are set
            const need = f === 'three_times_daily' ? 3 : f === 'twice_daily' ? 2 : 1;
            const times = med.reminderTimes.length >= need ? med.reminderTimes : defaultTimesForFrequency(f);
            onChange({ ...med, frequencyType: f, frequencyConfig: f === med.frequencyType ? med.frequencyConfig : undefined, reminderTimes: f === 'once_daily' ? med.reminderTimes.slice(0, 1) : times });
          }, f)
        )}
      </View>}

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

      {/* Picking a form sets the usual route; change it here when it's different */}
      <Text style={styles.detailLabel}>{t(lang, 'routeOfAdminLabel')}</Text>
      <View style={styles.timesWrap}>
        {ALLOWED_ROUTES_OF_ADMINISTRATION.map((r) =>
          chip(routeChoice === r, translateRouteOfAdmin(lang, r), () => onChange({ ...med, routeOfAdministration: r }), r)
        )}
      </View>
      {/* "Other way": her own words are saved as the route, as in the medicine form */}
      {routeChoice === 'other' ? (
        <TextInput
          value={med.routeOfAdministration === 'other' ? '' : med.routeOfAdministration}
          onChangeText={(v) => onChange({ ...med, routeOfAdministration: v.slice(0, 80) || 'other' })}
          placeholder={t(lang, 'routeOtherPlaceholder')}
          accessibilityLabel={t(lang, 'routeOtherLabel')}
          style={styles.input}
        />
      ) : null}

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
          <CourseDaysInput
            value={courseDays}
            onChange={(n) => onChange({ ...med, endDate: addDays(med.startDate, n - 1) })}
            accessibilityLabel={t(lang, 'draftCourseDays')}
            style={styles.input}
          />
        </View>
      </View>
      {showExtras ? (
        <>
          <Text style={styles.detailLabel}>{t(lang, 'doctorNameOpt')}</Text>
          <TextInput
            value={med.doctorName}
            onChangeText={(v) => onChange({ ...med, doctorName: v.slice(0, 80) })}
            style={styles.input}
          />
          <Text style={styles.detailLabel}>{t(lang, 'notes')}</Text>
          <TextInput
            value={med.notes}
            onChangeText={(v) => onChange({ ...med, notes: v.slice(0, 500) })}
            multiline
            style={[styles.input, { minHeight: 56, textAlignVertical: 'top' }]}
          />
        </>
      ) : null}
      {timesChosenElsewhere ? null : <Text style={styles.detailLabel}>{t(lang, 'reminderTimes')}</Text>}
    </View>
  );
}

export const draftCardStyles = StyleSheet.create({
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
  headerDivider: { height: 1, backgroundColor: PALETTE.grey[200] },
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
    flexShrink: 1,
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
  // A box sharing a row: may shrink below its text width (web inputs keep a fixed width otherwise)
  rowInput: { flex: 1, minWidth: 0 },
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
  // Buttons keep their text on one line; when they don't fit side by side they move to the next line
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: RADII.sm,
    flexShrink: 0,
    maxWidth: '100%',
  },
  btnOutline: { borderWidth: 1, borderColor: COLORS.deepTeal, backgroundColor: '#FFFFFF' },
  btnOutlineTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.deepTeal },
  btnCancel: { backgroundColor: PALETTE.grey[200] },
  btnCancelTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: PALETTE.grey[700] },
  // Grows to fill the rest of its line, but never squeezes its own label onto two lines
  btnPrimary: { flexGrow: 1, backgroundColor: COLORS.deepTeal },
  btnPrimaryTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: '#FFFFFF' },
});

const styles = draftCardStyles;

/** "+N" is a course of N days from the medicine's start; anything else is already a date. */
function resolveEndDate(v: string, start: string): string {
  if (!v.startsWith('+')) return v;
  const n = Math.max(1, Math.min(365, Number(v.slice(1)) || 1));
  return addDays(start || new Date().toISOString().slice(0, 10), n - 1);
}

/** Clears the "check the scanned name" flag once the user has edited or confirmed it. */
function dropLowOcr(warnings?: string[]): string[] | undefined {
  const rest = (warnings ?? []).filter((w) => w !== 'low_ocr');
  return rest.length ? rest : undefined;
}
