import { useFields, field } from '../../../stores/useFields';

import { apiRequest } from '../../../api/client';
import { t, type Language } from '../../../i18n/translations';

/** State and actions for the add/edit/delete period dialogs. */
export function usePeriodModal({
  lang,
  today,
  selectedDate,
  fertility,
  loadCalendarData,
  onDataChanged,
}: {
  lang: Language;
  today: string;
  selectedDate: string;
  fertility: any;
  loadCalendarData: () => Promise<void>;
  onDataChanged: () => void | Promise<void>;
}) {
  const [{ msg }, { msg: setMsg }] = useFields(() => ({ msg: '' }));

  // Period add/edit modal
  const [{
    periodModalOpen,
    editingCycleId,
    periodStart,
    periodEnd,
    periodFlow,
    periodSymptoms,
    periodNotes,
    modalError,
    modalFieldErrors,
    deletePeriodId,
  }, {
    periodModalOpen: setPeriodModalOpen,
    editingCycleId: setEditingCycleId,
    periodStart: setPeriodStart,
    periodEnd: setPeriodEnd,
    periodFlow: setPeriodFlow,
    periodSymptoms: setPeriodSymptoms,
    periodNotes: setPeriodNotes,
    modalError: setModalError,
    modalFieldErrors: setModalFieldErrors,
    deletePeriodId: setDeletePeriodId,
  }] = useFields(() => ({
    periodModalOpen: false,
    editingCycleId: field<string | null>(null),
    periodStart: today,
    periodEnd: '',
    periodFlow: '',
    periodSymptoms: field<string[]>([]),
    periodNotes: '',
    modalError: '',
    modalFieldErrors: field<Record<string, string>>({}),
    deletePeriodId: field<string | null>(null),
  }));

  // Period Modal helpers
  const openAddPeriodModal = (initialStart?: string) => {
    setEditingCycleId(null);
    setPeriodStart(initialStart || selectedDate || today);
    setPeriodEnd('');
    setPeriodFlow('');
    setPeriodSymptoms([]);
    setPeriodNotes('');
    setModalError('');
    setModalFieldErrors({});
    setPeriodModalOpen(true);
  };

  const openEditPeriodModal = (cycle: any) => {
    setEditingCycleId(cycle.id);
    setPeriodStart(cycle.startDate || today);
    setPeriodEnd(cycle.endDate || '');
    setPeriodFlow(cycle.flowIntensity || '');
    setPeriodSymptoms(Array.isArray(cycle.symptoms) ? cycle.symptoms : []);
    setPeriodNotes(cycle.notes || '');
    setModalError('');
    setModalFieldErrors({});
    setPeriodModalOpen(true);
  };

  const savePeriodModal = async () => {
    setModalError('');
    const errs: Record<string, string> = {};
    if (!periodStart) errs.periodStart = t(lang, 'errPeriodStartRequired');
    if (periodStart && periodEnd && periodEnd < periodStart) {
      errs.periodEnd = t(lang, 'errEndBeforeStart');
    }
    if (Object.keys(errs).length > 0) {
      setModalFieldErrors(errs);
      return;
    }
    setModalFieldErrors({});
    const irregular = Boolean(fertility?.profile?.irregularCycles);
    try {
      if (editingCycleId) {
        await apiRequest(`/fertility/cycles/${editingCycleId}`, {
          method: 'PUT',
          body: {
            startDate: periodStart,
            endDate: periodEnd || null,
            isIrregular: irregular,
            flowIntensity: periodFlow,
            symptoms: periodSymptoms,
            notes: periodNotes,
          },
        });
        setMsg(t(lang, 'updatePeriodEntry'));
      } else {
        await apiRequest('/fertility/cycles', {
          method: 'POST',
          body: {
            startDate: periodStart,
            endDate: periodEnd || null,
            cycleLength: fertility?.profile?.avgCycleLength || 28,
            isIrregular: irregular,
            flowIntensity: periodFlow,
            symptoms: periodSymptoms,
            notes: periodNotes,
          },
        });
        setMsg(t(lang, 'logPeriod'));
      }
      setPeriodModalOpen(false);
      await loadCalendarData();
      await onDataChanged();
    } catch (e) {
      setModalError(e instanceof Error ? e.message : t(lang, 'errSavePeriod'));
    }
  };

  const executeDeletePeriod = async () => {
    if (!deletePeriodId) return;
    await apiRequest(`/fertility/cycles/${deletePeriodId}`, { method: 'DELETE' });
    setDeletePeriodId(null);
    await loadCalendarData();
    await onDataChanged();
  };

  return {
    msg,
    openAddPeriodModal,
    openEditPeriodModal,
    periodModalOpen,
    setPeriodModalOpen,
    editingCycleId,
    periodStart,
    setPeriodStart,
    periodEnd,
    setPeriodEnd,
    periodFlow,
    setPeriodFlow,
    periodSymptoms,
    setPeriodSymptoms,
    periodNotes,
    setPeriodNotes,
    modalError,
    modalFieldErrors,
    setModalFieldErrors,
    savePeriodModal,
    deletePeriodId,
    setDeletePeriodId,
    executeDeletePeriod,
  };
}
