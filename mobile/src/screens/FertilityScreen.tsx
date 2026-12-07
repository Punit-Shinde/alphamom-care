import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest, getAuthToken } from '../api/client';
import { AppointmentsManager } from '../components/AppointmentsModal';
import {
  AlphaMomLoader,
  Card,
  CollapsibleList,
  CollapsibleSection,
  ConfirmDialog,
  FormModal,
  ILLUSTRATIONS,
  InfoNotice,
  JourneyMedicinesCard,
  KeyboardAwareScrollView,
  LabeledInput,
  PillBadge,
  PrimaryButton,
  SectionTitle,
  SelectDropdown,
} from '../components/CommonUI';
import { DatePickerField } from '../components/DateTimePickers';
import { t, type Language } from '../i18n/translations';
import { addDays } from '../offline/dateUtils';
import { useDateTimePrefs } from '../preferences/dateTimePrefs';
import { COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS } from '../theme';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

type DraftCycle = { startDate: string; endDate: string };

let sessionFertilityCache: { token: string | null; fertility: any; medicines: any[]; appointments: any[] } | null = null;

/**
 * Dedicated Period & Fertility Tracker screen:
 * - Caches loaded fertility data per session token so revisiting the tab renders immediately.
 * - Uses settled requests + timeout guard so slow secondary requests never trap the screen in loading.
 */
