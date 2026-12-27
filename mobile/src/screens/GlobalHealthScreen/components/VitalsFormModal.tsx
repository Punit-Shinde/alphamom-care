import React from 'react';
import { View } from 'react-native';
import { getTodayIstDate } from '@shared/dateUtils';
import { INPUT_LIMITS } from '@shared/inputRules';
import { CollapsibleSection, DialogHeader, FormModal, IconLabel, InfoNotice, LabeledInput, PrimaryButton } from '../../../components/CommonUI';
import { FieldError, FormCard, NumberStepper, QuickDateField } from '../../../components/FormKit';
import { t, type Language } from '../../../i18n/translations';
import { COLORS, FONT_FAMILY } from '../../../theme';

const V = INPUT_LIMITS.vitals;

export type VitalsForm = {
  date: string;
  setDate: (d: string) => void;
  weightKg: string;
  setWeightKg: (v: string) => void;
  bloodPressure: string;
  setBloodPressure: (v: string) => void;
  bloodSugar: string;
  setBloodSugar: (v: string) => void;
  notes: string;
  setNotes: (v: string) => void;
};

/** Her last saved readings, so − / + start there instead of at a made-up number. */
export type LastVitals = { weightKg?: number; systolic?: number; diastolic?: number; bloodSugar?: number };

const num = (v: unknown) => {
  const n = Number(String(v ?? '').trim());
  return String(v ?? '').trim() && Number.isFinite(n) ? n : undefined;
};

/** Newest reading of each kind across her records. */
export function lastVitals(records: any[]): LastVitals {
  const out: LastVitals = {};
  for (const r of [...records].sort((a, b) => String(b.date).localeCompare(String(a.date)))) {
    out.weightKg ??= num(r.weightKg);
    out.bloodSugar ??= num(r.bloodSugar);
    const m = /^(\d{2,3})\s*\/\s*(\d{2,3})$/.exec(String(r.bloodPressure ?? '').trim());
    if (m && out.systolic == null) {
      out.systolic = Number(m[1]);
      out.diastolic = Number(m[2]);
    }
  }
  return out;
}

/**
 * Add / Edit vitals: which day (no future), then weight, blood pressure (top and bottom number)
 * and blood sugar with − / + starting from her last reading. Notes sit closed at the end.
 */
export function VitalsFormModal({
  lang,
  visible,
  editing,
  f,
  last,
  err,
  fieldErrs,
  onClose,
  onSave,
}: {
  lang: Language;
  visible: boolean;
  editing: boolean;
  f: VitalsForm;
  last: LastVitals;
  err: string;
  fieldErrs: { weightKg?: string; bloodPressure?: string; bloodSugar?: string };
  onClose: () => void;
  onSave: () => void;
}) {
  // Saved as "top/bottom" (e.g. 118/76), the same text as before; an untouched reading is kept as it was
  const [sys = '', dia = ''] = f.bloodPressure.split('/').map((x) => x.trim());
  const setBp = (s: string, d: string) => f.setBloodPressure(s || d ? `${s}/${d}` : '');
  const lastLine = (v?: number | string) => (v != null ? t(lang, 'fmLastValue').replace('{v}', String(v)) : undefined);
  const less = t(lang, 'qtyLess' as any);
  const more = t(lang, 'qtyMore' as any);

  return (
    <FormModal
      visible={visible}
      onRequestClose={onClose}
      header={<DialogHeader title={editing ? t(lang, 'editHealthRecord') : t(lang, 'globalHealthTitle')} subtitle={t(lang, 'globalHealthSub')} />}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={onClose} style={{ flex: 1 }} />
          <PrimaryButton label={t(lang, 'save')} onPress={onSave} style={{ flex: 1 }} />
        </View>
      }
    >
      {err ? <InfoNotice text={err} tone="error" /> : null}

      <FormCard step={1} title={t(lang, 'fmVitalsWhenQ')} subtitle={t(lang, 'fmVitalsWhenQHintLine')}>
        <QuickDateField lang={lang} testID="vitals-date" label={t(lang, 'date')} value={f.date} onChange={f.setDate} maxDate={getTodayIstDate()} />
      </FormCard>

      <FormCard step={2} title={t(lang, 'fmVitalsReadQ')} subtitle={t(lang, 'fmVitalsReadQHintLine')}>
        <Heading icon="weight" label={t(lang, 'weightKgLabel')} />
        <NumberStepper
          testID="vitals-weight"
          title={t(lang, 'fmKg')}
          subtitle={lastLine(last.weightKg)}
          value={f.weightKg}
          step={0.5}
          min={V.weightKg.min}
          max={V.weightKg.max}
          startFrom={last.weightKg ?? 60}
          onChange={f.setWeightKg}
          minusLabel={less}
          plusLabel={more}
        />
        <FieldError text={fieldErrs.weightKg} />

        <Heading icon="blood_pressure" label={t(lang, 'bloodPressureLabel')} />
        <NumberStepper
          testID="vitals-bp-top"
          title={t(lang, 'fmBpTop')}
          subtitle={lastLine(last.systolic)}
          value={sys}
          step={1}
          min={V.systolic.min}
          max={V.systolic.max}
          startFrom={last.systolic ?? 120}
          onChange={(v) => setBp(v.replace(/\D/g, ''), dia)}
          minusLabel={less}
          plusLabel={more}
        />
        <NumberStepper
          testID="vitals-bp-bottom"
          title={t(lang, 'fmBpBottom')}
          subtitle={lastLine(last.diastolic)}
          value={dia}
          step={1}
          min={V.diastolic.min}
          max={V.diastolic.max}
          startFrom={last.diastolic ?? 80}
          onChange={(v) => setBp(sys, v.replace(/\D/g, ''))}
          minusLabel={less}
          plusLabel={more}
        />
        <FieldError text={fieldErrs.bloodPressure} />

        <Heading icon="blood_sugar" label={t(lang, 'bloodSugarLabel')} />
        <NumberStepper
          testID="vitals-sugar"
          title={t(lang, 'fmMgDl')}
          subtitle={lastLine(last.bloodSugar)}
          value={f.bloodSugar}
          step={5}
          min={V.bloodSugarMgDl.min}
          max={V.bloodSugarMgDl.max}
          startFrom={last.bloodSugar ?? 100}
          onChange={f.setBloodSugar}
          minusLabel={less}
          plusLabel={more}
        />
        <FieldError text={fieldErrs.bloodSugar} />
      </FormCard>

      <CollapsibleSection title={t(lang, 'fmVitalsExtra')} subtitle={t(lang, 'fmVitalsExtraSub')} badgeText={f.notes.trim() ? `1 ${t(lang, 'filledSuffix')}` : undefined}>
        <LabeledInput label={t(lang, 'notes')} value={f.notes} onChangeText={f.setNotes} multiline />
      </CollapsibleSection>
    </FormModal>
  );
}

function Heading({ icon, label }: { icon: 'weight' | 'blood_pressure' | 'blood_sugar'; label: string }) {
  return (
    <View style={{ marginBottom: 6 }}>
      <IconLabel icon={icon} label={label} textStyle={{ fontFamily: FONT_FAMILY.bold, fontSize: 13, color: COLORS.ink }} />
    </View>
  );
}
