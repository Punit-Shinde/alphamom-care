import type { PhaseModule, PhaseProfile } from '@shared/phaseProfile';
import { assignChildOwner, parseTextToDrafts } from '../actions/draftParser';
import type { PendingDraft } from '../actions/draftTypes';
import { isUndo, parseManage, parseOpen } from '../actions/manageParser';
import type { AlphiPage } from '../store';
import type { HealthSnapshot } from '../tools/healthTools';
import { clarifyQuestion, type Clarification } from './clarify';
import { instantAnswer, type InstantAnswer, type InstantContext } from './instantAnswers';
import { hiddenModuleFor } from './phaseGate';
import { routeQuestion } from './router';

/**
 * What Alphi does with one message, in order: a save or change card, "that part of the app is
 * off", an instant answer from her records, a choice for an unclear question, or the model.
 * Everything before "model" works without the AI model. Pure, so the phrase test set runs it.
 */
export type Decision =
  | { type: 'undo' }
  | { type: 'open'; page: AlphiPage }
  | { type: 'drafts'; drafts: PendingDraft[] }
  | { type: 'off'; module: PhaseModule }
  | { type: 'instant'; answer: InstantAnswer }
  | { type: 'clarify'; clarify: Clarification }
  | { type: 'model'; tools: string[] };

export function decideMessage(
  question: string,
  opts: {
    source: 'chat' | 'voice';
    snapshot: HealthSnapshot | null;
    profile: PhaseProfile;
    ctx: InstantContext;
    /** A choice already picked on a clarify card: answer it, never ask again. */
    skipClarify?: boolean;
  }
): Decision {
  const q = question.trim();
  if (isUndo(q)) return { type: 'undo' };
  const page = parseOpen(q);
  if (page) return { type: 'open', page };
  const manage = parseManage(q, opts.ctx.today);
  if (manage) return { type: 'drafts', drafts: [manage] };
  // A child named in the message owns the medicine card ("calpol for Aarav")
  // "add Aarav weight 7.2 kg": a child's growth entry is made on the Children page
  const kids = opts.snapshot?.children ?? [];
  if (
    /\b(?:weight|height|length|kg|kgs|cm|wajan|vajan)\b|वजन|लंबाई|उंची/i.test(q) &&
    kids.some((c) => c.name && new RegExp(`(?:^|\\s)${c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\s|$|'|,)`, 'i').test(q))
  ) {
    return { type: 'drafts', drafts: [{ id: `gr${Date.now().toString(36)}`, kind: 'redirect', status: 'pending', source: opts.source, redirect: { page: 'children' } }] };
  }
  const drafts = assignChildOwner(parseTextToDrafts(q, opts.source, opts.ctx.today), q, opts.snapshot?.children ?? []);
  const off = hiddenModuleFor(drafts, opts.profile, q);
  if (off) return { type: 'off', module: off };
  if (drafts.length) return { type: 'drafts', drafts };
  if (opts.snapshot) {
    const answer = instantAnswer(q, opts.snapshot, opts.ctx);
    if (answer) return { type: 'instant', answer };
    if (!opts.skipClarify) {
      const clarify = clarifyQuestion(q, opts.snapshot, opts.ctx.lang, opts.ctx.today, opts.profile);
      if (clarify) return { type: 'clarify', clarify };
    }
  }
  return { type: 'model', tools: routeQuestion(q, opts.snapshot ?? undefined).map((c) => c.name) };
}
