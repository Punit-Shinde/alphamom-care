import React, { createContext, useContext } from 'react';
import { ageFromDob, getTodayIstDate } from '@shared/dateUtils';

export type Language = 'en' | 'hi' | 'mr';

export const LanguageContext = createContext<Language>('en');

export function useLanguage(): Language {
  return useContext(LanguageContext);
}

export const LANGUAGE_LABELS: Record<Language, string> = {
  en: 'English',
  hi: 'हिन्दी (Hindi)',
  mr: 'मराठी (Marathi)',
};

import { en } from './en';
import { hi } from './hi';
import { mr } from './mr';

export const TRANSLATIONS: Record<Language, typeof en> = { en, hi, mr };

export function t(lang: Language, key: keyof typeof en): string {
  // ?? keeps intentionally empty translations (e.g. hi/mr notifInDaysPrefix) instead of falling back to English
  return TRANSLATIONS[lang]?.[key] ?? en[key] ?? String(key);
}

export function translateFoodInstruction(
  lang: Language,
  instruction?: string | null,
  fallback?: string
): string {
  if (instruction === 'before_food') return t(lang, 'beforeFood');
  if (instruction === 'after_food') return t(lang, 'afterFood');
  if (instruction === 'no_instruction') return t(lang, 'noFoodInstruction');
  return fallback || '';
}

export function translateStatusLabel(lang: Language, status?: string | null): string {
  const s = String(status || '').toLowerCase();
  if (s === 'upcoming') return t(lang, 'status_upcoming');
  if (s === 'due') return t(lang, 'status_due');
  if (s === 'completed') return t(lang, 'status_completed');
  if (s === 'missed') return t(lang, 'status_missed');
  if (s === 'taken') return t(lang, 'status_taken');
  if (s === 'skipped') return t(lang, 'status_skipped');
  if (s === 'snoozed') return t(lang, 'status_snoozed');
  if (s === 'pending') return t(lang, 'status_pending');
  if (s === 'active') return t(lang, 'status_active');
  if (s === 'cancelled') return t(lang, 'status_cancelled');
  if (s === 'delivered') return t(lang, 'status_delivered');
  if (s === 'ended' || s === 'archived') return t(lang, 'status_ended');
  return String(status || '').toUpperCase();
}

export function translateGenderLabel(lang: Language, gender?: string | null): string {
  const g = String(gender || '').toLowerCase();
  if (g === 'female') return t(lang, 'genderFemale');
  if (g === 'male') return t(lang, 'genderMale');
  if (g === 'other') return t(lang, 'genderOther');
  return gender || '';
}

export function translateAppointmentType(lang: Language, apptType?: string | null): string {
  const raw = String(apptType || '');
  const key = `apptType_${raw.replace(/\s+/g, '_')}` as keyof typeof en;
  if (en[key]) return t(lang, key);
  return raw;
}

/** "12 days", "5 months", "2 years 3 months": days under a month, months under 2 years. */
export function formatChildAge(lang: Language, dob?: string | null): string {
  const age = dob ? ageFromDob(dob, getTodayIstDate()) : null;
  if (!age) return '';
  const unit = (n: number, one: keyof typeof en, many: keyof typeof en) => t(lang, n === 1 ? one : many).replace('{n}', String(n));
  if (age.months < 1) return unit(age.totalDays, 'ageDay', 'ageDays');
  if (age.months < 24) return unit(age.months, 'ageMonth', 'ageMonths');
  const years = Math.floor(age.months / 12);
  const months = age.months % 12;
  const y = unit(years, 'ageYear', 'ageYears');
  return months ? `${y} ${unit(months, 'ageMonth', 'ageMonths')}` : y;
}

export function translateRouteOfAdmin(lang: Language, route?: string | null): string {
  const r = String(route || '').trim();
  if (!r) return '';
  const key = `route_${r}` as keyof typeof en;
  if (en[key]) return t(lang, key);
  return r;
}

export function translateCategoryLabel(lang: Language, category?: string | null): string {
  const c = String(category || '').toLowerCase();
  if (c === 'medicine') return t(lang, 'catMedicine');
  if (c === 'vaccination') return t(lang, 'catVaccination');
  if (c === 'appointment') return t(lang, 'catAppointment');
  return t(lang, 'catAlert');
}

