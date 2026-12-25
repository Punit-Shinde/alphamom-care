import { useFields, field } from '../../../stores/useFields';

import { apiRequest } from '../../../api/client';
import { getTodayIstDate } from '@shared/dateUtils';
import { showAppAlert } from '../../../components/CommonUI/appAlertStore';
import { t, useLanguage } from '../../../i18n/translations';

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
  const lang = useLanguage();
  const [{ iuiModalOpen }, { iuiModalOpen: setIuiModalOpenRaw }] = useFields(() => ({ iuiModalOpen: false }));
  /** Why the last save was refused (shown in the dialog) */
  const [{ iuiFormError }, { iuiFormError: setIuiFormError }] = useFields(() => ({ iuiFormError: '' }));
  const setIuiModalOpen = (open: boolean) => {
    setIuiFormError('');
    setIuiModalOpenRaw(open);
  };

  // IUI state
  const [{ editingIuiId }, { editingIuiId: setEditingIuiId }] = useFields(() => ({ editingIuiId: field<string | null>(null) }));
  // Empty until picked: a made-up "today" start is wrong information later on
  const [{
    iuiStart,
    iuiClinic,
    iuiDoctor,
    iuiFollicle,
    iuiOvulation,
    triggerDate,
    triggerTime,
    iuiProcDate,
    iuiTestDate,
    iuiTestResult,
  }, {
    iuiStart: setIuiStart,
    iuiClinic: setIuiClinic,
    iuiDoctor: setIuiDoctor,
    iuiFollicle: setIuiFollicle,
    iuiOvulation: setIuiOvulation,
    triggerDate: setTriggerDate,
    triggerTime: setTriggerTime,
    iuiProcDate: setIuiProcDate,
    iuiTestDate: setIuiTestDate,
    iuiTestResult: setIuiTestResult,
  }] = useFields(() => ({
    iuiStart: '',
    iuiClinic: '',
    iuiDoctor: '',
    iuiFollicle: '',
    iuiOvulation: '',
    triggerDate: '',
    triggerTime: '22:00',
    iuiProcDate: '',
    iuiTestDate: '',
    iuiTestResult: '',
  }));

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
    setIuiFollicle('');
    setIuiOvulation('');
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
    setIuiFormError('');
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
    try {
      if (editingIuiId) {
        res = await apiRequest(`/iui/${editingIuiId}`, { method: 'PUT', body: payload });
        setMsg(t(lang, 'msgIuiUpdated'));
      } else {
        res = await apiRequest('/iui', { method: 'POST', body: payload });
        setMsg(t(lang, 'msgIuiSaved'));
      }
    } catch (e) {
      setIuiFormError(e instanceof Error ? e.message : String(e));
      return;
    }
    setEditingIuiId(null);
    setIuiFollicle('');
    setIuiOvulation('');
    setIuiModalOpen(false);
    await loadAll();
    if (res?.pregnancyActivated) onPregnancyActivated();
  };

  /** Deletes a cycle logged by mistake, after asking. */
  const deleteIuiCycle = (id: string) => {
    const remove = async () => {
      setMsg('');
      try {
        await apiRequest(`/iui/${id}`, { method: 'DELETE' });
        setMsg(t(lang, 'msgCycleDeleted'));
      } catch (e) {
        setMsg(e instanceof Error ? e.message : t(lang, 'errSaveEntry'));
      }
      await loadAll();
    };
    showAppAlert({
      title: t(lang, 'confirmDelete'),
      message: t(lang, 'deleteCycleConfirm'),
      buttons: [
        { label: t(lang, 'delete'), tone: 'danger', onPress: () => void remove() },
        { label: t(lang, 'cancel'), tone: 'cancel' },
      ],
    });
  };

  return {
    deleteIuiCycle,
    iuiModalOpen, setIuiModalOpen,
    iuiFormError,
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
