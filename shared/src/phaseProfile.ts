/**
 * Which phase she is in and which parts of the app she sees (mobile/e2e/PHASES-BRIEF.md).
 *
 * Not a second store: the stage comes from the active mode (records first, then the journey she
 * picked, shared/src/activeMode.ts) plus a few user fields. Kept free of React and native code so
 * the app, the server and tests share it.
 */
import { deriveActiveMode } from './activeMode.js';

export type Stage = 'period' | 'trying' | 'pregnancy' | 'child_only';
export type ConceptionMethod = 'natural' | 'ivf' | 'iui';
export type AppTab = 'home' | 'fertility' | 'pregnancy' | 'children' | 'medicines';
/** Same keys as the Care Calendar legend (LegendFilterKey in HomeCareCalendar/utils.ts). */
export type CalendarLegendKey =
  | 'period'
  | 'fertile'
  | 'ovulation'
  | 'appointment'
  | 'vaccination'
  | 'medicine'
  | 'milestone'
  | 'dailyLog';
/** What the middle tab shows: the Periods page, the Pregnancy page limited to IVF / IUI, or pregnancy. */
export type MiddleView = 'periods' | 'treatment' | 'pregnancy' | null;
export type PhaseModule = 'fertility' | 'ivf' | 'iui' | 'pregnancy' | 'children';

export interface PhaseProfile {
  stage: Stage;
  /** How she is trying / how she conceived; null in period and child_only. */
  method: ConceptionMethod | null;
  hasChildren: boolean;
  onboardingCompleted: boolean;
  middleView: MiddleView;
}

/** A stage choice from onboarding or Account > My Phase & Modules. */
export interface PhaseChoice {
  stage: Stage;
  method?: ConceptionMethod | null;
  hasChildren?: boolean;
}

/** The user fields a choice writes (plus the existing activeJourney). */
export interface PhaseUserFields {
  activeJourney: 'planning' | 'ivf' | 'iui' | 'pregnancy' | 'child_care';
  tryingToConceive: boolean;
  conceptionMethod: ConceptionMethod | null;
  hasChildren?: boolean;
}

interface PhaseUser {
  activeJourney?: string | null;
  onboardingCompleted?: boolean | number | null;
  hasChildren?: boolean | number | null;
  tryingToConceive?: boolean | number | null;
  conceptionMethod?: string | null;
}

interface PhaseRecords {
  pregnancies?: any[];
  ivfCycles?: any[];
  iuiCycles?: any[];
  children?: any[];
}

export const CONCEPTION_METHODS: readonly ConceptionMethod[] = ['natural', 'ivf', 'iui'];
export const STAGES: readonly Stage[] = ['period', 'trying', 'pregnancy', 'child_only'];

export function isConceptionMethod(v: unknown): v is ConceptionMethod {
  return typeof v === 'string' && (CONCEPTION_METHODS as readonly string[]).includes(v);
}

const truthy = (v: unknown) => v === true || v === 1;

export function getPhaseProfile(user: PhaseUser | null | undefined, records: PhaseRecords = {}): PhaseProfile {
  const u = user ?? {};
  const mode = deriveActiveMode(records, u.activeJourney ?? null);
  const savedMethod = isConceptionMethod(u.conceptionMethod) ? u.conceptionMethod : null;
  let stage: Stage;
  let method: ConceptionMethod | null = null;
  if (mode === 'pregnancy') {
    stage = 'pregnancy';
    const active = (records.pregnancies ?? []).find((p) => p && (p.isActive === true || p.isActive === 1));
    method = isConceptionMethod(active?.conceptionMethod) ? active.conceptionMethod : savedMethod ?? 'natural';
  } else if (mode === 'ivf' || mode === 'transfer') {
    stage = 'trying';
    method = 'ivf';
  } else if (mode === 'iui') {
    stage = 'trying';
    method = 'iui';
  } else if (u.activeJourney === 'child_care') {
    stage = 'child_only';
  } else if (truthy(u.tryingToConceive)) {
    // An IVF / IUI plan with no cycle logged is already 'ivf' / 'iui' above (journey). Her saved
    // method also counts, for an account whose journey was reset when a cycle closed.
    stage = 'trying';
    method = savedMethod === 'ivf' || savedMethod === 'iui' ? savedMethod : 'natural';
  } else {
    stage = 'period';
  }
  const hasChildren =
    stage === 'child_only' ||
    (u.hasChildren === undefined || u.hasChildren === null ? (records.children ?? []).length > 0 : truthy(u.hasChildren));
  const middleView: MiddleView =
    stage === 'pregnancy' ? 'pregnancy' : stage === 'child_only' ? null : method === 'ivf' || method === 'iui' ? 'treatment' : 'periods';
  return {
    stage,
    method,
    hasChildren,
    // Missing means an account from before onboarding existed: it never sees onboarding
    onboardingCompleted: u.onboardingCompleted === undefined || u.onboardingCompleted === null ? true : truthy(u.onboardingCompleted),
    middleView,
  };
}

