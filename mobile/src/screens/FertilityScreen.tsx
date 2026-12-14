import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest, getAuthToken } from '../api/client';
import {
  AlphaMomLoader,
  Card,
  CollapsibleSection,
  ConfirmDialog,
  DialogHeader,
  EmptyState,
  FormModal,
  HeaderActionButton,
  ILLUSTRATIONS,
  InfoNotice,
  JourneyMedicinesCard,
  JourneyMedicinesSubPage,
  KeyboardAwareScrollView,
  LabeledInput,
  PillBadge,
  PrimaryButton,
  SectionTitle,
  SelectDropdown,
  SubPageHeader,
  SummaryLinkCard,
} from '../components/CommonUI';
import { DatePickerField } from '../components/DateTimePickers';
import { t, type Language } from '../i18n/translations';
import { getTodayIstDate } from '../offline/dateUtils';
import { useDateTimePrefs } from '../preferences/dateTimePrefs';
import { useSessionState } from '../preferences/tabSessionState';
import { COLORS, FONT_FAMILY, PALETTE, RADII, NAV_CLEARANCE } from '../theme';

type DraftCycle = { startDate: string; endDate: string };

let sessionFertilityCache: { token: string | null; fertility: any; medicines: any[] } | null = null;

/**
 * Dedicated Period & Fertility Tracker screen:
 * - Caches loaded fertility data per session token so revisiting the tab renders immediately.
 * - Uses settled requests + timeout guard so slow secondary requests never trap the screen in loading.
 */
