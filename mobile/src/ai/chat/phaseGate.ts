import { isModuleVisible, type PhaseModule, type PhaseProfile } from '@shared/phaseProfile';
import { t, type Language } from '../../i18n/translations';
import type { PendingDraft } from '../actions/draftTypes';
import type { AlphiPage } from '../store';
import type { InstantIntent } from './instantAnswers';

/**
 * Alphi never links to, or saves into, a module that is hidden for her stage
 * (mobile/e2e/PHASES-BRIEF.md, Hidden modules). Pure, so tests run it without the app.
 */

const IVF_WORDS = /\b(?:ivf|embryo|transfer|egg\s+retrieval|retrieval|stimulation|beta[\s-]?hcg)\b/i;
const IUI_WORDS = /\biui\b/i;

/** The module a page belongs to; null for pages every stage has. */
export function pageModule(page: AlphiPage, text = ''): PhaseModule | null {
  if (page === 'fertility') return 'fertility';
  if (page === 'children') return 'children';
  if (page === 'pregnancy') return IUI_WORDS.test(text) ? 'iui' : IVF_WORDS.test(text) ? 'ivf' : 'pregnancy';
  return null;
}

/**
 * Whether a page can be opened. The Pregnancy page (no text to tell which part) opens when its
 * tab shows: in IVF / IUI treatment or in pregnancy.
 */
export function isPageVisible(profile: PhaseProfile, page: AlphiPage, text = ''): boolean {
  if (page === 'pregnancy' && !text) return profile.middleView === 'treatment' || profile.middleView === 'pregnancy';
  const mod = pageModule(page, text);
  return mod === null || isModuleVisible(profile, mod);
}

/** The module a draft would save into or open, read from its kind and the user's words. */
export function draftModule(draft: PendingDraft, text = ''): PhaseModule | null {
  switch (draft.kind) {
    case 'period':
      return 'fertility';
    case 'vaccine':
      return 'children';
    case 'manage':
      // Changing or deleting a period log is the Periods module's
      return draft.manage?.target === 'period' ? 'fertility' : null;
    case 'redirect':
      return draft.redirect ? pageModule(draft.redirect.page, text) : null;
    case 'dailyLog':
      // Baby kicks are a pregnancy log; sleep and water are for everyone
      return draft.dailyLog && String(draft.dailyLog.kickCount || '').trim() && !draft.dailyLog.sleepHours && !draft.dailyLog.waterGlasses
        ? 'pregnancy'
        : null;
    default:
      return null;
  }
}

/** The first hidden module the drafts would touch, or null when all of them are allowed. */
export function hiddenModuleFor(drafts: PendingDraft[], profile: PhaseProfile, text = ''): PhaseModule | null {
  for (const d of drafts) {
    const mod = draftModule(d, text);
    if (mod && !isModuleVisible(profile, mod)) return mod;
  }
  return null;
}

/**
 * The hidden module a quick answer would read from, or null. A child's vaccines need the Child
 * module; period predictions need a stage that tracks periods (pregnancy and IVF / IUI explain
 * that predictions are paused, so they still answer).
 */
export function hiddenModuleForIntent(intent: InstantIntent | null, profile: PhaseProfile): PhaseModule | null {
  if (intent === 'vaccineDue' && !isModuleVisible(profile, 'children')) return 'children';
  if (intent === 'nextPeriod' && profile.middleView === null) return 'fertility';
  return null;
}

/** Record lookups the AI model may not use for her stage (the same rule as the quick answers). */
export function hiddenTools(profile: PhaseProfile): string[] {
  const out: string[] = [];
  if (!isModuleVisible(profile, 'children')) out.push('getChildSummary');
  if (profile.middleView === null) out.push('getCycleSummary');
  return out;
}

const MODULE_NAME: Record<PhaseModule, 'tr_modFertility' | 'tr_modIvf' | 'tr_modIui' | 'tr_modPregnancy' | 'tr_modChildren'> = {
  fertility: 'tr_modFertility',
  ivf: 'tr_modIvf',
  iui: 'tr_modIui',
  pregnancy: 'tr_modPregnancy',
  children: 'tr_modChildren',
};

export function moduleName(lang: Language, mod: PhaseModule): string {
  return t(lang, MODULE_NAME[mod]);
}

/** "IVF is turned off for you... Account > My Phase & Modules." */
export function moduleOffReply(lang: Language, mod: PhaseModule): string {
  return t(lang, 'tr_moduleOff').replace('{module}', moduleName(lang, mod));
}

/**
 * The empty chat's suggestion chips, without the ones for hidden modules. The first ones are
 * answered instantly from her records (instantAnswers.ts) and fit the time of day; the ones that
 * need the AI model follow only when it can run.
 */
export function quickPromptKeys(profile: PhaseProfile, opts: { hour?: number; modelUsable?: boolean } = {}): string[] {
  const { hour = 12, modelUsable = true } = opts;
  const keys: string[] = [];
  // Morning: the day's list; later on: what is next
  keys.push(hour >= 5 && hour < 12 ? 'qpi_today' : 'qpi_nextDose');
  if (profile.stage === 'pregnancy') keys.push('qpi_pregWeek');
  else if (isModuleVisible(profile, 'fertility')) keys.push('qpi_nextPeriod');
  if (isModuleVisible(profile, 'children')) keys.push('qpi_vaccine');
  keys.push('qpi_nextAppt');
  if (modelUsable) {
    if (isModuleVisible(profile, 'fertility')) keys.push('qp_cycles');
    else if (profile.stage === 'pregnancy') keys.push('tr_qpPregnancy');
    else if (profile.middleView === 'treatment') keys.push('tr_qpTreatment');
    keys.push('qp_visit');
  }
  return keys;
}

/** What the on-device model is told about her stage, so it never suggests a hidden page. */
export function phasePromptLine(profile: PhaseProfile): string {
  const stage =
    profile.stage === 'pregnancy'
      ? `pregnant (conceived ${profile.method === 'ivf' ? 'through IVF' : profile.method === 'iui' ? 'through IUI' : 'naturally'})`
      : profile.stage === 'trying'
        ? `trying to conceive ${profile.method === 'ivf' ? 'with IVF' : profile.method === 'iui' ? 'with IUI' : 'naturally'}`
        : profile.stage === 'child_only'
          ? 'using the app only for her child and family medicines'
          : 'tracking her periods';
  const off: string[] = [];
  if (!isModuleVisible(profile, 'fertility')) off.push('Period');
  if (!isModuleVisible(profile, 'pregnancy')) off.push('Pregnancy');
  if (!isModuleVisible(profile, 'ivf')) off.push('IVF');
  if (!isModuleVisible(profile, 'iui')) off.push('IUI');
  if (!isModuleVisible(profile, 'children')) off.push('Children');
  return [
    `STAGE: the user is ${stage}. She ${profile.hasChildren ? 'has' : 'has no'} child records in the app.`,
    off.length
      ? `These parts of the app are turned off for her: ${off.join(', ')}. Never suggest them or their pages. If she asks about one, say it is off and can be turned on in Account > My Phase & Modules.`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}