/** Bottom tabs in order: Home, the middle tab, Child (with a child), Medicines. */
export function getVisibleTabs(profile: PhaseProfile): AppTab[] {
  const tabs: AppTab[] = ['home'];
  if (profile.middleView === 'periods') tabs.push('fertility');
  else if (profile.middleView) tabs.push('pregnancy');
  if (profile.hasChildren) tabs.push('children');
  tabs.push('medicines');
  return tabs;
}

/** Care Calendar legend keys in the legend's own order. */
export function getVisibleCalendarLegend(profile: PhaseProfile): CalendarLegendKey[] {
  const keys: CalendarLegendKey[] = [];
  if (profile.middleView === 'periods') keys.push('period', 'fertile', 'ovulation');
  // In IVF / IUI only logged period days show (predictions are paused in treatment)
  else if (profile.middleView === 'treatment') keys.push('period');
  keys.push('appointment');
  if (profile.hasChildren) keys.push('vaccination');
  keys.push('medicine', 'milestone', 'dailyLog');
  return keys;
}

/** Whether a module's pages, links, reminders and notifications are shown. */
export function isModuleVisible(profile: PhaseProfile, module: PhaseModule): boolean {
  switch (module) {
    case 'fertility':
      return profile.middleView === 'periods';
    case 'ivf':
    case 'iui':
      // In treatment the page has both IVF and IUI (she may switch); once pregnant, the history of
      // the treatment she conceived with
      if (profile.stage === 'trying') return profile.method === 'ivf' || profile.method === 'iui';
      return profile.stage === 'pregnancy' && profile.method === module;
    case 'pregnancy':
      return profile.stage === 'pregnancy';
    case 'children':
      return profile.hasChildren;
    default:
      return true;
  }
}

/** The user fields an onboarding / settings choice saves. onboardingCompleted is the caller's. */
export function profileToUserFields(choice: PhaseChoice): PhaseUserFields {
  const method = isConceptionMethod(choice.method) ? choice.method : 'natural';
  const withChild = choice.hasChildren === undefined ? {} : { hasChildren: choice.hasChildren };
  switch (choice.stage) {
    case 'trying':
      return {
        activeJourney: method === 'natural' ? 'planning' : method,
        tryingToConceive: true,
        conceptionMethod: method,
        ...withChild,
      };
    case 'pregnancy':
      return { activeJourney: 'pregnancy', tryingToConceive: false, conceptionMethod: method, ...withChild };
    case 'child_only':
      return { activeJourney: 'child_care', tryingToConceive: false, conceptionMethod: null, hasChildren: true };
    default:
      return { activeJourney: 'planning', tryingToConceive: false, conceptionMethod: null, ...withChild };
  }
}

/**
 * The fields an account from before onboarding gets on first load: completed, with a profile
 * taken from its data (has any child; trying when her mode is IVF / IUI).
 */
export function backfillPhaseFields(user: PhaseUser, records: PhaseRecords): Required<Pick<PhaseUserFields, 'tryingToConceive' | 'conceptionMethod'>> & {
  onboardingCompleted: true;
  hasChildren: boolean;
} {
  const mode = deriveActiveMode(records, user.activeJourney ?? null);
  const treatment: ConceptionMethod | null = mode === 'ivf' || mode === 'transfer' ? 'ivf' : mode === 'iui' ? 'iui' : null;
  const activePreg = (records.pregnancies ?? []).find((p) => p && (p.isActive === true || p.isActive === 1));
  return {
    onboardingCompleted: true,
    hasChildren: (records.children ?? []).length > 0,
    tryingToConceive: treatment !== null,
    conceptionMethod: treatment ?? (activePreg ? (isConceptionMethod(activePreg.conceptionMethod) ? activePreg.conceptionMethod : 'natural') : null),
  };
}

export type PregnancyTestResult = 'positive' | 'negative';

/** A daily log's home pregnancy test: 'positive', 'negative', or null / '' to clear it. */
export function checkPregnancyTestValue(v: unknown): PregnancyTestResult | null {
  if (v === null || v === '') return null;
  if (v === 'positive' || v === 'negative') return v;
  throw new Error('Invalid pregnancy test result.');
}
