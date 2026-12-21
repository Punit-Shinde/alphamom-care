import { useState } from 'react';
import { apiRequest } from '../../../api/client';
import { getTodayIstDate } from '@shared/dateUtils';
import { calculateLmpFromEdd, calculateLmpFromWeekDay, lmpFromPositiveTreatment } from '@shared/pregnancyEngine';
import { showAppAlert } from '../../../components/CommonUI/appAlertStore';
import type { PregLogTab } from '../utils';
import { t, useLanguage } from '../../../i18n/translations';

/** Pregnancy activation and milestone / health / scan log state, modals and actions. */
export function usePregnancyLogs({
  pregData,
  ivfCycles,
  loadAll,
  setMsg,
}: {
  pregData: any;
  /** Newest first: "From Embryo Transfer" starts from the latest logged transfer */
  ivfCycles: any[];
  loadAll: () => Promise<void>;
  setMsg: (msg: string) => void;
}) {
  const lang = useLanguage();
  const [pregLogTab, setPregLogTab] = useState<PregLogTab>('milestones');

  // Modals
  const [activateModalOpen, setActivateModalOpen] = useState(false);
  const [logModalOpen, setLogModalOpen] = useState(false);

  // Pregnancy state
  const [pregStartMode, setPregStartModeRaw] = useState<'lmp' | 'week' | 'edd' | 'transfer'>('lmp');
  const [pregTransferDate, setPregTransferDate] = useState('');
  const [pregEmbryoAge, setPregEmbryoAge] = useState<'day3' | 'day5'>('day5');
  const setPregStartMode = (mode: 'lmp' | 'week' | 'edd' | 'transfer') => {
    setPregStartModeRaw(mode);
    // Pre-fill from the latest IVF transfer, if one is logged
    if (mode === 'transfer' && !pregTransferDate) {
      const last = ivfCycles.find((c) => c.embryoTransferDate);
      if (last) {
        setPregTransferDate(last.embryoTransferDate);
        if (last.betaHcgDate) setPregStart(last.betaHcgDate <= getTodayIstDate() ? last.betaHcgDate : getTodayIstDate());
        if (last.embryoAge === 'day3' || last.embryoAge === 'day5') setPregEmbryoAge(last.embryoAge);
      }
    }
  };
  // Empty until picked: an LMP of "today" would silently start the pregnancy at week 0
  const [pregLmp, setPregLmp] = useState('');
  const [pregStart, setPregStart] = useState(getTodayIstDate());
  const [pregWeek, setPregWeek] = useState('12');
  const [pregDay, setPregDay] = useState('0');
  const [pregEdd, setPregEdd] = useState('');
  const [logDate, setLogDate] = useState(getTodayIstDate());
  const [motherWeight, setMotherWeight] = useState('');
  const [motherBp, setMotherBp] = useState('');
  const [motherSugar, setMotherSugar] = useState('');
  const [motherHealthNotes, setMotherHealthNotes] = useState('');
  const [scanType, setScanType] = useState('');
  const [scanFindings, setScanFindings] = useState('');
  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [milestoneNotes, setMilestoneNotes] = useState('');

  /** Set while the start form edits an existing pregnancy's dates instead of starting a new one */
  const [editingPregId, setEditingPregId] = useState<string | null>(null);

  const openStartPregnancy = () => {
    setEditingPregId(null);
    setPregStartModeRaw('lmp');
    setPregLmp('');
    setPregStart(getTodayIstDate());
    setActivateModalOpen(true);
  };

  /** Opens the same form with the pregnancy's saved dates, to correct them. */
  const openEditPregnancy = (p: any) => {
    setEditingPregId(p.id);
    setPregStartModeRaw('lmp');
    setPregLmp(p.lmpDate || getTodayIstDate());
    setPregStart(p.pregnancyStartDate || p.lmpDate || getTodayIstDate());
    setPregEdd(p.eddDate || '');
    setActivateModalOpen(true);
  };

  /** LMP and due date from whichever way the form was filled in; null when something is missing. */
  const datesFromForm = (): { lmpDate: string; eddDate?: string } | null => {
    if (pregStartMode === 'week') {
      const week = Math.min(42, Math.max(1, Number(pregWeek) || 1));
      const day = Math.min(6, Math.max(0, Number(pregDay) || 0));
      return { lmpDate: calculateLmpFromWeekDay(week, day, getTodayIstDate()) };
    }
    if (pregStartMode === 'edd') {
      if (!pregEdd) setMsg(t(lang, 'pregDateRequired'));
      return pregEdd ? { lmpDate: calculateLmpFromEdd(pregEdd), eddDate: pregEdd } : null;
    }
    if (pregStartMode === 'transfer') {
      if (!pregTransferDate) {
        setMsg(t(lang, 'pregTransferDateRequired'));
        return null;
      }
      // Day 5 transfer = 2w5d, Day 3 = 2w3d (same rule as a positive Beta-hCG)
      return { lmpDate: lmpFromPositiveTreatment({ embryoTransferDate: pregTransferDate, embryoAge: pregEmbryoAge }) };
    }
    if (!pregLmp) setMsg(t(lang, 'pregDateRequired'));
    return pregLmp ? { lmpDate: pregLmp } : null;
  };

  const createPregnancy = async (body: Record<string, any>, previousOutcome?: 'delivered' | 'ended') => {
    await apiRequest('/pregnancy', { method: 'POST', body: { ...body, ...(previousOutcome ? { previousOutcome } : {}) } });
    setMsg(t(lang, 'msgPregModeActivated'));
    setActivateModalOpen(false);
    await loadAll();
  };

  const activatePregnancyMode = async () => {
    setMsg('');
    const dates = datesFromForm();
    if (!dates) return;
    const body = { ...dates, pregnancyStartDate: pregStart };
    // The empty-state card uses this too: only the open dialog can be editing
    if (editingPregId && activateModalOpen) {
      await apiRequest(`/pregnancy/${editingPregId}`, { method: 'PUT', body });
      setMsg(t(lang, 'msgPregDatesUpdated'));
      setEditingPregId(null);
      setActivateModalOpen(false);
      await loadAll();
      return;
    }
    if (!pregData?.activePregnancy) return createPregnancy(body);
    // One pregnancy at a time: the running one is closed first, with how it ended.
    // The dialog closes so the question shows on top; what was filled in is kept.
    setActivateModalOpen(false);
    showAppAlert({
      title: t(lang, 'pregStillActiveTitle'),
      message: t(lang, 'pregStillActiveMsg'),
      buttons: [
        { label: t(lang, 'endPregnancyBorn'), tone: 'teal', onPress: () => void createPregnancy(body, 'delivered') },
        { label: t(lang, 'endPregnancyEnded'), tone: 'teal', onPress: () => void createPregnancy(body, 'ended') },
        { label: t(lang, 'cancel'), tone: 'cancel' },
      ],
    });
  };

  /** Reopens a pregnancy that was closed by mistake; a running one is closed instead. */
  const restartPregnancy = (p: any) => {
    const restart = async () => {
      await apiRequest(`/pregnancy/${p.id}`, { method: 'PUT', body: { isActive: true } });
      setMsg(t(lang, 'msgPregRestarted'));
      await loadAll();
    };
    showAppAlert({
      title: t(lang, 'restartPregTitle'),
      message: t(lang, pregData?.activePregnancy ? 'restartPregMsgActive' : 'restartPregMsg'),
      buttons: [
        { label: t(lang, 'restartPregBtn'), tone: 'teal', onPress: () => void restart() },
        { label: t(lang, 'cancel'), tone: 'cancel' },
      ],
    });
  };

  const addMotherHealthLog = async () => {
    const active = pregData?.activePregnancy;
    await apiRequest('/health-records', {
      method: 'POST',
      body: {
        date: logDate || getTodayIstDate(),
        weightKg: motherWeight,
        bloodPressure: motherBp,
        bloodSugar: motherSugar,
        notes: motherHealthNotes,
        pregnancyId: active?.id ?? null,
      },
    });
    setMotherWeight('');
    setMotherBp('');
    setMotherSugar('');
    setMotherHealthNotes('');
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

  return {
    pregLogTab, setPregLogTab,
    activateModalOpen, setActivateModalOpen,
    logModalOpen, setLogModalOpen,
    pregStartMode, setPregStartMode,
    pregLmp, setPregLmp,
    pregStart, setPregStart,
    pregWeek, setPregWeek,
    pregDay, setPregDay,
    pregEdd, setPregEdd,
    pregTransferDate, setPregTransferDate,
    pregEmbryoAge, setPregEmbryoAge,
    logDate, setLogDate,
    motherWeight, setMotherWeight,
    motherBp, setMotherBp,
    motherSugar, setMotherSugar,
    motherHealthNotes, setMotherHealthNotes,
    scanType, setScanType,
    scanFindings, setScanFindings,
    milestoneTitle, setMilestoneTitle,
    milestoneNotes, setMilestoneNotes,
    activatePregnancyMode,
    editingPregId,
    openStartPregnancy,
    openEditPregnancy,
    restartPregnancy,
    addMotherHealthLog,
    addUltrasoundLog,
    addMilestoneLog,
  };
}

export type PregnancyLogs = ReturnType<typeof usePregnancyLogs>;
