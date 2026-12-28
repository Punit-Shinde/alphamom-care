import { useFields, field } from '../../../stores/useFields';
import { useEffect } from 'react';
import { profileToUserFields, type ConceptionMethod, type PhaseChoice, type Stage } from '@shared/phaseProfile';
import { apiRequest } from '../../../api/client';
import { showAppAlert } from '../../../components/CommonUI/appAlertStore';
import { t, useLanguage } from '../../../i18n/translations';
import { usePhaseProfile } from '../../../state/useActiveMode';
import { phaseLabel, stageHasMethod } from '../../OnboardingScreen';
import { getTodayIstDate } from '@shared/dateUtils';
import { askCloseCycle, openPregnancySetup } from '../../PregnancyIvfScreen/closeRecords';

interface Records {
  activePregnancy: any | null;
  openIvf: any | null;
  openIui: any | null;
  childCount: number;
}

const EMPTY: Records = { activePregnancy: null, openIvf: null, openIui: null, childCount: 0 };
const isOpen = (c: any) => c && c.status === 'active';

/** Her running pregnancy, open IVF / IUI cycles and how many children are saved. */
async function fetchRecords(): Promise<Records> {
  const [p, ivf, iui, ch] = await Promise.all([
    apiRequest<any>('/pregnancy'),
    apiRequest<{ cycles: any[] }>('/ivf'),
    apiRequest<{ cycles: any[] }>('/iui'),
    apiRequest<{ children: any[] }>('/children'),
  ]);
  return {
    activePregnancy: p?.activePregnancy ?? null,
    openIvf: (ivf.cycles || []).find(isOpen) ?? null,
    openIui: (iui.cycles || []).find(isOpen) ?? null,
    childCount: (ch.children || []).length,
  };
}

/** What stands in the way of a choice: records win over the stage she picks (getPhaseProfile). */
export type PhaseConflict =
  | { kind: 'pregnancy'; id: string }
  | { kind: 'ivf' | 'iui'; id: string }
  | null;

export function conflictFor(
  records: Records,
  choice: { stage: Stage; method: ConceptionMethod },
  current?: { stage: Stage; method: ConceptionMethod | null }
): PhaseConflict {
  // Keeping the phase she is in never needs anything closed
  if (current && current.stage === choice.stage && (!stageHasMethod(choice.stage) || (current.method ?? 'natural') === choice.method)) {
    return null;
  }
  if (records.activePregnancy && choice.stage !== 'pregnancy') return { kind: 'pregnancy', id: records.activePregnancy.id };
  // A running pregnancy outranks an open cycle (getPhaseProfile), so the cycle does not block it
  if (records.activePregnancy && choice.stage === 'pregnancy') return null;
  const wantsTreatment = (m: ConceptionMethod) => choice.stage === 'trying' && choice.method === m;
  if (records.openIvf && !wantsTreatment('ivf')) return { kind: 'ivf', id: records.openIvf.id };
  if (records.openIui && !wantsTreatment('iui')) return { kind: 'iui', id: records.openIui.id };
  return null;
}

/**
 * Account > My Phase & Modules: the stage, method and child switch she picks, saved on the user.
 * Only changes what is shown; an active pregnancy or open treatment cycle is ended or closed
 * first (her choice), never deleted.
 */
