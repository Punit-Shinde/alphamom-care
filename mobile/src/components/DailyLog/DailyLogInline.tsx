import { useFields, field } from '../../stores/useFields';
import React, { useCallback, useEffect, useRef } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getTodayIstDate } from '@shared/dateUtils';
import { ai } from '../../ai/i18n';
import { apiRequest } from '../../api/client';
import { t, type Language } from '../../i18n/translations';
import { HEADER_DIVIDER, COLORS, FONT_FAMILY, PALETTE } from '../../theme';
import { PrimaryButton } from '../CommonUI';
import { Stepper } from './DailyLogModal';

type Vals = { sleepHours: number; waterGlasses: number; kickCount: number };
const EMPTY: Vals = { sleepHours: 0, waterGlasses: 0, kickCount: 0 };

/**
 * Today's sleep, water and (in pregnancy) baby kicks, right on Home: + / − and Save, no dialog.
 * Changes not saved by midnight are saved to their own day when the date changes (or the app
 * goes to the background). Earlier days stay editable from the Care Calendar.
 */
export function DailyLogInline({
  lang,
  showKicks,
  onSaved,
  standalone = false,
}: {
  lang: Language;
  showKicks: boolean;
  onSaved?: () => void;
  /** Its own card (Home), not a section under other content: no divider above it */
  standalone?: boolean;
}) {
  const [{ date, vals }, { date: setDate, vals: setVals }] = useFields(() => ({ date: getTodayIstDate(), vals: field<Vals>(EMPTY) }));
  /** The day whose saved values are in; Save waits for it, so zeros never overwrite them */
  const [{ loadedDate }, { loadedDate: setLoadedDate }] = useFields(() => ({ loadedDate: '' }));
  const loaded = loadedDate === date;
  const [{ dirty, saving, savedAt, error }, { dirty: setDirty, saving: setSaving, savedAt: setSavedAt, error: setError }] = useFields(() => ({ dirty: false, saving: false, savedAt: 0, error: '' }));
  // Latest values for the day-change and background saves, which run outside a render
  const latest = useRef({ date, vals, dirty, loaded, showKicks, onSaved });
  useEffect(() => {
    latest.current = { date, vals, dirty, loaded, showKicks, onSaved };
  });

  // Load the day's saved values; nothing is saved until they are in, so zeros never overwrite them
  useEffect(() => {
    let live = true;
    apiRequest<{ log: any | null }>(`/daily-logs/${date}`)
      .then((res) => {
        if (!live) return;
        setVals(
          res.log
            ? {
                sleepHours: Number(res.log.sleepHours) || 0,
                waterGlasses: Number(res.log.waterGlasses) || 0,
                kickCount: Number(res.log.kickCount) || 0,
              }
            : EMPTY
        );
        setDirty(false);
        setLoadedDate(date);
        setError('');
      })
      .catch(() => live && setError(t(lang, 'errLoadDay')));
    return () => {
      live = false;
    };
  }, [date, lang, setDirty, setError, setLoadedDate, setVals]);

  const put = useCallback(async (day: string, v: Vals, kicks: boolean) => {
    const body: Partial<Vals> = { sleepHours: v.sleepHours, waterGlasses: v.waterGlasses };
    if (kicks) body.kickCount = v.kickCount;
    await apiRequest(`/daily-logs/${day}`, { method: 'PUT', body });
  }, []);

  const save = async () => {
    if (saving || !loaded) return;
    setSaving(true);
    setError('');
    try {
      await put(date, vals, showKicks);
      setDirty(false);
      setSavedAt(Date.now());
      onSaved?.();
    } catch (e: any) {
      setError(e?.message || t(lang, 'errSaveEntry'));
    } finally {
      setSaving(false);
    }
  };

  // Midnight: keep what she entered on the day it belongs to, then start the new day
  useEffect(() => {
    const flush = async () => {
      const cur = latest.current;
      if (cur.dirty && cur.loaded) {
        await put(cur.date, cur.vals, cur.showKicks).catch(() => undefined);
        setDirty(false);
        cur.onSaved?.();
      }
    };
    const check = () => {
      const today = getTodayIstDate();
      if (today !== latest.current.date) void flush().then(() => setDate(today));
    };
    const timer = setInterval(check, 60_000);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') check();
      else if (st === 'background') void flush();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [put, setDate, setDirty]);

  const change = (patch: Partial<Vals>) => {
    setVals((p) => ({ ...p, ...patch }));
    setDirty(true);
    setSavedAt(0);
  };

  return (
    <View style={standalone ? undefined : styles.box}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{ai(lang, 'todayLogTitle')}</Text>
          <Text style={styles.hint}>{t(lang, 'dailyEntrySub')}</Text>
        </View>
        {savedAt && !dirty ? (
          <View style={styles.saved}>
            <Ionicons name="checkmark-circle" size={15} color={PALETTE.success.dark} />
            <Text style={styles.savedTxt}>{ai(lang, 'logSavedWord')}</Text>
          </View>
        ) : null}
      </View>
      {error ? <Text style={styles.err}>{error}</Text> : null}
      <Stepper icon="water" label={ai(lang, 'waterWord')} value={vals.waterGlasses} step={1} max={40} onChange={(v) => change({ waterGlasses: v })} />
      <Stepper icon="sleep" label={ai(lang, 'sleepWord')} value={vals.sleepHours} step={0.5} max={24} onChange={(v) => change({ sleepHours: v })} />
      {showKicks ? (
        <Stepper icon="kicks" label={ai(lang, 'kicksWord')} value={vals.kickCount} step={1} max={200} onChange={(v) => change({ kickCount: v })} />
      ) : null}
      {dirty ? (
        <PrimaryButton label={saving ? t(lang, 'loading') : t(lang, 'save')} onPress={save} disabled={!loaded || saving} style={{ marginTop: 6 }} />
      ) : null}
      <Text style={styles.hint}>{t(lang, 'logFilterHint')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: PALETTE.grey[200] },
  head: { ...HEADER_DIVIDER, marginBottom: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: FONT_FAMILY.extraBold, fontSize: 14.5, color: COLORS.ink },
  saved: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  savedTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12.5, color: PALETTE.success.dark },
  err: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12.5, color: PALETTE.error.dark, marginTop: 4 },
  hint: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: COLORS.inkMuted, marginTop: 6 },
});
