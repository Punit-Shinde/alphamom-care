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
import { apiRequest } from '../api/client';
import { BabySizeIllustration } from '../components/BabySizeIllustration';
import {
  AlphaMomLoader,
  Card,
  CollapsibleSection,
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
  SegmentedTabs,
  SelectDropdown,
  SubPageHeader,
  SummaryLinkCard,
} from '../components/CommonUI';
import { DatePickerField, TimePickerField } from '../components/DateTimePickers';
import { t, translateStatusLabel, type Language } from '../i18n/translations';
import { useDateTimePrefs } from '../preferences/dateTimePrefs';
import { getTabSessionValue, setTabSessionValue, useSessionState } from '../preferences/tabSessionState';
import { COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS, NAV_CLEARANCE } from '../theme';
import { newestFirst } from '../utils/listOrder';
import { getTodayIstDate } from '../offline/dateUtils';

type SubSection = 'pregnancy' | 'ivf' | 'transfer' | 'iui';
type PregLogTab = 'milestones' | 'health' | 'scans';

let sessionPregCache: {
  ivfCycles: any[];
  iuiCycles: any[];
  pregData: any;
  medicines: any[];
} | null = null;

function journeyToSub(activeJourney?: string): SubSection {
  if (activeJourney === 'ivf') return 'ivf';
  if (activeJourney === 'embryo_transfer') return 'transfer';
  if (activeJourney === 'iui') return 'iui';
  return 'pregnancy';
}

