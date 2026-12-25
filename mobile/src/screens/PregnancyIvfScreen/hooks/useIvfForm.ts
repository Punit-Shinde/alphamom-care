import { useFields, field } from '../../../stores/useFields';

import { apiRequest } from '../../../api/client';
import { getTodayIstDate } from '@shared/dateUtils';
import { showAppAlert } from '../../../components/CommonUI/appAlertStore';
import { t, useLanguage } from '../../../i18n/translations';

/** A count field: blank is no value, a whole number is sent as a number, anything else as typed. */
function countAsTyped(text: string): number | string | null {
  const s = String(text ?? '').trim();
  if (!s) return null;
  return /^\d+$/.test(s) ? Number(s) : s;
}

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
  const lang = useLanguage();
  // Modals
  const [{ ivfModalOpen }, { ivfModalOpen: setIvfModalOpenRaw }] = useFields(() => ({ ivfModalOpen: false }));
  /** Why the last save was refused (shown in the dialog) */
  const [{ ivfFormError }, { ivfFormError: setIvfFormError }] = useFields(() => ({ ivfFormError: '' }));
  const setIvfModalOpen = (open: boolean) => {
    setIvfFormError('');
    setIvfModalOpenRaw(open);
  };

  // IVF & Transfer state
  const [{ editingIvfId }, { editingIvfId: setEditingIvfId }] = useFields(() => ({ editingIvfId: field<string | null>(null) }));
  // Empty until the user picks it: a made-up "today" start is wrong once only a transfer is logged
  const [{
    ivfStart,
    ivfClinic,
    ivfDoctor,
    stimStart,
    stimNotes,
    follicleNote,
    scanBloodNote,
    eggRetrievalDate,
    eggsRetrieved,
    fertUpdates,
    embryoDevNote,
    embryosFrozen,
    freezingDetails,
    transferType,
    embryoAge,
    transferDate,
    transferDetails,
    betaHcgDate,
    betaHcgResult,
  }, {
    ivfStart: setIvfStart,
    ivfClinic: setIvfClinic,
    ivfDoctor: setIvfDoctor,
    stimStart: setStimStart,
    stimNotes: setStimNotes,
    follicleNote: setFollicleNote,
    scanBloodNote: setScanBloodNote,
    eggRetrievalDate: setEggRetrievalDate,
    eggsRetrieved: setEggsRetrieved,
    fertUpdates: setFertUpdates,
    embryoDevNote: setEmbryoDevNote,
    embryosFrozen: setEmbryosFrozen,
    freezingDetails: setFreezingDetails,
    transferType: setTransferType,
    embryoAge: setEmbryoAge,
    transferDate: setTransferDate,
    transferDetails: setTransferDetails,
    betaHcgDate: setBetaHcgDate,
    betaHcgResult: setBetaHcgResult,
  }] = useFields(() => ({
    ivfStart: '',
    ivfClinic: '',
    ivfDoctor: '',
    stimStart: '',
    stimNotes: '',
    follicleNote: '',
    scanBloodNote: '',
    eggRetrievalDate: '',
    eggsRetrieved: '',
    fertUpdates: '',
    embryoDevNote: '',
    embryosFrozen: '',
    freezingDetails: '',
    transferType: field<'none' | 'fresh' | 'frozen'>('fresh'),
    embryoAge: field<'none' | 'day3' | 'day5'>('day5'),
    transferDate: '',
    transferDetails: '',
    betaHcgDate: '',
    betaHcgResult: '',
  }));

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
    // New notes only: what was logged before is listed under the fields
    setFollicleNote('');
    setScanBloodNote('');
    setEmbryoDevNote('');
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
    setIvfFormError('');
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
      // Sent as typed (text stays text) so 'abc' or -3 is refused, not dropped or saved
      eggsRetrieved: countAsTyped(eggsRetrieved),
      fertilizationUpdates: fertUpdates,
      embryoDevelopment,
      embryosFrozen: countAsTyped(embryosFrozen),
      freezingDetails,
      transferType,
      embryoAge,
      embryoTransferDate: transferDate || null,
      embryoTransferDetails: transferDetails,
      betaHcgDate: betaHcgDate || null,
      betaHcgResult,
    };

    let res: { pregnancyActivated?: boolean } | undefined;
    try {
      if (targetId) {
        res = await apiRequest(`/ivf/${targetId}`, { method: 'PUT', body: payload });
        setMsg(t(lang, 'msgIvfUpdated'));
      } else {
        res = await apiRequest('/ivf', { method: 'POST', body: payload });
        setMsg(t(lang, 'msgIvfSaved'));
      }
    } catch (e) {
      setIvfFormError(e instanceof Error ? e.message : String(e));
      return;
    }
    setFollicleNote('');
    setScanBloodNote('');
    setEmbryoDevNote('');
    setEditingIvfId(null);
    setIvfModalOpen(false);
    await loadAll();
    if (res?.pregnancyActivated) onPregnancyActivated();
  };

  /** Deletes a cycle logged by mistake, after asking. */
  const deleteIvfCycle = (id: string) => {
    const remove = async () => {
      setMsg('');
      try {
        await apiRequest(`/ivf/${id}`, { method: 'DELETE' });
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

  /** Notes logged on the cycle being edited (each save adds one), shown in the form. */
  const editingIvf = editingIvfId ? ivfCycles.find((c) => c.id === editingIvfId) : null;

  return {
    editingIvf,
    deleteIvfCycle,
    ivfModalOpen, setIvfModalOpen,
    ivfFormError,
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
