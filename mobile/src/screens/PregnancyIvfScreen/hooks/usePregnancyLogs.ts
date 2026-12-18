import { useState } from 'react';
import { apiRequest } from '../../../api/client';
import { getTodayIstDate } from '@shared/dateUtils';
import type { PregLogTab } from '../utils';
import { t, useLanguage } from '../../../i18n/translations';

/** Pregnancy activation and milestone / health / scan log state, modals and actions. */
export function usePregnancyLogs({
  pregData,
  loadAll,
  setMsg,
}: {
  pregData: any;
  loadAll: () => Promise<void>;
  setMsg: (msg: string) => void;
}) {
  const lang = useLanguage();
  const [pregLogTab, setPregLogTab] = useState<PregLogTab>('milestones');

  // Modals
  const [activateModalOpen, setActivateModalOpen] = useState(false);
  const [logModalOpen, setLogModalOpen] = useState(false);

  // Pregnancy state
  const [pregStartMode, setPregStartMode] = useState<'lmp' | 'week' | 'edd'>('lmp');
  const [pregLmp, setPregLmp] = useState(getTodayIstDate());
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

  const activatePregnancyMode = async () => {
    setMsg('');
    const body: Record<string, any> = { pregnancyStartDate: pregStart };
    if (pregStartMode === 'week') {
      body.currentWeek = Math.min(42, Math.max(1, Number(pregWeek) || 1));
      body.currentDay = Math.min(6, Math.max(0, Number(pregDay) || 0));
    } else if (pregStartMode === 'edd' && pregEdd) {
      body.eddDate = pregEdd;
    } else {
      body.lmpDate = pregLmp;
    }
    await apiRequest('/pregnancy', {
      method: 'POST',
      body,
    });
    setMsg(t(lang, 'msgPregModeActivated'));
    setActivateModalOpen(false);
    await loadAll();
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
    addMotherHealthLog,
    addUltrasoundLog,
    addMilestoneLog,
  };
}

export type PregnancyLogs = ReturnType<typeof usePregnancyLogs>;
