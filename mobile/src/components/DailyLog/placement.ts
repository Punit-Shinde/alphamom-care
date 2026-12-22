import type { PhaseProfile } from '@shared/phaseProfile';

/**
 * Where + Log shows the home pregnancy test (PHASES-BRIEF.md, Stage changes): up front while
 * trying naturally, under "More" while only tracking periods, not at all otherwise.
 */
export function pregnancyTestPlacement(profile: PhaseProfile): 'prominent' | 'more' | 'hidden' {
  if (profile.stage === 'trying' && profile.method === 'natural') return 'prominent';
  if (profile.stage === 'period') return 'more';
  return 'hidden';
}
