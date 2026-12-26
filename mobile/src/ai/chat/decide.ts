import type { PhaseModule, PhaseProfile } from '@shared/phaseProfile';
import { assignChildOwner, parseTextToDrafts } from '../actions/draftParser';
import type { PendingDraft } from '../actions/draftTypes';
import { isUndo, parseManage, parseOpen } from '../actions/manageParser';
import type { AlphiPage } from '../store';
import type { HealthSnapshot } from '../tools/healthTools';
import { clarifyQuestion, type Clarification } from './clarify';
import { instantAnswer, instantIntent, type InstantAnswer, type InstantContext } from './instantAnswers';
import { hiddenModuleFor, hiddenModuleForIntent } from './phaseGate';
import { routeQuestion } from './router';
import { isDoseChangeQuestion, urgentKind, type UrgentKind } from './safety';

/**
 * What Alphi does with one message, in order: danger signs (doctor now), a question about
 * changing a dose (ask your doctor), a greeting or thanks, a save or change card, "that part of the app is
 * off", an instant answer from her records, a choice for an unclear question, or the model.
 * Everything before "model" works without the AI model. Pure, so the phrase test set runs it.
 */
export type Decision =
  | { type: 'urgent'; kind: UrgentKind }
  | { type: 'dose' }
  | { type: 'smalltalk'; key: SmallTalkKey }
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
    /** The message comes right after an Alphi reply: "yes", "why?" are follow-ups, not new topics. */
    followUp?: boolean;
  }
): Decision {
  const q = question.trim();
  // Danger signs come before everything: no card, no model, the same answer every time
  const urgent = urgentKind(q);
  if (urgent) return { type: 'urgent', kind: urgent };
  if (isDoseChangeQuestion(q)) return { type: 'dose' };
  const small = smallTalk(q);
  if (small) return { type: 'smalltalk', key: small };
  if (isUndo(q)) return { type: 'undo' };
  const page = parseOpen(q);
  if (page) return { type: 'open', page };
  const manage = parseManage(q, opts.ctx.today);
  if (manage) {
    // A hidden module saves nothing, deletes and changes included
    const offManage = hiddenModuleFor([manage], opts.profile, q);
    if (offManage) return { type: 'off', module: offManage };
    return { type: 'drafts', drafts: [manage] };
  }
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
  // A quick question about a hidden module ("next vaccine?" with Child off) gets the "turned off" reply
  const offInstant = hiddenModuleForIntent(instantIntent(q), opts.profile);
  if (offInstant) return { type: 'off', module: offInstant };
  if (opts.snapshot) {
    const answer = instantAnswer(q, opts.snapshot, opts.ctx);
    if (answer) return { type: 'instant', answer };
    if (!opts.skipClarify) {
      const clarify = clarifyQuestion(q, opts.snapshot, opts.ctx.lang, opts.ctx.today, opts.profile, opts.followUp);
      if (clarify) return { type: 'clarify', clarify };
    }
  }
  return { type: 'model', tools: routeQuestion(q, opts.snapshot ?? undefined).map((c) => c.name) };
}

export type SmallTalkKey = 'ch_hi' | 'ch_thanks' | 'ch_ok';

const HI = /^(?:hi+|hello+|hey+|hai|namaste|namaskar|good (?:morning|afternoon|evening)|नमस्ते|नमस्कार|हाय|हॅलो|हेलो)(?:\s+(?:alphi|there|ji))?[\s!.,]*$/i;
const THANKS =
  /^(?:(?:thanks|thank you|thank u|thx|ty|dhanyavaad|dhanyavad|dhanyawad|shukriya|धन्यवाद|शुक्रिया|थैंक्यू|थँक्यू|थँक यू)(?:\s+(?:so much|a lot|alphi|ji))*[\s!.,]*)+$/i;
const OK = /^(?:ok+|okay|okey|k|cool|great|nice|fine|got it|alright|all right|theek hai|thik hai|accha|achha|acha|ठीक है|अच्छा|ओके|बरं|बर|ठीक आहे)[\s!.,]*$/i;

/** A greeting, a thank-you or an "ok" on its own: a short friendly reply, no model needed. */
export function smallTalk(text: string): SmallTalkKey | null {
  const q = text.trim();
  if (HI.test(q)) return 'ch_hi';
  if (THANKS.test(q)) return 'ch_thanks';
  if (OK.test(q)) return 'ch_ok';
  return null;
}
