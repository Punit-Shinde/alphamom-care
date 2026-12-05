import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../api/client';
import { AppointmentsManager } from '../components/AppointmentsModal';
import {
  Card,
  ConfirmDialog,
  FormModal,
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
import { addDays } from '../offline/dateUtils';
import { useDateTimePrefs } from '../preferences/dateTimePrefs';
import { COLORS, RADII } from '../theme';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

type DraftCycle = { startDate: string; endDate: string };

/**
 * Dedicated Period & Fertility Tracker screen:
 * - When no periods are logged yet, shows an initial form to log 1–5 previous cycles
 *   (start & end dates) before revealing the calendar.
 * - Once at least one period exists, shows cycle estimates, the calendar, period history,
 *   and an "+ Add Period" button/modal for logging new period start/end dates.
 */
export function FertilityScreen({ lang }: { lang: Language }) {
  const { formatDate } = useDateTimePrefs();
  const [loading, setLoading] = useState(true);
  const [fertility, setFertility] = useState<any>(null);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [medicines, setMedicines] = useState<any[]>([]);
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date();
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
  });

  // Initial setup form (up to 5 previous cycles) shown only when no periods exist yet
  const [draftCycles, setDraftCycles] = useState<DraftCycle[]>([
    { startDate: new Date().toISOString().slice(0, 10), endDate: '' },
  ]);
  const [irregular, setIrregular] = useState(false);
  const [savingSetup, setSavingSetup] = useState(false);

  // Add / Edit Period Modal (when calendar is unlocked)
  const [periodModalOpen, setPeriodModalOpen] = useState(false);
  const [editingCycleId, setEditingCycleId] = useState<string | null>(null);
  const [periodStart, setPeriodStart] = useState(new Date().toISOString().slice(0, 10));
  const [periodEnd, setPeriodEnd] = useState('');
  const [periodNotes, setPeriodNotes] = useState('');
  const [modalError, setModalError] = useState('');
  const [modalFieldErrors, setModalFieldErrors] = useState<Record<string, string>>({});
  const [draftErrors, setDraftErrors] = useState<Record<string, string>>({});
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [msg, setMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [fRes, mRes, aRes] = await Promise.all([
        apiRequest('/fertility'),
        apiRequest<{ active: any[] }>('/medicines'),
        apiRequest<{ appointments: any[] }>('/appointments'),
      ]);
      setFertility(fRes);
      if (fRes.profile?.irregularCycles !== undefined) {
        setIrregular(Boolean(fRes.profile.irregularCycles));
      }
      setMedicines(mRes.active || []);
      setAppointments(aRes.appointments || []);
    } catch {
      // handled cleanly
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const periodHistory: any[] = fertility?.periodHistory || [];
  const hasPeriods = periodHistory.length > 0;

  const updateDraftCycle = (index: number, field: keyof DraftCycle, val: string) => {
    setDraftCycles((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        if (field === 'startDate' && item.endDate && val && item.endDate < val) {
          return { startDate: val, endDate: '' };
        }
        return { ...item, [field]: val };
      })
    );
  };

  const addDraftCycleRow = () => {
    if (draftCycles.length >= 5) return;
    setDraftCycles((prev) => [...prev, { startDate: '', endDate: '' }]);
  };

  const removeDraftCycleRow = (index: number) => {
    if (draftCycles.length <= 1) return;
    setDraftCycles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const saveInitialCycles = async () => {
    setErrorMsg('');
    setMsg('');
    const errs: Record<string, string> = {};
    const filled = draftCycles.filter((c) => c.startDate.trim());
    if (filled.length === 0) {
      errs['c_0_start'] = 'Please select a Period Start Date.';
    }
    draftCycles.forEach((c, i) => {
      if (c.startDate && c.endDate && c.endDate < c.startDate) {
        errs[`c_${i}_end`] = 'End date cannot be earlier than start date.';
      }
    });
    if (Object.keys(errs).length > 0) {
      setDraftErrors(errs);
      return;
    }
    setDraftErrors({});

    setSavingSetup(true);
    try {
      const chronological = [...filled].sort((a, b) => a.startDate.localeCompare(b.startDate));

      // Compute average cycle duration from consecutive start dates if 2+ cycles were logged
      let computedAvg = 28;
      if (chronological.length >= 2) {
        const gaps: number[] = [];
        for (let i = 1; i < chronological.length; i++) {
          const prevMs = new Date(`${chronological[i - 1].startDate}T00:00:00Z`).getTime();
          const curMs = new Date(`${chronological[i].startDate}T00:00:00Z`).getTime();
          const diff = Math.round((curMs - prevMs) / 86_400_000);
          if (diff >= 18 && diff <= 60) gaps.push(diff);
        }
        if (gaps.length > 0) {
          computedAvg = Math.round(gaps.reduce((sum, g) => sum + g, 0) / gaps.length);
        }
      }

      for (const c of chronological) {
        await apiRequest('/fertility/cycles', {
          method: 'POST',
          body: {
            startDate: c.startDate,
            endDate: c.endDate || null,
            cycleLength: computedAvg,
            isIrregular: irregular,
            notes: '',
          },
        });
      }

      const latestStart = chronological[chronological.length - 1].startDate;
      await apiRequest('/fertility/profile', {
        method: 'PUT',
        body: {
          lmpDate: latestStart,
          avgCycleLength: computedAvg,
          irregularCycles: irregular,
        },
      });

      setMsg(`${chronological.length} period cycle${chronological.length > 1 ? 's' : ''} saved.`);
      await loadAll();
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Failed to save period records');
    } finally {
      setSavingSetup(false);
    }
  };

  const saveCycleSettings = async () => {
    setMsg('');
    const latestLmp = fertility?.profile?.lmpDate || periodHistory[0]?.startDate || null;
    await apiRequest('/fertility/profile', {
      method: 'PUT',
      body: {
        lmpDate: latestLmp,
        avgCycleLength: fertility?.profile?.avgCycleLength || 28,
        irregularCycles: irregular,
      },
    });
    setMsg('Cycle settings updated.');
    setShowSettings(false);
    await loadAll();
  };

  const openAddPeriodModal = (initialStart?: string) => {
    setEditingCycleId(null);
    setPeriodStart(initialStart || new Date().toISOString().slice(0, 10));
    setPeriodEnd('');
    setPeriodNotes('');
    setModalError('');
    setModalFieldErrors({});
    setPeriodModalOpen(true);
  };

  const openEditPeriodModal = (cycle: any) => {
    setEditingCycleId(cycle.id);
    setPeriodStart(cycle.startDate || new Date().toISOString().slice(0, 10));
    setPeriodEnd(cycle.endDate || '');
    setPeriodNotes(cycle.notes || '');
    setModalError('');
    setModalFieldErrors({});
    setPeriodModalOpen(true);
  };

  const savePeriodModal = async () => {
    setModalError('');
    const errs: Record<string, string> = {};
    if (!periodStart) {
      errs.periodStart = 'Period Start Date is required.';
    }
    if (periodStart && periodEnd && periodEnd < periodStart) {
      errs.periodEnd = 'Period End Date cannot be earlier than Start Date.';
    }
    if (Object.keys(errs).length > 0) {
      setModalFieldErrors(errs);
      return;
    }
    setModalFieldErrors({});
    try {
      if (editingCycleId) {
        await apiRequest(`/fertility/cycles/${editingCycleId}`, {
          method: 'PUT',
          body: {
            startDate: periodStart,
            endDate: periodEnd || null,
            isIrregular: irregular,
            notes: periodNotes,
          },
        });
        setMsg('Period entry updated.');
      } else {
        await apiRequest('/fertility/cycles', {
          method: 'POST',
          body: {
            startDate: periodStart,
            endDate: periodEnd || null,
            cycleLength: fertility?.profile?.avgCycleLength || 28,
            isIrregular: irregular,
            notes: periodNotes,
          },
        });
        setMsg('New period entry added.');
      }
      setPeriodModalOpen(false);
      await loadAll();
    } catch (e) {
      setModalError(e instanceof Error ? e.message : 'Failed to save period entry');
    }
  };

  const executeDeletePeriod = async () => {
    if (!deleteTargetId) return;
    await apiRequest(`/fertility/cycles/${deleteTargetId}`, { method: 'DELETE' });
    setDeleteTargetId(null);
    setMsg('Period entry deleted.');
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
    const apptDates = new Set(appointments.map((a) => a.appointmentDate));
    const avgLen = Math.min(45, Math.max(20, Math.round(est?.avgCycleLength || fertility?.profile?.avgCycleLength || 28)));
    const isIrreg = Boolean(est?.irregularCycles ?? fertility?.profile?.irregularCycles);
    const fertOffsetStart = isIrreg ? -6 : -5;
    const fertOffsetEnd = isIrreg ? 2 : 1;

    // Build ovulation & fertile windows for EVERY logged cycle (past months + current + upcoming)
    const chronological = [...periodHistory]
      .filter((c) => typeof c.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.startDate))
      .sort((a, b) => a.startDate.localeCompare(b.startDate));

    const windows: Array<{ ovulationDate: string; fertileStart: string; fertileEnd: string }> = [];
    const predictedPeriods: string[] = [];

    for (let i = 0; i < chronological.length; i++) {
      const curStart = chronological[i].startDate;
      const nextStart = chronological[i + 1]?.startDate || addDays(curStart, avgLen);
      const ovDate = addDays(nextStart, -14);
      windows.push({
        ovulationDate: ovDate,
        fertileStart: addDays(ovDate, fertOffsetStart),
        fertileEnd: addDays(ovDate, fertOffsetEnd),
      });
    }

    // Project 2 upcoming cycles after the latest period for future calendar browsing
    if (chronological.length > 0) {
      let anchorStart = chronological[chronological.length - 1].startDate;
      for (let p = 0; p < 2; p++) {
        const nextPeriod = addDays(anchorStart, avgLen);
        predictedPeriods.push(nextPeriod);
        const upcomingNext = addDays(nextPeriod, avgLen);
        const ovDate = addDays(upcomingNext, -14);
        windows.push({
          ovulationDate: ovDate,
          fertileStart: addDays(ovDate, fertOffsetStart),
          fertileEnd: addDays(ovDate, fertOffsetEnd),
        });
        anchorStart = nextPeriod;
      }
    }

    const findLoggedCycleForDay = (ds: string) =>
      periodHistory.find((c: any) => {
        if (!c.startDate) return false;
        if (c.endDate) return ds >= c.startDate && ds <= c.endDate;
        return ds === c.startDate;
      });

    const isPeriodDay = (ds: string) =>
      Boolean(
        est?.expectedNextPeriodDate === ds ||
          predictedPeriods.includes(ds) ||
          findLoggedCycleForDay(ds)
      );

    const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
    const visibleMonthCycles = periodHistory.filter(
      (c: any) =>
        (c.startDate && c.startDate.startsWith(monthPrefix)) ||
        (c.endDate && c.endDate.startsWith(monthPrefix))
    );

    const isOvulationDay = (ds: string) => windows.some((w) => w.ovulationDate === ds);
    const isFertileDay = (ds: string) => windows.some((w) => ds >= w.fertileStart && ds <= w.fertileEnd);

    return (
      <Card>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <SectionTitle title={t(lang, 'planningCalendar')} subtitle={t(lang, 'estimateBadge')} />
          </View>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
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
            const loggedCycle = findLoggedCycleForDay(ds);
            const period = isPeriodDay(ds);
            const ovulation = isOvulationDay(ds);
            const fertile = isFertileDay(ds);
            const hasAppt = apptDates.has(ds);

            return (
              <TouchableOpacity
                key={ds}
                activeOpacity={0.7}
                onPress={() => {
                  if (loggedCycle) {
                    openEditPeriodModal(loggedCycle);
                  } else {
                    openAddPeriodModal(ds);
                  }
                }}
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
              </TouchableOpacity>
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

        {visibleMonthCycles.length > 0 ? (
          <View style={styles.calEditBar}>
            {visibleMonthCycles.map((vc: any) => (
              <View key={vc.id} style={styles.calEditRow}>
                <Text style={styles.calEditText}>
                  Period: {formatDate(vc.startDate)} → {vc.endDate ? formatDate(vc.endDate) : 'End date not set'}
                </Text>
                <TouchableOpacity onPress={() => openEditPeriodModal(vc)} style={styles.smallBtn}>
                  <Text style={styles.smallBtnTxt}>
                    {vc.endDate ? t(lang, 'edit') : 'Add End Date'}
                  </Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.calTapHint}>Tap any highlighted period day to edit, or any date to log a period.</Text>
        )}
      </Card>
    );
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.deepTeal} />
      </View>
    );
  }

  return (
    <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
      {msg ? <InfoNotice text={msg} tone="aqua" /> : null}
      {errorMsg ? <InfoNotice text={errorMsg} tone="pink" /> : null}

      {!hasPeriods ? (
        /* INITIAL SETUP VIEW: Shown when zero period entries exist yet */
        <>
          <InfoNotice
            text="Log your recent periods (up to 5 previous cycles) to view your Period & Fertility Calendar and cycle predictions."
            tone="peach"
          />
          <Card>
            <SectionTitle
              title="Log Last Period Cycles (Up to 5)"
              subtitle="Select Period Start & End dates using the calendar"
            />

            {draftCycles.map((cycle, index) => (
              <View key={index} style={styles.draftCycleBox}>
                <View style={styles.rowBetween}>
                  <PillBadge
                    label={index === 0 ? 'Cycle 1 (Latest)' : `Previous Cycle ${index + 1}`}
                    tone="teal"
                  />
                  {draftCycles.length > 1 ? (
                    <TouchableOpacity onPress={() => removeDraftCycleRow(index)} style={styles.removeBtn}>
                      <Ionicons name="trash-outline" size={16} color={COLORS.danger} />
                      <Text style={styles.removeBtnTxt}>Remove</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                <View style={{ marginTop: 10 }}>
                  <DatePickerField
                    label="Period Start Date *"
                    value={cycle.startDate}
                    error={draftErrors[`c_${index}_start`]}
                    onChange={(val) => {
                      updateDraftCycle(index, 'startDate', val);
                      setDraftErrors((p) => ({ ...p, [`c_${index}_start`]: '', [`c_${index}_end`]: '' }));
                    }}
                  />
                  <DatePickerField
                    label="Period End Date (Optional)"
                    value={cycle.endDate}
                    initialFocusDate={cycle.startDate}
                    minDate={cycle.startDate || undefined}
                    error={draftErrors[`c_${index}_end`]}
                    onChange={(val) => {
                      updateDraftCycle(index, 'endDate', val);
                      setDraftErrors((p) => ({ ...p, [`c_${index}_end`]: '' }));
                    }}
                    optional
                  />
                </View>
              </View>
            ))}

            {draftCycles.length < 5 ? (
              <PrimaryButton
                label={`+ Add Previous Cycle (${draftCycles.length}/5)`}
                tone="outline"
                onPress={addDraftCycleRow}
                style={{ marginBottom: 14 }}
              />
            ) : null}

            <InfoNotice
              text="Note: After 2 entries of cycle, cycle duration is auto-calculated from your logged dates."
              tone="aqua"
            />
            <TouchableOpacity onPress={() => setIrregular(!irregular)} style={styles.toggleRow}>
              <Text style={styles.bold}>{t(lang, 'irregularPeriod')}</Text>
              <PillBadge label={irregular ? t(lang, 'yes') : t(lang, 'no')} tone={irregular ? 'warning' : 'teal'} />
            </TouchableOpacity>

            <PrimaryButton
              label={savingSetup ? t(lang, 'loading') : 'Save & Show Calendar'}
              onPress={saveInitialCycles}
              disabled={savingSetup}
            />
          </Card>
        </>
      ) : (
        /* CALENDAR + PERIOD HISTORY VIEW: Unlocked once 1+ period records exist */
        <>
          <View style={styles.topActionRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.pageHeading}>{t(lang, 'sub_fertility')}</Text>
              <Text style={styles.muted}>{t(lang, 'estimateBadge')}</Text>
            </View>
            <PrimaryButton
              label={`+ ${t(lang, 'add')} Period`}
              onPress={() => openAddPeriodModal()}
              style={{ paddingVertical: 10, paddingHorizontal: 14 }}
            />
          </View>

          {renderCycleCalendar()}

          {fertility?.estimates ? (
            <Card>
              <View style={styles.rowBetween}>
                <PillBadge label={t(lang, 'estimateBadge')} tone="pink" />
                <TouchableOpacity onPress={() => setShowSettings((s) => !s)}>
                  <Text style={styles.editLink}>
                    {showSettings ? 'Hide Cycle Settings' : 'Cycle Settings'}
                  </Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.estLine}>
                {t(lang, 'expectedNextPeriod')}: {formatDate(fertility.estimates.expectedNextPeriodDate)}
              </Text>
              <Text style={styles.estLine}>
                {t(lang, 'estimatedOvulation')}: {formatDate(fertility.estimates.estimatedOvulationDate)}
              </Text>
              <Text style={styles.estLine}>
                {t(lang, 'estimatedFertileWindow')}: {formatDate(fertility.estimates.estimatedFertileWindowStart)} → {formatDate(fertility.estimates.estimatedFertileWindowEnd)}
              </Text>
              <Text style={styles.muted}>
                Cycle Duration: {fertility?.profile?.avgCycleLength || 28} days •{' '}
                {periodHistory.length >= 2
                  ? 'Auto-calculated from your cycle entries'
                  : 'Note: Auto-calculated after 2 entries of cycle'}
              </Text>
              <Text style={styles.smallDisclaimer}>{fertility.estimates.estimateDisclaimer}</Text>

              {showSettings ? (
                <View style={styles.settingsBox}>
                  <InfoNotice
                    text="Note: After 2 entries of cycle, cycle duration is auto-calculated from your logged dates."
                    tone="aqua"
                  />
                  <TouchableOpacity onPress={() => setIrregular(!irregular)} style={styles.toggleRow}>
                    <Text style={styles.bold}>{t(lang, 'irregularPeriod')}</Text>
                    <PillBadge label={irregular ? t(lang, 'yes') : t(lang, 'no')} tone={irregular ? 'warning' : 'teal'} />
                  </TouchableOpacity>
                  <PrimaryButton label={t(lang, 'save')} onPress={saveCycleSettings} />
                </View>
              ) : null}
            </Card>
          ) : null}

          <JourneyMedicinesCard
            medicines={medicines}
            contexts={['pre_pregnancy']}
            title="Cycle & Fertility Medicine Reminders"
          />
          <AppointmentsManager lang={lang} defaultType="Gynecologist" onChanged={loadAll} />
        </>
      )}

      {/* ADD / EDIT PERIOD START OR END MODAL */}
      <FormModal visible={periodModalOpen} onRequestClose={() => setPeriodModalOpen(false)}>
        <Text style={styles.modalTitle}>
          {editingCycleId ? 'Update Period Entry' : t(lang, 'logPeriod')}
        </Text>
        {modalError ? <InfoNotice text={modalError} tone="pink" /> : null}
        <DatePickerField
          label="Period Start Date *"
          value={periodStart}
          error={modalFieldErrors.periodStart}
          onChange={(val) => {
            setPeriodStart(val);
            setModalFieldErrors((p) => ({ ...p, periodStart: '' }));
            if (periodEnd && val && periodEnd < val) {
              setPeriodEnd('');
            }
          }}
        />
        <DatePickerField
          label="Period End Date (Optional)"
          value={periodEnd}
          initialFocusDate={periodStart}
          minDate={periodStart || undefined}
          error={modalFieldErrors.periodEnd}
          onChange={(val) => {
            setPeriodEnd(val);
            setModalFieldErrors((p) => ({ ...p, periodEnd: '' }));
          }}
          optional
        />
        <LabeledInput
          label={t(lang, 'notes')}
          value={periodNotes}
          onChangeText={setPeriodNotes}
          placeholder="Flow / irregular cycle notes"
        />
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
          <PrimaryButton
            label={t(lang, 'cancel')}
            tone="outline"
            onPress={() => setPeriodModalOpen(false)}
            style={{ flex: 1 }}
          />
          <PrimaryButton label={t(lang, 'save')} onPress={savePeriodModal} style={{ flex: 1 }} />
        </View>
        {editingCycleId ? (
          <TouchableOpacity
            onPress={() => {
              const target = editingCycleId;
              setPeriodModalOpen(false);
              setDeleteTargetId(target);
            }}
            style={styles.modalDeleteLink}
          >
            <Text style={styles.modalDeleteTxt}>Remove mistaken entry</Text>
          </TouchableOpacity>
        ) : null}
      </FormModal>

      <ConfirmDialog
        visible={Boolean(deleteTargetId)}
        title={t(lang, 'confirmDelete')}
        message="Delete this logged period entry?"
        confirmLabel={t(lang, 'delete')}
        cancelLabel={t(lang, 'cancel')}
        onCancel={() => setDeleteTargetId(null)}
        onConfirm={executeDeletePeriod}
      />
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.cream },
  container: { flex: 1, backgroundColor: COLORS.cream },
  content: { padding: 16, paddingBottom: 32 },
  topActionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  pageHeading: { fontSize: 19, fontWeight: '800', color: COLORS.ink },
  draftCycleBox: {
    backgroundColor: COLORS.cream,
    borderRadius: RADII.md,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  removeBtnTxt: { fontSize: 12, fontWeight: '700', color: COLORS.danger },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    marginBottom: 8,
  },
  settingsBox: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  estLine: { fontSize: 13.5, fontWeight: '700', color: COLORS.ink, marginTop: 8 },
  smallDisclaimer: { fontSize: 11.5, color: COLORS.inkMuted, marginTop: 8, lineHeight: 16 },
  editLink: { color: COLORS.deepTeal, fontWeight: '700', fontSize: 13 },
  listRow: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  rowActions: { flexDirection: 'row', gap: 6 },
  smallBtn: {
    backgroundColor: COLORS.softAqua,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.sm,
  },
  smallBtnTxt: { fontSize: 12, fontWeight: '700', color: COLORS.deepTeal },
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
  calEditBar: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 8,
  },
  calEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  calEditText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.ink,
    flex: 1,
  },
  calTapHint: {
    fontSize: 11.5,
    color: COLORS.inkMuted,
    marginTop: 10,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.deepTeal, marginBottom: 12 },
  modalDeleteLink: {
    marginTop: 14,
    alignItems: 'center',
    paddingVertical: 6,
  },
  modalDeleteTxt: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.danger,
  },
});