function inferLegacyMeta(n: any): any | null {
  const title = String(n?.title || '');
  const body = String(n?.body || '');

  const vaxMatch = /^(Vaccination Due Today|Upcoming Vaccination|Missed Vaccination Alert):\s*(.+)$/.exec(title);
  if (vaxMatch) {
    const vaxKind =
      vaxMatch[1] === 'Vaccination Due Today'
        ? 'due'
        : vaxMatch[1] === 'Missed Vaccination Alert'
        ? 'missed'
        : 'upcoming';
    const bMatch = /^Child:\s*(.+?)\s*•\s*Recommended:\s*(\S+)$/.exec(body);
    return {
      kind: 'vaccination',
      vaxKind,
      vaccineName: vaxMatch[2],
      childName: bMatch ? bMatch[1] : 'Child',
      recommendedDate: bMatch ? bMatch[2] : '',
    };
  }

  const apptMatch = /^Doctor Appointment \((Today|In (\d+) days?)\):\s*Dr\.\s*(.+)$/.exec(title);
  if (apptMatch) {
    const daysUntil = apptMatch[1] === 'Today' ? 0 : Number(apptMatch[2] || 0);
    const bMatch = /^(.+?)\s+on\s+(\d{4}-\d{2}-\d{2})\s+at\s+(\d{1,2}:\d{2})$/.exec(body);
    return {
      kind: 'appointment',
      daysUntil,
      doctorName: apptMatch[3],
      appointmentType: bMatch ? bMatch[1] : '',
      appointmentDate: bMatch ? bMatch[2] : '',
      appointmentTime: bMatch ? bMatch[3] : '',
    };
  }

  const medMatch = /^Medicine Reminder:\s*(.+)$/.exec(title);
  if (medMatch) {
    const bMatch = /^(.+?)\s*\((.+?)\)\s*•\s*(\d{1,2}:\d{2})\s*•\s*(.+)$/.exec(body);
    const fLabel = bMatch ? bMatch[4].trim() : '';
    const foodInstruction =
      fLabel === 'Before Food'
        ? 'before_food'
        : fLabel === 'After Food'
        ? 'after_food'
        : fLabel === 'No Food Instruction'
        ? 'no_instruction'
        : undefined;
    return {
      kind: 'medicine_due',
      medicineName: medMatch[1],
      quantity: bMatch ? bMatch[1].trim() : '',
      displayForm: bMatch ? bMatch[2].trim() : '',
      scheduledTime: bMatch ? bMatch[3].trim() : '',
      foodInstruction,
      foodInstructionLabel: fLabel,
    };
  }

  const followMatch = /^Unconfirmed Dose:\s*(.+)$/.exec(title);
  if (followMatch) {
    const bMatch = /^Scheduled at\s+(\d{1,2}:\d{2})\s+\((.+?)\)/.exec(body);
    const fLabel = bMatch ? bMatch[2].trim() : '';
    const foodInstruction =
      fLabel === 'Before Food'
        ? 'before_food'
        : fLabel === 'After Food'
        ? 'after_food'
        : fLabel === 'No Food Instruction'
        ? 'no_instruction'
        : undefined;
    return {
      kind: 'medicine_followup',
      medicineName: followMatch[1],
      scheduledTime: bMatch ? bMatch[1].trim() : '',
      foodInstruction,
      foodInstructionLabel: fLabel,
    };
  }

  return null;
}



/**
 * Gestational age as doctors write it: completed weeks and the days since, like cricket overs.
 * "11 weeks 5 days" (11w5d), not "Week 12, Day 5", which read as a week more than the due date says.
 */
export function formatGestationalAge(lang: Language, completedWeeks: number, days: number): string {
  const w = Math.max(0, Math.floor(Number(completedWeeks) || 0));
  const d = Math.max(0, Math.floor(Number(days) || 0));
  const weeks = `${w} ${t(lang, w === 1 ? 'gaWeekOne' : 'gaWeekOther')}`;
  return d ? `${weeks} ${d} ${t(lang, d === 1 ? 'gaDayOne' : 'gaDayOther')}` : weeks;
}

/** Same, from a progress object that has the current week counted from 1. */
export function gestationalAgeOf(lang: Language, p: { gestationalWeek?: number; gestationalDay?: number; completedWeeks?: number }): string {
  const completed = p.completedWeeks ?? Math.max(0, Number(p.gestationalWeek || 1) - 1);
  return formatGestationalAge(lang, completed, Number(p.gestationalDay || 0));
}