export function FertilityScreen({ lang, onManageMedicines }: { lang: Language; onManageMedicines?: () => void }) {
  const { formatDate } = useDateTimePrefs();
  const mountedRef = useRef(true);
  const [loading, setLoading] = useState(!sessionFertilityCache?.fertility);
  const [loadFailed, setLoadFailed] = useState(false);
  const [fertility, setFertility] = useState<any>(sessionFertilityCache?.fertility ?? null);
  const [medicines, setMedicines] = useState<any[]>(sessionFertilityCache?.medicines ?? []);
  const [subPage, setSubPage] = useSessionState<'root' | 'periodHistory' | 'medicines'>('fertility:subPage', 'root');
  const [overviewExplain, setOverviewExplain] = useState<'avgCycle' | 'entries' | 'pattern' | null>(null);

  useEffect(() => {
    if (subPage === 'root') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setSubPage('root');
      return true;
    });
    return () => sub.remove();
  }, [subPage]);

  // Initial setup form (up to 5 previous cycles) shown only when no periods exist yet
  const [draftCycles, setDraftCycles] = useState<DraftCycle[]>([
    { startDate: getTodayIstDate(), endDate: '' },
  ]);
  const [irregular, setIrregular] = useState(
    Boolean(sessionFertilityCache?.fertility?.profile?.irregularCycles)
  );
  const [savingSetup, setSavingSetup] = useState(false);

  // Add / Edit Period Modal (when calendar is unlocked)
  const [periodModalOpen, setPeriodModalOpen] = useState(false);
  const [editingCycleId, setEditingCycleId] = useState<string | null>(null);
  const [periodStart, setPeriodStart] = useState(getTodayIstDate());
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
      const [fSettled, mSettled] = await Promise.allSettled([
        apiRequest('/fertility'),
        apiRequest<{ active: any[] }>('/medicines'),
      ]);
      if (!mountedRef.current) return;

      let nextFertility = fertility;
      let nextMeds = medicines;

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

      if (fSettled.status === 'fulfilled') {
        sessionFertilityCache = {
          token,
          fertility: nextFertility,
          medicines: nextMeds,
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

      setMsg(t(lang, 'cyclesSavedHomeHint'));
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
    setPeriodStart(initialStart || getTodayIstDate());
    setPeriodEnd('');
    setPeriodNotes('');
    setModalError('');
    setModalFieldErrors({});
    setPeriodModalOpen(true);
  };

  const openEditPeriodModal = (cycle: any) => {
    setEditingCycleId(cycle.id);
    setPeriodStart(cycle.startDate || getTodayIstDate());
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

  const renderPeriodHistoryList = () => (
    <SummaryLinkCard
      title={t(lang, 'periodHistoryTitle')}
      subtitle={t(lang, 'periodHistorySub')}
      imageSource={ILLUSTRATIONS.periodHistory}
      count={periodHistory.length}
      onPress={() => setSubPage('periodHistory')}
    />
  );

  if (loading && !fertility) {
    return (
      <View style={styles.center}>
        <AlphaMomLoader label={t(lang, 'sub_fertility')} subtitle={t(lang, 'periodFertilityLoading')} />
      </View>
    );
  }

  return (
    <>
      {subPage === 'periodHistory' ? (
        <View style={styles.container}>
          <SubPageHeader
            onBack={() => setSubPage('root')}
            breadcrumbs={[
              { label: t(lang, 'tab_period'), onPress: () => setSubPage('root') },
              { label: t(lang, 'periodHistoryTitle') },
            ]}
            fullWidthAction={{
              label: `+ ${t(lang, 'logPeriod')}`,
              onPress: () => openAddPeriodModal(),
            }}
          />
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.subPageScrollBody}
            showsVerticalScrollIndicator={false}
          >
            <InfoNotice text={t(lang, 'careCalendarSub')} tone="info" />
            {periodHistory.length === 0 ? (
              <Card style={{ marginBottom: 0 }}>
                <EmptyState imageSource={ILLUSTRATIONS.period} title={t(lang, 'noItemsYet')} compact />
              </Card>
            ) : (
              periodHistory.map((vc: any) => (
                <View key={vc.id} style={styles.subPageRowCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.calEditText}>
                      {formatDate(vc.startDate)} → {vc.endDate ? formatDate(vc.endDate) : t(lang, 'endDateNotSet')}
                    </Text>
                    {vc.notes ? <Text style={styles.muted}>{vc.notes}</Text> : null}
                  </View>
                  <TouchableOpacity onPress={() => openEditPeriodModal(vc)} style={styles.smallBtn}>
                    <Text style={styles.smallBtnTxt}>
                      {vc.endDate ? t(lang, 'edit') : t(lang, 'addEndDate')}
                    </Text>
                  </TouchableOpacity>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      ) : subPage === 'medicines' ? (
        <JourneyMedicinesSubPage
          title={t(lang, 'bcMedicines')}
          medicines={medicines}
          contexts={['pre_pregnancy']}
          parentBreadcrumb={t(lang, 'tab_period')}
          onBack={() => setSubPage('root')}
          onManage={onManageMedicines}
        />
      ) : (
    <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
      {loadFailed ? (
        <Card>
          <InfoNotice text={t(lang, 'couldNotRefreshFertility')} tone="warning" />
          <PrimaryButton label={t(lang, 'retry')} onPress={() => void loadAll(true)} />
        </Card>
      ) : null}
      {msg ? <InfoNotice text={msg} tone="success" /> : null}
      {errorMsg ? <InfoNotice text={errorMsg} tone="error" /> : null}

      {!hasPeriods ? (
        /* INITIAL SETUP VIEW: Shown when zero period entries exist yet */
        <>
          <Card style={styles.heroCard}>
            <View style={styles.heroRow}>
              <Image source={ILLUSTRATIONS.period} style={styles.heroIllus} resizeMode="cover" />
              <View style={{ flex: 1 }}>
                <Text style={styles.heroTitle}>{t(lang, 'trackYourCycle')}</Text>
                <Text style={styles.muted} numberOfLines={1}>
                  {t(lang, 'fertilityWindowSub')}
                </Text>
              </View>
            </View>
          </Card>

          <Card>
            <SectionTitle
              title={t(lang, 'logLast5Cycles')}
              subtitle={t(lang, 'selectStartEndDates')}
            />
            <InfoNotice text={t(lang, 'logRecentPeriodsSub')} tone="info" />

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
              tone="info"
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
              label={savingSetup ? t(lang, 'loading') : t(lang, 'saveCyclesBtn')}
              onPress={saveInitialCycles}
              disabled={savingSetup}
            />
          </Card>
        </>
      ) : (
        /* CALENDAR + PERIOD HISTORY VIEW: Unlocked once 1+ period records exist */
        <>
          <Card style={styles.heroCard}>
            <View style={styles.heroRow}>
              <Image source={ILLUSTRATIONS.period} style={styles.heroIllus} resizeMode="cover" />
              <View style={{ flex: 1 }}>
                <Text style={styles.heroTitle}>{t(lang, 'sub_fertility')}</Text>
                <Text style={styles.muted}>{t(lang, 'estimateBadge')}</Text>
              </View>
              <HeaderActionButton
                label={`+ ${t(lang, 'add')}`}
                onPress={() => openAddPeriodModal()}
              />
            </View>
          </Card>

          {/* Visual Cycle Overview Cards */}
          <Card>
            <SectionTitle
              title={t(lang, 'cycleOverviewTitle')}
              subtitle={t(lang, 'cycleSummarySub')}
              right={
                <HeaderActionButton
                  label={showSettings ? t(lang, 'hideSettings') : t(lang, 'editPattern')}
                  tone={showSettings ? 'cancel' : 'outline'}
                  onPress={() => setShowSettings((s) => !s)}
                />
              }
            />
            <View style={styles.overviewGrid}>
              <TouchableOpacity
                activeOpacity={0.78}
                onPress={() => setOverviewExplain('avgCycle')}
                accessibilityRole="button"
                style={[styles.overviewBox, { backgroundColor: '#FEF4F6' }]}
              >
                <Ionicons name="water" size={18} color={COLORS.pinkDeep} />
                <Text style={styles.overviewVal}>{fertility?.profile?.avgCycleLength || 28} {t(lang, 'daysShort')}</Text>
                <Text style={styles.overviewLbl}>{t(lang, 'avgCycleShort')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.78}
                onPress={() => setOverviewExplain('entries')}
                accessibilityRole="button"
                style={[styles.overviewBox, { backgroundColor: COLORS.softAqua }]}
              >
                <Ionicons name="calendar-outline" size={18} color={COLORS.deepTeal} />
                <Text style={styles.overviewVal}>{periodHistory.length} {t(lang, 'loggedWord')}</Text>
                <Text style={styles.overviewLbl}>{t(lang, 'loggedShort')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.78}
                onPress={() => setOverviewExplain('pattern')}
                accessibilityRole="button"
                style={[styles.overviewBox, { backgroundColor: PALETTE.success.lightest }]}
              >
                <Ionicons name="repeat" size={18} color={PALETTE.success.dark} />
                <Text style={styles.overviewVal}>{irregular ? t(lang, 'irregularShort') : t(lang, 'regularShort')}</Text>
                <Text style={styles.overviewLbl}>{t(lang, 'cyclePatternShort')}</Text>
              </TouchableOpacity>
            </View>

            {showSettings ? (
              <View style={styles.settingsBox}>
                <InfoNotice
                  text={t(lang, 'after2CyclesNote')}
                  tone="info"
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

          {fertility?.estimates ? (
            <Card>
              <SectionTitle
                title={t(lang, 'fertilityWindowTitle')}
                subtitle={t(lang, 'fertilityWindowSub')}
                right={<PillBadge label={t(lang, 'estimatesOnlyLabel')} tone="pink" />}
              />
              <InfoNotice text={t(lang, 'estimatesNotMedical')} tone="info" />
              <View style={styles.windowGrid}>
                <View style={[styles.windowTile, { backgroundColor: COLORS.lavender }]}>
                  <Ionicons name="flower-outline" size={18} color={COLORS.lavenderDeep} />
                  <Text style={styles.windowLabel}>{t(lang, 'estimatedOvulation')}</Text>
                  <Text style={styles.windowDate}>{formatDate(fertility.estimates.estimatedOvulationDate)}</Text>
                </View>
                <View style={[styles.windowTile, { backgroundColor: PALETTE.success.lightest }]}>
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
            </Card>
          ) : null}

          {renderPeriodHistoryList()}

          <JourneyMedicinesCard
            medicines={medicines}
            contexts={['pre_pregnancy']}
            title={`${t(lang, 'sub_fertility')} • ${t(lang, 'mod_medicines')}`}
            onPress={() => setSubPage('medicines')}
          />
        </>
      )}
    </KeyboardAwareScrollView>
      )}

      {/* ADD / EDIT PERIOD START OR END MODAL */}
      <FormModal
        visible={periodModalOpen}
        onRequestClose={() => setPeriodModalOpen(false)}
        header={
          <DialogHeader
            title={editingCycleId ? t(lang, 'updatePeriodEntry') : t(lang, 'logPeriod')}
            subtitle={t(lang, 'periodHistorySub')}
          />
        }
        footer={
          <>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <PrimaryButton
                label={t(lang, 'cancel')}
                tone="cancel"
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
          </>
        }
      >
        {modalError ? <InfoNotice text={modalError} tone="error" /> : null}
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

      {/* CYCLE OVERVIEW METRIC EXPLANATION MODAL */}
      <FormModal
        visible={Boolean(overviewExplain)}
        onRequestClose={() => setOverviewExplain(null)}
        header={
          <DialogHeader
            title={
              overviewExplain === 'avgCycle'
                ? t(lang, 'avgCycleShort')
                : overviewExplain === 'entries'
                  ? t(lang, 'loggedShort')
                  : t(lang, 'cyclePatternShort')
            }
            subtitle={t(lang, 'whatThisMeansTitle')}
          />
        }
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {overviewExplain === 'entries' ? (
              <PrimaryButton
                label={t(lang, 'periodHistoryTitle')}
                tone="outline"
                onPress={() => {
                  setOverviewExplain(null);
                  setSubPage('periodHistory');
                }}
                style={{ flex: 1 }}
              />
            ) : (
              <PrimaryButton
                label={t(lang, 'editPattern')}
                tone="outline"
                onPress={() => {
                  setOverviewExplain(null);
                  setShowSettings(true);
                }}
                style={{ flex: 1 }}
              />
            )}
            <PrimaryButton label={t(lang, 'close')} tone="cancel" onPress={() => setOverviewExplain(null)} style={{ flex: 1 }} />
          </View>
        }
      >
        {overviewExplain === 'avgCycle' ? (
          <View style={styles.explainBox}>
            <Text style={styles.bold}>
              {fertility?.profile?.avgCycleLength || 28} {t(lang, 'daysShort')}
            </Text>
            <Text style={styles.explainBody}>
              Average cycle length measures the number of days from the start of one period (Day 1) to the day before your next period begins. Most typical cycles fall between 21 and 35 days (default 28 days until 2+ cycles are logged).
            </Text>
            <Text style={styles.explainBody}>
              AlphaMom Care uses your average cycle length to estimate your upcoming period start date, fertile window, and ovulation day.
            </Text>
          </View>
        ) : null}
        {overviewExplain === 'entries' ? (
          <View style={styles.explainBox}>
            <Text style={styles.bold}>
              {periodHistory.length} {t(lang, 'loggedWord')}
            </Text>
            <Text style={styles.explainBody}>
              This counts the total period cycles you have saved in the tracker. Logging at least 2 or more full cycles helps compute your true personal cycle length instead of relying solely on the 28-day default.
            </Text>
            <Text style={styles.explainBody}>
              Tap any entry in Logged Period History to update dates or notes as your cycle changes.
            </Text>
          </View>
        ) : null}
        {overviewExplain === 'pattern' ? (
          <View style={styles.explainBox}>
            <Text style={styles.bold}>
              {irregular ? t(lang, 'irregularCyclesLabel') : t(lang, 'regularCycles')}
            </Text>
            <Text style={styles.explainBody}>
              Regular cycles follow a consistent length each month, making estimated ovulation and fertile windows steadier. Irregular cycles vary noticeably from month to month (common with PCOS, stress, or postpartum recovery), so calendar estimates should be treated as broad guides only and confirmed with your doctor.
            </Text>
          </View>
        ) : null}
      </FormModal>
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.appBg },
  container: { flex: 1, backgroundColor: COLORS.appBg },
  content: { padding: 16, paddingBottom: NAV_CLEARANCE },
  subPageScrollBody: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: NAV_CLEARANCE },
  subPageRowCard: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    padding: 14,
    marginBottom: 8,
  },
  heroCard: { borderWidth: 1.5, borderColor: COLORS.lavenderBorder },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroIllus: { width: 56, height: 56, borderRadius: 15, backgroundColor: COLORS.lavender },
  heroTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 18, color: COLORS.ink },
  overviewGrid: { flexDirection: 'row', gap: 8, marginTop: 4 },
  overviewBox: { flex: 1, borderRadius: RADII.md, padding: 10, alignItems: 'center', gap: 3 },
  overviewVal: { fontFamily: FONT_FAMILY.extraBold, fontSize: 14.5, color: COLORS.ink },
  overviewLbl: { fontFamily: FONT_FAMILY.semiBold, fontSize: 11.5, color: PALETTE.grey[700], textAlign: 'center' },
  windowGrid: { gap: 8, marginTop: 6 },
  windowTile: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  windowLabel: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12.5, color: PALETTE.grey[700], flex: 1, flexShrink: 1 },
  windowDate: { fontFamily: FONT_FAMILY.bold, fontSize: 13, color: COLORS.ink, flexShrink: 1, textAlign: 'right' },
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
  smallDisclaimer: { fontFamily: FONT_FAMILY.regular, fontSize: 11.5, color: PALETTE.grey[700], marginTop: 8, lineHeight: 16 },
  editLink: { fontFamily: FONT_FAMILY.bold, color: COLORS.deepTeal, fontSize: 13 },
  smallBtn: {
    backgroundColor: COLORS.softAqua,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: RADII.sm,
  },
  smallBtnTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.deepTeal },
  bold: { fontFamily: FONT_FAMILY.bold, fontSize: 14, color: COLORS.ink, flexShrink: 1 },
  muted: { fontFamily: FONT_FAMILY.regular, fontSize: 12.5, color: PALETTE.grey[700], marginTop: 2 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  calEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.grey[200],
  },
  calEditText: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 12.5,
    color: COLORS.ink,
    flex: 1,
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
  explainBox: {
    gap: 10,
    paddingBottom: 6,
  },
  explainBody: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: PALETTE.grey[700],
  },
});
