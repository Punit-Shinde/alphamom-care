import React, { useCallback, useEffect, useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiRequest } from '../api/client';
import { AppointmentsManager } from '../components/AppointmentsModal';
import {
  Card,
  CollapsibleList,
  CollapsibleSection,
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
import { DatePickerField, TimePickerField } from '../components/DateTimePickers';
import { t, translateStatusLabel, type Language } from '../i18n/translations';
import { useDateTimePrefs } from '../preferences/dateTimePrefs';
import { COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS } from '../theme';
import { newestFirst } from '../utils/listOrder';
import { getTodayIstDate } from '../offline/dateUtils';

type SubSection = 'pregnancy' | 'ivf' | 'transfer' | 'iui';

export function PregnancyIvfScreen({ lang }: { lang: Language }) {
  const { formatDate, formatDateTime } = useDateTimePrefs();
  const [sub, setSub] = useState<SubSection>('pregnancy');

  // IVF & Transfer state
  const [ivfCycles, setIvfCycles] = useState<any[]>([]);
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
  const [iuiCycles, setIuiCycles] = useState<any[]>([]);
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
  const [pregData, setPregData] = useState<any>(null);
  const [pregLmp, setPregLmp] = useState(getTodayIstDate());
  const [pregStart, setPregStart] = useState(getTodayIstDate());
  const [motherWeight, setMotherWeight] = useState('');
  const [motherBp, setMotherBp] = useState('');
  const [motherSugar, setMotherSugar] = useState('');
  const [scanType, setScanType] = useState('');
  const [scanFindings, setScanFindings] = useState('');
  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [milestoneNotes, setMilestoneNotes] = useState('');

  // Linked journey medicines
  const [medicines, setMedicines] = useState<any[]>([]);
  const [msg, setMsg] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [ivfRes, iuiRes, pRes, mRes] = await Promise.all([
        apiRequest<{ cycles: any[] }>('/ivf'),
        apiRequest<{ cycles: any[] }>('/iui'),
        apiRequest('/pregnancy'),
        apiRequest<{ active: any[] }>('/medicines'),
      ]);
      setIvfCycles(ivfRes.cycles || []);
      setIuiCycles(iuiRes.cycles || []);
      setPregData(pRes);
      setMedicines(mRes.active || []);
    } catch {
      // handled cleanly
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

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
    await loadAll();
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
    await loadAll();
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

  const activatePregnancyMode = async () => {
    setMsg('');
    await apiRequest('/pregnancy', {
      method: 'POST',
      body: { lmpDate: pregLmp, pregnancyStartDate: pregStart },
    });
    setMsg('Pregnancy Mode activated!');
    await loadAll();
  };

  const addMotherHealthLog = async () => {
    const active = pregData?.activePregnancy;
    if (!active) return;
    const nextHealth = [
      ...(active.motherHealthRecords || []),
      {
        date: getTodayIstDate(),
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
    await loadAll();
  };

  const addUltrasoundLog = async () => {
    const active = pregData?.activePregnancy;
    if (!active || !scanType.trim()) return;
    const nextScans = [
      ...(active.ultrasoundRecords || []),
      { date: getTodayIstDate(), scanType, findings: scanFindings },
    ];
    await apiRequest(`/pregnancy/${active.id}`, {
      method: 'PUT',
      body: { ultrasoundRecords: nextScans },
    });
    setScanType('');
    setScanFindings('');
    await loadAll();
  };

  const addMilestoneLog = async () => {
    const active = pregData?.activePregnancy;
    if (!active || !milestoneTitle.trim()) return;
    const nextMilestones = [
      ...(active.milestones || []),
      { date: getTodayIstDate(), title: milestoneTitle.trim(), notes: milestoneNotes.trim() },
    ];
    await apiRequest(`/pregnancy/${active.id}`, {
      method: 'PUT',
      body: { milestones: nextMilestones },
    });
    setMilestoneTitle('');
    setMilestoneNotes('');
    await loadAll();
  };

  const latestTransferCycle = ivfCycles.find((c) => c.embryoTransferDate || c.transferType !== 'none') || ivfCycles[0];

  return (
    <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Visual Hero Header & Section Dropdown */}
      <Card style={styles.heroCard}>
        <View style={styles.heroRow}>
          <Image source={ILLUSTRATIONS.pregnancy} style={styles.heroIllus} resizeMode="cover" />
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>{t(lang, 'mod_pregnancy')}</Text>
            <Text style={styles.muted}>{t(lang, 'pregHeaderSub')}</Text>
          </View>
        </View>
        <View style={{ marginTop: 12 }}>
          <SelectDropdown
            label={t(lang, 'careTrackerSection')}
            value={sub}
            options={[
              { value: 'pregnancy', label: t(lang, 'sub_pregnancy') },
              { value: 'ivf', label: t(lang, 'sub_ivf') },
              { value: 'transfer', label: t(lang, 'sub_transfer') },
              { value: 'iui', label: t(lang, 'sub_iui') },
            ]}
            onChange={(v) => {
              if (v === 'transfer' && latestTransferCycle && !editingIvfId) loadIvfForEdit(latestTransferCycle);
              setSub(v as SubSection);
            }}
            style={{ marginBottom: 0 }}
          />
        </View>
      </Card>

      {msg ? <InfoNotice text={msg} tone="aqua" /> : null}

      {/* B. IVF TREATMENT TRACKER */}
      {sub === 'ivf' ? (
        <>
          <Card>
            <SectionTitle
              title={editingIvfId ? t(lang, 'updateIvfRecord') : t(lang, 'sub_ivf')}
              subtitle={t(lang, 'ivfFormSub')}
            />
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

            <PrimaryButton label={editingIvfId ? t(lang, 'updateIvfRecord') : t(lang, 'saveIvfCycle')} onPress={() => saveIvfCycle()} />
          </Card>

          <Card>
            <SectionTitle title={t(lang, 'ivfHistoryTitle')} />
            {ivfCycles.length === 0 ? (
              <Text style={styles.muted}>{t(lang, 'noItemsYet')}</Text>
            ) : (
              <CollapsibleList items={ivfCycles} limit={2} renderItem={(c) => (
                <View style={styles.timelineCard}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.bold}>{formatDate(c.startDate)} • {c.clinicName || t(lang, 'clinicName')}</Text>
                    <TouchableOpacity onPress={() => loadIvfForEdit(c)}>
                      <Text style={styles.editLink}>{t(lang, 'edit')}</Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.muted}>Dr. {c.doctorName || '—'} • {t(lang, 'embryosFrozenCount')}: {c.embryosFrozen ?? '—'}</Text>
                  {(c.follicleRecords || []).map((fr: any, i: number) => (
                    <Text key={`f-${i}`} style={styles.muted}>• {t(lang, 'follicleMonitoring')} ({formatDate(fr.date)}): {fr.summary}</Text>
                  ))}
                  {(c.ultrasoundBloodRecords || []).map((ur: any, i: number) => (
                    <Text key={`u-${i}`} style={styles.muted}>• {t(lang, 'scanBloodRecord')} ({formatDate(ur.date)}): {ur.result}</Text>
                  ))}
                  <View style={{ marginTop: 8 }}>
                    {(c.timeline || []).map((step: any) => (
                      <View key={step.key} style={styles.stepRow}>
                        <View style={[styles.stepDot, step.status === 'completed' && { backgroundColor: COLORS.success }]} />
                        <Text style={styles.stepLabel}>{step.label}: {step.date ? formatDate(step.date) : t(lang, 'pendingLabel')}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )} />
            )}
          </Card>

          <JourneyMedicinesCard
            medicines={medicines}
            contexts={['ivf', 'post_transfer']}
            title={t(lang, 'ivfMedsTitle')}
          />
          <AppointmentsManager lang={lang} defaultType="IVF Specialist" onChanged={loadAll} />
        </>
      ) : null}

      {/* C. EMBRYO TRANSFER TRACKER */}
      {sub === 'transfer' ? (
        <>
          {latestTransferCycle ? (
            <Card style={{ backgroundColor: '#F3FBFA' }}>
              <SectionTitle title={t(lang, 'transferTimeline')} subtitle={`${t(lang, 'clinicName')}: ${latestTransferCycle.clinicName || '—'}`} />
              {(latestTransferCycle.timeline || []).map((step: any) => (
                <View key={step.key} style={styles.stepRow}>
                  <View style={[styles.stepDot, step.status === 'completed' && { backgroundColor: COLORS.success }]} />
                  <Text style={styles.stepLabel}>
                    {step.label}: {step.date ? formatDate(step.date) : t(lang, 'pendingLabel')} {step.detail ? `(${step.detail})` : ''}
                  </Text>
                </View>
              ))}
            </Card>
          ) : null}

          <Card>
            <SectionTitle title={t(lang, 'sub_transfer')} subtitle={`${t(lang, 'day3Embryo')} / ${t(lang, 'day5Embryo')}`} />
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

            <PrimaryButton label={t(lang, 'save')} onPress={() => saveIvfCycle(editingIvfId ?? latestTransferCycle?.id ?? null)} />
          </Card>

          <JourneyMedicinesCard
            medicines={medicines}
            contexts={['post_transfer', 'ivf']}
            title={t(lang, 'postTransferMedsTitle')}
          />
          <AppointmentsManager lang={lang} defaultType="Embryo Transfer" onChanged={loadAll} />
        </>
      ) : null}

      {/* D. IUI TREATMENT TRACKER */}
      {sub === 'iui' ? (
        <>
          <Card>
            <SectionTitle title={editingIuiId ? t(lang, 'updateIuiCycle') : t(lang, 'sub_iui')} />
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

            <PrimaryButton label={editingIuiId ? t(lang, 'updateIuiCycle') : t(lang, 'saveIuiCycle')} onPress={saveIuiCycle} />
          </Card>

          <Card>
            <SectionTitle title={t(lang, 'iuiHistoryTitle')} />
            {iuiCycles.length === 0 ? (
              <Text style={styles.muted}>{t(lang, 'noItemsYet')}</Text>
            ) : (
              <CollapsibleList items={iuiCycles} limit={2} renderItem={(c) => (
                <View style={styles.timelineCard}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.bold}>{formatDate(c.startDate)} • {c.clinicName || t(lang, 'clinicName')}</Text>
                    <TouchableOpacity onPress={() => loadIuiForEdit(c)}>
                      <Text style={styles.editLink}>{t(lang, 'edit')}</Text>
                    </TouchableOpacity>
                  </View>
                  {(c.timeline || []).map((step: any) => (
                    <View key={step.key} style={styles.stepRow}>
                      <View style={[styles.stepDot, step.status === 'completed' && { backgroundColor: COLORS.success }]} />
                      <Text style={styles.stepLabel}>{step.label}: {step.date ? formatDateTime(step.date) : t(lang, 'pendingLabel')}</Text>
                    </View>
                  ))}
                </View>
              )} />
            )}
          </Card>

          <JourneyMedicinesCard
            medicines={medicines}
            contexts={['iui']}
            title={t(lang, 'postIuiMedsTitle')}
          />
          <AppointmentsManager lang={lang} defaultType="IUI Treatment" onChanged={loadAll} />
        </>
      ) : null}

      {/* E. PREGNANCY TRACKER */}
      {sub === 'pregnancy' ? (
        <>
          <InfoNotice
            text={t(lang, 'pregDisclaimerNotice')}
            tone="pink"
          />
          {pregData?.activePregnancy ? (
            <>
              <Card style={{ backgroundColor: '#FFF6F8' }}>
                <View style={styles.rowBetween}>
                  <PillBadge label={`${pregData.activePregnancy.progress.trimester}`} tone="pink" />
                  <Text style={styles.bold}>{t(lang, 'eddLabel')}: {formatDate(pregData.activePregnancy.eddDate)}</Text>
                </View>
                <Text style={styles.bigPregTitle}>
                  {t(lang, 'weekLabel')} {pregData.activePregnancy.progress.gestationalWeek}, {t(lang, 'dayLabel')} {pregData.activePregnancy.progress.gestationalDay}
                </Text>
                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${pregData.activePregnancy.progress.progressPercent}%` }]} />
                </View>
                <Text style={styles.muted}>
                  {t(lang, 'babySizeGuide')}: {pregData.activePregnancy.progress.weeklyInfo.babySizeComparison} • {pregData.activePregnancy.progress.weeklyInfo.summary}
                </Text>
                <Text style={[styles.bold, { marginTop: 6, color: COLORS.pinkDeep }]}>
                  {t(lang, 'milestonePrefix')}: {pregData.activePregnancy.progress.weeklyInfo.milestone}
                </Text>
              </Card>

              {/* Visual 40-Week Pregnancy Timeline */}
              <Card>
                <SectionTitle title={t(lang, 'weeklyTimelineTitle')} subtitle={t(lang, 'weeklyTimelineSub')} />
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    {(pregData.activePregnancy.progress.weeklyTimeline || []).map((wt: any) => {
                      const isCurrent = pregData.activePregnancy.progress.gestationalWeek >= wt.week;
                      return (
                        <View
                          key={wt.week}
                          style={[
                            styles.weekPillCard,
                            isCurrent && { backgroundColor: '#FFF0F3', borderColor: COLORS.pinkDeep },
                          ]}
                        >
                          <PillBadge label={`${t(lang, 'weekLabel')} ${wt.week} • T${wt.trimester}`} tone={isCurrent ? 'pink' : 'teal'} />
                          <Text style={[styles.bold, { marginTop: 6 }]}>{wt.babySizeComparison}</Text>
                          <Text style={styles.muted}>{wt.milestone}</Text>
                        </View>
                      );
                    })}
                  </View>
                </ScrollView>
              </Card>

              {/* Pregnancy Milestones */}
              <Card>
                <SectionTitle title={t(lang, 'pregnancyMilestonesTitle')} />
                <LabeledInput label={t(lang, 'milestoneTitleLabel')} value={milestoneTitle} onChangeText={setMilestoneTitle} />
                <LabeledInput label={t(lang, 'notes')} value={milestoneNotes} onChangeText={setMilestoneNotes} />
                <PrimaryButton label={t(lang, 'saveMilestone')} onPress={addMilestoneLog} />
                <CollapsibleList items={newestFirst(pregData.activePregnancy.milestones || [])} limit={3} renderItem={(m: any) => (
                  <View style={styles.listRow}>
                    <Text style={styles.bold}>{formatDate(m.date)} — {m.title}</Text>
                    {m.notes ? <Text style={styles.muted}>{m.notes}</Text> : null}
                  </View>
                )} />
              </Card>

              <Card>
                <SectionTitle title={t(lang, 'motherHealthTitle')} />
                <LabeledInput label={t(lang, 'weightKgLabel')} value={motherWeight} onChangeText={setMotherWeight} keyboardType="numeric" />
                <LabeledInput label={t(lang, 'bloodPressureLabel')} value={motherBp} onChangeText={setMotherBp} />
                <LabeledInput label={t(lang, 'bloodSugarLabel')} value={motherSugar} onChangeText={setMotherSugar} />
                <PrimaryButton label={t(lang, 'logHealthRecord')} onPress={addMotherHealthLog} />
                <CollapsibleList items={newestFirst(pregData.activePregnancy.motherHealthRecords || [])} limit={3} renderItem={(r: any) => (
                  <View style={styles.listRow}>
                    <Text style={styles.bold}>{formatDate(r.date)}</Text>
                    <Text style={styles.muted}>{t(lang, 'weightKgLabel')}: {r.weightKg || '—'} • {t(lang, 'bloodPressureLabel')}: {r.bloodPressure || '—'} • {t(lang, 'bloodSugarLabel')}: {r.bloodSugar || '—'}</Text>
                  </View>
                )} />
              </Card>

              <Card>
                <SectionTitle title={t(lang, 'ultrasoundScansTitle')} />
                <LabeledInput label={t(lang, 'scanTypeLabel')} value={scanType} onChangeText={setScanType} />
                <LabeledInput label={t(lang, 'scanFindingsLabel')} value={scanFindings} onChangeText={setScanFindings} multiline />
                <PrimaryButton label={t(lang, 'saveScanRecord')} onPress={addUltrasoundLog} />
                <CollapsibleList items={newestFirst(pregData.activePregnancy.ultrasoundRecords || [])} limit={3} renderItem={(u: any) => (
                  <View style={styles.listRow}>
                    <Text style={styles.bold}>{formatDate(u.date)} — {u.scanType}</Text>
                    <Text style={styles.muted}>{u.findings}</Text>
                  </View>
                )} />
              </Card>
            </>
          ) : null}

          <Card>
            <SectionTitle title={t(lang, 'activatePregnancyMode')} />
            <DatePickerField label={t(lang, 'lmpDate')} value={pregLmp} onChange={setPregLmp} />
            <DatePickerField label={t(lang, 'pregConfirmStartDate')} value={pregStart} initialFocusDate={pregLmp} minDate={pregLmp || undefined} onChange={setPregStart} />
            <PrimaryButton label={t(lang, 'activatePregnancyMode')} onPress={activatePregnancyMode} />
          </Card>

          {(pregData?.history || []).length > 0 ? (
            <Card>
              <SectionTitle title={t(lang, 'pregnancyHistoryTitle')} />
              <CollapsibleList items={pregData.history} limit={3} renderItem={(hp: any) => (
                <View style={styles.listRow}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.bold}>{t(lang, 'lmpDate')}: {formatDate(hp.lmpDate)} • {t(lang, 'eddLabel')}: {formatDate(hp.eddDate)}</Text>
                    <PillBadge label={hp.isActive ? t(lang, 'activeBadge') : translateStatusLabel(lang, hp.status)} tone={hp.isActive ? 'pink' : 'teal'} />
                  </View>
                  <Text style={styles.muted}>{t(lang, 'weekLabel')} {hp.progress.gestationalWeek}, {t(lang, 'dayLabel')} {hp.progress.gestationalDay}</Text>
                </View>
              )} />
            </Card>
          ) : null}

          <JourneyMedicinesCard
            medicines={medicines}
            contexts={['pregnancy']}
            title={t(lang, 'pregMedRemindersTitle')}
          />
          <AppointmentsManager lang={lang} defaultType="Pregnancy Checkups" onChanged={loadAll} />
        </>
      ) : null}
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.appBg },
  content: { padding: 16, paddingBottom: 32 },
  heroCard: { backgroundColor: '#FFF5F7', borderColor: COLORS.lightPink },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroIllus: { width: 56, height: 56, borderRadius: 15, backgroundColor: '#FFFFFF' },
  heroTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 18, color: COLORS.ink },
  listRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: PALETTE.grey[200] },
  bold: { fontFamily: FONT_FAMILY.bold, fontSize: 14, color: COLORS.ink, flexShrink: 1 },
  muted: { fontFamily: FONT_FAMILY.regular, fontSize: 12.5, color: COLORS.inkMuted, marginTop: 2 },
  timelineCard: {
    backgroundColor: PALETTE.grey[50],
    borderRadius: RADII.md,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  editLink: { fontFamily: FONT_FAMILY.bold, color: COLORS.deepTeal, fontSize: 13 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 5 },
  stepDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.pastelTeal },
  stepLabel: { fontFamily: FONT_FAMILY.regular, fontSize: 12.5, color: COLORS.ink, flexShrink: 1 },
  bigPregTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 22, color: COLORS.deepTeal, marginVertical: 8 },
  progressTrack: { height: 10, backgroundColor: COLORS.lightPink, borderRadius: 5, overflow: 'hidden', marginBottom: 10 },
  progressFill: { height: '100%', backgroundColor: COLORS.pinkDeep },
  weekPillCard: {
    width: 170,
    backgroundColor: PALETTE.grey[50],
    borderRadius: RADII.md,
    padding: 12,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    ...SHADOWS.z1,
  },
});
