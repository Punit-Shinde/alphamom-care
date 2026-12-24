import React from 'react';
import { FieldError, NumberStepper } from '../../../../components/FormKit';
import { LabeledInput } from '../../../../components/CommonUI';
import { t, type Language } from '../../../../i18n/translations';
import type { PregnancyLogs } from '../../hooks/usePregnancyLogs';

/** Her newest saved value of one vital (records newest date first), or '' when none. */
function lastValue(records: any[], pick: (r: any) => unknown): string {
  const sorted = [...records].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  for (const r of sorted) {
    const v = String(pick(r) ?? '').trim();
    if (v) return v;
  }
  return '';
}

/** "118/76" as its two numbers; an older text that is not like that keeps its parts as typed. */
function bpParts(bp: string): [string, string] {
  const [top = '', bottom = ''] = bp.split('/');
  return [top.trim(), bottom.trim()];
}

const num = (s: string, fallback: number) => (Number.isFinite(Number(s)) && s !== '' ? Number(s) : fallback);

/**
 * Weight, blood pressure (top and bottom number) and sugar as − n + steppers that start from her
 * last saved values, so most days need one or two taps. Saved as the same text as before ("118/76").
 */
export function VitalsFields({
  lang,
  logs,
  healthRecords,
  errorOf,
}: {
  lang: Language;
  logs: PregnancyLogs;
  healthRecords: any[];
  errorOf: (f: 'weight' | 'bp' | 'sugar') => string | undefined;
}) {
  const { motherWeight, setMotherWeight, motherBp, setMotherBp, motherSugar, setMotherSugar, motherHealthNotes, setMotherHealthNotes } = logs;
  const lastWeight = lastValue(healthRecords, (r) => r.weightKg);
  const lastBp = lastValue(healthRecords, (r) => r.bloodPressure);
  const lastSugar = lastValue(healthRecords, (r) => r.bloodSugar);
  const [lastTop, lastBottom] = bpParts(lastBp);
  const [top, bottom] = bpParts(motherBp);
  const lastText = (v: string) => (v ? t(lang, 'pfLastValue').replace('{v}', v) : undefined);
  const less = t(lang, 'qtyLess');
  const more = t(lang, 'qtyMore');
  // Both numbers or neither: one alone is refused on save with the "120/80" message
  const setBp = (a: string, b: string) => {
    const x = a.replace(/[^\d]/g, '');
    const y = b.replace(/[^\d]/g, '');
    setMotherBp(x || y ? `${x}/${y}` : '');
  };

  return (
    <>
      <NumberStepper
        testID="vitals-weight"
        title={t(lang, 'weightKgLabel')}
        subtitle={lastText(lastWeight)}
        value={motherWeight}
        step={0.1}
        min={20}
        max={250}
        startFrom={num(lastWeight, 60)}
        onChange={setMotherWeight}
        minusLabel={less}
        plusLabel={more}
      />
      <FieldError text={errorOf('weight')} />
      <NumberStepper
        testID="vitals-bp-top"
        title={t(lang, 'pfBpTop')}
        subtitle={lastText(lastBp)}
        value={top}
        step={1}
        min={60}
        max={250}
        startFrom={num(lastTop, 120)}
        onChange={(v) => setBp(v, bottom)}
        minusLabel={less}
        plusLabel={more}
      />
      <NumberStepper
        testID="vitals-bp-bottom"
        title={t(lang, 'pfBpBottom')}
        value={bottom}
        step={1}
        min={30}
        max={160}
        startFrom={num(lastBottom, 80)}
        onChange={(v) => setBp(top, v)}
        minusLabel={less}
        plusLabel={more}
      />
      <FieldError text={errorOf('bp')} />
      <NumberStepper
        testID="vitals-sugar"
        title={t(lang, 'bloodSugarLabel')}
        subtitle={lastText(lastSugar)}
        value={motherSugar}
        step={1}
        min={20}
        max={600}
        startFrom={num(lastSugar, 100)}
        onChange={setMotherSugar}
        minusLabel={less}
        plusLabel={more}
      />
      <FieldError text={errorOf('sugar')} />
      <LabeledInput label={t(lang, 'notes')} value={motherHealthNotes} onChangeText={setMotherHealthNotes} multiline />
    </>
  );
}
