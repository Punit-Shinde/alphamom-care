import { useState } from 'react';
import { apiRequest } from '../../../api/client';
import { getTodayIstDate } from '@shared/dateUtils';
import type { PregLogTab } from '../utils';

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
  const [pregLogTab, setPregLogTab] = useState<PregLogTab>('milestones');

  // Modals
  const [activateModalOpen, setActivateModalOpen] = useState(false);
  const [logModalOpen, setLogModalOpen] = useState(false);

  // Pregnancy state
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

  return {
    pregLogTab, setPregLogTab,
    activateModalOpen, setActivateModalOpen,
    logModalOpen, setLogModalOpen,
    pregLmp, setPregLmp,
    pregStart, setPregStart,
    logDate, setLogDate,
    motherWeight, setMotherWeight,
    motherBp, setMotherBp,
    motherSugar, setMotherSugar,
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
