import React, { useCallback, useEffect, useState } from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiRequest } from '../api/client';
import { AppointmentsManager } from '../components/AppointmentsModal';
import {
  Card,
  InfoNotice,
  JourneyMedicinesCard,
  KeyboardAwareScrollView,
  LabeledInput,
  PillBadge,
  PrimaryButton,
  SectionTitle,
} from '../components/CommonUI';
import { DatePickerField } from '../components/DateTimePickers';
import { t, type Language } from '../i18n/translations';
import { useDateTimePrefs } from '../preferences/dateTimePrefs';
import { COLORS, RADII } from '../theme';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/**
 * Dedicated Period & Fertility Tracker screen for cycle history, ovulation,
 * and fertile window estimates independent of pregnancy or fertility treatments.
 */
export function FertilityScreen({ lang }: { lang: Language }) {
  const { formatDate } = useDateTimePrefs();
  const [fertility, setFertility] = useState<any>(null);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [medicines, setMedicines] = useState<any[]>([]);
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date();
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
  });
  const [lmpDate, setLmpDate] = useState(new Date().toISOString().slice(0, 10));
  const [avgCycle, setAvgCycle] = useState('28');
  const [irregular, setIrregular] = useState(false);
  const [periodStart, setPeriodStart] = useState(new Date().toISOString().slice(0, 10));
  const [periodEnd, setPeriodEnd] = useState('');
  const [periodNotes, setPeriodNotes] = useState('');
  const [msg, setMsg] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [fRes, mRes, aRes] = await Promise.all([
        apiRequest('/fertility'),
        apiRequest<{ active: any[] }>('/medicines'),
        apiRequest<{ appointments: any[] }>('/appointments'),
      ]);
      setFertility(fRes);
      if (fRes.profile?.lmpDate) setLmpDate(fRes.profile.lmpDate);
      if (fRes.profile?.avgCycleLength) setAvgCycle(String(fRes.profile.avgCycleLength));
      if (fRes.profile?.irregularCycles !== undefined) {
        setIrregular(Boolean(fRes.profile.irregularCycles));
      }
      setMedicines(mRes.active || []);
      setAppointments(aRes.appointments || []);
    } catch {
      // handled cleanly
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const saveFertilityProfile = async () => {
    setMsg('');
    await apiRequest('/fertility/profile', {
      method: 'PUT',
      body: {
        lmpDate,
        avgCycleLength: Number(avgCycle) || 28,
        irregularCycles: irregular,
      },
    });
    setMsg('Cycle & fertility estimates updated.');
    await loadAll();
  };

  const logPeriodCycle = async () => {
    setMsg('');
    await apiRequest('/fertility/cycles', {
      method: 'POST',
      body: {
        startDate: periodStart,
        endDate: periodEnd || null,
        cycleLength: Number(avgCycle) || 28,
        isIrregular: irregular,
        notes: periodNotes,
      },
    });
    setPeriodNotes('');
    setMsg('Period cycle logged.');
    await loadAll();
  };

  const renderCycleCalendar = () => {
    const { year, month } = calMonth;
    const firstDay = new Date(Date.UTC(year, month, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const cells: Array<{ day: number | null; dateStr: string | null }> = [];
    for (let i = 0; i < firstDay; i++) cells.push({ day: null, dateStr: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      cells.push({ day: d, dateStr: `${year}-${mm}-${dd}` });
    }

    const est = fertility?.estimates;
    const periodHistory = fertility?.periodHistory || [];
    const apptDates = new Set(appointments.map((a) => a.appointmentDate));

    const isPeriodDay = (ds: string) => {
      if (est?.expectedNextPeriodDate === ds) return true;
      return periodHistory.some((c: any) => {
        if (!c.startDate) return false;
        if (c.endDate) return ds >= c.startDate && ds <= c.endDate;
        return ds === c.startDate;
      });
    };

    const isFertileDay = (ds: string) =>
      Boolean(
        est &&
          ds >= est.estimatedFertileWindowStart &&
          ds <= est.estimatedFertileWindowEnd
      );

    return (
      <Card>
        <View style={styles.rowBetween}>
          <SectionTitle title={t(lang, 'planningCalendar')} subtitle={t(lang, 'estimateBadge')} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity
              onPress={() =>
                setCalMonth((prev) =>
                  prev.month === 0 ? { year: prev.year - 1, month: 11 } : { year: prev.year, month: prev.month - 1 }
                )
              }
              style={styles.calNavBtn}
            >
              <Text style={styles.calNavTxt}>‹</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() =>
                setCalMonth((prev) =>
                  prev.month === 11 ? { year: prev.year + 1, month: 0 } : { year: prev.year, month: prev.month + 1 }
                )
              }
              style={styles.calNavBtn}
            >
              <Text style={styles.calNavTxt}>›</Text>
            </TouchableOpacity>
          </View>
        </View>
        <Text style={[styles.bold, { textAlign: 'center', marginBottom: 8 }]}>
          {MONTH_NAMES[month]} {year}
        </Text>
        <View style={styles.calHeaderRow}>
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((wd, idx) => (
            <Text key={idx} style={styles.calHeaderCell}>{wd}</Text>
          ))}
        </View>
        <View style={styles.calGrid}>
          {cells.map((cell, idx) => {
            if (!cell.day || !cell.dateStr) {
              return <View key={idx} style={styles.calCell} />;
            }
            const ds = cell.dateStr;
            const period = isPeriodDay(ds);
            const ovulation = est?.estimatedOvulationDate === ds;
            const fertile = isFertileDay(ds);
            const hasAppt = apptDates.has(ds);

            return (
              <View
                key={ds}
                style={[
                  styles.calCell,
                  fertile && { backgroundColor: COLORS.softAqua },
                  period && { backgroundColor: COLORS.lightPink },
                  ovulation && { backgroundColor: COLORS.pastelTeal },
                ]}
              >
                <Text
                  style={[
                    styles.calDayTxt,
                    ovulation && { color: '#FFFFFF', fontWeight: '800' },
                    period && { color: COLORS.pinkDeep, fontWeight: '800' },
                  ]}
                >
                  {cell.day}
                </Text>
                {hasAppt ? <View style={styles.calApptDot} /> : null}
              </View>
            );
          })}
        </View>
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendSwatch, { backgroundColor: COLORS.lightPink }]} />
            <Text style={styles.legendTxt}>Period / Next Est.</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendSwatch, { backgroundColor: COLORS.softAqua }]} />
            <Text style={styles.legendTxt}>Fertile Window (Est.)</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendSwatch, { backgroundColor: COLORS.pastelTeal }]} />
            <Text style={styles.legendTxt}>Ovulation (Est.)</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.calApptDot, { position: 'relative', bottom: 0 }]} />
            <Text style={styles.legendTxt}>Appointment</Text>
          </View>
        </View>
      </Card>
    );
  };

  return (
    <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
      {msg ? <InfoNotice text={msg} tone="aqua" /> : null}
      <InfoNotice text={t(lang, 'estimateBadge')} tone="peach" />

      <Card>
        <SectionTitle title={t(lang, 'sub_fertility')} />
        <DatePickerField label={t(lang, 'lmpDate')} value={lmpDate} onChange={setLmpDate} />
        <LabeledInput label={t(lang, 'avgCycleDuration')} value={avgCycle} onChangeText={setAvgCycle} keyboardType="numeric" />
        <TouchableOpacity onPress={() => setIrregular(!irregular)} style={styles.toggleRow}>
          <Text style={styles.bold}>{t(lang, 'irregularPeriod')}</Text>
          <PillBadge label={irregular ? t(lang, 'yes') : t(lang, 'no')} tone={irregular ? 'warning' : 'teal'} />
        </TouchableOpacity>
        <PrimaryButton label={t(lang, 'save')} onPress={saveFertilityProfile} />

        {fertility?.estimates ? (
          <View style={styles.estimateBox}>
            <PillBadge label={t(lang, 'estimateBadge')} tone="pink" />
            <Text style={styles.estLine}>
              {t(lang, 'expectedNextPeriod')}: {formatDate(fertility.estimates.expectedNextPeriodDate)}
            </Text>
            <Text style={styles.estLine}>
              {t(lang, 'estimatedOvulation')}: {formatDate(fertility.estimates.estimatedOvulationDate)}
            </Text>
            <Text style={styles.estLine}>
              {t(lang, 'estimatedFertileWindow')}: {formatDate(fertility.estimates.estimatedFertileWindowStart)} → {formatDate(fertility.estimates.estimatedFertileWindowEnd)}
            </Text>
            <Text style={styles.smallDisclaimer}>{fertility.estimates.estimateDisclaimer}</Text>
          </View>
        ) : null}
      </Card>

      {renderCycleCalendar()}

      <Card>
        <SectionTitle title={t(lang, 'logPeriod')} />
        <DatePickerField label="Period Start Date" value={periodStart} onChange={setPeriodStart} />
        <DatePickerField label="Period End Date (Optional)" value={periodEnd} onChange={setPeriodEnd} optional />
        <LabeledInput label={t(lang, 'notes')} value={periodNotes} onChangeText={setPeriodNotes} placeholder="Flow / irregular cycle notes" />
        <PrimaryButton label={t(lang, 'add')} onPress={logPeriodCycle} />

        <Text style={[styles.bold, { marginTop: 14, marginBottom: 6 }]}>Period History</Text>
        {(fertility?.periodHistory || []).length === 0 ? (
          <Text style={styles.muted}>{t(lang, 'noItemsYet')}</Text>
        ) : (
          fertility.periodHistory.map((c: any) => (
            <View key={c.id} style={styles.listRow}>
              <Text style={styles.bold}>
                {formatDate(c.startDate)} {c.endDate ? `→ ${formatDate(c.endDate)}` : ''}
              </Text>
              <Text style={styles.muted}>
                {c.isIrregular ? 'Irregular cycle • ' : ''}
                {c.notes || 'Logged cycle'}
              </Text>
            </View>
          ))
        )}
      </Card>

      <JourneyMedicinesCard
        medicines={medicines}
        contexts={['pre_pregnancy']}
        title="Cycle & Fertility Medicine Reminders"
      />
      <AppointmentsManager lang={lang} defaultType="Gynecologist" onChanged={loadAll} />
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.cream },
  content: { padding: 16, paddingBottom: 32 },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    marginBottom: 8,
  },
  estimateBox: {
    marginTop: 14,
    padding: 12,
    borderRadius: RADII.md,
    backgroundColor: COLORS.cream,
    borderWidth: 1,
    borderColor: COLORS.peach,
  },
  estLine: { fontSize: 13.5, fontWeight: '700', color: COLORS.ink, marginTop: 6 },
  smallDisclaimer: { fontSize: 11.5, color: COLORS.inkMuted, marginTop: 8, lineHeight: 16 },
  listRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  bold: { fontSize: 14, fontWeight: '700', color: COLORS.ink, flexShrink: 1 },
  muted: { fontSize: 12.5, color: COLORS.inkMuted, marginTop: 2 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  calNavBtn: { backgroundColor: COLORS.softAqua, paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADII.sm },
  calNavTxt: { fontSize: 16, fontWeight: '800', color: COLORS.deepTeal },
  calHeaderRow: { flexDirection: 'row', marginBottom: 4 },
  calHeaderCell: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '700', color: COLORS.inkMuted },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calCell: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    position: 'relative',
  },
  calDayTxt: { fontSize: 12.5, fontWeight: '600', color: COLORS.ink },
  calApptDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.peachDeep, position: 'absolute', bottom: 4 },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendSwatch: { width: 12, height: 12, borderRadius: 3 },
  legendTxt: { fontSize: 11.5, color: COLORS.inkMuted },
});
