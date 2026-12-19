import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ai } from '../../ai/i18n';
import { apiRequest } from '../../api/client';
import { DialogHeader, FormModal, InfoNotice, PrimaryButton } from '../CommonUI';
import { t, type Language } from '../../i18n/translations';
import { COLORS, FONT_FAMILY } from '../../theme';

type Vals = { sleepHours: number; waterGlasses: number; kickCount: number };
const EMPTY: Vals = { sleepHours: 0, waterGlasses: 0, kickCount: 0 };

function Stepper({
  label,
  value,
  step,
  max,
  onChange,
}: {
  label: string;
  value: number;
  step: number;
  max: number;
  onChange: (v: number) => void;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.ctrl}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`${label} -`}
          onPress={() => onChange(Math.max(0, value - step))}
          style={styles.btn}
        >
          <Ionicons name="remove" size={18} color={COLORS.deepTeal} />
        </TouchableOpacity>
        <Text style={styles.val}>{value}</Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`${label} +`}
          onPress={() => onChange(Math.min(max, value + step))}
          style={styles.btn}
        >
          <Ionicons name="add" size={18} color={COLORS.deepTeal} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

/** Sleep, water and (in pregnancy) baby kicks for one day, opened from the calendar's + Log. */
export function DailyLogModal({
  visible,
  date,
  dateLabel,
  lang,
  showKicks,
  onClose,
  onSaved,
}: {
  visible: boolean;
  date: string;
  dateLabel: string;
  lang: Language;
  showKicks: boolean;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const [vals, setVals] = useState<Vals>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  /** The day's saved values are in. Save waits for this, so a failed load never saves zeros over them. */
  const [loadedDate, setLoadedDate] = useState('');
  const loaded = loadedDate === date;
  /** The user already changed a value: a late load must not undo it */
  const touched = useRef(false);
  const change = (patch: Partial<Vals>) => {
    touched.current = true;
    setVals((p) => ({ ...p, ...patch }));
  };

  // Load what was already logged for this day
  useEffect(() => {
    if (!visible) return;
    let live = true;
    touched.current = false;
    apiRequest<{ log: any | null }>(`/daily-logs/${date}`)
      .then((res) => {
        if (!live) return;
        setError('');
        setLoadedDate(date);
        if (touched.current) return;
        setVals(
          res.log
            ? {
                sleepHours: Number(res.log.sleepHours) || 0,
                waterGlasses: Number(res.log.waterGlasses) || 0,
                kickCount: Number(res.log.kickCount) || 0,
              }
            : EMPTY
        );
      })
      .catch((e) => {
        if (!live) return;
        // Keep Save off: saving now could replace the day's real values with zeros
        setLoadedDate('');
        setError(t(lang, 'errLoadDay'));
      });
    return () => {
      live = false;
    };
  }, [visible, date]);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const body: Partial<Vals> = { sleepHours: vals.sleepHours, waterGlasses: vals.waterGlasses };
      if (showKicks) body.kickCount = vals.kickCount;
      await apiRequest(`/daily-logs/${date}`, { method: 'PUT', body });
      onSaved?.();
      onClose();
    } catch (e: any) {
      setError(e?.message || t(lang, 'errSaveEntry'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormModal
      visible={visible}
      onRequestClose={onClose}
      header={<DialogHeader title={t(lang, 'dailyLogTitle')} subtitle={dateLabel} />}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={onClose} style={{ flex: 1 }} />
          <PrimaryButton label={t(lang, 'save')} onPress={save} disabled={!loaded || saving} style={{ flex: 1 }} />
        </View>
      }
    >
      {error ? <InfoNotice text={error} tone="error" /> : null}
      <Stepper
        label={ai(lang, 'sleepWord')}
        value={vals.sleepHours}
        step={0.5}
        max={24}
        onChange={(v) => change({ sleepHours: v })}
      />
      <Stepper
        label={ai(lang, 'waterWord')}
        value={vals.waterGlasses}
        step={1}
        max={40}
        onChange={(v) => change({ waterGlasses: v })}
      />
      {showKicks ? (
        <>
          <Stepper
            label={ai(lang, 'kicksWord')}
            value={vals.kickCount}
            step={1}
            max={200}
            onChange={(v) => change({ kickCount: v })}
          />
          <Text style={styles.hint}>{ai(lang, 'kicksHint')}</Text>
        </>
      ) : null}
    </FormModal>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 8 },
  label: { fontFamily: FONT_FAMILY.bold, fontSize: 14, color: COLORS.ink, flexShrink: 1 },
  ctrl: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.softAqua,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  val: { fontFamily: FONT_FAMILY.extraBold, fontSize: 17, color: COLORS.deepTeal, minWidth: 38, textAlign: 'center' },
  hint: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: COLORS.inkMuted, marginTop: 4 },
});
