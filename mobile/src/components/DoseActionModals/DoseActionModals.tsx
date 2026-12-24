import React from 'react';
import type { Language } from '../../i18n/translations';
import { LateTakenModal } from './LateTakenModal';
import { ReasonModal, type SkipOpts } from './ReasonModal';
import { SnoozeModal } from './SnoozeModal';

/**
 * The dialogs behind "Skip", "Missed", "Snooze" and "Taken" (on a skipped or missed dose) on any
 * dose card.
 */
export function DoseActionModals({
  lang,
  skipTarget,
  missedTarget,
  snoozeTarget,
  lateTakenTarget,
  onCloseSkip,
  onCloseMissed,
  onCloseSnooze,
  onCloseLateTaken,
  onConfirmSkip,
  onConfirmMissed,
  onConfirmSnooze,
  onConfirmLateTaken,
}: {
  lang: Language;
  skipTarget: any | null;
  missedTarget?: any | null;
  snoozeTarget: any | null;
  lateTakenTarget?: any | null;
  onCloseSkip: () => void;
  onCloseMissed?: () => void;
  onCloseSnooze: () => void;
  onCloseLateTaken?: () => void;
  onConfirmSkip: (dose: any, reason: string, opts?: SkipOpts) => void | Promise<void>;
  onConfirmMissed?: (dose: any, reason: string) => void | Promise<void>;
  onConfirmSnooze: (dose: any, minutes: number) => void | Promise<void>;
  /** takenAt: when she says she took it (ISO), from the late-taken choices */
  onConfirmLateTaken?: (dose: any, takenAt?: string) => void | Promise<void>;
}) {
  const reasonMode: 'skip' | 'missed' | null = skipTarget ? 'skip' : missedTarget ? 'missed' : null;
  return (
    <>
      <ReasonModal
        lang={lang}
        mode={reasonMode}
        target={skipTarget || missedTarget || null}
        onClose={() => (reasonMode === 'missed' ? onCloseMissed?.() : onCloseSkip())}
        onConfirmSkip={onConfirmSkip}
        onConfirmMissed={onConfirmMissed}
      />
      <SnoozeModal lang={lang} target={snoozeTarget} onClose={onCloseSnooze} onConfirm={onConfirmSnooze} />
      <LateTakenModal
        lang={lang}
        target={lateTakenTarget ?? null}
        onClose={() => onCloseLateTaken?.()}
        onConfirm={(dose, takenAt) => onConfirmLateTaken?.(dose, takenAt)}
      />
    </>
  );
}
