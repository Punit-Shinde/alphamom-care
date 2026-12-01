import { addDays, addMonthsClamped, addWeeks, diffDays, getTodayIstDate } from './dateUtils.js';

export const GOVERNMENT_SCHEDULE_METADATA = {
  sourceName:
    'Ministry of Health and Family Welfare (MoHFW), National Health Mission (NHM) India – Universal Immunization Programme (UIP) & NHM Maharashtra Guidance',
  lastUpdated: '2025-2026 UIP Reference',
  officialReferences: [
    'https://mohfw.gov.in',
    'https://nhm.gov.in',
    'https://arogya.maharashtra.gov.in',
  ],
  nonEndorsementNotice:
    'Informational schedule based on public MoHFW/NHM India & NHM Maharashtra UIP guidelines. AlphaMom Care is not government-approved, certified, or affiliated with any government department. Always confirm your child’s schedule with a Registered Medical Practitioner (RMP) or pediatrician.',
};

export interface GovVaccineTemplate {
  govVaccineId: string;
  vaccineName: string;
  doseNumber: string;
  recommendedAgeLabel: string;
  offsetType: 'days' | 'weeks' | 'months' | 'years';
  offsetValue: number;
  maharashtraEndemicOnly?: boolean;
  notes: string;
}

export const MOHFW_MAHARASHTRA_NIS_SCHEDULE: GovVaccineTemplate[] = [
  { govVaccineId: 'nis_bcg', vaccineName: 'BCG', doseNumber: 'Birth Dose', recommendedAgeLabel: 'At Birth', offsetType: 'days', offsetValue: 0, notes: 'At birth or as early as possible till 1 year of age.' },
  { govVaccineId: 'nis_opv_0', vaccineName: 'bOPV-0 (Oral Polio)', doseNumber: 'Zero Dose', recommendedAgeLabel: 'At Birth', offsetType: 'days', offsetValue: 0, notes: 'At birth or as early as possible within first 15 days.' },
  { govVaccineId: 'nis_hepb_birth', vaccineName: 'Hepatitis B (Birth Dose)', doseNumber: 'Birth Dose', recommendedAgeLabel: 'At Birth', offsetType: 'days', offsetValue: 0, notes: 'Within 24 hours of birth.' },

  { govVaccineId: 'nis_opv_1', vaccineName: 'bOPV-1', doseNumber: 'Dose 1', recommendedAgeLabel: '6 Weeks', offsetType: 'weeks', offsetValue: 6, notes: 'Oral polio drops at 6 weeks.' },
  { govVaccineId: 'nis_penta_1', vaccineName: 'Pentavalent-1 (DPT+HepB+Hib)', doseNumber: 'Dose 1', recommendedAgeLabel: '6 Weeks', offsetType: 'weeks', offsetValue: 6, notes: 'Diphtheria, Pertussis, Tetanus, Hepatitis B, Hib.' },
  { govVaccineId: 'nis_fipv_1', vaccineName: 'fIPV-1 (Fractional IPV)', doseNumber: 'Dose 1', recommendedAgeLabel: '6 Weeks', offsetType: 'weeks', offsetValue: 6, notes: 'Fractional intradermal inactivated polio dose.' },
  { govVaccineId: 'nis_rvv_1', vaccineName: 'Rotavirus (RVV-1)', doseNumber: 'Dose 1', recommendedAgeLabel: '6 Weeks', offsetType: 'weeks', offsetValue: 6, notes: 'Oral rotavirus drops.' },
  { govVaccineId: 'nis_pcv_1', vaccineName: 'PCV-1 (Pneumococcal)', doseNumber: 'Dose 1', recommendedAgeLabel: '6 Weeks', offsetType: 'weeks', offsetValue: 6, notes: 'Pneumococcal Conjugate Vaccine.' },

  { govVaccineId: 'nis_opv_2', vaccineName: 'bOPV-2', doseNumber: 'Dose 2', recommendedAgeLabel: '10 Weeks', offsetType: 'weeks', offsetValue: 10, notes: 'Oral polio drops at 10 weeks.' },
  { govVaccineId: 'nis_penta_2', vaccineName: 'Pentavalent-2 (DPT+HepB+Hib)', doseNumber: 'Dose 2', recommendedAgeLabel: '10 Weeks', offsetType: 'weeks', offsetValue: 10, notes: 'Second dose of Pentavalent.' },
  { govVaccineId: 'nis_rvv_2', vaccineName: 'Rotavirus (RVV-2)', doseNumber: 'Dose 2', recommendedAgeLabel: '10 Weeks', offsetType: 'weeks', offsetValue: 10, notes: 'Second oral rotavirus dose.' },

  { govVaccineId: 'nis_opv_3', vaccineName: 'bOPV-3', doseNumber: 'Dose 3', recommendedAgeLabel: '14 Weeks', offsetType: 'weeks', offsetValue: 14, notes: 'Oral polio drops at 14 weeks.' },
  { govVaccineId: 'nis_penta_3', vaccineName: 'Pentavalent-3 (DPT+HepB+Hib)', doseNumber: 'Dose 3', recommendedAgeLabel: '14 Weeks', offsetType: 'weeks', offsetValue: 14, notes: 'Third dose of Pentavalent.' },
  { govVaccineId: 'nis_fipv_2', vaccineName: 'fIPV-2 (Fractional IPV)', doseNumber: 'Dose 2', recommendedAgeLabel: '14 Weeks', offsetType: 'weeks', offsetValue: 14, notes: 'Second fractional IPV dose.' },
  { govVaccineId: 'nis_rvv_3', vaccineName: 'Rotavirus (RVV-3)', doseNumber: 'Dose 3', recommendedAgeLabel: '14 Weeks', offsetType: 'weeks', offsetValue: 14, notes: 'Third oral rotavirus dose.' },
  { govVaccineId: 'nis_pcv_2', vaccineName: 'PCV-2 (Pneumococcal)', doseNumber: 'Dose 2', recommendedAgeLabel: '14 Weeks', offsetType: 'weeks', offsetValue: 14, notes: 'Second primary PCV dose.' },

  { govVaccineId: 'nis_mr_1', vaccineName: 'MR-1 (Measles-Rubella)', doseNumber: 'Dose 1', recommendedAgeLabel: '9–12 Months', offsetType: 'months', offsetValue: 9, notes: '9 completed months to 12 months.' },
  { govVaccineId: 'nis_fipv_3', vaccineName: 'fIPV-3 (Fractional IPV)', doseNumber: 'Dose 3', recommendedAgeLabel: '9–12 Months', offsetType: 'months', offsetValue: 9, notes: 'Third fractional IPV dose under UIP.' },
  { govVaccineId: 'nis_pcv_b', vaccineName: 'PCV-Booster', doseNumber: 'Booster', recommendedAgeLabel: '9–12 Months', offsetType: 'months', offsetValue: 9, notes: 'Pneumococcal booster at 9 completed months.' },
  { govVaccineId: 'nis_vit_a_1', vaccineName: 'Vitamin A (Dose 1 - 1 lakh IU)', doseNumber: 'Dose 1', recommendedAgeLabel: '9 Months', offsetType: 'months', offsetValue: 9, notes: 'Given with MR-1 at 9 months.' },
  { govVaccineId: 'nis_je_1', vaccineName: 'JE-1 (Japanese Encephalitis)', doseNumber: 'Dose 1', recommendedAgeLabel: '9–12 Months', offsetType: 'months', offsetValue: 9, maharashtraEndemicOnly: true, notes: 'Maharashtra UIP: Applicable in JE-endemic districts (e.g., Nagpur, Bhandara, Gondiya, Gadchiroli, Chandrapur, Wardha, Amravati, Yavatmal, Washim, Latur, Beed, Osmanabad, Solapur).' },

  { govVaccineId: 'nis_mr_2', vaccineName: 'MR-2 (Measles-Rubella)', doseNumber: 'Dose 2', recommendedAgeLabel: '16–24 Months', offsetType: 'months', offsetValue: 16, notes: 'Second MR dose between 16 and 24 months.' },
  { govVaccineId: 'nis_dpt_b1', vaccineName: 'DPT Booster-1', doseNumber: 'Booster 1', recommendedAgeLabel: '16–24 Months', offsetType: 'months', offsetValue: 16, notes: 'First DPT booster.' },
  { govVaccineId: 'nis_opv_b', vaccineName: 'bOPV-Booster', doseNumber: 'Booster', recommendedAgeLabel: '16–24 Months', offsetType: 'months', offsetValue: 16, notes: 'Oral polio booster.' },
  { govVaccineId: 'nis_vit_a_2', vaccineName: 'Vitamin A (Dose 2 - 2 lakh IU)', doseNumber: 'Dose 2', recommendedAgeLabel: '16–18 Months', offsetType: 'months', offsetValue: 16, notes: 'Followed by doses every 6 months up to 5 years.' },
  { govVaccineId: 'nis_je_2', vaccineName: 'JE-2 (Japanese Encephalitis)', doseNumber: 'Dose 2', recommendedAgeLabel: '16–24 Months', offsetType: 'months', offsetValue: 16, maharashtraEndemicOnly: true, notes: 'Applicable in JE-endemic districts in Maharashtra.' },
  { govVaccineId: 'nis_vit_a_3', vaccineName: 'Vitamin A (Dose 3 - 2 lakh IU)', doseNumber: 'Dose 3', recommendedAgeLabel: '24 Months (2 Yrs)', offsetType: 'months', offsetValue: 24, notes: '6-monthly Vitamin A oral dose under UIP.' },
  { govVaccineId: 'nis_vit_a_4', vaccineName: 'Vitamin A (Dose 4 - 2 lakh IU)', doseNumber: 'Dose 4', recommendedAgeLabel: '30 Months (2.5 Yrs)', offsetType: 'months', offsetValue: 30, notes: '6-monthly Vitamin A oral dose under UIP.' },
  { govVaccineId: 'nis_vit_a_5', vaccineName: 'Vitamin A (Dose 5 - 2 lakh IU)', doseNumber: 'Dose 5', recommendedAgeLabel: '36 Months (3 Yrs)', offsetType: 'months', offsetValue: 36, notes: '6-monthly Vitamin A oral dose under UIP.' },
  { govVaccineId: 'nis_vit_a_6', vaccineName: 'Vitamin A (Dose 6 - 2 lakh IU)', doseNumber: 'Dose 6', recommendedAgeLabel: '42 Months (3.5 Yrs)', offsetType: 'months', offsetValue: 42, notes: '6-monthly Vitamin A oral dose under UIP.' },
  { govVaccineId: 'nis_vit_a_7', vaccineName: 'Vitamin A (Dose 7 - 2 lakh IU)', doseNumber: 'Dose 7', recommendedAgeLabel: '48 Months (4 Yrs)', offsetType: 'months', offsetValue: 48, notes: '6-monthly Vitamin A oral dose under UIP.' },
  { govVaccineId: 'nis_vit_a_8', vaccineName: 'Vitamin A (Dose 8 - 2 lakh IU)', doseNumber: 'Dose 8', recommendedAgeLabel: '54 Months (4.5 Yrs)', offsetType: 'months', offsetValue: 54, notes: '6-monthly Vitamin A oral dose under UIP.' },
  { govVaccineId: 'nis_vit_a_9', vaccineName: 'Vitamin A (Dose 9 - 2 lakh IU)', doseNumber: 'Dose 9', recommendedAgeLabel: '60 Months (5 Yrs)', offsetType: 'months', offsetValue: 60, notes: 'Final 6-monthly Vitamin A oral dose at 5 years.' },

  { govVaccineId: 'nis_dpt_b2', vaccineName: 'DPT Booster-2', doseNumber: 'Booster 2', recommendedAgeLabel: '5–6 Years', offsetType: 'years', offsetValue: 5, notes: 'Second DPT booster at 5–6 years.' },
  { govVaccineId: 'nis_td_10', vaccineName: 'Td (Tetanus & adult Diphtheria)', doseNumber: '10 Years', recommendedAgeLabel: '10 Years', offsetType: 'years', offsetValue: 10, notes: 'Adolescent Td dose at 10 years.' },
  { govVaccineId: 'nis_td_16', vaccineName: 'Td (Tetanus & adult Diphtheria)', doseNumber: '16 Years', recommendedAgeLabel: '16 Years', offsetType: 'years', offsetValue: 16, notes: 'Adolescent Td dose at 16 years.' },
];

