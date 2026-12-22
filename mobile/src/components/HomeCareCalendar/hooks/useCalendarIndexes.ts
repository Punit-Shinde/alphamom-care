import { useMemo } from 'react';
import { addDays, diffDays } from '@shared/dateUtils';
import { generateScheduledOccurrences, type FrequencyType } from '@shared/medicineSchedule';
import type { AppointmentItem } from '../../AppointmentsModal';
import { t, type Language } from '../../../i18n/translations';
import { getChildBirthdayForYear, ISO_DATE_RE, type CareMilestone } from '../utils';

/** Derived per-date lookups (cycle overlay, events by date, month grid, medicine occurrences). */
export function useCalendarIndexes({
  lang,
  calMonth,
  selectedDate,
  fertility,
  appointments,
  childrenList,
  vaccines,
  activeMedicines,
  selectedDateDoses,
  milestones,
  predictions,
}: {
  lang: Language;
  calMonth: { year: number; month: number };
  selectedDate: string;
  fertility: any;
  appointments: AppointmentItem[];
  childrenList: any[];
  vaccines: any[];
  activeMedicines: any[];
  selectedDateDoses: any[];
  milestones: CareMilestone[];
  /** Period predictions, fertile window and ovulation: only on the Periods stages. */
  predictions: boolean;
}) {
  const periodHistory: any[] = useMemo(() => fertility?.periodHistory || [], [fertility]);

  const cycleOverlay = useMemo(() => {
    // Paused during a pregnancy and during IVF, Transfer and IUI (server sends only the first)
    const hasActivePregnancy = !predictions || Boolean(fertility?.predictionsPausedFor || fertility?.hasActivePregnancy);
    const est = fertility?.estimates;
    const avgLen = Math.min(
      45,
      Math.max(20, Math.round(est?.avgCycleLength || fertility?.profile?.avgCycleLength || 28))
    );
    const isIrreg = Boolean(est?.irregularCycles ?? fertility?.profile?.irregularCycles);
    const fertOffsetStart = isIrreg ? -6 : -5;
    const fertOffsetEnd = isIrreg ? 2 : 1;

    const chronological = [...periodHistory]
      .filter((c) => typeof c.startDate === 'string' && ISO_DATE_RE.test(c.startDate))
      .sort((a, b) => a.startDate.localeCompare(b.startDate));

    const windows: Array<{ ovulationDate: string; fertileStart: string; fertileEnd: string }> = [];
    const predictedPeriods: string[] = [];

    if (!hasActivePregnancy) {
      for (let i = 0; i < chronological.length; i++) {
        const curStart = chronological[i].startDate;
        const nextStart = chronological[i + 1]?.startDate || addDays(curStart, avgLen);
        const ovDate = addDays(nextStart, -14);
        windows.push({
          ovulationDate: ovDate,
          fertileStart: addDays(ovDate, fertOffsetStart),
          fertileEnd: addDays(ovDate, fertOffsetEnd),
        });
      }

      if (chronological.length > 0) {
        let anchorStart = chronological[chronological.length - 1].startDate;
        for (let p = 0; p < 3; p++) {
          const nextPeriod = addDays(anchorStart, avgLen);
          predictedPeriods.push(nextPeriod);
          const upcomingNext = addDays(nextPeriod, avgLen);
          const ovDate = addDays(upcomingNext, -14);
          windows.push({
            ovulationDate: ovDate,
            fertileStart: addDays(ovDate, fertOffsetStart),
            fertileEnd: addDays(ovDate, fertOffsetEnd),
          });
          anchorStart = nextPeriod;
        }
      }
    }

    const findLoggedCycleForDay = (ds: string) =>
      periodHistory.find((c: any) => {
        if (!c.startDate) return false;
        if (c.endDate) return ds >= c.startDate && ds <= c.endDate;
        return ds === c.startDate;
      });

    const isPredictedPeriod = (ds: string) =>
      !hasActivePregnancy && Boolean(est?.expectedNextPeriodDate === ds || predictedPeriods.includes(ds));

    const isPeriodDay = (ds: string) => Boolean(isPredictedPeriod(ds) || findLoggedCycleForDay(ds));
    const isOvulationDay = (ds: string) => windows.some((w) => w.ovulationDate === ds);
    const isFertileDay = (ds: string) =>
      windows.some((w) => ds >= w.fertileStart && ds <= w.fertileEnd);

    return { findLoggedCycleForDay, isPredictedPeriod, isPeriodDay, isOvulationDay, isFertileDay };
  }, [fertility, periodHistory, predictions]);

  const apptByDate = useMemo(() => {
    const map = new Map<string, AppointmentItem[]>();
    for (const a of appointments) {
      if (!a.appointmentDate) continue;
      const list = map.get(a.appointmentDate) || [];
      list.push(a);
      map.set(a.appointmentDate, list);
    }
    return map;
  }, [appointments]);

  const vaxByDate = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const v of vaccines) {
      const ds = v.actualDate || v.recommendedDate;
      if (!ds) continue;
      const list = map.get(ds) || [];
      list.push(v);
      map.set(ds, list);
    }
    return map;
  }, [vaccines]);

  const milestonesByDate = useMemo(() => {
    const map = new Map<string, CareMilestone[]>();
    const add = (item: CareMilestone) => {
      const list = map.get(item.date) || [];
      list.push(item);
      map.set(item.date, list);
    };

    for (const m of milestones) {
      add(m);
    }

    const years = Array.from(
      new Set([calMonth.year, Number(selectedDate.slice(0, 4))].filter((y) => Number.isFinite(y) && y > 0))
    );
    const childBadge = t(lang, 'mod_children');

    for (const ch of childrenList) {
      if (typeof ch?.dob !== 'string' || !ISO_DATE_RE.test(ch.dob)) continue;
      const birthYear = Number(ch.dob.slice(0, 4));
      const birthStats = [
        ch.birthWeightKg ? `${ch.birthWeightKg} kg` : null,
        ch.birthHeightCm ? `${ch.birthHeightCm} cm` : null,
      ]
        .filter(Boolean)
        .join(' • ');
      add({
        date: ch.dob,
        title: `${ch.name} — ${t(lang, 'dob')}`,
        subtitle: birthStats || undefined,
        badge: childBadge,
        tab: 'children',
        module: 'children',
      });

      for (const yr of years) {
        const bdayDate = getChildBirthdayForYear(ch.dob, yr);
        if (!bdayDate) continue;
        const age = yr - birthYear;
        add({
          date: bdayDate,
          title: `${ch.name} — ${t(lang, 'childBirthdayLabel')}`,
          subtitle: `${age} ${age === 1 ? t(lang, 'yearOldOne') : t(lang, 'yearsOldMany')}`,
          badge: childBadge,
          tab: 'children',
          module: 'children',
        });
      }
    }

    return map;
  }, [milestones, childrenList, calMonth.year, selectedDate, lang]);

  // Month grid rows & visible date range
  const { weekRows, rangeStart, rangeEnd, headerYear, headerMonth } = useMemo(() => {
    const { year, month } = calMonth;
    const firstDay = new Date(Date.UTC(year, month, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const mm = String(month + 1).padStart(2, '0');
    const cells: Array<{ day: number | null; dateStr: string | null }> = [];
    for (let i = 0; i < firstDay; i++) cells.push({ day: null, dateStr: null });
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, dateStr: `${year}-${mm}-${String(d).padStart(2, '0')}` });
    }
    while (cells.length % 7 !== 0) cells.push({ day: null, dateStr: null });
    const rows: Array<Array<{ day: number | null; dateStr: string | null }>> = [];
    for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
    return {
      weekRows: rows,
      rangeStart: `${year}-${mm}-01`,
      rangeEnd: `${year}-${mm}-${String(daysInMonth).padStart(2, '0')}`,
      headerYear: year,
      headerMonth: month,
    };
  }, [calMonth]);

  // Medicine occurrences across the visible date range
  const visibleMedicineMap = useMemo(() => {
    const span = Math.max(1, diffDays(rangeStart, rangeEnd) + 1);
    const map = new Map<string, Array<{ medicine: any; scheduledTime: string }>>();

    for (const med of activeMedicines) {
      if (!med.startDate || !med.endDate || !med.frequencyType || !med.reminderTimes?.length) continue;
      if (med.endDate < rangeStart || med.startDate > rangeEnd) continue;
      try {
        const occs = generateScheduledOccurrences(
          {
            startDate: med.startDate,
            endDate: med.endDate,
            frequencyType: med.frequencyType as FrequencyType,
            frequencyConfig: med.frequencyConfig || {},
            reminderTimes: med.reminderTimes,
          },
          rangeStart,
          span
        );
        for (const o of occs) {
          if (o.scheduledDate < rangeStart || o.scheduledDate > rangeEnd) continue;
          const arr = map.get(o.scheduledDate) || [];
          arr.push({ medicine: med, scheduledTime: o.scheduledTime });
          map.set(o.scheduledDate, arr);
        }
      } catch {
        // ignore invalid medicine frequency
      }
    }
    return map;
  }, [activeMedicines, rangeStart, rangeEnd]);

  const selScheduledFallback = useMemo(() => {
    if (selectedDateDoses.length > 0) return [];
    const fromVisible = visibleMedicineMap.get(selectedDate);
    if (fromVisible) return fromVisible;
    const out: Array<{ medicine: any; scheduledTime: string }> = [];
    for (const med of activeMedicines) {
      if (!med.startDate || !med.endDate || selectedDate < med.startDate || selectedDate > med.endDate) continue;
      if (!med.frequencyType || !med.reminderTimes?.length) continue;
      try {
        const occs = generateScheduledOccurrences(
          {
            startDate: med.startDate,
            endDate: med.endDate,
            frequencyType: med.frequencyType as FrequencyType,
            frequencyConfig: med.frequencyConfig || {},
            reminderTimes: med.reminderTimes,
          },
          selectedDate,
          1
        );
        for (const o of occs) {
          if (o.scheduledDate === selectedDate) {
            out.push({ medicine: med, scheduledTime: o.scheduledTime });
          }
        }
      } catch {
        // ignore
      }
    }
    return out.sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime));
  }, [selectedDateDoses.length, visibleMedicineMap, selectedDate, activeMedicines]);

  return {
    cycleOverlay,
    apptByDate,
    vaxByDate,
    milestonesByDate,
    weekRows,
    rangeStart,
    rangeEnd,
    headerYear,
    headerMonth,
    visibleMedicineMap,
    selScheduledFallback,
  };
}