export function PregnancyIvfScreen({
  lang,
  activeJourney,
  onManageMedicines,
}: {
  lang: Language;
  activeJourney?: string;
  onManageMedicines?: () => void;
}) {
  const { formatDate, formatDateTime } = useDateTimePrefs();
  const [sub, setSub] = useSessionState<SubSection>('preg:sub', () => journeyToSub(activeJourney));
  const [subPage, setSubPage] = useSessionState<
    | 'root'
    | 'ivfHistory'
    | 'iuiHistory'
    | 'transferTimeline'
    | 'milestones'
    | 'motherHealth'
    | 'scans'
    | 'pregHistory'
    | 'medicines'
  >('preg:subPage', 'root');
  const [selectedWeekInfo, setSelectedWeekInfo] = useState<any | null>(null);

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
  }, [subPage]);

  const [pregLogTab, setPregLogTab] = useState<PregLogTab>('milestones');

  // Modals
  const [ivfModalOpen, setIvfModalOpen] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [iuiModalOpen, setIuiModalOpen] = useState(false);
  const [activateModalOpen, setActivateModalOpen] = useState(false);
  const [logModalOpen, setLogModalOpen] = useState(false);

  // IVF & Transfer state
  const [ivfCycles, setIvfCycles] = useState<any[]>(sessionPregCache?.ivfCycles ?? []);
  const [editingIvfId, setEditingIvfId] = useState<string | null>(null);
  const [ivfStart, setIvfStart] = useState(getTodayIstDate());
  const [ivfClinic, setIvfClinic] = useState('');
  const [ivfDoctor, setIvfDoctor] = useState('');
  const [stimStart, setStimStart] = useState('');
  const [stimNotes, setStimNotes] = useState('');
  const [follicleNote, setFollicleNote] = useState('');
  const [scanBloodNote, setScanBloodNote] = useState('');
  const [eggRetrievalDate, setEggRetrievalDate] = useState('');
  const [eggsRetrieved, setEggsRetrieved] = useState('');
  const [fertUpdates, setFertUpdates] = useState('');
  const [embryoDevNote, setEmbryoDevNote] = useState('');
  const [embryosFrozen, setEmbryosFrozen] = useState('');
  const [freezingDetails, setFreezingDetails] = useState('');
  const [transferType, setTransferType] = useState<'none' | 'fresh' | 'frozen'>('fresh');
  const [embryoAge, setEmbryoAge] = useState<'none' | 'day3' | 'day5'>('day5');
  const [transferDate, setTransferDate] = useState('');
  const [transferDetails, setTransferDetails] = useState('');
  const [betaHcgDate, setBetaHcgDate] = useState('');
  const [betaHcgResult, setBetaHcgResult] = useState('');

  // IUI state
  const [iuiCycles, setIuiCycles] = useState<any[]>(sessionPregCache?.iuiCycles ?? []);
  const [editingIuiId, setEditingIuiId] = useState<string | null>(null);
  const [iuiStart, setIuiStart] = useState(getTodayIstDate());
  const [iuiClinic, setIuiClinic] = useState('');
  const [iuiDoctor, setIuiDoctor] = useState('');
  const [iuiFollicle, setIuiFollicle] = useState('');
  const [iuiOvulation, setIuiOvulation] = useState('');
  const [triggerDate, setTriggerDate] = useState('');
  const [triggerTime, setTriggerTime] = useState('22:00');
  const [iuiProcDate, setIuiProcDate] = useState('');
  const [iuiTestDate, setIuiTestDate] = useState('');
  const [iuiTestResult, setIuiTestResult] = useState('');

  // Pregnancy state
  const [pregData, setPregData] = useState<any>(sessionPregCache?.pregData ?? null);
  const [pregLmp, setPregLmp] = useState(getTodayIstDate());
  const [pregStart, setPregStart] = useState(getTodayIstDate());
  const [logDate, setLogDate] = useState(getTodayIstDate());
  const [motherWeight, setMotherWeight] = useState('');
  const [motherBp, setMotherBp] = useState('');
  const [motherSugar, setMotherSugar] = useState('');
  const [scanType, setScanType] = useState('');
  const [scanFindings, setScanFindings] = useState('');
  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [milestoneNotes, setMilestoneNotes] = useState('');

  // Linked journey medicines
  const [loading, setLoading] = useState(!sessionPregCache);
  const [medicines, setMedicines] = useState<any[]>(sessionPregCache?.medicines ?? []);
  const [msg, setMsg] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [ivfRes, iuiRes, pRes, mRes] = await Promise.all([
        apiRequest<{ cycles: any[] }>('/ivf'),
        apiRequest<{ cycles: any[] }>('/iui'),
        apiRequest('/pregnancy'),
        apiRequest<{ active: any[] }>('/medicines'),
      ]);
      const nextIvf = ivfRes.cycles || [];
      const nextIui = iuiRes.cycles || [];
      const nextMeds = mRes.active || [];
      setIvfCycles(nextIvf);
      setIuiCycles(nextIui);
      setPregData(pRes);
      setMedicines(nextMeds);
      sessionPregCache = {
        ivfCycles: nextIvf,
        iuiCycles: nextIui,
        pregData: pRes,
        medicines: nextMeds,
      };
    } catch {
      // handled cleanly
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const resetIvfForm = () => {
    setEditingIvfId(null);
    setIvfStart(getTodayIstDate());
    setIvfClinic('');
    setIvfDoctor('');
    setStimStart('');
    setStimNotes('');
    setFollicleNote('');
    setScanBloodNote('');
    setEggRetrievalDate('');
    setEggsRetrieved('');
    setFertUpdates('');
    setEmbryoDevNote('');
    setEmbryosFrozen('');
    setFreezingDetails('');
    setTransferType('fresh');
    setEmbryoAge('day5');
    setTransferDate('');
    setTransferDetails('');
    setBetaHcgDate('');
    setBetaHcgResult('');
  };

  const loadIvfForEdit = (c: any) => {
    setEditingIvfId(c.id);
    setIvfStart(c.startDate || '');
    setIvfClinic(c.clinicName || '');
    setIvfDoctor(c.doctorName || '');
    setStimStart(c.stimulationStartDate || '');
    setStimNotes(c.stimulationPhaseNotes || '');
    setEggRetrievalDate(c.eggRetrievalDate || '');
    setEggsRetrieved(c.eggsRetrieved !== null ? String(c.eggsRetrieved) : '');
    setFertUpdates(c.fertilizationUpdates || '');
    setEmbryosFrozen(c.embryosFrozen !== null ? String(c.embryosFrozen) : '');
    setFreezingDetails(c.freezingDetails || '');
    setTransferType(c.transferType || 'none');
    setEmbryoAge(c.embryoAge || 'none');
    setTransferDate(c.embryoTransferDate || '');
    setTransferDetails(c.embryoTransferDetails || '');
    setBetaHcgDate(c.betaHcgDate || '');
    setBetaHcgResult(c.betaHcgResult || '');
  };

  const saveIvfCycle = async (targetId: string | null = editingIvfId) => {
    setMsg('');
    const existing = targetId ? ivfCycles.find((c) => c.id === targetId) : null;
    const todayStr = getTodayIstDate();

    const follicleRecords = [
      ...(existing?.follicleRecords || []),
      ...(follicleNote.trim() ? [{ date: todayStr, summary: follicleNote.trim() }] : []),
    ];
    const ultrasoundBloodRecords = [
      ...(existing?.ultrasoundBloodRecords || []),
      ...(scanBloodNote.trim() ? [{ date: todayStr, type: 'Scan/Lab', result: scanBloodNote.trim() }] : []),
    ];
    const embryoDevelopment = [
      ...(existing?.embryoDevelopment || []),
      ...(embryoDevNote.trim()
        ? [{ day: embryoAge === 'day5' ? 'Day 5' : 'Day 3', count: embryoDevNote.trim() }]
        : []),
    ];

    const payload = {
      startDate: ivfStart,
      clinicName: ivfClinic,
      doctorName: ivfDoctor,
      stimulationStartDate: stimStart || null,
      stimulationPhaseNotes: stimNotes,
      follicleRecords,
      ultrasoundBloodRecords,
      eggRetrievalDate: eggRetrievalDate || null,
      eggsRetrieved: eggsRetrieved ? Number(eggsRetrieved) : null,
      fertilizationUpdates: fertUpdates,
      embryoDevelopment,
      embryosFrozen: embryosFrozen ? Number(embryosFrozen) : null,
      freezingDetails,
      transferType,
      embryoAge,
      embryoTransferDate: transferDate || null,
      embryoTransferDetails: transferDetails,
      betaHcgDate: betaHcgDate || null,
      betaHcgResult,
    };

    if (targetId) {
      await apiRequest(`/ivf/${targetId}`, { method: 'PUT', body: payload });
      setMsg('IVF / Embryo Transfer record updated.');
    } else {
      await apiRequest('/ivf', { method: 'POST', body: payload });
      setMsg('IVF cycle saved.');
    }
    setFollicleNote('');
    setScanBloodNote('');
    setEmbryoDevNote('');
    setEditingIvfId(null);
    setIvfModalOpen(false);
    setTransferModalOpen(false);
    await loadAll();
  };

  const resetIuiForm = () => {
    setEditingIuiId(null);
    setIuiStart(getTodayIstDate());
    setIuiClinic('');
    setIuiDoctor('');
    setIuiFollicle('');
    setIuiOvulation('');
    setTriggerDate('');
    setTriggerTime('22:00');
    setIuiProcDate('');
    setIuiTestDate('');
    setIuiTestResult('');
  };

  const loadIuiForEdit = (c: any) => {
    setEditingIuiId(c.id);
    setIuiStart(c.startDate || '');
    setIuiClinic(c.clinicName || '');
    setIuiDoctor(c.doctorName || '');
    setTriggerDate(c.triggerInjectionDate || '');
    setTriggerTime(c.triggerInjectionTime || '22:00');
    setIuiProcDate(c.iuiProcedureDate || '');
    setIuiTestDate(c.pregnancyTestDate || '');
    setIuiTestResult(c.pregnancyTestResult || '');
  };

  const saveIuiCycle = async () => {
    setMsg('');
    const existing = editingIuiId ? iuiCycles.find((c) => c.id === editingIuiId) : null;
    const todayStr = getTodayIstDate();
    const payload = {
      startDate: iuiStart,
      clinicName: iuiClinic,
      doctorName: iuiDoctor,
      follicleMonitoring: [
        ...(existing?.follicleMonitoring || []),
        ...(iuiFollicle.trim() ? [{ date: todayStr, details: iuiFollicle.trim() }] : []),
      ],
      ovulationMonitoring: [
        ...(existing?.ovulationMonitoring || []),
        ...(iuiOvulation.trim() ? [{ date: todayStr, details: iuiOvulation.trim() }] : []),
      ],
      triggerInjectionDate: triggerDate || null,
      triggerInjectionTime: triggerTime || null,
      iuiProcedureDate: iuiProcDate || null,
      pregnancyTestDate: iuiTestDate || null,
      pregnancyTestResult: iuiTestResult,
    };

    if (editingIuiId) {
      await apiRequest(`/iui/${editingIuiId}`, { method: 'PUT', body: payload });
      setMsg('IUI cycle updated.');
    } else {
      await apiRequest('/iui', { method: 'POST', body: payload });
      setMsg('IUI cycle saved.');
    }
    setEditingIuiId(null);
    setIuiFollicle('');
    setIuiOvulation('');
    setIuiModalOpen(false);
    await loadAll();
  };

  const activatePregnancyMode = async () => {
    setMsg('');
    await apiRequest('/pregnancy', {
      method: 'POST',
      body: { lmpDate: pregLmp, pregnancyStartDate: pregStart },
    });
    setMsg('Pregnancy Mode activated!');
    setActivateModalOpen(false);
    await loadAll();
  };

  const addMotherHealthLog = async () => {
    const active = pregData?.activePregnancy;
    if (!active) return;
    const nextHealth = [
      ...(active.motherHealthRecords || []),
      {
        date: logDate || getTodayIstDate(),
        weightKg: motherWeight,
        bloodPressure: motherBp,
        bloodSugar: motherSugar,
      },
    ];
    await apiRequest(`/pregnancy/${active.id}`, {
      method: 'PUT',
      body: { motherHealthRecords: nextHealth },
    });
    setMotherWeight('');
    setMotherBp('');
    setMotherSugar('');
    setLogModalOpen(false);
    await loadAll();
  };

  const addUltrasoundLog = async () => {
    const active = pregData?.activePregnancy;
    if (!active || !scanType.trim()) return;
    const nextScans = [
      ...(active.ultrasoundRecords || []),
      { date: logDate || getTodayIstDate(), scanType, findings: scanFindings },
    ];
    await apiRequest(`/pregnancy/${active.id}`, {
      method: 'PUT',
      body: { ultrasoundRecords: nextScans },
    });
    setScanType('');
    setScanFindings('');
    setLogModalOpen(false);
    await loadAll();
  };

  const addMilestoneLog = async () => {
    const active = pregData?.activePregnancy;
    if (!active || !milestoneTitle.trim()) return;
    const nextMilestones = [
      ...(active.milestones || []),
      { date: logDate || getTodayIstDate(), title: milestoneTitle.trim(), notes: milestoneNotes.trim() },
    ];
    await apiRequest(`/pregnancy/${active.id}`, {
      method: 'PUT',
      body: { milestones: nextMilestones },
    });
    setMilestoneTitle('');
    setMilestoneNotes('');
    setLogModalOpen(false);
    await loadAll();
  };

  const latestTransferCycle = ivfCycles.find((c) => c.embryoTransferDate || c.transferType !== 'none') || ivfCycles[0];

  const medContextConfig: Record<SubSection, { contexts: string[]; title: string }> = {
    ivf: { contexts: ['ivf', 'post_transfer'], title: t(lang, 'ivfMedsTitle') },
    transfer: { contexts: ['post_transfer', 'ivf'], title: t(lang, 'postTransferMedsTitle') },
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
          parentBreadcrumb={t(lang, 'tab_pregnancy')}
          onBack={() => setSubPage('root')}
          onManage={onManageMedicines}
        />
      );
    }

    if (subPage === 'ivfHistory') {
      return (
        <View style={styles.container}>
          <SubPageHeader
            onBack={() => setSubPage('root')}
            breadcrumbs={[
              { label: t(lang, 'tab_pregnancy'), onPress: () => setSubPage('root') },
              { label: t(lang, 'bcIvfHistory') },
            ]}
            subtitle={t(lang, 'ivfHistorySub')}
            fullWidthAction={{
              label: t(lang, 'logIvfCycle'),
              onPress: () => {
                resetIvfForm();
                setIvfModalOpen(true);
              },
            }}
          />
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
            {ivfCycles.length === 0 ? (
              <Card style={{ marginBottom: 0 }}>
                <EmptyState imageSource={ILLUSTRATIONS.pregnancy} title={t(lang, 'noItemsYet')} compact />
              </Card>
            ) : (
              ivfCycles.map((c) => (
                <View key={c.id} style={styles.subPageItemCard}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.bold, { flex: 1 }]}>
                      {formatDate(c.startDate)} • {c.clinicName || t(lang, 'clinicName')}
                    </Text>
                    <TouchableOpacity
                      onPress={() => {
                        loadIvfForEdit(c);
                        setIvfModalOpen(true);
                      }}
                      accessibilityRole="button"
                      style={styles.smallBtn}
                    >
                      <Text style={styles.smallBtnTxt}>{t(lang, 'edit')}</Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.muted}>
                    Dr. {c.doctorName || '—'} • {t(lang, 'embryosFrozenCount')}: {c.embryosFrozen ?? '—'}
                  </Text>
                  {(c.follicleRecords || []).map((fr: any, i: number) => (
                    <Text key={`f-${i}`} style={styles.muted}>
                      • {t(lang, 'follicleMonitoring')} ({formatDate(fr.date)}): {fr.summary}
                    </Text>
                  ))}
                  {(c.ultrasoundBloodRecords || []).map((ur: any, i: number) => (
                    <Text key={`u-${i}`} style={styles.muted}>
                      • {t(lang, 'scanBloodRecord')} ({formatDate(ur.date)}): {ur.result}
                    </Text>
                  ))}
                  <View style={{ marginTop: 8 }}>
                    {(c.timeline || []).map((step: any) => (
                      <View key={step.key} style={styles.stepRow}>
                        <View style={[styles.stepDot, step.status === 'completed' && { backgroundColor: COLORS.success }]} />
                        <Text style={styles.stepLabel}>
                          {step.label}: {step.date ? formatDate(step.date) : t(lang, 'pendingLabel')}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      );
    }

    if (subPage === 'transferTimeline') {
      return (
        <View style={styles.container}>
          <SubPageHeader
            onBack={() => setSubPage('root')}
            breadcrumbs={[
              { label: t(lang, 'tab_pregnancy'), onPress: () => setSubPage('root') },
              { label: t(lang, 'sub_transfer') },
            ]}
            subtitle={latestTransferCycle?.clinicName ? `${t(lang, 'clinicName')}: ${latestTransferCycle.clinicName}` : t(lang, 'transferSub')}
            fullWidthAction={{
              label: latestTransferCycle ? t(lang, 'editTransferDetails') : `+ ${t(lang, 'addTransferDetails')}`,
              tone: latestTransferCycle ? 'outline' : 'teal',
              onPress: () => {
                if (latestTransferCycle) loadIvfForEdit(latestTransferCycle);
                else resetIvfForm();
                setTransferModalOpen(true);
              },
            }}
          />
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
            {!latestTransferCycle ? (
              <Card style={{ marginBottom: 0 }}>
                <EmptyState imageSource={ILLUSTRATIONS.ivfCare} title={t(lang, 'noItemsYet')} compact />
              </Card>
            ) : (
              <View style={styles.subPageItemCard}>
                <Text style={[styles.bold, { marginBottom: 6 }]}>
                  {formatDate(latestTransferCycle.startDate)} • {latestTransferCycle.clinicName || t(lang, 'clinicName')}
                </Text>
                {(latestTransferCycle.timeline || []).map((step: any) => (
                  <View key={step.key} style={styles.stepRow}>
                    <View style={[styles.stepDot, step.status === 'completed' && { backgroundColor: COLORS.success }]} />
                    <Text style={styles.stepLabel}>
                      {step.label}: {step.date ? formatDate(step.date) : t(lang, 'pendingLabel')} {step.detail ? `(${step.detail})` : ''}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        </View>
      );
    }

    if (subPage === 'iuiHistory') {
      return (
        <View style={styles.container}>
          <SubPageHeader
            onBack={() => setSubPage('root')}
            breadcrumbs={[
              { label: t(lang, 'tab_pregnancy'), onPress: () => setSubPage('root') },
              { label: t(lang, 'bcIuiHistory') },
            ]}
            subtitle={t(lang, 'iuiHistorySub')}
            fullWidthAction={{
              label: t(lang, 'logIuiCycle'),
              onPress: () => {
                resetIuiForm();
                setIuiModalOpen(true);
              },
            }}
          />
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
            {iuiCycles.length === 0 ? (
              <Card style={{ marginBottom: 0 }}>
                <EmptyState imageSource={ILLUSTRATIONS.period} title={t(lang, 'noItemsYet')} compact />
              </Card>
            ) : (
              iuiCycles.map((c) => (
                <View key={c.id} style={styles.subPageItemCard}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.bold, { flex: 1 }]}>
                      {formatDate(c.startDate)} • {c.clinicName || t(lang, 'clinicName')}
                    </Text>
                    <TouchableOpacity
                      onPress={() => {
                        loadIuiForEdit(c);
                        setIuiModalOpen(true);
                      }}
                      accessibilityRole="button"
                      style={styles.smallBtn}
                    >
                      <Text style={styles.smallBtnTxt}>{t(lang, 'edit')}</Text>
                    </TouchableOpacity>
                  </View>
                  {(c.timeline || []).map((step: any) => (
                    <View key={step.key} style={styles.stepRow}>
                      <View style={[styles.stepDot, step.status === 'completed' && { backgroundColor: COLORS.success }]} />
                      <Text style={styles.stepLabel}>
                        {step.label}: {step.date ? formatDateTime(step.date) : t(lang, 'pendingLabel')}
                      </Text>
                    </View>
                  ))}
                </View>
              ))
            )}
          </ScrollView>
        </View>
      );
    }

    if (subPage === 'pregHistory') {
      const historyList: any[] = pregData?.history || [];
      return (
        <View style={styles.container}>
          <SubPageHeader
            onBack={() => setSubPage('root')}
            breadcrumbs={[
              { label: t(lang, 'tab_pregnancy'), onPress: () => setSubPage('root') },
              { label: t(lang, 'pregnancyHistoryTitle') },
            ]}
            subtitle={t(lang, 'pregHistorySub')}
            fullWidthAction={
              pregData?.activePregnancy
                ? { label: `+ ${t(lang, 'startNewPregnancy')}`, onPress: () => setActivateModalOpen(true) }
                : undefined
            }
          />
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
            {historyList.length === 0 ? (
              <Card style={{ marginBottom: 0 }}>
                <EmptyState imageSource={ILLUSTRATIONS.pregnancy} title={t(lang, 'noItemsYet')} compact />
              </Card>
            ) : (
              historyList.map((hp: any, idx: number) => (
                <View key={hp.id || idx} style={styles.subPageItemCard}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.bold, { flex: 1 }]}>
                      {t(lang, 'lmpDate')}: {formatDate(hp.lmpDate)} • {t(lang, 'eddLabel')}: {formatDate(hp.eddDate)}
                    </Text>
                    <PillBadge
                      label={hp.isActive ? t(lang, 'activeBadge') : translateStatusLabel(lang, hp.status)}
                      tone={hp.isActive ? 'success' : 'teal'}
                    />
                  </View>
                  <Text style={styles.muted}>
                    {t(lang, 'weekLabel')} {hp.progress.gestationalWeek}, {t(lang, 'dayLabel')} {hp.progress.gestationalDay}
                  </Text>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      );
    }

    if (subPage === 'milestones') {
      const milestonesList = newestFirst(pregData?.activePregnancy?.milestones || []);
      return (
        <View style={styles.container}>
          <SubPageHeader
            onBack={() => setSubPage('root')}
            breadcrumbs={[
              { label: t(lang, 'tab_pregnancy'), onPress: () => setSubPage('root') },
              { label: t(lang, 'bcMilestones') },
            ]}
            fullWidthAction={{
              label: `+ ${t(lang, 'addMilestoneBtn')}`,
              onPress: () => {
                setPregLogTab('milestones');
                setLogDate(getTodayIstDate());
                setLogModalOpen(true);
              },
            }}
          />
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
            {milestonesList.length === 0 ? (
              <Card style={{ marginBottom: 0 }}>
                <EmptyState imageSource={ILLUSTRATIONS.pregnancy} title={t(lang, 'noItemsYet')} compact />
              </Card>
            ) : (
              milestonesList.map((m: any, idx: number) => (
                <View key={`ms-${m.id || idx}`} style={styles.subPageItemCard}>
                  <Text style={styles.bold}>
                    {formatDate(m.date)} — {m.title}
                  </Text>
                  {m.notes ? <Text style={styles.muted}>{m.notes}</Text> : null}
                </View>
              ))
            )}
          </ScrollView>
        </View>
      );
    }

    if (subPage === 'motherHealth') {
      const healthList = newestFirst(pregData?.activePregnancy?.motherHealthRecords || []);
      return (
        <View style={styles.container}>
          <SubPageHeader
            onBack={() => setSubPage('root')}
            breadcrumbs={[
              { label: t(lang, 'tab_pregnancy'), onPress: () => setSubPage('root') },
              { label: t(lang, 'bcHealthLog') },
            ]}
            fullWidthAction={{
              label: `+ ${t(lang, 'addHealthRecordBtn')}`,
              onPress: () => {
                setPregLogTab('health');
                setLogDate(getTodayIstDate());
                setLogModalOpen(true);
              },
            }}
          />
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
            {healthList.length === 0 ? (
              <Card style={{ marginBottom: 0 }}>
                <EmptyState imageSource={ILLUSTRATIONS.pregnancy} title={t(lang, 'noItemsYet')} compact />
              </Card>
            ) : (
              healthList.map((r: any, idx: number) => (
                <View key={`hl-${r.id || idx}`} style={styles.subPageItemCard}>
                  <Text style={styles.bold}>{formatDate(r.date)}</Text>
                  <Text style={styles.muted}>
                    {t(lang, 'weightKgLabel')}: {r.weightKg || '—'} • {t(lang, 'bloodPressureLabel')}:{' '}
                    {r.bloodPressure || '—'} • {t(lang, 'bloodSugarLabel')}: {r.bloodSugar || '—'}
                  </Text>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      );
    }

    // subPage === 'scans'
    const scansList = newestFirst(pregData?.activePregnancy?.ultrasoundRecords || []);
    return (
      <View style={styles.container}>
        <SubPageHeader
          onBack={() => setSubPage('root')}
          breadcrumbs={[
            { label: t(lang, 'tab_pregnancy'), onPress: () => setSubPage('root') },
            { label: t(lang, 'bcScans') },
          ]}
          fullWidthAction={{
            label: `+ ${t(lang, 'addScanRecordBtn')}`,
            onPress: () => {
              setPregLogTab('scans');
              setLogDate(getTodayIstDate());
              setLogModalOpen(true);
            },
          }}
        />
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
          {scansList.length === 0 ? (
            <Card style={{ marginBottom: 0 }}>
              <EmptyState imageSource={ILLUSTRATIONS.pregnancy} title={t(lang, 'noItemsYet')} compact />
            </Card>
          ) : (
            scansList.map((u: any, idx: number) => (
              <View key={`sc-${u.id || idx}`} style={styles.subPageItemCard}>
                <Text style={styles.bold}>
                  {formatDate(u.date)} — {u.scanType}
                </Text>
                {u.findings ? <Text style={styles.muted}>{u.findings}</Text> : null}
              </View>
            ))
          )}
        </ScrollView>
      </View>
    );
  };

  if (loading && !pregData) {
    return (
      <View style={styles.loaderCenter}>
        <AlphaMomLoader label={t(lang, 'mod_pregnancy')} subtitle={t(lang, 'loading')} />
      </View>
    );
  }

  return (
    <>
      {subPage !== 'root' ? (
        renderSubPage()
      ) : (
    <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Hero Header & Segmented Tabs */}
      <Card style={styles.heroCard}>
        <View style={styles.heroRow}>
          <Image source={ILLUSTRATIONS.pregnancy} style={styles.heroIllus} resizeMode="cover" />
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>{t(lang, 'mod_pregnancy')}</Text>
            <Text style={styles.muted}>{t(lang, 'pregHeaderSub')}</Text>
          </View>
        </View>
        <SegmentedTabs
          value={sub}
          onChange={(v) => {
            if (v === 'transfer' && latestTransferCycle && !editingIvfId) loadIvfForEdit(latestTransferCycle);
            setSub(v as SubSection);
          }}
          style={{ marginTop: 12 }}
          options={[
            { value: 'pregnancy', label: t(lang, 'tab_pregnancy') },
            { value: 'ivf', label: 'IVF' },
            { value: 'transfer', label: 'Transfer' },
            { value: 'iui', label: 'IUI' },
          ]}
        />
      </Card>

      {msg ? <InfoNotice text={msg} tone="success" /> : null}

      {/* B. IVF TREATMENT TRACKER (Summary link card; list in SubPage) */}
      {sub === 'ivf' ? (
        <>
          <SummaryLinkCard
            title={t(lang, 'ivfHistoryTitle')}
            subtitle={t(lang, 'ivfHistorySub')}
            imageSource={ILLUSTRATIONS.ivfCare}
            count={ivfCycles.length}
            onPress={() => setSubPage('ivfHistory')}
          />

          <JourneyMedicinesCard
            medicines={medicines}
            contexts={['ivf', 'post_transfer']}
            title={t(lang, 'ivfMedsTitle')}
            onPress={() => setSubPage('medicines')}
          />
        </>
      ) : null}

      {/* C. EMBRYO TRANSFER TRACKER (Summary link card; Timeline in SubPage) */}
      {sub === 'transfer' ? (
        <>
          <SummaryLinkCard
            title={t(lang, 'transferTimeline')}
            subtitle={latestTransferCycle?.clinicName ? `${t(lang, 'clinicName')}: ${latestTransferCycle.clinicName}` : t(lang, 'transferSub')}
            imageSource={ILLUSTRATIONS.ivfCare}
            count={latestTransferCycle ? (latestTransferCycle.timeline || []).length : 0}
            onPress={() => setSubPage('transferTimeline')}
          />

          <JourneyMedicinesCard
            medicines={medicines}
            contexts={['post_transfer', 'ivf']}
            title={t(lang, 'postTransferMedsTitle')}
            onPress={() => setSubPage('medicines')}
          />
        </>
      ) : null}

      {/* D. IUI TREATMENT TRACKER (Summary link card; list in SubPage) */}
      {sub === 'iui' ? (
        <>
          <SummaryLinkCard
            title={t(lang, 'iuiHistoryTitle')}
            subtitle={t(lang, 'iuiHistorySub')}
            imageSource={ILLUSTRATIONS.iuiCare}
            count={iuiCycles.length}
            onPress={() => setSubPage('iuiHistory')}
          />

          <JourneyMedicinesCard
            medicines={medicines}
            contexts={['iui']}
            title={t(lang, 'postIuiMedsTitle')}
            onPress={() => setSubPage('medicines')}
          />
        </>
      ) : null}

      {/* E. PREGNANCY TRACKER */}
      {sub === 'pregnancy' ? (
        <>
          <InfoNotice text={t(lang, 'pregDisclaimerNotice')} tone="info" />

          {pregData?.activePregnancy ? (
            <>
              <Card>
                <View
                  style={[
                    styles.rowBetween,
                    {
                      paddingBottom: 10,
                      marginBottom: 10,
                      borderBottomWidth: 1,
                      borderBottomColor: PALETTE.grey[200],
                    },
                  ]}
                >
                  <PillBadge
                    label={`${t(lang, 'trimesterLabel')} ${pregData.activePregnancy.progress.trimester}`}
                    tone="teal"
                  />
                  <Text style={styles.bold}>{t(lang, 'eddLabel')}: {formatDate(pregData.activePregnancy.eddDate)}</Text>
                </View>
                <Text style={styles.bigPregTitle}>
                  {t(lang, 'weekLabel')} {pregData.activePregnancy.progress.gestationalWeek}, {t(lang, 'dayLabel')} {pregData.activePregnancy.progress.gestationalDay}
                </Text>
                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${pregData.activePregnancy.progress.progressPercent}%` }]} />
                </View>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => setSelectedWeekInfo(pregData.activePregnancy.progress.weeklyInfo)}
                  accessibilityRole="button"
                  style={styles.babySizeRow}
                >
                  <BabySizeIllustration
                    comparison={pregData.activePregnancy.progress.weeklyInfo.babySizeComparison}
                    size={60}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.muted}>
                      {t(lang, 'babySizeGuide')}: {pregData.activePregnancy.progress.weeklyInfo.babySizeComparison} • {pregData.activePregnancy.progress.weeklyInfo.summary}
                    </Text>
                    <Text style={[styles.bold, { marginTop: 6 }]}>
                      {t(lang, 'milestonePrefix')}: {pregData.activePregnancy.progress.weeklyInfo.milestone}
                    </Text>
                  </View>
                </TouchableOpacity>
              </Card>

              {/* Visual 40-Week Pregnancy Timeline */}
              <Card>
                <SectionTitle title={t(lang, 'weeklyTimelineTitle')} subtitle={t(lang, 'weeklyTimelineSub')} />
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    {(pregData.activePregnancy.progress.weeklyTimeline || []).map((wt: any) => {
                      const isReached = pregData.activePregnancy.progress.gestationalWeek >= wt.week;
                      const isCurrentStage = pregData.activePregnancy.progress.weeklyInfo?.week === wt.week;
                      return (
                        <TouchableOpacity
                          key={wt.week}
                          activeOpacity={0.8}
                          onPress={() => setSelectedWeekInfo(wt)}
                          accessibilityRole="button"
                          style={[
                            styles.weekPillCard,
                            isReached && { borderWidth: 1.5, borderColor: COLORS.aquaBorder },
                            isCurrentStage && { borderWidth: 1.5, borderColor: COLORS.deepTeal },
                          ]}
                        >
                          <View style={styles.weekCardTop}>
                            <PillBadge label={`${t(lang, 'weekLabel')} ${wt.week} • T${wt.trimester}`} tone="teal" />
                            <BabySizeIllustration
                              comparison={wt.babySizeComparison}
                              size={52}
                              bgColor="#FFF8F5"
                            />
                          </View>
                          <Text style={[styles.bold, { marginTop: 6 }]}>{wt.babySizeComparison}</Text>
                          <Text style={styles.muted}>{wt.milestone}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </ScrollView>
              </Card>

              {/* Separate Pregnancy Care Log Cards & Sub-Pages */}
              <SummaryLinkCard
                title={t(lang, 'pregnancyMilestonesTitle')}
                subtitle={t(lang, 'pregLogsSub')}
                imageSource={ILLUSTRATIONS.pregnancy}
                count={(pregData.activePregnancy.milestones || []).length}
                onPress={() => setSubPage('milestones')}
              />
              <SummaryLinkCard
                title={t(lang, 'motherHealthTitle')}
                subtitle={t(lang, 'pregLogsSub')}
                imageSource={ILLUSTRATIONS.pregHistory}
                count={(pregData.activePregnancy.motherHealthRecords || []).length}
                onPress={() => setSubPage('motherHealth')}
              />
              <SummaryLinkCard
                title={t(lang, 'ultrasoundScansTitle')}
                subtitle={t(lang, 'pregLogsSub')}
                imageSource={ILLUSTRATIONS.pregLogs}
                count={(pregData.activePregnancy.ultrasoundRecords || []).length}
                onPress={() => setSubPage('scans')}
              />
            </>
          ) : (
            /* Empty State: Focused 1-card setup when no pregnancy is active yet */
            <Card>
              <SectionTitle
                title={t(lang, 'activatePregnancyMode')}
                subtitle={t(lang, 'activatePregSub')}
                left={<Image source={ILLUSTRATIONS.pregnancy} style={[styles.heroIllus, { width: 44, height: 44, borderRadius: 13 }]} resizeMode="cover" />}
              />
              <DatePickerField label={t(lang, 'lmpDate')} value={pregLmp} onChange={setPregLmp} />
              <DatePickerField label={t(lang, 'pregConfirmStartDate')} value={pregStart} initialFocusDate={pregLmp} minDate={pregLmp || undefined} onChange={setPregStart} />
              <PrimaryButton label={t(lang, 'activatePregnancyMode')} onPress={activatePregnancyMode} />
            </Card>
          )}

          {(pregData?.history || []).length > 0 || pregData?.activePregnancy ? (
            <SummaryLinkCard
              title={t(lang, 'pregnancyHistoryTitle')}
              subtitle={t(lang, 'pregHistorySub')}
              imageSource={ILLUSTRATIONS.pregHistory}
              count={(pregData?.history || []).length}
              onPress={() => setSubPage('pregHistory')}
            />
          ) : null}

          <JourneyMedicinesCard
            medicines={medicines}
            contexts={['pregnancy']}
            title={t(lang, 'pregMedRemindersTitle')}
            onPress={() => setSubPage('medicines')}
          />
        </>
      ) : null}
    </KeyboardAwareScrollView>
      )}

      {/* LOG MILESTONE / HEALTH / SCAN MODAL */}
      <FormModal
        visible={logModalOpen}
        onRequestClose={() => setLogModalOpen(false)}
        header={
          <DialogHeader
            title={
              pregLogTab === 'milestones'
                ? t(lang, 'pregnancyMilestonesTitle')
                : pregLogTab === 'health'
                ? t(lang, 'motherHealthTitle')
                : t(lang, 'ultrasoundScansTitle')
            }
            subtitle={t(lang, 'pregLogsSub')}
          />
        }
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setLogModalOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton
              label={t(lang, 'save')}
              onPress={
                pregLogTab === 'milestones'
                  ? addMilestoneLog
                  : pregLogTab === 'health'
                  ? addMotherHealthLog
                  : addUltrasoundLog
              }
              style={{ flex: 1 }}
            />
          </View>
        }
      >
        <DatePickerField label={t(lang, 'date')} value={logDate} onChange={setLogDate} />
        {pregLogTab === 'milestones' ? (
          <>
            <LabeledInput label={t(lang, 'milestoneTitleLabel')} value={milestoneTitle} onChangeText={setMilestoneTitle} />
            <LabeledInput label={t(lang, 'notes')} value={milestoneNotes} onChangeText={setMilestoneNotes} multiline />
          </>
        ) : pregLogTab === 'health' ? (
          <>
            <LabeledInput label={t(lang, 'weightKgLabel')} value={motherWeight} onChangeText={setMotherWeight} keyboardType="numeric" />
            <LabeledInput label={t(lang, 'bloodPressureLabel')} value={motherBp} onChangeText={setMotherBp} />
            <LabeledInput label={t(lang, 'bloodSugarLabel')} value={motherSugar} onChangeText={setMotherSugar} />
          </>
        ) : (
          <>
            <LabeledInput label={t(lang, 'scanTypeLabel')} value={scanType} onChangeText={setScanType} />
            <LabeledInput label={t(lang, 'scanFindingsLabel')} value={scanFindings} onChangeText={setScanFindings} multiline />
          </>
        )}
      </FormModal>

      {/* START NEW PREGNANCY MODAL (Protected against accidental overwrite) */}
      <FormModal
        visible={activateModalOpen}
        onRequestClose={() => setActivateModalOpen(false)}
        header={<DialogHeader title={t(lang, 'startNewPregnancy')} subtitle={t(lang, 'activatePregSub')} />}
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setActivateModalOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton label={t(lang, 'activatePregnancyMode')} onPress={activatePregnancyMode} style={{ flex: 1 }} />
          </View>
        }
      >
        <DatePickerField label={t(lang, 'lmpDate')} value={pregLmp} onChange={setPregLmp} />
        <DatePickerField label={t(lang, 'pregConfirmStartDate')} value={pregStart} initialFocusDate={pregLmp} minDate={pregLmp || undefined} onChange={setPregStart} />
      </FormModal>

      {/* ADD / EDIT IVF CYCLE MODAL */}
      <FormModal
        visible={ivfModalOpen}
        onRequestClose={() => setIvfModalOpen(false)}
        header={
          <DialogHeader
            title={editingIvfId ? t(lang, 'updateIvfRecord') : t(lang, 'sub_ivf')}
            subtitle={t(lang, 'ivfHistorySub')}
          />
        }
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setIvfModalOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton label={editingIvfId ? t(lang, 'updateIvfRecord') : t(lang, 'saveIvfCycle')} onPress={() => saveIvfCycle()} style={{ flex: 1 }} />
          </View>
        }
      >
        <DatePickerField label={t(lang, 'ivfStartDate')} value={ivfStart} onChange={setIvfStart} />
        <LabeledInput label={t(lang, 'fertilityClinicDetails')} value={ivfClinic} onChangeText={setIvfClinic} placeholder={t(lang, 'clinicName')} />
        <LabeledInput label={t(lang, 'doctorName')} value={ivfDoctor} onChangeText={setIvfDoctor} />
        <DatePickerField label={t(lang, 'eggRetrievalDate')} value={eggRetrievalDate} initialFocusDate={stimStart || ivfStart} minDate={ivfStart || undefined} onChange={setEggRetrievalDate} optional />

        <CollapsibleSection
          title={t(lang, 'advIvfTitle')}
          subtitle={t(lang, 'advIvfSub')}
          badgeText={`${[stimStart, stimNotes, follicleNote, scanBloodNote, eggsRetrieved, fertUpdates, embryoDevNote, embryosFrozen, freezingDetails].filter((x) => x.trim()).length} ${t(lang, 'filledSuffix')}`}
        >
          <DatePickerField label={t(lang, 'stimStartDate')} value={stimStart} initialFocusDate={ivfStart} minDate={ivfStart || undefined} onChange={setStimStart} optional />
          <LabeledInput label={t(lang, 'stimPhaseDetails')} value={stimNotes} onChangeText={setStimNotes} />
          <LabeledInput label={t(lang, 'follicleMonitoring')} value={follicleNote} onChangeText={setFollicleNote} />
          <LabeledInput label={t(lang, 'scanBloodRecord')} value={scanBloodNote} onChangeText={setScanBloodNote} />
          <LabeledInput label={t(lang, 'eggsRetrievedCount')} value={eggsRetrieved} onChangeText={setEggsRetrieved} keyboardType="numeric" />
          <LabeledInput label={t(lang, 'fertilizationUpdates')} value={fertUpdates} onChangeText={setFertUpdates} />
          <LabeledInput label={t(lang, 'embryoDevRecord')} value={embryoDevNote} onChangeText={setEmbryoDevNote} />
          <LabeledInput label={t(lang, 'embryosFrozenCount')} value={embryosFrozen} onChangeText={setEmbryosFrozen} keyboardType="numeric" />
          <LabeledInput label={t(lang, 'embryoFreezingDetails')} value={freezingDetails} onChangeText={setFreezingDetails} />
        </CollapsibleSection>
      </FormModal>

      {/* EDIT EMBRYO TRANSFER MODAL */}
      <FormModal
        visible={transferModalOpen}
        onRequestClose={() => setTransferModalOpen(false)}
        header={<DialogHeader title={t(lang, 'sub_transfer')} subtitle={t(lang, 'transferSub')} />}
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setTransferModalOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton label={t(lang, 'save')} onPress={() => saveIvfCycle(editingIvfId ?? latestTransferCycle?.id ?? null)} style={{ flex: 1 }} />
          </View>
        }
      >
        <SelectDropdown
          label={t(lang, 'transferTypeLabel')}
          value={transferType}
          options={[
            { value: 'fresh', label: t(lang, 'freshTransfer') },
            { value: 'frozen', label: t(lang, 'frozenTransfer') },
          ]}
          onChange={(v) => setTransferType(v as 'fresh' | 'frozen')}
        />
        <SelectDropdown
          label={t(lang, 'embryoAgeLabel')}
          value={embryoAge}
          options={[
            { value: 'day3', label: t(lang, 'day3Embryo') },
            { value: 'day5', label: t(lang, 'day5Embryo') },
          ]}
          onChange={(v) => setEmbryoAge(v as 'day3' | 'day5')}
        />
        <DatePickerField label={t(lang, 'embryoTransferDate')} value={transferDate} initialFocusDate={eggRetrievalDate || ivfStart} onChange={setTransferDate} optional />
        <DatePickerField label={`${t(lang, 'betaHcgReminder')} (${t(lang, 'date')})`} value={betaHcgDate} initialFocusDate={transferDate || ivfStart} minDate={transferDate || undefined} onChange={setBetaHcgDate} optional />

        <CollapsibleSection
          title={t(lang, 'advTransferTitle')}
          subtitle={t(lang, 'advTransferSub')}
          badgeText={`${[transferDetails, betaHcgResult].filter((x) => x.trim()).length} ${t(lang, 'filledSuffix')}`}
        >
          <LabeledInput label={t(lang, 'embryoTransferDetails')} value={transferDetails} onChangeText={setTransferDetails} />
          <LabeledInput label={t(lang, 'betaHcgResult')} value={betaHcgResult} onChangeText={setBetaHcgResult} />
        </CollapsibleSection>
      </FormModal>

      {/* ADD / EDIT IUI CYCLE MODAL */}
      <FormModal
        visible={iuiModalOpen}
        onRequestClose={() => setIuiModalOpen(false)}
        header={
          <DialogHeader
            title={editingIuiId ? t(lang, 'updateIuiCycle') : t(lang, 'sub_iui')}
            subtitle={t(lang, 'iuiHistorySub')}
          />
        }
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setIuiModalOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton label={editingIuiId ? t(lang, 'updateIuiCycle') : t(lang, 'saveIuiCycle')} onPress={saveIuiCycle} style={{ flex: 1 }} />
          </View>
        }
      >
        <DatePickerField label={t(lang, 'iuiStartDate')} value={iuiStart} onChange={setIuiStart} />
        <LabeledInput label={t(lang, 'clinicName')} value={iuiClinic} onChangeText={setIuiClinic} />
        <LabeledInput label={t(lang, 'doctorName')} value={iuiDoctor} onChangeText={setIuiDoctor} />
        <DatePickerField label={t(lang, 'iuiProcedureDate')} value={iuiProcDate} initialFocusDate={triggerDate || iuiStart} minDate={iuiStart || undefined} onChange={setIuiProcDate} optional />
        <DatePickerField label={t(lang, 'pregTestRemDate')} value={iuiTestDate} initialFocusDate={iuiProcDate || iuiStart} minDate={iuiProcDate || iuiStart || undefined} onChange={setIuiTestDate} optional />

        <CollapsibleSection
          title={t(lang, 'advIuiTitle')}
          subtitle={t(lang, 'advIuiSub')}
          badgeText={`${[iuiFollicle, iuiOvulation, triggerDate, iuiTestResult].filter((x) => x.trim()).length} ${t(lang, 'filledSuffix')}`}
        >
          <LabeledInput label={t(lang, 'follicleMonitoring')} value={iuiFollicle} onChangeText={setIuiFollicle} />
          <LabeledInput label={t(lang, 'ovulationMonitoring')} value={iuiOvulation} onChangeText={setIuiOvulation} />
          <DatePickerField label={t(lang, 'triggerInjectionDate')} value={triggerDate} initialFocusDate={iuiStart} minDate={iuiStart || undefined} onChange={setTriggerDate} optional />
          <TimePickerField label={t(lang, 'triggerInjectionTime')} value={triggerTime} onChange={setTriggerTime} />
          <LabeledInput label={t(lang, 'pregTestResult')} value={iuiTestResult} onChangeText={setIuiTestResult} />
        </CollapsibleSection>
      </FormModal>

      {/* PREGNANCY WEEK / FRUIT COMPARISON EXPLANATION MODAL */}
      <FormModal
        visible={Boolean(selectedWeekInfo)}
        onRequestClose={() => setSelectedWeekInfo(null)}
        header={
          <DialogHeader
            title={
              selectedWeekInfo
                ? `${t(lang, 'weekLabel')} ${selectedWeekInfo.week} • T${selectedWeekInfo.trimester}`
                : ''
            }
            subtitle={selectedWeekInfo?.babySizeComparison || ''}
          />
        }
        footer={
          <PrimaryButton
            label={t(lang, 'close')}
            tone="cancel"
            onPress={() => setSelectedWeekInfo(null)}
          />
        }
      >
        {selectedWeekInfo ? (
          <View style={styles.weekExplainWrap}>
            <View style={styles.weekExplainHero}>
              <BabySizeIllustration
                comparison={selectedWeekInfo.babySizeComparison}
                size={84}
                bgColor="#FFF8F5"
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.bold}>{selectedWeekInfo.babySizeComparison}</Text>
                <Text style={[styles.muted, { marginTop: 4 }]}>
                  {selectedWeekInfo.milestone}
                </Text>
              </View>
            </View>
            <Text style={styles.explainHeading}>{t(lang, 'whatThisMeansTitle')}</Text>
            <Text style={styles.explainBody}>
              {selectedWeekInfo.summary || selectedWeekInfo.milestone}{' '}
              {selectedWeekInfo.trimester === 1
                ? 'Trimester 1 focuses on early cell division, implantation, and forming the foundational organs and heartbeat.'
                : selectedWeekInfo.trimester === 2
                  ? 'Trimester 2 is a period of steady growth, strengthening bones, active movements, and major organ maturation.'
                  : 'Trimester 3 prepares baby for birth through rapid weight gain, brain connections, and lung maturity.'}
            </Text>
            <Text style={styles.explainHeading}>{t(lang, 'whyComparedTitle')}</Text>
            <Text style={styles.explainBody}>
              Obstetric guides compare fetal size at Week {selectedWeekInfo.week} to a{' '}
              {selectedWeekInfo.babySizeComparison} so parents can picture approximate length and scale using familiar everyday seeds and fruits—moving from tiny millimeters in early weeks to fuller newborn proportions later. Every baby grows at a slightly unique pace; ultrasound scans provide exact measurements.
            </Text>
          </View>
        ) : null}
      </FormModal>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.appBg },
  content: { padding: 16, paddingBottom: NAV_CLEARANCE },
  subPageScrollBody: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: NAV_CLEARANCE },
  subPageItemCard: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.md,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
  },
  accDot: { width: 9, height: 9, borderRadius: 4.5, flexShrink: 0 },
  heroCard: { borderWidth: 1.5, borderColor: '#F5C7D0' },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroIllus: { width: 56, height: 56, borderRadius: 15, backgroundColor: COLORS.lightPink },
  heroTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 18, color: COLORS.ink },
  listRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: PALETTE.grey[200] },
  bold: { fontFamily: FONT_FAMILY.bold, fontSize: 14, color: COLORS.ink, flexShrink: 1 },
  muted: { fontFamily: FONT_FAMILY.regular, fontSize: 12.5, color: PALETTE.grey[700], marginTop: 2 },
  timelineCard: {
    backgroundColor: PALETTE.grey[50],
    borderRadius: RADII.md,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  smallBtn: {
    backgroundColor: COLORS.softAqua,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: RADII.sm,
  },
  smallBtnTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.deepTeal },
  loaderCenter: {
    flex: 1,
    backgroundColor: COLORS.appBg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 5 },
  stepDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.pastelTeal },
  stepLabel: { fontFamily: FONT_FAMILY.regular, fontSize: 12.5, color: COLORS.ink, flexShrink: 1 },
  bigPregTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 22, color: COLORS.deepTeal, marginVertical: 8 },
  progressTrack: {
    height: 10,
    backgroundColor: COLORS.softAqua,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    overflow: 'hidden',
    marginBottom: 10,
  },
  progressFill: { height: '100%', backgroundColor: COLORS.deepTeal },
  babySizeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  weekCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  weekPillCard: {
    width: 176,
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.md,
    padding: 12,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    ...SHADOWS.z1,
  },
  modalTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 18, color: COLORS.deepTeal, marginBottom: 12 },
  weekExplainWrap: { gap: 10, paddingBottom: 6 },
  weekExplainHero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.softAqua,
    borderRadius: RADII.md,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
  },
  explainHeading: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 13.5,
    color: COLORS.deepTeal,
    marginTop: 4,
  },
  explainBody: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: PALETTE.grey[700],
  },
});