export function computeDueDateFromDob(dob: string, tpl: GovVaccineTemplate): string {
  switch (tpl.offsetType) {
    case 'days':
      return addDays(dob, tpl.offsetValue);
    case 'weeks':
      return addWeeks(dob, tpl.offsetValue);
    case 'months':
      return addMonthsClamped(dob, tpl.offsetValue);
    case 'years':
      return addMonthsClamped(dob, tpl.offsetValue * 12);
  }
}

export function classifyVaccineStatus(
  recommendedDate: string,
  actualDate: string | null,
  referenceDate = getTodayIstDate()
): 'completed' | 'due' | 'upcoming' | 'missed' {
  if (actualDate) return 'completed';
  const delta = diffDays(referenceDate, recommendedDate);
  if (delta < -14) return 'missed';
  if (delta <= 7) return 'due';
  return 'upcoming';
}

// WHO Child Growth Standards (0-60 months informational median and -2SD / +2SD bands)
export interface WhoStandardPoint {
  month: number;
  weightMedianBoys: number;
  weightMinus2Boys: number;
  weightPlus2Boys: number;
  weightMedianGirls: number;
  weightMinus2Girls: number;
  weightPlus2Girls: number;
  heightMedianBoys: number;
  heightMinus2Boys: number;
  heightPlus2Boys: number;
  heightMedianGirls: number;
  heightMinus2Girls: number;
  heightPlus2Girls: number;
}