/** "Calpol (120 mg)"; an unknown strength is left out. */
export function medicineWithStrength(name?: string | null, strength?: string | null): string {
  const n = String(name ?? '').trim();
  const s = String(strength ?? '').trim();
  return s && !/^(?:don'?t know|not sure|unknown)$/i.test(s) ? `${n} (${s})` : n;
}

/** "1 Tablet", not "1 Tablet (Tablet)": the form shows only when the unit doesn't name it. */
export function doseWithForm(quantity?: string | null, form?: string | null): string {
  const q = String(quantity ?? '').trim();
  const f = String(form ?? '').trim();
  const sing = (w: string) => w.toLowerCase().replace(/s$/, '');
  const unit = q.split(/\s+/).slice(1).join(' ');
  if (!f || sing(unit) === sing(f)) return q;
  return `${q} (${f})`;
}
export function formatLocalizedNotification(
  n: any,
  lang: Language,
  formatDate: (d?: string | null) => string,
  formatTime: (tm?: string | null) => string
): { title: string; body: string } {
  const m = n?.meta && typeof n.meta === 'object' ? n.meta : inferLegacyMeta(n);
  if (!m) {
    return { title: String(n?.title || ''), body: String(n?.body || '') };
  }

  if (m.kind === 'medicine_due') {
    const food = translateFoodInstruction(lang, m.foodInstruction, m.foodInstructionLabel);
    const tm = formatTime(m.scheduledTime);
    return {
      // A child's dose says whose it is first: "Trisha • Medicine: Calpol (120 mg)"
      title: `${m.forMemberName ? `${m.forMemberName} • ` : ''}${t(lang, 'notifMedTitle')}: ${medicineWithStrength(m.medicineName, m.strength)}`,
      body: `${doseWithForm(m.quantity, m.displayForm)} • ${tm} • ${food}`,
    };
  }

  if (m.kind === 'medicine_followup') {
    const food = translateFoodInstruction(lang, m.foodInstruction, m.foodInstructionLabel);
    const tm = formatTime(m.scheduledTime);
    return {
      title: `${t(lang, 'notifUnconfirmedTitle')}: ${m.medicineName || ''}`,
      body: `${t(lang, 'notifScheduledAt')} ${tm} (${food}). ${t(lang, 'notifFollowupHint')}`,
    };
  }

  if (m.kind === 'appointment') {
    const d = Number(m.daysUntil ?? 0);
    const whenLabel =
      d === 0
        ? t(lang, 'notifToday')
        : `${t(lang, 'notifInDaysPrefix')} ${d} ${d === 1 ? t(lang, 'notifDayWord') : t(lang, 'notifDaysWord')}`.trim();
    const typeLabel = translateAppointmentType(lang, m.appointmentType);
    return {
      title: `${t(lang, 'notifApptTitle')} (${whenLabel}): Dr. ${m.doctorName || ''}`,
      // "24-12-2026 at 05:00 PM"; Hindi and Marathi put "on" after the date and "at" after the time
      body: (!m.appointmentTime
        ? `${typeLabel} • ${formatDate(m.appointmentDate)}`
        : lang === 'en'
          ? `${typeLabel} • ${formatDate(m.appointmentDate)} ${t(lang, 'notifAtWord')} ${formatTime(m.appointmentTime)}`
          : `${typeLabel} • ${formatDate(m.appointmentDate)} ${t(lang, 'notifOnWord')} ${formatTime(m.appointmentTime)} ${t(lang, 'notifAtWord')}`
      ).trim(),
    };
  }

  if (m.kind === 'vaccination') {
    const heading =
      m.vaxKind === 'missed'
        ? t(lang, 'notifVaxMissed')
        : m.vaxKind === 'due'
        ? t(lang, 'notifVaxDueToday')
        : t(lang, 'notifVaxUpcoming');
    return {
      title: `${heading}: ${m.vaccineName || ''}`,
      body: `${t(lang, 'notifChildLabel')}: ${m.childName || ''} • ${t(lang, 'notifRecommendedLabel')}: ${formatDate(m.recommendedDate)}`,
    };
  }

  return { title: String(n?.title || ''), body: String(n?.body || '') };
}