export function useMyPhase({ onUserUpdated, onAddChild }: { onUserUpdated: (u: any) => void; onAddChild: () => void }) {
  const lang = useLanguage();
  const profile = usePhaseProfile();
  const [{ records }, { records: setRecords }] = useFields(() => ({ records: field<Records>(EMPTY) }));
  /** Her unsaved change; null shows the saved profile */
  const [{ draft, msg, error }, { draft: setDraft, msg: setMsg, error: setError }] = useFields(() => ({
    draft: field<{ stage: Stage; method: ConceptionMethod; hasChildren: boolean } | null>(null),
    msg: '',
    error: '',
  }));
  const shown = draft ?? { stage: profile.stage, method: profile.method ?? 'natural', hasChildren: profile.hasChildren };
  const { stage, method } = shown;

  const loadRecords = async (): Promise<Records | null> => {
    try {
      const next = await fetchRecords();
      setRecords(next);
      return next;
    } catch {
      setError(t(lang, 'actionFailed'));
      return null;
    }
  };

  useEffect(() => {
    let live = true;
    fetchRecords()
      .then((r) => {
        if (live) setRecords(r);
      })
      .catch(() => { if (live) setError(t(lang, 'actionFailed')); });
    return () => {
      live = false;
    };
  }, [lang, setError, setRecords]);

  const change = (patch: Partial<typeof shown>) => {
    setMsg('');
    setError('');
    setDraft({ ...shown, ...patch });
  };
  const setStage = (s: Stage) => change(s === 'child_only' ? { stage: s, hasChildren: true } : { stage: s });
  const setMethod = (m: ConceptionMethod) => change({ method: m });
  const setHasChildren = (v: boolean) => change({ hasChildren: v });

  const choice: PhaseChoice & { method: ConceptionMethod } = {
    stage,
    method,
    hasChildren: stage === 'child_only' ? true : shown.hasChildren,
  };
  const conflict = conflictFor(records, choice, profile);
  const unchanged =
    stage === profile.stage &&
    (!stageHasMethod(stage) || method === (profile.method ?? 'natural')) &&
    choice.hasChildren === profile.hasChildren;

  /** Saves the choice on the user (and the method on her running pregnancy). */
  const saveChoice = async (c: PhaseChoice & { method: ConceptionMethod }, recs: Records) => {
    try {
      if (c.stage === 'pregnancy' && recs.activePregnancy && recs.activePregnancy.conceptionMethod !== c.method) {
        await apiRequest(`/pregnancy/${recs.activePregnancy.id}`, { method: 'PUT', body: { conceptionMethod: c.method } });
      }
      const res = await apiRequest<{ user: any }>('/account/profile', {
        method: 'PUT',
        body: profileToUserFields({ ...c, method: stageHasMethod(c.stage) ? c.method : null }),
      });
      onUserUpdated(res.user);
      setDraft(null);
      setMsg(t(lang, 'myPhaseSaved'));
    } catch (e) {
      setError(e instanceof Error ? e.message : t(lang, 'errSaveEntry'));
      return;
    }
    // "I'm pregnant" with no pregnancy saved: her dates are what start the week count
    if (c.stage === 'pregnancy' && !recs.activePregnancy) {
      showAppAlert({
        title: t(lang, 'myPhasePregDatesTitle'),
        message: t(lang, 'myPhasePregDatesMsg'),
        buttons: [
          { label: t(lang, 'myPhasePregDatesBtn'), tone: 'teal', onPress: () => void openPregnancySetup() },
          { label: t(lang, 'myPhaseLater'), tone: 'cancel' },
        ],
      });
    }
    // The Child tab with no child in it: offer to add one
    if (c.hasChildren && !profile.hasChildren && recs.childCount === 0) {
      showAppAlert({
        title: t(lang, 'myPhaseAddChildTitle'),
        message: t(lang, 'myPhaseAddChildMsg'),
        buttons: [
          { label: t(lang, 'myPhaseAddChildBtn'), tone: 'teal', onPress: onAddChild },
          { label: t(lang, 'myPhaseLater'), tone: 'cancel' },
        ],
      });
    }
  };

  const save = async () => {
    setMsg('');
    setError('');
    const recs = await loadRecords();
    if (!recs) return;
    const c = choice;
    const blocking = conflictFor(recs, c, profile);
    if (!blocking) return saveChoice(c, recs);
    const target = phaseLabel(lang, c.stage, stageHasMethod(c.stage) ? c.method : null);
    if (blocking.kind === 'pregnancy') {
      // Neutral: how it ended is hers to say; a live birth turns the Child tab on
      const end = async (outcome: 'live_birth' | 'ended') => {
        try {
          await apiRequest(`/pregnancy/${blocking.id}`, { method: 'PUT', body: { outcome } });
        } catch (e) {
          setError(e instanceof Error ? e.message : t(lang, 'errSaveEntry'));
          return;
        }
        const after = await loadRecords();
        if (!after) return;
        await saveChoice(outcome === 'live_birth' ? { ...c, hasChildren: true } : c, after);
      };
      showAppAlert({
        title: t(lang, 'myPhasePregActiveTitle'),
        message: t(lang, 'myPhasePregActiveMsg').replace('{v}', target),
        buttons: [
          { label: t(lang, 'myPhaseLiveBirth'), tone: 'teal', onPress: () => void end('live_birth') },
          { label: t(lang, 'myPhaseEnded'), tone: 'teal', onPress: () => void end('ended') },
          { label: t(lang, 'cancel'), tone: 'cancel' },
        ],
      });
      return;
    }
    const closeThenSave = () => askCloseCycle(lang, blocking.kind, blocking.id, async (closeMsg) => {
      const after = await loadRecords();
      if (!after) return;
      if (conflictFor(after, c, profile)) {
        setError(closeMsg);
        return;
      }
      await saveChoice(c, after);
    });
    // Pregnant with the same method as the open cycle: most likely that cycle worked. Marking it
    // positive starts the pregnancy from the treatment dates (and completes the cycle).
    if (c.stage === 'pregnancy' && c.method === blocking.kind) {
      const positive = async () => {
        const today = getTodayIstDate();
        const body = blocking.kind === 'ivf'
          ? { betaHcgResult: 'Positive', betaHcgDate: today }
          : { pregnancyTestResult: 'Positive', pregnancyTestDate: today };
        try {
          await apiRequest(`/${blocking.kind}/${blocking.id}`, { method: 'PUT', body });
        } catch (e) {
          setError(e instanceof Error ? e.message : t(lang, 'errSaveEntry'));
          return;
        }
        const after = await loadRecords();
        if (!after) return;
        await saveChoice(c, after);
      };
      showAppAlert({
        title: t(lang, 'myPhaseCyclePositiveTitle'),
        message: t(lang, 'myPhaseCyclePositiveMsg'),
        buttons: [
          { label: t(lang, 'myPhaseCyclePositiveYes'), tone: 'teal', onPress: () => void positive() },
          { label: t(lang, 'myPhaseCyclePositiveNo'), tone: 'teal', onPress: closeThenSave },
          { label: t(lang, 'cancel'), tone: 'cancel' },
        ],
      });
      return;
    }
    // Otherwise the Pregnancy page's own close-cycle question, then the choice
    closeThenSave();
  };

  return {
    profile,
    records,
    reloadRecords: loadRecords,
    stage,
    setStage,
    method,
    setMethod,
    hasChildren: choice.hasChildren === true,
    setHasChildren,
    conflict,
    unchanged,
    msg,
    error,
    save,
  };
}