export const WHO_GROWTH_REFERENCE: WhoStandardPoint[] = [
  { month: 0, weightMedianBoys: 3.3, weightMinus2Boys: 2.5, weightPlus2Boys: 4.4, weightMedianGirls: 3.2, weightMinus2Girls: 2.4, weightPlus2Girls: 4.2, heightMedianBoys: 49.9, heightMinus2Boys: 46.1, heightPlus2Boys: 53.7, heightMedianGirls: 49.1, heightMinus2Girls: 45.4, heightPlus2Girls: 52.9 },
  { month: 3, weightMedianBoys: 6.4, weightMinus2Boys: 5.0, weightPlus2Boys: 8.0, weightMedianGirls: 5.8, weightMinus2Girls: 4.5, weightPlus2Girls: 7.5, heightMedianBoys: 61.4, heightMinus2Boys: 57.3, heightPlus2Boys: 65.5, heightMedianGirls: 59.8, heightMinus2Girls: 55.6, heightPlus2Girls: 64.0 },
  { month: 6, weightMedianBoys: 7.9, weightMinus2Boys: 6.4, weightPlus2Boys: 9.8, weightMedianGirls: 7.3, weightMinus2Girls: 5.7, weightPlus2Girls: 9.3, heightMedianBoys: 67.6, heightMinus2Boys: 63.3, heightPlus2Boys: 71.9, heightMedianGirls: 65.7, heightMinus2Girls: 61.2, heightPlus2Girls: 70.3 },
  { month: 9, weightMedianBoys: 8.9, weightMinus2Boys: 7.1, weightPlus2Boys: 11.0, weightMedianGirls: 8.2, weightMinus2Girls: 6.5, weightPlus2Girls: 10.5, heightMedianBoys: 72.0, heightMinus2Boys: 67.5, heightPlus2Boys: 76.5, heightMedianGirls: 70.1, heightMinus2Girls: 65.3, heightPlus2Girls: 75.0 },
  { month: 12, weightMedianBoys: 9.6, weightMinus2Boys: 7.7, weightPlus2Boys: 12.0, weightMedianGirls: 8.9, weightMinus2Girls: 7.0, weightPlus2Girls: 11.5, heightMedianBoys: 75.7, heightMinus2Boys: 71.0, heightPlus2Boys: 80.5, heightMedianGirls: 74.0, heightMinus2Girls: 68.9, heightPlus2Girls: 79.2 },
  { month: 18, weightMedianBoys: 10.9, weightMinus2Boys: 8.8, weightPlus2Boys: 13.7, weightMedianGirls: 10.2, weightMinus2Girls: 8.1, weightPlus2Girls: 13.2, heightMedianBoys: 82.3, heightMinus2Boys: 76.9, heightPlus2Boys: 87.7, heightMedianGirls: 80.7, heightMinus2Girls: 74.9, heightPlus2Girls: 86.5 },
  { month: 24, weightMedianBoys: 12.2, weightMinus2Boys: 9.7, weightPlus2Boys: 15.3, weightMedianGirls: 11.5, weightMinus2Girls: 9.0, weightPlus2Girls: 14.8, heightMedianBoys: 87.8, heightMinus2Boys: 81.7, heightPlus2Boys: 93.9, heightMedianGirls: 86.4, heightMinus2Girls: 80.0, heightPlus2Girls: 92.9 },
  { month: 36, weightMedianBoys: 14.3, weightMinus2Boys: 11.3, weightPlus2Boys: 18.3, weightMedianGirls: 13.9, weightMinus2Girls: 10.8, weightPlus2Girls: 18.1, heightMedianBoys: 96.1, heightMinus2Boys: 88.7, heightPlus2Boys: 103.5, heightMedianGirls: 95.1, heightMinus2Girls: 87.4, heightPlus2Girls: 102.7 },
  { month: 48, weightMedianBoys: 16.3, weightMinus2Boys: 12.7, weightPlus2Boys: 21.2, weightMedianGirls: 16.1, weightMinus2Girls: 12.3, weightPlus2Girls: 21.5, heightMedianBoys: 103.3, heightMinus2Boys: 94.9, heightPlus2Boys: 111.7, heightMedianGirls: 102.7, heightMinus2Girls: 94.1, heightPlus2Girls: 111.3 },
  { month: 60, weightMedianBoys: 18.3, weightMinus2Boys: 14.1, weightPlus2Boys: 24.2, weightMedianGirls: 18.2, weightMinus2Girls: 13.7, weightPlus2Girls: 24.9, heightMedianBoys: 110.0, heightMinus2Boys: 100.7, heightPlus2Boys: 119.2, heightMedianGirls: 109.4, heightMinus2Girls: 99.9, heightPlus2Girls: 118.9 },
];

export const DEVELOPMENTAL_MILESTONES_INFO = [
  { ageRange: '0–3 Months', items: ['Social smile', 'Follows faces/objects', 'Lifts head briefly on tummy'] },
  { ageRange: '4–6 Months', items: ['Rolls over', 'Reaches for toys', 'Babbles vowel sounds'] },
  { ageRange: '7–9 Months', items: ['Sits without support', 'Transfers objects hand to hand', 'Responds to name'] },
  { ageRange: '10–12 Months', items: ['Stands with support', 'Pincer grasp', 'Says 1–2 simple words (mama/dada)'] },
  { ageRange: '13–18 Months', items: ['Walks independently', 'Drinks from cup', 'Points to show interest'] },
  { ageRange: '19–24 Months', items: ['Runs & kicks ball', '2-word phrases', 'Follows simple 2-step instructions'] },
  { ageRange: '2–5 Years', items: ['Speaks in sentences', 'Jumps/climbs', 'Plays cooperatively with peers'] },
];
