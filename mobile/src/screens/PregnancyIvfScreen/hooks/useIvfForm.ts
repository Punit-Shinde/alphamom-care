import { useState } from 'react';
import { apiRequest } from '../../../api/client';
import { getTodayIstDate } from '@shared/dateUtils';

/** IVF & Transfer form state, its modals, and the save action. */
export function useIvfForm({
  ivfCycles,
  loadAll,
  setMsg,
  onPregnancyActivated,
}: {
  ivfCycles: any[];
  loadAll: () => Promise<void>;
  setMsg: (msg: string) => void;
  /** A positive Beta-hCG result has started Pregnancy Mode */
  onPregnancyActivated: () => void;
}) {
  // Modals
  const [ivfModalOpen, setIvfModalOpen] = useState(false);

  // IVF & Transfer state
  const [editingIvfId, setEditingIvfId] = useState<string | null>(null);
  // Empty until the user picks it: a made-up "today" start is wrong once only a transfer is logged
  const [ivfStart, setIvfStart] = useState('');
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

  const resetIvfForm = () => {
    setEditingIvfId(null);
    setIvfStart('');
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
      startDate: ivfStart || null,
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

    let res: { pregnancyActivated?: boolean } | undefined;
    if (targetId) {
      res = await apiRequest(`/ivf/${targetId}`, { method: 'PUT', body: payload });
      setMsg('IVF / Embryo Transfer record updated.');
    } else {
      res = await apiRequest('/ivf', { method: 'POST', body: payload });
      setMsg('IVF cycle saved.');
    }
    setFollicleNote('');
    setScanBloodNote('');
    setEmbryoDevNote('');
    setEditingIvfId(null);
    setIvfModalOpen(false);
    await loadAll();
    if (res?.pregnancyActivated) onPregnancyActivated();
  };

  return {
    ivfModalOpen, setIvfModalOpen,
    editingIvfId,
    ivfStart, setIvfStart,
    ivfClinic, setIvfClinic,
    ivfDoctor, setIvfDoctor,
    stimStart, setStimStart,
    stimNotes, setStimNotes,
    follicleNote, setFollicleNote,
    scanBloodNote, setScanBloodNote,
    eggRetrievalDate, setEggRetrievalDate,
    eggsRetrieved, setEggsRetrieved,
    fertUpdates, setFertUpdates,
    embryoDevNote, setEmbryoDevNote,
    embryosFrozen, setEmbryosFrozen,
    freezingDetails, setFreezingDetails,
    transferType, setTransferType,
    embryoAge, setEmbryoAge,
    transferDate, setTransferDate,
    transferDetails, setTransferDetails,
    betaHcgDate, setBetaHcgDate,
    betaHcgResult, setBetaHcgResult,
    resetIvfForm,
    loadIvfForEdit,
    saveIvfCycle,
  };
}

export type IvfForm = ReturnType<typeof useIvfForm>;
