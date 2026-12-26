import { useFields, field } from '../../../stores/useFields';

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
  conceptionMethod,
}: {
  pregData: any;
  /** Newest first: "From Embryo Transfer" starts from the latest logged transfer */
  ivfCycles: any[];
  loadAll: () => Promise<void>;
  setMsg: (msg: string) => void;
  /** How she conceived, when known before the form (onboarding); a transfer date still means IVF */
  conceptionMethod?: 'natural' | 'ivf' | 'iui';
}) {
  const lang = useLanguage();
  const [{ pregLogTab }, { pregLogTab: setPregLogTab }] = useFields(() => ({ pregLogTab: field<PregLogTab>('milestones') }));

  // Modals
  const [{ activateModalOpen, logModalOpen }, { activateModalOpen: setActivateModalOpenRaw, logModalOpen: setLogModalOpenRaw }] = useFields(() => ({ activateModalOpen: false, logModalOpen: false }));
  /** Why the last save in the open dialog was refused (dates out of range, impossible values) */
  const [{ pregFormError }, { pregFormError: setPregFormError }] = useFields(() => ({ pregFormError: '' }));
  const setActivateModalOpen = (open: boolean) => {
    setPregFormError('');
    setActivateModalOpenRaw(open);
  };
  const setLogModalOpen = (open: boolean) => {
    setPregFormError('');
    setLogModalOpenRaw(open);
  };

  // Pregnancy state
  const [{ pregStartMode, pregTransferDate, pregEmbryoAge }, {
    pregStartMode: setPregStartModeRaw,
    pregTransferDate: setPregTransferDate,
    pregEmbryoAge: setPregEmbryoAge,
  }] = useFields(() => ({
    pregStartMode: field<'lmp' | 'week' | 'edd' | 'transfer'>('lmp'),
    pregTransferDate: '',
    pregEmbryoAge: field<'day3' | 'day5'>('day5'),
  }));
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
  const [{
    pregLmp,
    pregStart,
    pregWeek,
    pregDay,
    pregEdd,
    logDate,
    motherWeight,
    motherBp,
    motherSugar,
    motherHealthNotes,
    scanType,
    scanFindings,
    milestoneTitle,
    milestoneNotes,
  }, {
    pregLmp: setPregLmp,
    pregStart: setPregStart,
    pregWeek: setPregWeek,
    pregDay: setPregDay,
    pregEdd: setPregEdd,
    logDate: setLogDate,
    motherWeight: setMotherWeight,
    motherBp: setMotherBp,
    motherSugar: setMotherSugar,
    motherHealthNotes: setMotherHealthNotes,
    scanType: setScanType,
    scanFindings: setScanFindings,
    milestoneTitle: setMilestoneTitle,
    milestoneNotes: setMilestoneNotes,
  }] = useFields(() => ({
    pregLmp: '',
    pregStart: getTodayIstDate(),
    pregWeek: '12',
    pregDay: '0',
    pregEdd: '',
    logDate: getTodayIstDate(),
    motherWeight: '',
    motherBp: '',
    motherSugar: '',
    motherHealthNotes: '',
    scanType: '',
    scanFindings: '',
    milestoneTitle: '',
    milestoneNotes: '',
  }));

  /** Set while the log dialog edits a saved milestone / scan / health record instead of adding one */
  const [{ editingLogId }, { editingLogId: setEditingLogId }] = useFields(() => ({ editingLogId: field<string | null>(null) }));

  /** Opens the log dialog empty, to add a milestone, health record or scan. */
  const openAddLog = (tab: PregLogTab) => {
    setEditingLogId(null);
    setPregLogTab(tab);
    setLogDate(getTodayIstDate());
    setMilestoneTitle('');
    setMilestoneNotes('');
    setScanType('');
    setScanFindings('');
    setMotherWeight('');
    setMotherBp('');
    setMotherSugar('');
    setMotherHealthNotes('');
    setLogModalOpen(true);
  };

  /** Opens the log dialog with a saved entry, to correct it. */
  const openEditLog = (tab: PregLogTab, item: any) => {
    setEditingLogId(item.id);
    setPregLogTab(tab);
    setLogDate(item.date || getTodayIstDate());
    if (tab === 'milestones') {
      setMilestoneTitle(item.title || '');
      setMilestoneNotes(item.notes || '');
    } else if (tab === 'scans') {
      setScanType(item.scanType || '');
      setScanFindings(item.findings || '');
    } else {
      setMotherWeight(item.weightKg != null ? String(item.weightKg) : '');
      setMotherBp(item.bloodPressure || '');
      setMotherSugar(item.bloodSugar != null ? String(item.bloodSugar) : '');
      setMotherHealthNotes(item.notes || '');
    }
    setLogModalOpen(true);
  };

  /** Deletes a milestone, scan or health record, after asking. */
  const deleteLog = (tab: PregLogTab, item: any) => {
    const active = pregData?.activePregnancy;
    const path =
      tab === 'health'
        ? `/health-records/${item.id}`
        : `/pregnancy/${active?.id}/${tab === 'milestones' ? 'milestones' : 'scans'}/${item.id}`;
    const remove = async () => {
      setMsg('');
      try {
        await apiRequest(path, { method: 'DELETE' });
        setMsg(t(lang, 'pregEntryDeleted'));
      } catch (e) {
        setMsg(e instanceof Error ? e.message : t(lang, 'errSaveEntry'));
      }
      await loadAll();
    };
    showAppAlert({
      title: t(lang, 'confirmDelete'),
      message: t(lang, 'pregDeleteEntryConfirm'),
      buttons: [
        { label: t(lang, 'delete'), tone: 'danger', onPress: () => void remove() },
        { label: t(lang, 'cancel'), tone: 'cancel' },
      ],
    });
  };

  /** Saves the log dialog: PUT to the entry when editing, else the add request. Errors stay in the dialog. */
  const saveLog = async (add: () => Promise<unknown>, editPath: string, editBody: Record<string, unknown>) => {
    setMsg('');
    setPregFormError('');
    try {
      if (editingLogId) await apiRequest(editPath, { method: 'PUT', body: editBody });
      else await add();
    } catch (e) {
      setPregFormError(e instanceof Error ? e.message : String(e));
      return false;
    }
    setMsg(t(lang, editingLogId ? 'pregEntryUpdated' : 'pregEntrySaved'));
    setEditingLogId(null);
    setLogModalOpen(false);
    await loadAll();
    return true;
  };

  /** Set while the start form edits an existing pregnancy's dates instead of starting a new one */
  const [{ editingPregId }, { editingPregId: setEditingPregId }] = useFields(() => ({ editingPregId: field<string | null>(null) }));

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
  const datesFromForm = (): { lmpDate: string; eddDate?: string; conceptionMethod?: 'ivf' } | null => {
    if (pregStartMode === 'week') {
      // Refused, not changed: an empty or out-of-range week must not start a made-up pregnancy
      const weekText = String(pregWeek).trim();
      const dayText = String(pregDay).trim() || '0';
      const week = /^\d+$/.test(weekText) ? Number(weekText) : NaN;
      const day = /^\d+$/.test(dayText) ? Number(dayText) : NaN;
      // Completed weeks, as on a scan report (11w5d = 11 weeks and 5 days)
      if (!(week >= 0 && week <= 42)) {
        setPregFormError(t(lang, 'pregWeekRange'));
        return null;
      }
      if (!(day >= 0 && day <= 6)) {
        setPregFormError(t(lang, 'pregDayRange'));
        return null;
      }
      return { lmpDate: calculateLmpFromWeekDay(week, day, getTodayIstDate()) };
    }
    if (pregStartMode === 'edd') {
      if (!pregEdd) setPregFormError(t(lang, 'pregDateRequired'));
      return pregEdd ? { lmpDate: calculateLmpFromEdd(pregEdd), eddDate: pregEdd } : null;
    }
    if (pregStartMode === 'transfer') {
      if (!pregTransferDate) {
        setPregFormError(t(lang, 'pregTransferDateRequired'));
        return null;
      }
      // Day 5 transfer = 2w5d, Day 3 = 2w3d (same rule as a positive Beta-hCG)
      // Dated from a transfer: an IVF pregnancy (the stage's method)
      return {
        lmpDate: lmpFromPositiveTreatment({ embryoTransferDate: pregTransferDate, embryoAge: pregEmbryoAge }),
        conceptionMethod: 'ivf',
      };
    }
    if (!pregLmp) setPregFormError(t(lang, 'pregDateRequired'));
    return pregLmp ? { lmpDate: pregLmp } : null;
  };

  /** True once the pregnancy is saved. */
  const createPregnancy = async (body: Record<string, any>, previousOutcome?: 'delivered' | 'ended'): Promise<boolean> => {
    try {
      await apiRequest('/pregnancy', { method: 'POST', body: { ...body, ...(previousOutcome ? { previousOutcome } : {}) } });
    } catch (e) {
      // Refused (e.g. a due date in the past): back to the form with the reason
      setActivateModalOpen(true);
      setPregFormError(e instanceof Error ? e.message : String(e));
      return false;
    }
    setMsg(t(lang, 'msgPregModeActivated'));
    setActivateModalOpen(false);
    await loadAll();
    return true;
  };

  /** Saves the start (or edit) form. True when a new pregnancy was started right away. */
  const activatePregnancyMode = async (): Promise<boolean> => {
    setMsg('');
    setPregFormError('');
    const dates = datesFromForm();
    if (!dates) return false;
    const body = { ...(conceptionMethod ? { conceptionMethod } : {}), ...dates, pregnancyStartDate: pregStart };
    // The empty-state card uses this too: only the open dialog can be editing
    if (editingPregId && activateModalOpen) {
      try {
        await apiRequest(`/pregnancy/${editingPregId}`, { method: 'PUT', body });
      } catch (e) {
        setPregFormError(e instanceof Error ? e.message : String(e));
        return false;
      }
      setMsg(t(lang, 'msgPregDatesUpdated'));
      setEditingPregId(null);
      setActivateModalOpen(false);
      await loadAll();
      return false;
    }
    if (!pregData?.activePregnancy) return createPregnancy(body);
    // One pregnancy at a time: the running one is closed first, with how it ended.
    // The dialog closes so the question shows on top; what was filled in is kept.
    setActivateModalOpen(false);
    showAppAlert({
      title: t(lang, 'pregStillActiveTitle'),
      message: t(lang, 'pregStillActiveMsg'),
      buttons: [
        // Same outcomes as closing a pregnancy (closeRecords.ts): live birth or ended
        { label: t(lang, 'tr_outcomeLiveBirth'), tone: 'teal', onPress: () => void createPregnancy(body, 'delivered') },
        { label: t(lang, 'tr_outcomeEnded'), tone: 'teal', onPress: () => void createPregnancy(body, 'ended') },
        { label: t(lang, 'cancel'), tone: 'cancel' },
      ],
    });
    return false;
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
        { label: t(lang, 'pregMarkOngoingBtn'), tone: 'teal', onPress: () => void restart() },
        { label: t(lang, 'cancel'), tone: 'cancel' },
      ],
    });
  };

  const addMotherHealthLog = async () => {
    const active = pregData?.activePregnancy;
    const fields = {
      date: logDate || getTodayIstDate(),
      weightKg: motherWeight,
      bloodPressure: motherBp,
      bloodSugar: motherSugar,
      notes: motherHealthNotes,
    };
    // Nothing typed, or a value that is not a sensible number, is refused with the reason
    const ok = await saveLog(
      () => apiRequest('/health-records', { method: 'POST', body: { ...fields, pregnancyId: active?.id ?? null } }),
      `/health-records/${editingLogId}`,
      fields
    );
    if (!ok) return;
    setMotherWeight('');
    setMotherBp('');
    setMotherSugar('');
    setMotherHealthNotes('');
  };

  const addUltrasoundLog = async () => {
    const active = pregData?.activePregnancy;
    if (!scanType.trim()) {
      setPregFormError(t(lang, 'pregScanTypeRequired'));
      return;
    }
    if (!active) return;
    const entry = { date: logDate || getTodayIstDate(), scanType: scanType.trim(), findings: scanFindings.trim() };
    const ok = await saveLog(
      () =>
        apiRequest(`/pregnancy/${active.id}`, {
          method: 'PUT',
          body: { ultrasoundRecords: [...(active.ultrasoundRecords || []), entry] },
        }),
      `/pregnancy/${active.id}/scans/${editingLogId}`,
      entry
    );
    if (!ok) return;
    setScanType('');
    setScanFindings('');
  };

  const addMilestoneLog = async () => {
    const active = pregData?.activePregnancy;
    if (!milestoneTitle.trim()) {
      setPregFormError(t(lang, 'pregMilestoneTitleRequired'));
      return;
    }
    if (!active) return;
    const entry = { date: logDate || getTodayIstDate(), title: milestoneTitle.trim(), notes: milestoneNotes.trim() };
    const ok = await saveLog(
      () =>
        apiRequest(`/pregnancy/${active.id}`, {
          method: 'PUT',
          body: { milestones: [...(active.milestones || []), entry] },
        }),
      `/pregnancy/${active.id}/milestones/${editingLogId}`,
      entry
    );
    if (!ok) return;
    setMilestoneTitle('');
    setMilestoneNotes('');
  };

  return {
    pregFormError,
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
    editingLogId,
    openAddLog,
    openEditLog,
    deleteLog,
  };
}

export type PregnancyLogs = ReturnType<typeof usePregnancyLogs>;
