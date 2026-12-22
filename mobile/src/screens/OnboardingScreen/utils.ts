import type { Ionicons } from '@expo/vector-icons';
import { CYCLE_LENGTH_RANGE } from '@shared/pregnancyEngine';
import type { ConceptionMethod, Stage } from '@shared/phaseProfile';
import { t, type Language } from '../../i18n/translations';

export const STAGE_OPTIONS: {
  stage: Stage;
  icon: keyof typeof Ionicons.glyphMap;
  title: 'stagePeriodTitle' | 'stageTryingTitle' | 'stagePregnancyTitle' | 'stageChildTitle';
  sub: 'stagePeriodSub' | 'stageTryingSub' | 'stagePregnancySub' | 'stageChildSub';
}[] = [
  { stage: 'period', icon: 'water-outline', title: 'stagePeriodTitle', sub: 'stagePeriodSub' },
  { stage: 'trying', icon: 'heart-outline', title: 'stageTryingTitle', sub: 'stageTryingSub' },
  { stage: 'pregnancy', icon: 'flower-outline', title: 'stagePregnancyTitle', sub: 'stagePregnancySub' },
  { stage: 'child_only', icon: 'happy-outline', title: 'stageChildTitle', sub: 'stageChildSub' },
];

export const METHOD_KEYS: Record<ConceptionMethod, 'methodNatural' | 'methodIvf' | 'methodIui'> = {
  natural: 'methodNatural',
  ivf: 'methodIvf',
  iui: 'methodIui',
};

/** Stages where she says how she is trying / how she conceived. */
export const stageHasMethod = (stage: Stage) => stage === 'trying' || stage === 'pregnancy';

/** "Trying to conceive · IVF": the stage and, where it applies, the method. */
export function phaseLabel(lang: Language, stage: Stage, method: ConceptionMethod | null | undefined): string {
  const opt = STAGE_OPTIONS.find((o) => o.stage === stage) ?? STAGE_OPTIONS[0];
  const title = t(lang, opt.title);
  return stageHasMethod(stage) && method ? `${title} · ${t(lang, METHOD_KEYS[method])}` : title;
}

export const CYCLE_PRESETS = [28, 32] as const;

/** A custom cycle length she typed, or null when it is not a whole number in the app's range. */
export function parseCycleLength(text: string): number | null {
  const n = /^\d+$/.test(text.trim()) ? Number(text.trim()) : NaN;
  return n >= CYCLE_LENGTH_RANGE.min && n <= CYCLE_LENGTH_RANGE.max ? n : null;
}
