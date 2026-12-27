import { RequestState } from '../../components/RequestState';
import { useFields, field } from '../../stores/useFields';
import React, { useEffect } from 'react';
import {
  BackHandler,
  Image,
  Text,
  View,
} from 'react-native';
import { apiRequest } from '../../api/client';
import {
  Card,
  ConfirmDialog,
  HeaderActionButton,
  ILLUSTRATIONS,
  InfoNotice,
  SectionTitle,
  JourneyMedicinesCard,
  JourneyMedicinesSubPage,
  KeyboardAwareScrollView,
  PrimaryButton,
  SummaryLinkCard,
  FadeInView,
  SkeletonPage,
} from '../../components/CommonUI';
import { t, type Language } from '../../i18n/translations';
import { getTodayIstDate } from '@shared/dateUtils';
import { useDateTimePrefs } from '../../preferences/dateTimePrefs';
import { useSessionState } from '../../preferences/tabSessionState';
import { styles } from './styles';
import {
  LONG_PERIOD_DAYS,
  longPeriodWarning,
  periodEntryFieldError,
  periodLengthDays,
  type DraftCycle,
} from './utils';
import { useFertilityData } from './hooks/useFertilityData';
import { CycleOverviewCard } from './components/CycleOverviewCard';
import { FertilityWindowCard } from './components/FertilityWindowCard';
import { InitialSetupView } from './components/InitialSetupView';
import { OverviewExplainModal } from './components/OverviewExplainModal';
import { PeriodEntryModal } from './components/PeriodEntryModal';
import { PeriodHistorySubPage } from './components/PeriodHistorySubPage';

/**
 * Dedicated Period & Fertility Tracker screen:
 * - Caches loaded fertility data per session token so revisiting the tab renders immediately.
 * - Uses settled requests + timeout guard so slow secondary requests never trap the screen in loading.
 */
