import { useFields, field } from '../../stores/useFields';
import { RequestState } from '../../components/RequestState';
import React, { useEffect } from 'react';
import { BackHandler, Image, Text, View } from 'react-native';
import {
  Card,
  ILLUSTRATIONS,
  InfoNotice,
  JourneyMedicinesCard,
  JourneyMedicinesSubPage,
  KeyboardAwareScrollView,
  SegmentedTabs,
  SummaryLinkCard,
  FadeInView,
  SkeletonPage,
} from '../../components/CommonUI';
import { t, type Language } from '../../i18n/translations';
import { getTabSessionValue, setTabSessionValue, useSessionState } from '../../preferences/tabSessionState';
import { ActivatePregnancyModal } from './components/ActivatePregnancyModal';
import { IuiCycleModal } from './components/IuiCycleModal';
import { IuiHistoryPage } from './components/IuiHistoryPage';
import { IvfCycleModal } from './components/IvfCycleModal';
import { IvfHistoryPage } from './components/IvfHistoryPage';
import { MilestonesPage } from './components/MilestonesPage';
import { MotherHealthPage } from './components/MotherHealthPage';
import { PregHistoryPage } from './components/PregHistoryPage';
import { PregLogModal } from './components/PregLogModal';
import { PregnancyTrackerSection } from './components/PregnancyTrackerSection';
import { ScansPage } from './components/ScansPage';
import { WeekInfoModal } from './components/WeekInfoModal';
import { useIuiForm } from './hooks/useIuiForm';
import { useIvfForm } from './hooks/useIvfForm';
import { usePregnancyData } from './hooks/usePregnancyData';
import { usePregnancyLogs } from './hooks/usePregnancyLogs';
import { styles } from './styles';
import { askCloseCycle, askEndPregnancy } from './closeRecords';
import { OPEN_PREGNANCY_SETUP_KEY } from '../../components/DailyLog';
import { journeyToSub, type SubPage, type SubSection } from './utils';
import { usePhaseProfile } from '../../state/useActiveMode';
import { tabLabel } from '../../shell/tabLabels';