export function FertilityScreen({ lang }: { lang: Language }) {
  const { formatDate } = useDateTimePrefs();
  const mountedRef = useRef(true);
  const [loading, setLoading] = useState(!sessionFertilityCache?.fertility);
  const [loadFailed, setLoadFailed] = useState(false);
  const [fertility, setFertility] = useState<any>(sessionFertilityCache?.fertility ?? null);
  const [appointments, setAppointments] = useState<any[]>(sessionFertilityCache?.appointments ?? []);
  const [medicines, setMedicines] = useState<any[]>(sessionFertilityCache?.medicines ?? []);
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date();
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
  });

  // Initial setup form (up to 5 previous cycles) shown only when no periods exist yet
  const [draftCycles, setDraftCycles] = useState<DraftCycle[]>([
    { startDate: new Date().toISOString().slice(0, 10), endDate: '' },
  ]);
  const [irregular, setIrregular] = useState(
    Boolean(sessionFertilityCache?.fertility?.profile?.irregularCycles)
  );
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

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadAll = useCallback(async (showSpinner = false) => {
    const token = await getAuthToken().catch(() => null);
    if (sessionFertilityCache && sessionFertilityCache.token !== token) {
      sessionFertilityCache = null;
      if (mountedRef.current) {
        setFertility(null);
        setLoading(true);
      }
    } else if (showSpinner && mountedRef.current) {
      setLoading(true);
    }
    if (mountedRef.current) setLoadFailed(false);

    // Failsafe guarantee: never remain stuck in full-screen loading past 6 seconds
    const safetyTimer = setTimeout(() => {
      if (mountedRef.current) setLoading(false);
    }, 6000);

    try {
      const [fSettled, mSettled, aSettled] = await Promise.allSettled([
        apiRequest('/fertility'),
        apiRequest<{ active: any[] }>('/medicines'),
        apiRequest<{ appointments: any[] }>('/appointments'),
      ]);
      if (!mountedRef.current) return;

      let nextFertility = fertility;
      let nextMeds = medicines;
      let nextAppts = appointments;

      if (fSettled.status === 'fulfilled') {
        nextFertility = fSettled.value;
        setFertility(fSettled.value);
        if (fSettled.value?.profile?.irregularCycles !== undefined) {
          setIrregular(Boolean(fSettled.value.profile.irregularCycles));
        }
      } else if (!sessionFertilityCache?.fertility) {
        setLoadFailed(true);
      }

      if (mSettled.status === 'fulfilled') {
        nextMeds = mSettled.value.active || [];
        setMedicines(nextMeds);
      }
      if (aSettled.status === 'fulfilled') {
        nextAppts = aSettled.value.appointments || [];
        setAppointments(nextAppts);
      }

      if (fSettled.status === 'fulfilled') {
        sessionFertilityCache = {
          token,
          fertility: nextFertility,
          medicines: nextMeds,
          appointments: nextAppts,
        };
      }
    } catch {
      if (mountedRef.current && !sessionFertilityCache?.fertility) {
        setLoadFailed(true);
      }
    } finally {
      clearTimeout(safetyTimer);
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadAll();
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
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, dateStr: null });
    }
    const weekRows: Array<Array<{ day: number | null; dateStr: string | null }>> = [];
    for (let i = 0; i < cells.length; i += 7) {
      weekRows.push(cells.slice(i, i + 7));
    }

    const est = fertility?.estimates;
    const apptDates = new Set(appointments.map((a) => a.appointmentDate));
    const avgLen = Math.min(45, Math.max(20, Math.round(est?.avgCycleLength || fertility?.profile?.avgCycleLength || 28)));
    const isIrreg = Boolean(est?.irregularCycles ?? fertility?.profile?.irregularCycles);
    const fertOffsetStart = isIrreg ? -6 : -5;
    const fertOffsetEnd = isIrreg ? 2 : 1;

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
              <Ionicons name="chevron-back" size={18} color={COLORS.deepTeal} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() =>
                setCalMonth((prev) =>
                  prev.month === 11 ? { year: prev.year + 1, month: 0 } : { year: prev.year, month: prev.month + 1 }
                )
              }
              style={styles.calNavBtn}
            >
              <Ionicons name="chevron-forward" size={18} color={COLORS.deepTeal} />
            </TouchableOpacity>
          </View>
        </View>
        <Text style={[styles.bold, { textAlign: 'center', marginBottom: 10 }]}>
          {(() => {
            try {
              const loc = lang === 'hi' ? 'hi-IN' : lang === 'mr' ? 'mr-IN' : 'en-US';
              return new Intl.DateTimeFormat(loc, { month: 'long' }).format(new Date(year, month, 1));
            } catch {
              return MONTH_NAMES[month];
            }
          })()} {year}
        </Text>
        <View style={styles.calHeaderRow}>
          {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
            <Text key={idx} style={styles.calHeaderCell}>{t(lang, `wd_${idx}` as any)}</Text>
          ))}
        </View>
        <View style={styles.calWeeksWrap}>
          {weekRows.map((row, rIdx) => (
            <View key={`w-${rIdx}`} style={styles.calWeekRow}>
              {row.map((cell, cIdx) => {
                if (!cell.day || !cell.dateStr) {
                  return <View key={`e-${rIdx}-${cIdx}`} style={styles.calCellSlot} />;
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
                    style={styles.calCellSlot}
                  >
                    <View
                      style={[
                        styles.calDayCircle,
                        fertile && { backgroundColor: COLORS.softAqua },
                        period && { backgroundColor: COLORS.lightPink },
                        ovulation && { backgroundColor: COLORS.pastelTeal },
                      ]}
                    >
                      <Text
                        style={[
                          styles.calDayTxt,
                          ovulation && { color: '#FFFFFF', fontFamily: FONT_FAMILY.extraBold },
                          period && { color: COLORS.pinkDeep, fontFamily: FONT_FAMILY.extraBold },
                          fertile && !period && !ovulation && { color: COLORS.deepTeal, fontFamily: FONT_FAMILY.bold },
                        ]}
                      >
                        {cell.day}
                      </Text>
                    </View>
                    {hasAppt ? <View style={styles.calApptDot} /> : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </View>
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendSwatch, { backgroundColor: COLORS.lightPink }]} />
            <Text style={styles.legendTxt}>{t(lang, 'legendPeriodEst')}</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendSwatch, { backgroundColor: COLORS.softAqua }]} />
            <Text style={styles.legendTxt}>{t(lang, 'legendFertileEst')}</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendSwatch, { backgroundColor: COLORS.pastelTeal }]} />
            <Text style={styles.legendTxt}>{t(lang, 'legendOvulationEst')}</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot]} />
            <Text style={styles.legendTxt}>{t(lang, 'legendAppointment')}</Text>
          </View>
        </View>

        {visibleMonthCycles.length > 0 ? (
          <View style={styles.calEditBar}>
            <CollapsibleList items={visibleMonthCycles} limit={3} renderItem={(vc: any) => (
              <View key={vc.id} style={styles.calEditRow}>
                <Text style={styles.calEditText}>
                  {formatDate(vc.startDate)} → {vc.endDate ? formatDate(vc.endDate) : t(lang, 'endDateNotSet')}
                </Text>
                <TouchableOpacity onPress={() => openEditPeriodModal(vc)} style={styles.smallBtn}>
                  <Text style={styles.smallBtnTxt}>
                    {vc.endDate ? t(lang, 'edit') : t(lang, 'addEndDate')}
                  </Text>
                </TouchableOpacity>
              </View>
            )} />
          </View>
        ) : (
          <Text style={styles.calTapHint}>{t(lang, 'calTapHint')}</Text>
        )}
      </Card>
    );
  };

  if (loading && !fertility) {
    return (
      <View style={styles.center}>
        <AlphaMomLoader label={t(lang, 'sub_fertility')} subtitle={t(lang, 'periodFertilityLoading')} />
      </View>
    );
  }

  return (
    <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
      {loadFailed ? (
        <Card>
          <InfoNotice text={t(lang, 'couldNotRefreshFertility')} tone="warning" />
          <PrimaryButton label={t(lang, 'retry')} onPress={() => void loadAll(true)} />
        </Card>
      ) : null}
      {msg ? <InfoNotice text={msg} tone="aqua" /> : null}
      {errorMsg ? <InfoNotice text={errorMsg} tone="pink" /> : null}

      {!hasPeriods ? (
        /* INITIAL SETUP VIEW: Shown when zero period entries exist yet */
        <>
          <Card style={styles.heroBannerCard}>
            <View style={styles.heroBannerRow}>
              <Image source={ILLUSTRATIONS.period} style={styles.heroIllus} resizeMode="cover" />
              <View style={{ flex: 1 }}>
                <Text style={styles.pageHeading}>{t(lang, 'trackYourCycle')}</Text>
                <Text style={styles.muted}>
                  {t(lang, 'logRecentPeriodsSub')}
                </Text>
              </View>
            </View>
          </Card>

          <Card>
            <SectionTitle
              title={t(lang, 'logLast5Cycles')}
              subtitle={t(lang, 'selectStartEndDates')}
            />

            {draftCycles.map((cycle, index) => (
              <View key={index} style={styles.draftCycleBox}>
                <View style={styles.rowBetween}>
                  <PillBadge
                    label={index === 0 ? t(lang, 'cycle1Latest') : `${t(lang, 'prevCyclePrefix')} ${index + 1}`}
                    tone="teal"
                  />
                  {draftCycles.length > 1 ? (
                    <TouchableOpacity onPress={() => removeDraftCycleRow(index)} style={styles.removeBtn}>
                      <Ionicons name="trash-outline" size={16} color={COLORS.danger} />
                      <Text style={styles.removeBtnTxt}>{t(lang, 'removeLabel')}</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                <View style={{ marginTop: 10 }}>
                  <DatePickerField
                    label={t(lang, 'periodStartDateReq')}
                    value={cycle.startDate}
                    error={draftErrors[`c_${index}_start`]}
                    onChange={(val) => {
                      updateDraftCycle(index, 'startDate', val);
                      setDraftErrors((p) => ({ ...p, [`c_${index}_start`]: '', [`c_${index}_end`]: '' }));
                    }}
                  />
                  <DatePickerField
                    label={t(lang, 'periodEndDateOpt')}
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
                label={`${t(lang, 'addPrevCycleBtn')} (${draftCycles.length}/5)`}
                tone="outline"
                onPress={addDraftCycleRow}
                style={{ marginBottom: 14 }}
              />
            ) : null}

            <InfoNotice
              text={t(lang, 'after2CyclesNote')}
              tone="aqua"
            />
            <SelectDropdown
              label={t(lang, 'irregularPeriod')}
              value={irregular ? 'irregular' : 'regular'}
              options={[
                { value: 'regular', label: t(lang, 'regularCycles') },
                { value: 'irregular', label: t(lang, 'irregularCyclesLabel') },
              ]}
              onChange={(val) => setIrregular(val === 'irregular')}
            />

            <PrimaryButton
              label={savingSetup ? t(lang, 'loading') : t(lang, 'saveShowCalendar')}
              onPress={saveInitialCycles}
              disabled={savingSetup}
            />
          </Card>
        </>
      ) : (
        /* CALENDAR + PERIOD HISTORY VIEW: Unlocked once 1+ period records exist */
        <>
          <View style={styles.topActionRow}>
            <Image source={ILLUSTRATIONS.period} style={styles.topThumb} resizeMode="cover" />
            <View style={{ flex: 1 }}>
              <Text style={styles.pageHeading}>{t(lang, 'sub_fertility')}</Text>
              <Text style={styles.muted}>{t(lang, 'estimateBadge')}</Text>
            </View>
            <PrimaryButton
              label={`+ ${t(lang, 'logPeriod')}`}
              onPress={() => openAddPeriodModal()}
              style={{ paddingVertical: 10, paddingHorizontal: 14 }}
            />
          </View>

          {/* Visual Cycle Overview Cards */}
          <Card>
            <View style={styles.rowBetween}>
              <SectionTitle title={t(lang, 'cycleOverviewTitle')} />
              <TouchableOpacity onPress={() => setShowSettings((s) => !s)}>
                <Text style={styles.editLink}>
                  {showSettings ? t(lang, 'hideSettings') : t(lang, 'editPattern')}
                </Text>
              </TouchableOpacity>
            </View>
            <View style={styles.overviewGrid}>
              <View style={[styles.overviewBox, { backgroundColor: '#FEF4F6' }]}>
                <Ionicons name="water" size={18} color={COLORS.pinkDeep} />
                <Text style={styles.overviewVal}>{fertility?.profile?.avgCycleLength || 28} {t(lang, 'daysShort')}</Text>
                <Text style={styles.overviewLbl}>{t(lang, 'avgCycleShort')}</Text>
              </View>
              <View style={[styles.overviewBox, { backgroundColor: COLORS.softAqua }]}>
                <Ionicons name="calendar-outline" size={18} color={COLORS.deepTeal} />
                <Text style={styles.overviewVal}>{periodHistory.length} {t(lang, 'loggedWord')}</Text>
                <Text style={styles.overviewLbl}>{t(lang, 'loggedShort')}</Text>
              </View>
              <View style={[styles.overviewBox, { backgroundColor: PALETTE.success.lighter }]}>
                <Ionicons name="repeat" size={18} color={PALETTE.success.dark} />
                <Text style={styles.overviewVal}>{irregular ? t(lang, 'irregularShort') : t(lang, 'regularShort')}</Text>
                <Text style={styles.overviewLbl}>{t(lang, 'cyclePatternShort')}</Text>
              </View>
            </View>

            {showSettings ? (
              <View style={styles.settingsBox}>
                <InfoNotice
                  text={t(lang, 'after2CyclesNote')}
                  tone="aqua"
                />
                <SelectDropdown
                  label={t(lang, 'irregularPeriod')}
                  value={irregular ? 'irregular' : 'regular'}
                  options={[
                    { value: 'regular', label: t(lang, 'regularCycles') },
                    { value: 'irregular', label: t(lang, 'irregularCyclesLabel') },
                  ]}
                  onChange={(val) => setIrregular(val === 'irregular')}
                />
                <PrimaryButton label={t(lang, 'save')} onPress={saveCycleSettings} />
              </View>
            ) : null}
          </Card>

          {renderCycleCalendar()}

          {fertility?.estimates ? (
            <Card>
              <View style={styles.rowBetween}>
                <SectionTitle title={t(lang, 'fertilityWindowTitle')} subtitle={t(lang, 'estimatesNotMedical')} />
                <PillBadge label={t(lang, 'estimatesOnlyLabel')} tone="pink" />
              </View>
              <View style={styles.windowGrid}>
                <View style={[styles.windowTile, { backgroundColor: COLORS.lavender }]}>
                  <Ionicons name="flower-outline" size={18} color={COLORS.lavenderDeep} />
                  <Text style={styles.windowLabel}>{t(lang, 'estimatedOvulation')}</Text>
                  <Text style={styles.windowDate}>{formatDate(fertility.estimates.estimatedOvulationDate)}</Text>
                </View>
                <View style={[styles.windowTile, { backgroundColor: PALETTE.success.lighter }]}>
                  <Ionicons name="leaf-outline" size={18} color={PALETTE.success.dark} />
                  <Text style={styles.windowLabel}>{t(lang, 'estimatedFertileWindow')}</Text>
                  <Text style={styles.windowDate}>
                    {formatDate(fertility.estimates.estimatedFertileWindowStart)} →{' '}
                    {formatDate(fertility.estimates.estimatedFertileWindowEnd)}
                  </Text>
                </View>
                <View style={[styles.windowTile, { backgroundColor: '#FEF4F6' }]}>
                  <Ionicons name="calendar-clear-outline" size={18} color={COLORS.pinkDeep} />
                  <Text style={styles.windowLabel}>{t(lang, 'expectedNextPeriod')}</Text>
                  <Text style={styles.windowDate}>{formatDate(fertility.estimates.expectedNextPeriodDate)}</Text>
                </View>
              </View>
              <Text style={styles.smallDisclaimer}>{t(lang, 'estimatesNotMedical')}</Text>
            </Card>
          ) : null}

          <JourneyMedicinesCard
            medicines={medicines}
            contexts={['pre_pregnancy']}
            title={`${t(lang, 'sub_fertility')} • ${t(lang, 'mod_medicines')}`}
          />
          <AppointmentsManager lang={lang} defaultType="Gynecologist" onChanged={loadAll} />
        </>
      )}

      {/* ADD / EDIT PERIOD START OR END MODAL */}
      <FormModal visible={periodModalOpen} onRequestClose={() => setPeriodModalOpen(false)}>
        <Text style={styles.modalTitle}>
          {editingCycleId ? t(lang, 'updatePeriodEntry') : t(lang, 'logPeriod')}
        </Text>
        {modalError ? <InfoNotice text={modalError} tone="pink" /> : null}
        <DatePickerField
          label={t(lang, 'periodStartDateReq')}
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
          label={t(lang, 'periodEndDateOpt')}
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
        <CollapsibleSection
          title={t(lang, 'advCycleDetails')}
          subtitle={t(lang, 'advCycleDetailsSub')}
          badgeText={periodNotes.trim() ? `1 ${t(lang, 'filledSuffix')}` : undefined}
        >
          <LabeledInput
            label={t(lang, 'notes')}
            value={periodNotes}
            onChangeText={setPeriodNotes}
            multiline
          />
        </CollapsibleSection>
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
            <Text style={styles.modalDeleteTxt}>{t(lang, 'removeMistakenEntry')}</Text>
          </TouchableOpacity>
        ) : null}
      </FormModal>

      <ConfirmDialog
        visible={Boolean(deleteTargetId)}
        title={t(lang, 'confirmDelete')}
        message={t(lang, 'deletePeriodConfirm')}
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
  heroBannerCard: { backgroundColor: COLORS.lavender, borderColor: COLORS.lavenderBorder },
  heroBannerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroIllus: { width: 64, height: 64, borderRadius: 16, backgroundColor: '#FFFFFF' },
  topActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    ...SHADOWS.z12,
  },
  topThumb: { width: 44, height: 44, borderRadius: 12, backgroundColor: COLORS.lavender },
  pageHeading: { fontFamily: FONT_FAMILY.extraBold, fontSize: 18, color: COLORS.ink },
  overviewGrid: { flexDirection: 'row', gap: 8, marginTop: 4 },
  overviewBox: { flex: 1, borderRadius: RADII.md, padding: 10, alignItems: 'center', gap: 3 },
  overviewVal: { fontFamily: FONT_FAMILY.extraBold, fontSize: 14.5, color: COLORS.ink },
  overviewLbl: { fontFamily: FONT_FAMILY.regular, fontSize: 11, color: COLORS.inkMuted, textAlign: 'center' },
  windowGrid: { gap: 8, marginTop: 6 },
  windowTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  windowLabel: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12.5, color: COLORS.inkMuted, flex: 1 },
  windowDate: { fontFamily: FONT_FAMILY.bold, fontSize: 13, color: COLORS.ink },
  draftCycleBox: {
    backgroundColor: PALETTE.grey[50],
    borderRadius: RADII.md,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
  },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  removeBtnTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.danger },
  settingsBox: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: PALETTE.grey[200],
  },
  smallDisclaimer: { fontFamily: FONT_FAMILY.regular, fontSize: 11.5, color: COLORS.inkMuted, marginTop: 8, lineHeight: 16 },
  editLink: { fontFamily: FONT_FAMILY.bold, color: COLORS.deepTeal, fontSize: 13 },
  smallBtn: {
    backgroundColor: COLORS.softAqua,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.sm,
  },
  smallBtnTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.deepTeal },
  bold: { fontFamily: FONT_FAMILY.bold, fontSize: 14, color: COLORS.ink, flexShrink: 1 },
  muted: { fontFamily: FONT_FAMILY.regular, fontSize: 12.5, color: COLORS.inkMuted, marginTop: 2 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  calNavBtn: {
    backgroundColor: COLORS.softAqua,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calHeaderRow: { flexDirection: 'row', marginBottom: 6 },
  calHeaderCell: { flex: 1, textAlign: 'center', fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.inkMuted },
  calWeeksWrap: { gap: 4 },
  calWeekRow: { flexDirection: 'row', alignItems: 'center' },
  calCellSlot: {
    flex: 1,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  calDayCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calDayTxt: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13,
    lineHeight: 17,
    color: COLORS.ink,
    textAlign: 'center',
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  calApptDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: COLORS.peachDeep, position: 'absolute', bottom: 1 },
  legendDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.peachDeep },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendSwatch: { width: 12, height: 12, borderRadius: 4 },
  legendTxt: { fontFamily: FONT_FAMILY.regular, fontSize: 11.5, color: COLORS.inkMuted },
  calEditBar: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: PALETTE.grey[200],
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
    fontFamily: FONT_FAMILY.bold,
    fontSize: 12.5,
    color: COLORS.ink,
    flex: 1,
  },
  calTapHint: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 11.5,
    color: COLORS.inkMuted,
    marginTop: 10,
  },
  modalTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 18, color: COLORS.deepTeal, marginBottom: 12 },
  modalDeleteLink: {
    marginTop: 14,
    alignItems: 'center',
    paddingVertical: 6,
  },
  modalDeleteTxt: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 12.5,
    color: COLORS.danger,
  },
});
