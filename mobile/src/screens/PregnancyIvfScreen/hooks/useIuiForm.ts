import { useState } from 'react';
import { apiRequest } from '../../../api/client';
import { getTodayIstDate } from '@shared/dateUtils';

/** IUI form state, its modal, and the save action. */
export function useIuiForm({
  iuiCycles,
  loadAll,
  setMsg,
  onPregnancyActivated,
}: {
  iuiCycles: any[];
  loadAll: () => Promise<void>;
  setMsg: (msg: string) => void;
  /** A positive pregnancy test result has started Pregnancy Mode */
  onPregnancyActivated: () => void;
}) {
  const [iuiModalOpen, setIuiModalOpen] = useState(false);

  // IUI state
  const [editingIuiId, setEditingIuiId] = useState<string | null>(null);
  // Empty until picked: a made-up "today" start is wrong information later on
  const [iuiStart, setIuiStart] = useState('');
  const [iuiClinic, setIuiClinic] = useState('');
  const [iuiDoctor, setIuiDoctor] = useState('');
  const [iuiFollicle, setIuiFollicle] = useState('');
  const [iuiOvulation, setIuiOvulation] = useState('');
  const [triggerDate, setTriggerDate] = useState('');
  const [triggerTime, setTriggerTime] = useState('22:00');
  const [iuiProcDate, setIuiProcDate] = useState('');
  const [iuiTestDate, setIuiTestDate] = useState('');
  const [iuiTestResult, setIuiTestResult] = useState('');

  const resetIuiForm = () => {
    setEditingIuiId(null);
    setIuiStart('');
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
      startDate: iuiStart || null,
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

    let res: { pregnancyActivated?: boolean } | undefined;
    if (editingIuiId) {
      res = await apiRequest(`/iui/${editingIuiId}`, { method: 'PUT', body: payload });
      setMsg('IUI cycle updated.');
    } else {
      res = await apiRequest('/iui', { method: 'POST', body: payload });
      setMsg('IUI cycle saved.');
    }
    setEditingIuiId(null);
    setIuiFollicle('');
    setIuiOvulation('');
    setIuiModalOpen(false);
    await loadAll();
    if (res?.pregnancyActivated) onPregnancyActivated();
  };

  return {
    iuiModalOpen, setIuiModalOpen,
    editingIuiId,
    iuiStart, setIuiStart,
    iuiClinic, setIuiClinic,
    iuiDoctor, setIuiDoctor,
    iuiFollicle, setIuiFollicle,
    iuiOvulation, setIuiOvulation,
    triggerDate, setTriggerDate,
    triggerTime, setTriggerTime,
    iuiProcDate, setIuiProcDate,
    iuiTestDate, setIuiTestDate,
    iuiTestResult, setIuiTestResult,
    resetIuiForm,
    loadIuiForEdit,
    saveIuiCycle,
  };
}

export type IuiForm = ReturnType<typeof useIuiForm>;
