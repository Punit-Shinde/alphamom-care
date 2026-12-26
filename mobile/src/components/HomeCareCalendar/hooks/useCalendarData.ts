import type { Status } from '../../../stores/resource';
import { useFields, field } from '../../../stores/useFields';
import { useCallback, useEffect, useRef } from 'react';
import { apiRequest, onApiMutation } from '../../../api/client';
import type { AppointmentItem } from '../../AppointmentsModal';
import { t, type Language } from '../../../i18n/translations';
import { ISO_DATE_RE, type CareMilestone } from '../utils';

/** Saves under these paths change what the calendar shows. /alphi/restore is Undo of a chat delete. */
const CALENDAR_PATHS = ['/daily-logs/', '/appointments', '/fertility', '/children', '/medicines', '/pregnancy', '/ivf', '/iui', '/alphi/restore'];

/** Loads every dataset the home calendar draws from, plus the doses of the selected day. */
export function useCalendarData({
  lang,
  refreshTrigger,
  selectedDate,
}: {
  lang: Language;
  refreshTrigger?: number;
  selectedDate: string;
}) {
  const calendarSeq = useRef(0);
  const daySeq = useRef(0);
  const [{ calendarStatus }, { calendarStatus: setCalendarStatus }] = useFields(() => ({ calendarStatus: field<Status>('idle') }));
  const mountedRef = useRef(true);

  // Domain datasets
  const [{
    fertility,
    appointments,
    childrenList,
    vaccines,
    activeMedicines,
    day,
    milestones,
  }, {
    fertility: setFertility,
    appointments: setAppointments,
    childrenList: setChildrenList,
    vaccines: setVaccines,
    activeMedicines: setActiveMedicines,
    day: setDay,
    milestones: setMilestones,
  }] = useFields(() => ({
    fertility: field<any>(null),
    appointments: field<AppointmentItem[]>([]),
    childrenList: field<any[]>([]),
    vaccines: field<any[]>([]),
    activeMedicines: field<any[]>([]),
    day: field<{ date: string; doses: any[]; failed: boolean }>({ date: '', doses: [], failed: false }),
    milestones: field<CareMilestone[]>([]),
  }));
  // Sleep / water / kicks, one row per day (only days with something logged)
  const [{ dailyLogs, loaded }, { dailyLogs: setDailyLogs, loaded: setLoaded }] = useFields(() => ({ dailyLogs: field<any[]>([]), loaded: false }));

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadCalendarData = useCallback(async () => {
    const seq = ++calendarSeq.current;
    setCalendarStatus(prev => prev === "idle" ? "loading" : "refreshing");
    const results = await Promise.allSettled([
      apiRequest('/fertility'),
      apiRequest<{ appointments: AppointmentItem[] }>('/appointments'),
      apiRequest<{ children: any[] }>('/children'),
      apiRequest<{ active: any[] }>('/medicines'),
      apiRequest<any>('/pregnancy'),
      apiRequest<{ cycles: any[] }>('/ivf'),
      apiRequest<{ cycles: any[] }>('/iui'),
      apiRequest<{ logs: any[] }>('/daily-logs?days=366'),
    ]);

    if (!mountedRef.current || seq !== calendarSeq.current) return;

    const [fRes, aRes, cRes, mRes, pRes, ivfRes, iuiRes, dlRes] = results;
    let partial = results.some(r => r.status === 'rejected');
    if (fRes.status === 'fulfilled') setFertility(fRes.value);
    if (aRes.status === 'fulfilled') {
      // A child's visit says whose it is on the day page
      const names = new Map<string, string>(
        (cRes.status === 'fulfilled' ? cRes.value.children || [] : []).map((c: any) => [c.id, c.name])
      );
      setAppointments(
        (aRes.value.appointments || []).map((a) =>
          a.childId && names.has(a.childId) ? { ...a, childName: names.get(a.childId) } : a
        )
      );
    }
    if (mRes.status === 'fulfilled') setActiveMedicines(mRes.value.active || []);
    if (dlRes.status === 'fulfilled') {
      setDailyLogs(
        (dlRes.value.logs || []).filter(
          (l) => Number(l?.sleepHours) > 0 || Number(l?.waterGlasses) > 0 || Number(l?.kickCount) > 0
        )
      );
    }

    if (cRes.status === 'fulfilled') {
      const children = cRes.value.children || [];
      setChildrenList(children);
      if (children.length === 0) {
        setVaccines([]);
      } else {
        const vaxResults = await Promise.allSettled(
          children.map(async (ch) => {
            const v = await apiRequest<{ governmentSchedule?: any[]; customVaccines?: any[] }>(
              `/children/${ch.id}/vaccines`
            );
            const all = [...(v.governmentSchedule || []), ...(v.customVaccines || [])];
            return all.map((item) => ({ ...item, childName: ch.name }));
          })
        );
        if (!mountedRef.current || seq !== calendarSeq.current) return;
        if (vaxResults.some(r => r.status === 'rejected')) partial = true;
        const flat: any[] = [];
        for (const r of vaxResults) {
          if (r.status === 'fulfilled') flat.push(...r.value);
        }
        setVaccines(flat);
      }
    }

    const collectedMilestones: CareMilestone[] = [];
    const pushMilestone = (
      date: string | null | undefined,
      title: string,
      badge: string,
      module: 'pregnancy' | 'ivf' | 'iui',
      subtitle?: string
    ) => {
      if (typeof date === 'string' && ISO_DATE_RE.test(date)) {
        // Pregnancy, IVF and IUI all live on the Pregnancy tab; each is hidden with its module
        collectedMilestones.push({ date, title, badge, tab: 'pregnancy', subtitle, module });
      }
    };

    if (pRes.status === 'fulfilled' && pRes.value?.activePregnancy) {
      const preg = pRes.value.activePregnancy;
      const pregBadge = t(lang, 'sub_pregnancy');
      pushMilestone(preg.lmpDate, t(lang, 'lmpDate'), pregBadge, 'pregnancy');
      if (preg.pregnancyStartDate && preg.pregnancyStartDate !== preg.lmpDate) {
        pushMilestone(preg.pregnancyStartDate, t(lang, 'pregConfirmStartDate'), pregBadge, 'pregnancy');
      }
      pushMilestone(preg.eddDate, t(lang, 'eddLabel'), pregBadge, 'pregnancy');
      for (const s of preg.ultrasoundRecords || []) {
        pushMilestone(s.date, s.scanType || t(lang, 'ultrasoundScansTitle'), pregBadge, 'pregnancy', s.findings);
      }
      for (const m of preg.milestones || []) {
        pushMilestone(m.date, m.title || t(lang, 'pregnancyMilestonesTitle'), pregBadge, 'pregnancy', m.notes);
      }
    }

    if (ivfRes.status === 'fulfilled') {
      const ivfBadge = t(lang, 'sub_ivf');
      for (const c of ivfRes.value.cycles || []) {
        const clinicSub = c.clinicName || undefined;
        pushMilestone(c.startDate, t(lang, 'ivfStartDate'), ivfBadge, 'ivf', clinicSub);
        pushMilestone(c.stimulationStartDate, t(lang, 'stimStartDate'), ivfBadge, 'ivf', clinicSub);
        pushMilestone(c.eggRetrievalDate, t(lang, 'eggRetrievalDate'), ivfBadge, 'ivf', clinicSub);
        pushMilestone(c.embryoTransferDate, t(lang, 'embryoTransferDate'), ivfBadge, 'ivf', clinicSub);
        pushMilestone(c.betaHcgDate, t(lang, 'betaHcgReminder'), ivfBadge, 'ivf', c.betaHcgResult || clinicSub);
      }
    }

    if (iuiRes.status === 'fulfilled') {
      const iuiBadge = t(lang, 'sub_iui');
      for (const c of iuiRes.value.cycles || []) {
        const clinicSub = c.clinicName || undefined;
        pushMilestone(c.startDate, t(lang, 'iuiStartDate'), iuiBadge, 'iui', clinicSub);
        pushMilestone(c.triggerInjectionDate, t(lang, 'triggerInjectionDate'), iuiBadge, 'iui', c.triggerInjectionTime || clinicSub);
        pushMilestone(c.iuiProcedureDate, t(lang, 'iuiProcedureDate'), iuiBadge, 'iui', clinicSub);
        pushMilestone(c.pregnancyTestDate, t(lang, 'pregTestRemDate'), iuiBadge, 'iui', c.pregnancyTestResult || clinicSub);
      }
    }

    setMilestones(collectedMilestones);
    setCalendarStatus(results.every(r => r.status === 'rejected') ? 'error' : partial ? 'partial' : 'success');
    setLoaded(true);
  }, [lang, setCalendarStatus, setActiveMedicines, setAppointments, setChildrenList, setDailyLogs, setFertility, setLoaded, setMilestones, setVaccines]);

  const loadSelectedDateDoses = useCallback(async (dateStr: string) => {
    const seq = ++daySeq.current;
    try {
      const res = await apiRequest<{ doses: any[] }>(`/medicines/doses/today?date=${dateStr}`);
      if (mountedRef.current && seq === daySeq.current) setDay({ date: dateStr, doses: res.doses || [], failed: false });
    } catch {
      if (mountedRef.current && seq === daySeq.current) setDay(prev => ({ date: dateStr, doses: prev.date === dateStr ? prev.doses : [], failed: true }));
    }
  }, [setDay]);

  useEffect(() => {
    void loadCalendarData();
  }, [loadCalendarData, refreshTrigger]);

  // Anything the calendar draws, saved anywhere (calendar dialog, day page, the Alphi chat),
  // shows on the grid at once. A burst of saves reloads once.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = onApiMutation((path) => {
      if (!CALENDAR_PATHS.some((p) => path.startsWith(p))) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        void loadCalendarData();
        void loadSelectedDateDoses(selectedDate);
      }, 150);
    });
    return () => {
      off();
      if (timer) clearTimeout(timer);
    };
  }, [loadCalendarData, loadSelectedDateDoses, selectedDate]);

  useEffect(() => {
    void loadSelectedDateDoses(selectedDate);
  }, [selectedDate, loadSelectedDateDoses, refreshTrigger]);

  return {
    fertility,
    appointments,
    childrenList,
    vaccines,
    activeMedicines,
    selectedDateDoses: day.date === selectedDate ? day.doses : [],
    calendarStatus: day.date === selectedDate && day.failed ? "partial" as const : calendarStatus,
    milestones,
    dailyLogs,
    loaded,
    loadCalendarData,
    loadSelectedDateDoses,
  };
}
