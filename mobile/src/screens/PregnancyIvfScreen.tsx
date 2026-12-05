import React, { useCallback, useEffect, useState } from 'react';
import {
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
  InfoNotice,
  JourneyMedicinesCard,
  KeyboardAwareScrollView,
  LabeledInput,
  PillBadge,
  PrimaryButton,
  SectionTitle,
} from '../components/CommonUI';
import { DatePickerField, TimePickerField } from '../components/DateTimePickers';
import { t, type Language } from '../i18n/translations';
import { useDateTimePrefs } from '../preferences/dateTimePrefs';
import { COLORS, RADII } from '../theme';

type SubSection = 'pregnancy' | 'ivf' | 'transfer' | 'iui';

export function PregnancyIvfScreen({ lang }: { lang: Language }) {
  const { formatDate, formatDateTime } = useDateTimePrefs();
  const [sub, setSub] = useState<SubSection>('pregnancy');

  // IVF & Transfer state
  const [ivfCycles, setIvfCycles] = useState<any[]>([]);
  const [editingIvfId, setEditingIvfId] = useState<string | null>(null);
  const [ivfStart, setIvfStart] = useState(new Date().toISOString().slice(0, 10));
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
  const [iuiStart, setIuiStart] = useState(new Date().toISOString().slice(0, 10));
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
  const [pregLmp, setPregLmp] = useState(new Date().toISOString().slice(0, 10));
  const [pregStart, setPregStart] = useState(new Date().toISOString().slice(0, 10));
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

  const saveIvfCycle = async () => {
    setMsg('');
    const existing = editingIvfId ? ivfCycles.find((c) => c.id === editingIvfId) : null;
    const todayStr = new Date().toISOString().slice(0, 10);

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

    if (editingIvfId) {
      await apiRequest(`/ivf/${editingIvfId}`, { method: 'PUT', body: payload });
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
    const todayStr = new Date().toISOString().slice(0, 10);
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
        date: new Date().toISOString().slice(0, 10),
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
      { date: new Date().toISOString().slice(0, 10), scanType, findings: scanFindings },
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
      { date: new Date().toISOString().slice(0, 10), title: milestoneTitle.trim(), notes: milestoneNotes.trim() },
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
      {/* Sub-navigation pills */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(
            [
              { k: 'pregnancy', l: t(lang, 'sub_pregnancy') },
              { k: 'ivf', l: t(lang, 'sub_ivf') },
              { k: 'transfer', l: t(lang, 'sub_transfer') },
              { k: 'iui', l: t(lang, 'sub_iui') },
            ] as Array<{ k: SubSection; l: string }>
          ).map((item) => (
            <TouchableOpacity
              key={item.k}
              onPress={() => setSub(item.k)}
              style={[styles.subPill, sub === item.k && styles.subPillActive]}
            >
              <Text style={[styles.subPillText, sub === item.k && styles.subPillTextActive]}>{item.l}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {msg ? <InfoNotice text={msg} tone="aqua" /> : null}

      {/* B. IVF TREATMENT TRACKER */}
      {sub === 'ivf' ? (
        <>
          <Card>
            <SectionTitle
              title={editingIvfId ? 'Edit IVF Cycle' : t(lang, 'sub_ivf')}
              subtitle="Manually add, edit, and append monitoring records"
            />
            <DatePickerField label="IVF Treatment Start Date" value={ivfStart} onChange={setIvfStart} />
            <LabeledInput label="Fertility Clinic Details" value={ivfClinic} onChangeText={setIvfClinic} placeholder="Clinic Name & City" />
            <LabeledInput label={t(lang, 'doctorName')} value={ivfDoctor} onChangeText={setIvfDoctor} />
            <DatePickerField label="Ovarian Stimulation Start Date" value={stimStart} initialFocusDate={ivfStart} minDate={ivfStart || undefined} onChange={setStimStart} optional />
            <LabeledInput label="Stimulation Phase Details" value={stimNotes} onChangeText={setStimNotes} placeholder="Protocol / dosage notes" />
            <LabeledInput label="Add Follicle Monitoring Record" value={follicleNote} onChangeText={setFollicleNote} placeholder="e.g., Right 6 follicles, Left 5 follicles" />
            <LabeledInput label="Add Ultrasound & Blood Test Record" value={scanBloodNote} onChangeText={setScanBloodNote} placeholder="e.g., E2, LH, Endometrium 9mm" />
            <DatePickerField label="Egg Retrieval Date" value={eggRetrievalDate} initialFocusDate={stimStart || ivfStart} minDate={ivfStart || undefined} onChange={setEggRetrievalDate} optional />
            <LabeledInput label="Eggs Retrieved Count" value={eggsRetrieved} onChangeText={setEggsRetrieved} keyboardType="numeric" />
            <LabeledInput label="Fertilization Updates" value={fertUpdates} onChangeText={setFertUpdates} placeholder="e.g., 8 mature eggs fertilized" />
            <LabeledInput label="Add Embryo Development Record" value={embryoDevNote} onChangeText={setEmbryoDevNote} placeholder="e.g., 4 Day-5 blastocysts" />
            <LabeledInput label="Embryos Frozen Count" value={embryosFrozen} onChangeText={setEmbryosFrozen} keyboardType="numeric" />
            <LabeledInput label="Embryo Freezing Details" value={freezingDetails} onChangeText={setFreezingDetails} placeholder="Straw / vitrification notes" />
            <PrimaryButton label={editingIvfId ? 'Update IVF Record' : 'Save IVF Cycle'} onPress={saveIvfCycle} />
          </Card>

          <Card>
            <SectionTitle title="IVF Treatment History & Timeline" />
            {ivfCycles.length === 0 ? (
              <Text style={styles.muted}>{t(lang, 'noItemsYet')}</Text>
            ) : (
              ivfCycles.map((c) => (
                <View key={c.id} style={styles.timelineCard}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.bold}>Start: {formatDate(c.startDate)} • {c.clinicName || 'Clinic'}</Text>
                    <TouchableOpacity onPress={() => loadIvfForEdit(c)}>
                      <Text style={styles.editLink}>{t(lang, 'edit')}</Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.muted}>Dr. {c.doctorName || '—'} • Frozen: {c.embryosFrozen ?? '—'}</Text>
                  {(c.follicleRecords || []).map((fr: any, i: number) => (
                    <Text key={`f-${i}`} style={styles.muted}>• Follicles ({formatDate(fr.date)}): {fr.summary}</Text>
                  ))}
                  {(c.ultrasoundBloodRecords || []).map((ur: any, i: number) => (
                    <Text key={`u-${i}`} style={styles.muted}>• Scan/Lab ({formatDate(ur.date)}): {ur.result}</Text>
                  ))}
                  <View style={{ marginTop: 8 }}>
                    {(c.timeline || []).map((step: any) => (
                      <View key={step.key} style={styles.stepRow}>
                        <View style={[styles.stepDot, step.status === 'completed' && { backgroundColor: COLORS.success }]} />
                        <Text style={styles.stepLabel}>{step.label}: {step.date ? formatDate(step.date) : 'Pending'}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ))
            )}
          </Card>

          <JourneyMedicinesCard
            medicines={medicines}
            contexts={['ivf', 'post_transfer']}
            title="IVF Injections & Post-Transfer Medicines"
          />
          <AppointmentsManager lang={lang} defaultType="IVF Specialist" onChanged={loadAll} />
        </>
      ) : null}

      {/* C. EMBRYO TRANSFER TRACKER */}
      {sub === 'transfer' ? (
        <>
          {latestTransferCycle ? (
            <Card style={{ backgroundColor: '#F3FBFA' }}>
              <SectionTitle title={t(lang, 'transferTimeline')} subtitle={`Clinic: ${latestTransferCycle.clinicName || '—'}`} />
              {(latestTransferCycle.timeline || []).map((step: any) => (
                <View key={step.key} style={styles.stepRow}>
                  <View style={[styles.stepDot, step.status === 'completed' && { backgroundColor: COLORS.success }]} />
                  <Text style={styles.stepLabel}>
                    {step.label}: {step.date ? formatDate(step.date) : 'Pending'} {step.detail ? `(${step.detail})` : ''}
                  </Text>
                </View>
              ))}
            </Card>
          ) : null}

          <Card>
            <SectionTitle title={t(lang, 'sub_transfer')} subtitle="Day 3 or Day 5 Fresh / Frozen Embryo Transfer" />
            <Text style={styles.fieldLabel}>Transfer Type</Text>
            <View style={styles.chipRow}>
              {(['fresh', 'frozen'] as const).map((tp) => (
                <TouchableOpacity
                  key={tp}
                  onPress={() => setTransferType(tp)}
                  style={[styles.subPill, transferType === tp && styles.subPillActive]}
                >
                  <Text style={[styles.subPillText, transferType === tp && styles.subPillTextActive]}>
                    {tp === 'fresh' ? t(lang, 'freshTransfer') : t(lang, 'frozenTransfer')}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.fieldLabel}>Embryo Age Selection</Text>
            <View style={styles.chipRow}>
              {(['day3', 'day5'] as const).map((age) => (
                <TouchableOpacity
                  key={age}
                  onPress={() => setEmbryoAge(age)}
                  style={[styles.subPill, embryoAge === age && styles.subPillActive]}
                >
                  <Text style={[styles.subPillText, embryoAge === age && styles.subPillTextActive]}>
                    {age === 'day3' ? t(lang, 'day3Embryo') : t(lang, 'day5Embryo')}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <DatePickerField label="Embryo Transfer Date" value={transferDate} initialFocusDate={eggRetrievalDate || ivfStart} onChange={setTransferDate} optional />
            <LabeledInput label="Embryo Transfer Details" value={transferDetails} onChangeText={setTransferDetails} placeholder="Grade, number transferred, clinic notes" />
            <DatePickerField label={`${t(lang, 'betaHcgReminder')} Date`} value={betaHcgDate} initialFocusDate={transferDate || ivfStart} minDate={transferDate || undefined} onChange={setBetaHcgDate} placeholder="Auto-calculated if blank" optional />
            <LabeledInput label="Pregnancy Test / Beta-hCG Result" value={betaHcgResult} onChangeText={setBetaHcgResult} placeholder="e.g., Beta-hCG 245 mIU/mL (Positive)" />
            <PrimaryButton label={t(lang, 'save')} onPress={saveIvfCycle} />
          </Card>

          <JourneyMedicinesCard
            medicines={medicines}
            contexts={['post_transfer', 'ivf']}
            title="Post-Transfer Medicine Schedule"
          />
          <AppointmentsManager lang={lang} defaultType="Embryo Transfer" onChanged={loadAll} />
        </>
      ) : null}

      {/* D. IUI TREATMENT TRACKER */}
      {sub === 'iui' ? (
        <>
          <Card>
            <SectionTitle title={editingIuiId ? 'Edit IUI Cycle' : t(lang, 'sub_iui')} />
            <DatePickerField label="IUI Treatment Start Date" value={iuiStart} onChange={setIuiStart} />
            <LabeledInput label={t(lang, 'clinicName')} value={iuiClinic} onChangeText={setIuiClinic} />
            <LabeledInput label={t(lang, 'doctorName')} value={iuiDoctor} onChangeText={setIuiDoctor} />
            <LabeledInput label="Add Follicle Monitoring" value={iuiFollicle} onChangeText={setIuiFollicle} placeholder="e.g., Dominant follicle 18mm" />
            <LabeledInput label="Add Ovulation Monitoring" value={iuiOvulation} onChangeText={setIuiOvulation} placeholder="LH surge / scan note" />
            <DatePickerField label={`${t(lang, 'triggerInjection')} Date`} value={triggerDate} initialFocusDate={iuiStart} minDate={iuiStart || undefined} onChange={setTriggerDate} optional />
            <TimePickerField label="Trigger Injection Time" value={triggerTime} onChange={setTriggerTime} />
            <DatePickerField label="IUI Procedure Date" value={iuiProcDate} initialFocusDate={triggerDate || iuiStart} minDate={iuiStart || undefined} onChange={setIuiProcDate} optional />
            <DatePickerField label="Pregnancy Test Reminder Date" value={iuiTestDate} initialFocusDate={iuiProcDate || iuiStart} minDate={iuiProcDate || iuiStart || undefined} onChange={setIuiTestDate} optional />
            <LabeledInput label="Pregnancy Test Result" value={iuiTestResult} onChangeText={setIuiTestResult} placeholder="Pending / Positive / Negative" />
            <PrimaryButton label={editingIuiId ? 'Update IUI Cycle' : 'Save IUI Cycle'} onPress={saveIuiCycle} />
          </Card>

          <Card>
            <SectionTitle title="IUI Treatment History" />
            {iuiCycles.length === 0 ? (
              <Text style={styles.muted}>{t(lang, 'noItemsYet')}</Text>
            ) : (
              iuiCycles.map((c) => (
                <View key={c.id} style={styles.timelineCard}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.bold}>Start: {formatDate(c.startDate)} • {c.clinicName || 'Clinic'}</Text>
                    <TouchableOpacity onPress={() => loadIuiForEdit(c)}>
                      <Text style={styles.editLink}>{t(lang, 'edit')}</Text>
                    </TouchableOpacity>
                  </View>
                  {(c.timeline || []).map((step: any) => (
                    <View key={step.key} style={styles.stepRow}>
                      <View style={[styles.stepDot, step.status === 'completed' && { backgroundColor: COLORS.success }]} />
                      <Text style={styles.stepLabel}>{step.label}: {step.date ? formatDateTime(step.date) : 'Pending'}</Text>
                    </View>
                  ))}
                </View>
              ))
            )}
          </Card>

          <JourneyMedicinesCard
            medicines={medicines}
            contexts={['iui']}
            title="Post-IUI Medicine Reminders"
          />
          <AppointmentsManager lang={lang} defaultType="IUI Treatment" onChanged={loadAll} />
        </>
      ) : null}

      {/* E. PREGNANCY TRACKER */}
      {sub === 'pregnancy' ? (
        <>
          <InfoNotice
            text="All pregnancy dates, weeks, EDD, and weekly baby growth notes are general informational estimates. Always follow your obstetrician."
            tone="pink"
          />
          {pregData?.activePregnancy ? (
            <>
              <Card style={{ backgroundColor: '#FFF6F8' }}>
                <View style={styles.rowBetween}>
                  <PillBadge label={`Trimester ${pregData.activePregnancy.progress.trimester}`} tone="pink" />
                  <Text style={styles.bold}>{t(lang, 'eddLabel')}: {formatDate(pregData.activePregnancy.eddDate)}</Text>
                </View>
                <Text style={styles.bigPregTitle}>
                  Week {pregData.activePregnancy.progress.gestationalWeek}, Day {pregData.activePregnancy.progress.gestationalDay}
                </Text>
                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${pregData.activePregnancy.progress.progressPercent}%` }]} />
                </View>
                <Text style={styles.muted}>
                  Baby size guide: {pregData.activePregnancy.progress.weeklyInfo.babySizeComparison} • {pregData.activePregnancy.progress.weeklyInfo.summary}
                </Text>
                <Text style={[styles.bold, { marginTop: 6, color: COLORS.pinkDeep }]}>
                  Milestone: {pregData.activePregnancy.progress.weeklyInfo.milestone}
                </Text>
              </Card>

              {/* Visual 40-Week Pregnancy Timeline */}
              <Card>
                <SectionTitle title={t(lang, 'weeklyTimelineTitle')} subtitle="Informational guide across trimesters 1–3" />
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
                          <PillBadge label={`Week ${wt.week} • T${wt.trimester}`} tone={isCurrent ? 'pink' : 'teal'} />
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
                <LabeledInput label="Milestone Title" value={milestoneTitle} onChangeText={setMilestoneTitle} placeholder="e.g., First fetal movements felt" />
                <LabeledInput label={t(lang, 'notes')} value={milestoneNotes} onChangeText={setMilestoneNotes} />
                <PrimaryButton label="Save Milestone" onPress={addMilestoneLog} />
                {(pregData.activePregnancy.milestones || []).map((m: any, idx: number) => (
                  <View key={idx} style={styles.listRow}>
                    <Text style={styles.bold}>{formatDate(m.date)} — {m.title}</Text>
                    {m.notes ? <Text style={styles.muted}>{m.notes}</Text> : null}
                  </View>
                ))}
              </Card>

              <Card>
                <SectionTitle title="Mother's Health Record" />
                <LabeledInput label="Weight (kg)" value={motherWeight} onChangeText={setMotherWeight} keyboardType="numeric" />
                <LabeledInput label="Blood Pressure (e.g., 118/76)" value={motherBp} onChangeText={setMotherBp} />
                <LabeledInput label="Blood Sugar (mg/dL)" value={motherSugar} onChangeText={setMotherSugar} />
                <PrimaryButton label="Log Health Record" onPress={addMotherHealthLog} />
                {(pregData.activePregnancy.motherHealthRecords || []).map((r: any, idx: number) => (
                  <View key={idx} style={styles.listRow}>
                    <Text style={styles.bold}>{formatDate(r.date)}</Text>
                    <Text style={styles.muted}>Wt: {r.weightKg || '—'} kg • BP: {r.bloodPressure || '—'} • Sugar: {r.bloodSugar || '—'}</Text>
                  </View>
                ))}
              </Card>

              <Card>
                <SectionTitle title="Ultrasound & Scan Records" />
                <LabeledInput label="Scan Type (e.g., Dating, NT, TIFFA)" value={scanType} onChangeText={setScanType} />
                <LabeledInput label="Findings / Notes" value={scanFindings} onChangeText={setScanFindings} multiline />
                <PrimaryButton label="Save Scan Record" onPress={addUltrasoundLog} />
                {(pregData.activePregnancy.ultrasoundRecords || []).map((u: any, idx: number) => (
                  <View key={idx} style={styles.listRow}>
                    <Text style={styles.bold}>{formatDate(u.date)} — {u.scanType}</Text>
                    <Text style={styles.muted}>{u.findings}</Text>
                  </View>
                ))}
              </Card>
            </>
          ) : null}

          <Card>
            <SectionTitle title={t(lang, 'activatePregnancyMode')} />
            <DatePickerField label={t(lang, 'lmpDate')} value={pregLmp} onChange={setPregLmp} />
            <DatePickerField label="Pregnancy Confirmation / Start Date" value={pregStart} initialFocusDate={pregLmp} minDate={pregLmp || undefined} onChange={setPregStart} />
            <PrimaryButton label={t(lang, 'activatePregnancyMode')} onPress={activatePregnancyMode} />
          </Card>

          {(pregData?.history || []).length > 0 ? (
            <Card>
              <SectionTitle title={t(lang, 'pregnancyHistoryTitle')} />
              {pregData.history.map((hp: any) => (
                <View key={hp.id} style={styles.listRow}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.bold}>LMP: {formatDate(hp.lmpDate)} • EDD: {formatDate(hp.eddDate)}</Text>
                    <PillBadge label={hp.isActive ? 'ACTIVE' : hp.status.toUpperCase()} tone={hp.isActive ? 'pink' : 'teal'} />
                  </View>
                  <Text style={styles.muted}>Week {hp.progress.gestationalWeek}, Day {hp.progress.gestationalDay}</Text>
                </View>
              ))}
            </Card>
          ) : null}

          <JourneyMedicinesCard
            medicines={medicines}
            contexts={['pregnancy']}
            title="Pregnancy Medicine Reminders"
          />
          <AppointmentsManager lang={lang} defaultType="Pregnancy Checkups" onChanged={loadAll} />
        </>
      ) : null}
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.cream },
  content: { padding: 16, paddingBottom: 32 },
  subPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  subPillActive: { backgroundColor: COLORS.deepTeal, borderColor: COLORS.deepTeal },
  subPillText: { fontSize: 13, fontWeight: '700', color: COLORS.inkMuted },
  subPillTextActive: { color: '#FFFFFF' },
  listRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  bold: { fontSize: 14, fontWeight: '700', color: COLORS.ink, flexShrink: 1 },
  muted: { fontSize: 12.5, color: COLORS.inkMuted, marginTop: 2 },
  timelineCard: {
    backgroundColor: COLORS.cream,
    borderRadius: RADII.md,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  editLink: { color: COLORS.deepTeal, fontWeight: '700', fontSize: 13 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 5 },
  stepDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.pastelTeal },
  stepLabel: { fontSize: 12.5, color: COLORS.ink, flexShrink: 1 },
  fieldLabel: { fontSize: 13, fontWeight: '700', color: COLORS.ink, marginBottom: 6, marginTop: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
  bigPregTitle: { fontSize: 22, fontWeight: '800', color: COLORS.deepTeal, marginVertical: 8 },
  progressTrack: { height: 10, backgroundColor: COLORS.lightPink, borderRadius: 5, overflow: 'hidden', marginBottom: 10 },
  progressFill: { height: '100%', backgroundColor: COLORS.pinkDeep },
  weekPillCard: {
    width: 170,
    backgroundColor: COLORS.cream,
    borderRadius: RADII.md,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
});