export function FertilityScreen({ lang, onManageMedicines }: { lang: Language; onManageMedicines?: () => void }) {
  const { formatDate } = useDateTimePrefs();
  const { loading, loadFailed, fertility, medicines, irregular, setIrregular, loadAll } = useFertilityData();
  const [subPage, setSubPage] = useSessionState<'root' | 'periodHistory' | 'medicines'>('fertility:subPage', 'root');
  const [{ overviewExplain }, { overviewExplain: setOverviewExplain }] = useFields(() => ({ overviewExplain: field<'avgCycle' | 'entries' | 'pattern' | null>(null) }));

  useEffect(() => {
    if (subPage === 'root') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setSubPage('root');
      return true;
    });
    return () => sub.remove();
  }, [subPage, setSubPage]);

  // Initial setup form (up to 5 previous cycles) shown only when no periods exist yet
  const [{ draftCycles, preferredCycleLen, savingSetup }, {
    draftCycles: setDraftCycles,
    preferredCycleLen: setPreferredCycleLen,
    savingSetup: setSavingSetup,
  }] = useFields(() => ({
    draftCycles: field<DraftCycle[]>([
    { startDate: getTodayIstDate(), endDate: '' },
  ]),
    preferredCycleLen: field<number>(28),
    savingSetup: false,
  }));

  // Add / Edit Period Modal (when calendar is unlocked)
  const [{
    periodModalOpen,
    editingCycleId,
    periodStart,
    periodEnd,
    periodFlow,
    periodSymptoms,
    periodNotes,
    modalError,
    modalFieldErrors,
    draftErrors,
  }, {
    periodModalOpen: setPeriodModalOpen,
    editingCycleId: setEditingCycleId,
    periodStart: setPeriodStart,
    periodEnd: setPeriodEnd,
    periodFlow: setPeriodFlow,
    periodSymptoms: setPeriodSymptoms,
    periodNotes: setPeriodNotes,
    modalError: setModalError,
    modalFieldErrors: setModalFieldErrors,
    draftErrors: setDraftErrors,
  }] = useFields(() => ({
    periodModalOpen: false,
    editingCycleId: field<string | null>(null),
    periodStart: getTodayIstDate(),
    periodEnd: '',
    periodFlow: '',
    periodSymptoms: field<string[]>([]),
    periodNotes: '',
    modalError: '',
    modalFieldErrors: field<Record<string, string>>({}),
    draftErrors: field<Record<string, string>>({}),
  }));
  // Dates of a long period she was warned about ("start|end"); a second Save with them goes ahead
  const [{ longPeriodOkFor, deleteTargetId, showSettings, msg, errorMsg }, {
    longPeriodOkFor: setLongPeriodOkFor,
    deleteTargetId: setDeleteTargetId,
    showSettings: setShowSettings,
    msg: setMsg,
    errorMsg: setErrorMsg,
  }] = useFields(() => ({
    longPeriodOkFor: '',
    deleteTargetId: field<string | null>(null),
    showSettings: false,
    msg: '',
    errorMsg: '',
  }));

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
      errs['c_0_start'] = t(lang, 'errPeriodStartRequired');
    }
    draftCycles.forEach((c, i) => {
      if (c.startDate && c.endDate && c.endDate < c.startDate) {
        errs[`c_${i}_end`] = t(lang, 'errEndBeforeStart');
        return;
      }
      if (!c.startDate) return;
      // Future dates, and two rows with the same or overlapping dates (checked against the rows above it)
      const clash = periodEntryFieldError(lang, { startDate: c.startDate, endDate: c.endDate || null }, draftCycles.slice(0, i));
      if (clash) errs[`c_${i}_${clash.field}`] = clash.message;
    });
    // Unusually long periods are saved only when she taps Save again with the same dates
    const longKey = draftCycles.map((c) => `${c.startDate}|${c.endDate}`).join(',');
    if (Object.keys(errs).length === 0 && longPeriodOkFor !== longKey) {
      draftCycles.forEach((c, i) => {
        const days = periodLengthDays(c.startDate, c.endDate);
        if (days > LONG_PERIOD_DAYS) errs[`c_${i}_end`] = longPeriodWarning(lang, days);
      });
      if (Object.keys(errs).length > 0) setLongPeriodOkFor(longKey);
    }
    if (Object.keys(errs).length > 0) {
      setDraftErrors(errs);
      return;
    }
    setDraftErrors({});

    setSavingSetup(true);
    try {
      const chronological = [...filled].sort((a, b) => a.startDate.localeCompare(b.startDate));

      let computedAvg = preferredCycleLen || 28;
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
      setErrorMsg(e instanceof Error ? e.message : t(lang, 'errSavePeriod'));
    } finally {
      setSavingSetup(false);
    }
  };

  const saveCycleSettings = async (overrideCycleLen?: number) => {
    setMsg('');
    const latestLmp = fertility?.profile?.lmpDate || periodHistory[0]?.startDate || null;
    await apiRequest('/fertility/profile', {
      method: 'PUT',
      body: {
        lmpDate: latestLmp,
        avgCycleLength: overrideCycleLen ?? fertility?.profile?.avgCycleLength ?? preferredCycleLen ?? 28,
        irregularCycles: irregular,
      },
    });
    setMsg(t(lang, 'msgCycleSettingsUpdated'));
    setShowSettings(false);
    await loadAll();
  };

  const openAddPeriodModal = (initialStart?: string) => {
    setLongPeriodOkFor('');
    setEditingCycleId(null);
    setPeriodStart(initialStart || getTodayIstDate());
    setPeriodEnd('');
    setPeriodFlow('');
    setPeriodSymptoms([]);
    setPeriodNotes('');
    setModalError('');
    setModalFieldErrors({});
    setPeriodModalOpen(true);
  };

  const openEditPeriodModal = (cycle: any) => {
    setLongPeriodOkFor('');
    setEditingCycleId(cycle.id);
    setPeriodStart(cycle.startDate || getTodayIstDate());
    setPeriodEnd(cycle.endDate || '');
    setPeriodFlow(cycle.flowIntensity || '');
    setPeriodSymptoms(Array.isArray(cycle.symptoms) ? cycle.symptoms : []);
    setPeriodNotes(cycle.notes || '');
    setModalError('');
    setModalFieldErrors({});
    setPeriodModalOpen(true);
  };

  const savePeriodModal = async () => {
    setModalError('');
    const errs: Record<string, string> = {};
    if (!periodStart) {
      errs.periodStart = t(lang, 'errPeriodStartRequired');
    }
    if (periodStart && periodEnd && periodEnd < periodStart) {
      errs.periodEnd = t(lang, 'errEndBeforeStart');
    }
    if (periodStart && !errs.periodEnd) {
      const clash = periodEntryFieldError(
        lang,
        { id: editingCycleId ?? undefined, startDate: periodStart, endDate: periodEnd || null },
        periodHistory
      );
      if (clash) errs[clash.field === 'end' ? 'periodEnd' : 'periodStart'] = clash.message;
    }
    // An unusually long period is saved only when she taps Save again with the same dates
    const longDays = periodLengthDays(periodStart, periodEnd);
    const longKey = `${periodStart}|${periodEnd}`;
    if (Object.keys(errs).length === 0 && longDays > LONG_PERIOD_DAYS && longPeriodOkFor !== longKey) {
      errs.periodEnd = longPeriodWarning(lang, longDays);
      setLongPeriodOkFor(longKey);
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
            flowIntensity: periodFlow,
            symptoms: periodSymptoms,
            notes: periodNotes,
          },
        });
        setMsg(t(lang, 'msgPeriodUpdated'));
      } else {
        await apiRequest('/fertility/cycles', {
          method: 'POST',
          body: {
            startDate: periodStart,
            endDate: periodEnd || null,
            cycleLength: fertility?.profile?.avgCycleLength || preferredCycleLen || 28,
            isIrregular: irregular,
            flowIntensity: periodFlow,
            symptoms: periodSymptoms,
            notes: periodNotes,
          },
        });
        setMsg(t(lang, 'msgPeriodAdded'));
      }
      setPeriodModalOpen(false);
      await loadAll();
    } catch (e) {
      setModalError(e instanceof Error ? e.message : t(lang, 'errSavePeriod'));
    }
  };

  const executeDeletePeriod = async () => {
    if (!deleteTargetId) return;
    await apiRequest(`/fertility/cycles/${deleteTargetId}`, { method: 'DELETE' });
    setDeleteTargetId(null);
    setMsg(t(lang, 'msgPeriodDeleted'));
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

  if (loadFailed && !fertility) return <RequestState status="error" retry={loadAll} />;
  if (loading && !fertility) {
    return <SkeletonPage hero={170} cards={2} chart={120} />;
  }

  return (
    <FadeInView style={{ flex: 1 }}>
      {subPage === 'periodHistory' ? (
        <PeriodHistorySubPage
          lang={lang}
          periodHistory={periodHistory}
          formatDate={formatDate}
          onBack={() => setSubPage('root')}
          onAddPeriod={() => openAddPeriodModal()}
          onEditPeriod={(vc) => openEditPeriodModal(vc)}
        />
      ) : subPage === 'medicines' ? (
        <JourneyMedicinesSubPage
          title={t(lang, 'bcMedicines')}
          medicines={medicines}
          contexts={['pre_pregnancy']}
          parentBreadcrumb={t(lang, 'tab_periods')}
          onBack={() => setSubPage('root')}
          onManage={onManageMedicines}
        />
      ) : (
    <KeyboardAwareScrollView scrollKey="tab:fertility" style={styles.container} contentContainerStyle={styles.content}>
      {loadFailed ? (
        <Card>
          <SectionTitle title={t(lang, 'tourFertilityTitle')} subtitle={t(lang, 'cycleSummarySub')} />
          <InfoNotice text={t(lang, 'couldNotRefreshFertility')} tone="warning" />
          <PrimaryButton label={t(lang, 'retry')} onPress={() => loadAll(true)} />
        </Card>
      ) : null}
      {msg ? <InfoNotice text={msg} tone="success" /> : null}
      {errorMsg ? <InfoNotice text={errorMsg} tone="error" /> : null}
      {/* In Pregnancy / IVF / IUI mode the paused notice shows before any period is logged too */}
      {!hasPeriods && (fertility?.predictionsPausedFor || fertility?.hasActivePregnancy) ? (
        <InfoNotice
          text={t(
            lang,
            fertility?.predictionsPausedFor === 'iui'
              ? 'iuiCyclePausedNotice'
              : fertility?.predictionsPausedFor === 'ivf' || fertility?.predictionsPausedFor === 'transfer'
                ? 'ivfCyclePausedNotice'
                : 'pregCyclePausedNotice'
          )}
          tone="info"
        />
      ) : null}

      {!hasPeriods ? (
        /* INITIAL SETUP VIEW: Shown when zero period entries exist yet */
        <InitialSetupView
          lang={lang}
          draftCycles={draftCycles}
          draftErrors={draftErrors}
          setDraftErrors={setDraftErrors}
          irregular={irregular}
          setIrregular={setIrregular}
          preferredCycleLen={preferredCycleLen}
          setPreferredCycleLen={setPreferredCycleLen}
          savingSetup={savingSetup}
          updateDraftCycle={updateDraftCycle}
          addDraftCycleRow={addDraftCycleRow}
          removeDraftCycleRow={removeDraftCycleRow}
          saveInitialCycles={saveInitialCycles}
        />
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
                label={`+ ${t(lang, 'logPastCycle')}`}
                onPress={() => openAddPeriodModal()}
              />
            </View>
          </Card>

          {/* Visual Cycle Overview Cards */}
          <CycleOverviewCard
            lang={lang}
            fertility={fertility}
            periodHistory={periodHistory}
            irregular={irregular}
            setIrregular={setIrregular}
            showSettings={showSettings}
            setShowSettings={setShowSettings}
            setOverviewExplain={setOverviewExplain}
            saveCycleSettings={saveCycleSettings}
          />

          {fertility?.predictionsPausedFor || fertility?.hasActivePregnancy ? (
            <InfoNotice
              text={t(
                lang,
                fertility?.predictionsPausedFor === 'iui'
                  ? 'iuiCyclePausedNotice'
                  : fertility?.predictionsPausedFor === 'ivf' || fertility?.predictionsPausedFor === 'transfer'
                    ? 'ivfCyclePausedNotice'
                    : 'pregCyclePausedNotice'
              )}
              tone="info"
            />
          ) : fertility?.estimates ? (
            <FertilityWindowCard lang={lang} estimates={fertility.estimates} formatDate={formatDate} />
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
      <PeriodEntryModal
        lang={lang}
        periodModalOpen={periodModalOpen}
        setPeriodModalOpen={setPeriodModalOpen}
        editingCycleId={editingCycleId}
        setDeleteTargetId={setDeleteTargetId}
        periodStart={periodStart}
        setPeriodStart={setPeriodStart}
        periodEnd={periodEnd}
        setPeriodEnd={setPeriodEnd}
        periodFlow={periodFlow}
        setPeriodFlow={setPeriodFlow}
        periodSymptoms={periodSymptoms}
        setPeriodSymptoms={setPeriodSymptoms}
        periodNotes={periodNotes}
        setPeriodNotes={setPeriodNotes}
        modalError={modalError}
        modalFieldErrors={modalFieldErrors}
        setModalFieldErrors={setModalFieldErrors}
        savePeriodModal={savePeriodModal}
      />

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
      <OverviewExplainModal
        lang={lang}
        overviewExplain={overviewExplain}
        setOverviewExplain={setOverviewExplain}
        avgCycleLength={fertility?.profile?.avgCycleLength || 28}
        periodCount={periodHistory.length}
        irregular={irregular}
        onOpenPeriodHistory={() => setSubPage('periodHistory')}
        onEditPattern={() => setShowSettings(true)}
      />
    </FadeInView>
  );
}
