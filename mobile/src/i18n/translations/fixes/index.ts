import { formHeadingStrings } from './formHeadings';
import { headingStrings } from './headings';
import { accountStrings } from './account';
import { alphiStrings } from './alphi';
import { childrenStrings } from './children';
import { dataStrings } from './data';
import { homeStrings } from './home';
import { medicinesStrings } from './medicines';
import { periodStrings } from './period';
import { pregnancyStrings } from './pregnancy';
import { phaseStrings } from './phase';
import { onboardingStrings } from './onboarding';
import { tabsStrings } from './tabs';
import { transitionsStrings } from './transitions';
import { formsStrings } from './forms';
import { formsAppointmentStrings } from './formsAppointment';
import { formsChildStrings } from './formsChild';
import { formsPregnancyStrings } from './formsPregnancy';
import { formsPeriodStrings } from './formsPeriod';
import { formsMiscStrings } from './formsMisc';
import { adminStrings } from './admin';

const groups = [
  headingStrings,
  formHeadingStrings,
  accountStrings,
  alphiStrings,
  childrenStrings,
  dataStrings,
  homeStrings,
  medicinesStrings,
  periodStrings,
  pregnancyStrings,
  phaseStrings,
  onboardingStrings,
  tabsStrings,
  transitionsStrings,
  formsStrings,
  formsAppointmentStrings,
  formsChildStrings,
  formsPregnancyStrings,
  formsPeriodStrings,
  formsMiscStrings,
  adminStrings,
] as const;

type Merge<G> = G extends readonly [infer H, ...infer R]
  ? (H extends { en: infer E } ? E : never) & Merge<R>
  : unknown;

export const FIX_STRINGS = {
  en: Object.assign({}, ...groups.map((g) => g.en)) as Merge<typeof groups>,
  hi: Object.assign({}, ...groups.map((g) => g.hi)) as Record<keyof Merge<typeof groups>, string>,
  mr: Object.assign({}, ...groups.map((g) => g.mr)) as Record<keyof Merge<typeof groups>, string>,
};
