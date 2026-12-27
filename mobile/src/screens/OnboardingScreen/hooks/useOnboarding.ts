import { logout } from '../../../services/logout';
import { showAppAlert } from '../../../components/CommonUI/appAlertStore';
import { useMutation } from '../../../stores/useMutation';
import { sessionResource } from '../../../stores/resource';
import { useStore } from 'zustand';
import { useFields, field } from '../../../stores/useFields';
import { useEffect } from 'react';
import { profileToUserFields, type ConceptionMethod, type Stage } from '@shared/phaseProfile';
import { apiRequest } from '../../../api/client';
import { t, useLanguage } from '../../../i18n/translations';
import { usePregnancyLogs } from '../../PregnancyIvfScreen/hooks/usePregnancyLogs';
import { parseCycleLength, stageHasMethod } from '../utils';

export type OnboardingStep = 1 | 2 | 3;

/** A running pregnancy (the start form asks how it ended) and IVF cycles (transfer pre-fill). */
const fetchPregRecords = () => Promise.all([apiRequest<any>('/pregnancy'), apiRequest<{ cycles: any[] }>('/ivf')]);

const records = sessionResource<Awaited<ReturnType<typeof fetchPregRecords>>>();
async function loadPreg() { await records.run(fetchPregRecords); }

/**
 * The three onboarding steps: stage, quick setup, child. Setup saves real records through the
 * usual routes (a period cycle; a pregnancy through the Pregnancy page's own start form logic);
 * Finish saves the choice on the user with onboardingCompleted.
 */
export function useOnboarding({ onDone, onLoggedOut }: { onLoggedOut: () => void; onDone: (user: any) => void }) {
  const lang = useLanguage();
  const { busy, submit } = useMutation();
  const [{ step, stage, method, hasChildren, error }, {
    step: setStep,
    stage: setStage,
    method: setMethodRaw,
    hasChildren: setHasChildren,
    error: setError,
  }] = useFields(() => ({
    step: field<OnboardingStep>(1),
    stage: field<Stage | null>(null),
    method: field<ConceptionMethod>('natural'),
    hasChildren: field<boolean | null>(null),
    error: '',
  }));

  // Period setup
  const [{ periodStart, periodEnd, cycleChoice, customCycle }, {
    periodStart: setPeriodStart,
    periodEnd: setPeriodEnd,
    cycleChoice: setCycleChoice,
    customCycle: setCustomCycle,
  }] = useFields(() => ({
    periodStart: '',
    periodEnd: '',
    cycleChoice: field<'28' | '32' | 'custom'>('28'),
    customCycle: '',
  }));
  /** Set once the period is saved, so going back and on again corrects it instead of adding another */
  const [{ savedCycleId }, { savedCycleId: setSavedCycleId }] = useFields(() => ({ savedCycleId: field<string | null>(null) }));

  // Pregnancy setup: the Pregnancy page's own start form state and checks
  const [{ pregSaved }, { pregSaved: setPregSaved }] = useFields(() => ({ pregSaved: false }));
  const { data, status: recordStatus } = useStore(records);
  const pregData = data?.[0] ?? null;
  const ivfCycles = data?.[1].cycles ?? [];
  useEffect(() => { void loadPreg(); }, []);
  const preg = usePregnancyLogs({
    pregData,
    ivfCycles,
    loadAll: loadPreg,
    setMsg: () => {},
    conceptionMethod: stage === 'pregnancy' ? method : undefined,
  });

  const setMethod = (m: ConceptionMethod) => {
    setMethodRaw(m);
    setError('');
    // IVF pregnancies are dated from the transfer
    if (stage === 'pregnancy') preg.setPregStartMode(m === 'ivf' ? 'transfer' : 'lmp');
  };

  const chooseStage = (s: Stage) => {
    setStage(s);
    setError('');
    if (s === 'pregnancy') preg.setPregStartMode(method === 'ivf' ? 'transfer' : 'lmp');
  };

  /** Saves the onboarding choice; the app then opens with the matching tabs. */
  const finish = async (children: boolean) => {
    setError('');
    const s = stage ?? 'period';
    const fields = profileToUserFields({
      stage: s,
      method: stageHasMethod(s) ? method : null,
      hasChildren: s === 'child_only' ? true : children === true,
    });
    try {
      const res = await apiRequest<{ user: any }>('/account/profile', {
        method: 'PUT',
        body: { ...fields, onboardingCompleted: true },
      });
      onDone(res.user);
    } catch (e) {
      setError(e instanceof Error ? e.message : t(lang, 'errSaveEntry'));
    }
  };

  const savePeriod = async (): Promise<boolean> => {
    if (!periodStart) {
      setError(t(lang, 'onbStartRequired'));
      return false;
    }
    const cycleLength = cycleChoice === 'custom' ? parseCycleLength(customCycle) : Number(cycleChoice);
    if (cycleLength === null) {
      setError(t(lang, 'onbCycleRange'));
      return false;
    }
    const body = { startDate: periodStart, endDate: periodEnd || null, cycleLength, isIrregular: false, notes: '' };
    try {
      if (savedCycleId) {
        await apiRequest(`/fertility/cycles/${savedCycleId}`, { method: 'PUT', body });
      } else {
        const res = await apiRequest<{ id: string }>('/fertility/cycles', { method: 'POST', body });
        setSavedCycleId(res.id);
      }
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : t(lang, 'errSavePeriod'));
      return false;
    }
  };

  /** Continue: saves the step's setup (if any) and moves on. */
  const next = async () => {
    setError('');
    if (step === 1) {
      if (!stage) return;
      if (stage === 'child_only') {
        // Nothing to set up and the child is a given
        await finish(true);
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      const s = stage ?? 'period';
      if (s === 'period' || (s === 'trying' && method === 'natural')) {
        if (!(await savePeriod())) return;
      } else if (s === 'pregnancy' && !pregSaved) {
        if (!(await preg.activatePregnancyMode())) return;
        setPregSaved(true);
      }
      setStep(3);
      return;
    }
    if (hasChildren !== null) await finish(hasChildren);
  };

  const back = () => {
    setError('');
    if (step > 1) {
      setStep((step - 1) as OnboardingStep);
      return;
    }
    showAppAlert({
      title: t(lang, 'onbExitTitle'),
      buttons: [
        { label: t(lang, 'cancel'), tone: 'cancel' },
        {
          label: t(lang, 'logout'),
          tone: 'danger',
          onPress: () => submit(async () => {
            await logout();
            onLoggedOut();
          }, setError),
        },
      ],
    });
  };

  return {
    step,
    stage,
    chooseStage,
    method,
    setMethod,
    hasChildren,
    setHasChildren,
    error,
    periodStart,
    setPeriodStart: (v: string) => {
      setPeriodStart(v);
      setError('');
    },
    periodEnd,
    setPeriodEnd,
    cycleChoice,
    setCycleChoice,
    customCycle,
    setCustomCycle,
    savedCycleId,
    preg,
    pregSaved,
    recordStatus,
    loadPreg,
    busy,
    next: () => submit(next, setError),
    back: () => { if (!busy) back(); },
  };
}

export type Onboarding = ReturnType<typeof useOnboarding>;