export function PregnancyIvfScreen({
  lang,
  activeJourney,
  onManageMedicines,
}: {
  lang: Language;
  activeJourney?: string;
  onManageMedicines?: () => void;
}) {
  const [rawSub, setSub] = useSessionState<SubSection>('preg:sub', () => journeyToSub(activeJourney));
  const [rawSubPage, setSubPage] = useSessionState<SubPage>('preg:subPage', 'root');
  // The Transfer tab and its page were merged into IVF: a value kept from before maps there
  const storedSub: SubSection = (rawSub as string) === 'transfer' ? 'ivf' : rawSub;
  // Her phase limits the page: trying with IVF / IUI shows only IVF and IUI; pregnant shows only
  // the pregnancy (her past IVF / IUI history stays reachable from it)
  const profile = usePhaseProfile();
  const view = profile.middleView;
  const sub: SubSection =
    view === 'pregnancy'
      ? 'pregnancy'
      : view === 'treatment' && storedSub === 'pregnancy'
        ? profile.method === 'iui'
          ? 'iui'
          : 'ivf'
        : storedSub;
  const subOptions =
    view === 'treatment'
      ? [
          { value: 'ivf', label: 'IVF' },
          { value: 'iui', label: 'IUI' },
        ]
      : view === 'pregnancy'
        ? []
        : [
            { value: 'pregnancy', label: t(lang, 'tab_pregnancy') },
            { value: 'ivf', label: 'IVF' },
            { value: 'iui', label: 'IUI' },
          ];
  // Natural pregnancy has no IVF part, so the title leaves IVF out
  const pageTitle =
    view === 'treatment'
      ? t(lang, 'tab_treatment')
      : view === 'pregnancy' && profile.method === 'natural'
        ? t(lang, 'tab_pregnancyTrackerTitle' as any)
        : t(lang, 'mod_pregnancy');
  // Sub-page breadcrumbs start with the bottom tab's own name (Pregnancy, IVF or IUI)
  const parentLabel = tabLabel(lang, 'pregnancy', profile);
  const subPage: SubPage = (rawSubPage as string) === 'transferTimeline' ? 'ivfHistory' : rawSubPage;
  const [{ selectedWeekInfo }, { selectedWeekInfo: setSelectedWeekInfo }] = useFields(() => ({ selectedWeekInfo: field<any | null>(null) }));

  useEffect(() => {
    const prevJourney = getTabSessionValue<string>('preg:lastJourney');
    if (prevJourney !== undefined && prevJourney !== activeJourney) {
      setSub(journeyToSub(activeJourney));
    }
    setTabSessionValue('preg:lastJourney', activeJourney || 'pregnancy');
  }, [activeJourney, setSub]);

  useEffect(() => {
    if (subPage === 'root') return;
    const h = BackHandler.addEventListener('hardwareBackPress', () => {
      setSubPage('root');
      return true;
    });
    return () => h.remove();
  }, [subPage, setSubPage]);

  const [{ msg }, { msg: setMsg }] = useFields(() => ({ msg: '' }));
  const { ivfCycles, iuiCycles, pregData, globalHealthRecords, loading, failed, status, medicines, loadAll } = usePregnancyData();
  // A positive IVF / IUI test turns Pregnancy Mode on (server side): show the pregnancy tab
  // (also from IVF / IUI History > Edit: back to the Pregnancy tab's page, where the tracker is)
  const onPregnancyActivated = () => {
    setSub('pregnancy');
    setSubPage('root');
    setMsg(t(lang, 'msgPregAutoActivated'));
  };
  // Opening a sub-page clears the last message; going back keeps it (a save on a sub-page shows there)
  const openSubPage = (page: SubPage) => {
    if (page !== 'root') setMsg('');
    setSubPage(page);
  };
  const ivf = useIvfForm({ ivfCycles, loadAll, setMsg, onPregnancyActivated });
  const iui = useIuiForm({ iuiCycles, loadAll, setMsg, onPregnancyActivated });
  // "+ Log Cycle Event": events are fields of the cycle, so open the active cycle's form
  // (or a new cycle when none is active)
  const activeIvf = ivfCycles.find((c: any) => (c.status || 'active') === 'active');
  const activeIui = iuiCycles.find((c: any) => (c.status || 'active') === 'active');
  const logIvfEvent = () => {
    if (activeIvf) ivf.loadIvfForEdit(activeIvf);
    else ivf.resetIvfForm();
    ivf.setIvfModalOpen(true);
  };
  const logIuiEvent = () => {
    if (activeIui) iui.loadIuiForEdit(activeIui);
    else iui.resetIuiForm();
    iui.setIuiModalOpen(true);
  };
  const logs = usePregnancyLogs({ pregData, ivfCycles, loadAll, setMsg });
  // After ending a pregnancy or closing a cycle: back to the tab's page with the result shown
  const afterClose = (m: string) => {
    setMsg(m);
    setSubPage('root');
    void loadAll();
  };
  const endPregnancy = (id: string) => askEndPregnancy(lang, id, afterClose);
  // A positive test in + Log switched her to Pregnancy mode: open the pregnancy setup
  const [openSetup, setOpenSetup] = useSessionState<boolean>(OPEN_PREGNANCY_SETUP_KEY, false);
  useEffect(() => {
    if (!openSetup || loading || failed) return;
    setOpenSetup(false);
    setSub('pregnancy');
    setSubPage('root');
    if (!pregData?.activePregnancy) logs.openStartPregnancy();
  }, [openSetup, loading, failed, logs, pregData?.activePregnancy, setOpenSetup, setSub, setSubPage]);

  const medContextConfig: Record<SubSection, { contexts: string[]; title: string }> = {
    ivf: { contexts: ['ivf', 'post_transfer'], title: t(lang, 'ivfMedsTitle') },
    iui: { contexts: ['iui'], title: t(lang, 'postIuiMedsTitle') },
    pregnancy: { contexts: ['pregnancy'], title: t(lang, 'pregMedRemindersTitle') },
  };

  const renderSubPage = () => {
    if (subPage === 'medicines') {
      const cfg = medContextConfig[sub];
      return (
        <JourneyMedicinesSubPage
          title={t(lang, 'bcMedicines')}
          medicines={medicines}
          contexts={cfg.contexts}
          parentBreadcrumb={parentLabel}
          onBack={() => setSubPage('root')}
          onManage={onManageMedicines}
        />
      );
    }

    if (subPage === 'ivfHistory') {
      return (
        <IvfHistoryPage
          lang={lang}
          ivfCycles={ivfCycles}
          ivf={ivf}
          setSubPage={openSubPage}
          notice={msg}
          parentLabel={parentLabel}
          onCloseCycle={(id) => askCloseCycle(lang, 'ivf', id, afterClose)}
        />
      );
    }

    if (subPage === 'iuiHistory') {
      return (
        <IuiHistoryPage
          lang={lang}
          iuiCycles={iuiCycles}
          iui={iui}
          setSubPage={openSubPage}
          notice={msg}
          parentLabel={parentLabel}
          onCloseCycle={(id) => askCloseCycle(lang, 'iui', id, afterClose)}
        />
      );
    }

    if (subPage === 'pregHistory') {
      return (
        <PregHistoryPage
          lang={lang}
          pregData={pregData}
          logs={logs}
          setSubPage={openSubPage}
          notice={msg}
          parentLabel={parentLabel}
          onEndPregnancy={endPregnancy}
        />
      );
    }

    if (subPage === 'milestones') {
      return <MilestonesPage lang={lang} pregData={pregData} logs={logs} setSubPage={openSubPage} notice={msg} parentLabel={parentLabel} />;
    }

    if (subPage === 'motherHealth') {
      return (
        <MotherHealthPage
          lang={lang}
          pregData={pregData}
          globalHealthRecords={globalHealthRecords}
          logs={logs}
          setSubPage={openSubPage}
          notice={msg}
          parentLabel={parentLabel}
        />
      );
    }

    // subPage === 'scans'
    return <ScansPage lang={lang} pregData={pregData} logs={logs} setSubPage={openSubPage} notice={msg} parentLabel={parentLabel} />;
  };

  if (failed) return <RequestState status={status} retry={loadAll} />;
  if (loading && !pregData) {
    return <SkeletonPage hero={190} cards={3} />;
  }

  return (
    <FadeInView style={{ flex: 1 }}>
      <RequestState status={status} retry={loadAll} />
      {subPage !== 'root' ? (
        renderSubPage()
      ) : (
    <KeyboardAwareScrollView scrollKey="tab:pregnancy" style={styles.container} contentContainerStyle={styles.content}>
      {/* Hero Header & Segmented Tabs */}
      <Card style={styles.heroCard}>
        {/* Divider only when the tabs sit below it */}
        <View style={[styles.heroRow, subOptions.length > 0 && styles.heroDivider]}>
          <Image source={view === 'treatment' ? (profile.method === 'iui' ? ILLUSTRATIONS.iuiCare : ILLUSTRATIONS.ivfCare) : ILLUSTRATIONS.pregnancy} style={styles.heroIllus} resizeMode="cover" />
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>{pageTitle}</Text>
            <Text style={styles.muted}>{t(lang, view === 'treatment' ? 'treatHeaderSub' : profile.method === 'natural' ? 'pregHeaderSubNatural' : 'pregHeaderSub')}</Text>
          </View>
        </View>
        {subOptions.length > 0 ? (
          <SegmentedTabs value={sub} onChange={(v) => setSub(v as SubSection)} style={{ marginTop: 12 }} options={subOptions} />
        ) : null}
      </Card>

      {msg ? <InfoNotice text={msg} tone="success" /> : null}

      {/* B. IVF TREATMENT TRACKER (Summary link card; list in SubPage) */}
      {sub === 'ivf' ? (
        <>
          <SummaryLinkCard
            title={t(lang, 'bcIvfHistory')}
            subtitle={t(lang, 'ivfHistorySub')}
            imageSource={ILLUSTRATIONS.ivfCare}
            count={ivfCycles.length}
            onPress={() => openSubPage('ivfHistory')}
          />

          <JourneyMedicinesCard
            medicines={medicines}
            contexts={['ivf', 'post_transfer']}
            title={t(lang, 'ivfMedsTitle')}
            onPress={() => openSubPage('medicines')}
          />

          <SummaryLinkCard
            title={`+ ${t(lang, 'logCycleEvent')}`}
            subtitle={activeIvf ? t(lang, 'logIvfEventSub') : t(lang, 'logCycleEventNewSub')}
            icon="add-circle-outline"
            onPress={logIvfEvent}
          />
        </>
      ) : null}

      {/* D. IUI TREATMENT TRACKER (Summary link card; list in SubPage) */}
      {sub === 'iui' ? (
        <>
          <SummaryLinkCard
            title={t(lang, 'bcIuiHistory')}
            subtitle={t(lang, 'iuiHistorySub')}
            imageSource={ILLUSTRATIONS.iuiCare}
            count={iuiCycles.length}
            onPress={() => openSubPage('iuiHistory')}
          />

          <JourneyMedicinesCard
            medicines={medicines}
            contexts={['iui']}
            title={t(lang, 'postIuiMedsTitle')}
            onPress={() => openSubPage('medicines')}
          />

          <SummaryLinkCard
            title={`+ ${t(lang, 'logCycleEvent')}`}
            subtitle={activeIui ? t(lang, 'logIuiEventSub') : t(lang, 'logCycleEventNewSub')}
            icon="add-circle-outline"
            onPress={logIuiEvent}
          />
        </>
      ) : null}

      {/* E. PREGNANCY TRACKER */}
      {sub === 'pregnancy' ? (
        <PregnancyTrackerSection
          lang={lang}
          pregData={pregData}
          globalHealthRecords={globalHealthRecords}
          medicines={medicines}
          logs={logs}
          setSelectedWeekInfo={setSelectedWeekInfo}
          setSubPage={openSubPage}
          onEndPregnancy={endPregnancy}
        />
      ) : null}

      {/* Pregnant: her past IVF / IUI treatment stays reachable here */}
      {view === 'pregnancy' && ivfCycles.length > 0 ? (
        <SummaryLinkCard
          title={t(lang, 'bcIvfHistory')}
          subtitle={t(lang, 'ivfHistorySub')}
          imageSource={ILLUSTRATIONS.ivfCare}
          count={ivfCycles.length}
          onPress={() => openSubPage('ivfHistory')}
        />
      ) : null}
      {view === 'pregnancy' && iuiCycles.length > 0 ? (
        <SummaryLinkCard
          title={t(lang, 'bcIuiHistory')}
          subtitle={t(lang, 'iuiHistorySub')}
          imageSource={ILLUSTRATIONS.iuiCare}
          count={iuiCycles.length}
          onPress={() => openSubPage('iuiHistory')}
        />
      ) : null}
    </KeyboardAwareScrollView>
      )}

      {/* LOG MILESTONE / HEALTH / SCAN MODAL */}
      <PregLogModal lang={lang} logs={logs} healthRecords={globalHealthRecords} />

      {/* START NEW PREGNANCY MODAL (Protected against accidental overwrite) */}
      <ActivatePregnancyModal lang={lang} logs={logs} />

      {/* ADD / EDIT IVF CYCLE MODAL */}
      <IvfCycleModal lang={lang} ivf={ivf} />

      {/* ADD / EDIT IUI CYCLE MODAL */}
      <IuiCycleModal lang={lang} iui={iui} />

      {/* PREGNANCY WEEK / FRUIT COMPARISON EXPLANATION MODAL */}
      <WeekInfoModal lang={lang} selectedWeekInfo={selectedWeekInfo} setSelectedWeekInfo={setSelectedWeekInfo} />
    </FadeInView>
  );
}
