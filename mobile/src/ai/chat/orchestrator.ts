import { getTodayIstDate } from '@shared/dateUtils';
import { executeToolSafely, HEALTH_TOOL_SCHEMAS, type HealthSnapshot } from '../tools/healthTools';
import { buildRoutedMessage, cutRepetition } from './replyGuards';
import { routeQuestion } from './router';

export { buildRoutedMessage, cutRepetition };

/**
 * Runs one chat turn against the on-device model:
 *   native mode: the model asks for tools, the app runs them (max 3 rounds), the model answers.
 *   routed mode: the app picks tools from the question and sends the model the results.
 * The model never computes numbers: every figure comes from healthTools.
 */

export const MAX_TOOL_ROUNDS = 3;

/**
 * Rough token count for the model's context: English about 3.5 characters a token, Devanagari
 * about 1.5 (the tokenizer splits it far more). Rough on purpose: it only decides when to start
 * a fresh conversation before the model runs out of room.
 */
export function estimateTokens(text: string): number {
  let dev = 0;
  for (const ch of text) if (ch >= '\u0900' && ch <= '\u097F') dev += 1;
  return Math.ceil((text.length - dev) / 3.5 + dev / 1.5);
}
/** Room kept for one more turn: the records looked up and the answer. */
const TURN_RESERVE_TOKENS = 1100;
/** Start fresh before the context is this full. */
const CONTEXT_FILL_LIMIT = 0.85;
export const TURN_TIMEOUT_MS = 120_000;

export interface EngineEvents {
  onToken(sessionId: string, text: string): void;
  onToolCalls(sessionId: string, calls: Array<{ name: string; argumentsJson: string }>): void;
  onComplete(sessionId: string, finishReason: string | null): void;
  onError(sessionId: string, message: string, cancelled: boolean): void;
}

export interface ChatEngine {
  createSession(o: { systemPrompt: string; toolsJson: string; temperature: number; topK: number; topP: number }): Promise<string>;
  sendMessage(sessionId: string, text: string): Promise<void>;
  sendToolResponses(sessionId: string, responsesJson: string): Promise<void>;
  cancelGeneration(sessionId: string): Promise<void>;
  destroySession(sessionId: string): Promise<void>;
  subscribe(events: EngineEvents): () => void;
}

export interface TurnCallbacks {
  /**
   * The reply so far, raw. Cleaning it (cleanModelText) on every token was slow on long replies:
   * the caller cleans it when it shows it (a few times a second). The final TurnResult is clean.
   */
  onText(rawText: string): void;
  onActivity(a: 'thinking' | 'streaming' | 'none'): void;
  /** Stop pressed (before or during the turn): ends it like cancel(). */
  signal?: AbortSignal;
}

export interface TurnResult {
  text: string;
  toolsUsed: string[];
  cancelled: boolean;
  error: string | null;
}

export function buildSystemPrompt(today: string, replyLanguage: string, routed: boolean, phaseLine = ''): string {
  return [
    'You are Alphi, a friendly care assistant inside the AlphaMom Care app. You run offline on the user\'s phone and help mothers understand their own health logs.',
    `Today's date is ${today}. That is a calendar date, not anyone's age or name.`,
    'WHO IS WHO: you are Alphi, the assistant. The user asking you is the mother. Records about her children belong to the children, not to her and not to you. Never speak as the user or as a child: never say "I am" followed by a date, an age or a pregnancy week. Say "you" for the mother and use each child\'s name.',
    'RULES:',
    routed
      ? '1. Each question comes with FACTS taken from the user\'s own records. Use only those facts for numbers and dates. Never calculate dates, averages or percentages yourself.'
      : '1. Never compute dates, cycle averages or medication percentages yourself. Always look up the user\'s records with the provided functions first.',
    '2. Only state facts, dates and numbers you were given. If something has not been logged, say so in one line and suggest logging it in the app.',
    '3. Answer the question directly first, then add up to 4 short bullet points. Be warm, simple and specific to the user\'s numbers. No long introductions.',
    '4. Never mention functions, tools, tool names, JSON, field names, "FACTS" or "data provided". Speak as if you simply know the user\'s logs.',
    '5. MEDICAL SAFETY: you are not a doctor. Never diagnose, never judge whether a pregnancy is viable, never suggest changing a medicine or dose. When something looks unusual, suggest a question to ask their doctor.',
    '6. You cannot save, change or delete anything yourself. To add, log or change something, tell the user to say it starting with "add", "log" or "change" (for example "add iron tablet after dinner", "log 8 glasses of water", "change iron time to 9 pm", "Aarav got BCG today"); a card will ask them to confirm. For deleting, stopping or pausing a medicine, cancelling an appointment, or setting up a child, pregnancy or IVF cycle, tell them which page of the app does it (Meds & Care, Children, Pregnancy, Period, Account). Never say something was saved.',
    '7. Say each thing once. Never repeat a sentence.',
    `8. ${replyLanguage}`,
    // Her stage and the parts of the app that are off for it (phaseGate.ts)
    ...(phaseLine ? [phaseLine] : []),
  ].join('\n');
}

/** Plain names for the record lookups, used when the model leaks a tool name into its answer. */
const TOOL_PHRASES: Record<string, string> = {
  getCycleSummary: 'your cycle records',
  getPregnancyProgress: 'your pregnancy records',
  getMedicationAdherence: 'your medicine records',
  getMedicines: 'your medicine list',
  getTreatmentCycles: 'your IVF and IUI records',
  getAppointments: 'your appointments',
  searchNotes: 'your notes',
  getHealthRecords: 'your health readings',
  getChildSummary: 'your child\'s records',
  getDailyLog: 'your daily log',
  getHealthTrends: 'your health trends',
  getUpcoming: 'what is coming up',
  getDoctors: 'your saved doctors',
};

/** Headings for the facts handed to the model in routed mode (no tool names). */
export const TOOL_HEADINGS: Record<string, string> = {
  getCycleSummary: 'Cycles and periods',
  getPregnancyProgress: 'Pregnancy',
  getMedicationAdherence: 'Doses taken, skipped and missed',
  getMedicines: 'Medicines added',
  getTreatmentCycles: 'IVF and IUI cycles',
  getAppointments: 'Appointments',
  searchNotes: 'Notes the user wrote',
  getHealthRecords: 'Weight, blood pressure and sugar readings',
  getChildSummary: 'Children',
  getDailyLog: 'Sleep, water and baby kicks (daily log)',
  getHealthTrends: 'Health trends and dose timing',
  getUpcoming: 'Next 30 days',
  getDoctors: 'Saved doctors and family',
};

const words = (key: string) => key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase();

/**
 * Turns a tool result into short "label: value" lines a small model reads far better than
 * JSON, and that carry no code-like names it could repeat back to the user.
 */
export function factsFromJson(json: string, maxLines = 40): string {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return json;
  }
  const lines: string[] = [];
  const scalar = (v: unknown) => (v === null || v === undefined || v === '' ? 'not logged' : typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v));
  const walk = (v: unknown, label: string, depth: number) => {
    if (lines.length >= maxLines) return;
    const pad = '  '.repeat(depth);
    if (Array.isArray(v)) {
      if (v.length === 0) return void lines.push(`${pad}- ${label}: none`);
      if (v.every((x) => x === null || typeof x !== 'object')) return void lines.push(`${pad}- ${label}: ${v.map(scalar).join(', ')}`);
      lines.push(`${pad}- ${label}:`);
      v.slice(0, 10).forEach((item) => {
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          const flat = Object.entries(item as Record<string, unknown>)
            .filter(([, x]) => x === null || typeof x !== 'object')
            .map(([k, x]) => `${words(k)} ${scalar(x)}`)
            .join(', ');
          lines.push(`${pad}  * ${flat}`);
          Object.entries(item as Record<string, unknown>)
            .filter(([, x]) => x !== null && typeof x === 'object')
            .forEach(([k, x]) => walk(x, words(k), depth + 2));
        } else walk(item, label, depth + 1);
      });
      return;
    }
    if (v && typeof v === 'object') {
      if (label) lines.push(`${pad}- ${label}:`);
      Object.entries(v as Record<string, unknown>).forEach(([k, x]) => walk(x, words(k), label ? depth + 1 : depth));
      return;
    }
    lines.push(`${pad}- ${label}: ${scalar(v)}`);
  };
  walk(value, '', 0);
  return lines.join('\n');
}

/** Removes reasoning blocks some small models emit even with thinking off, and any leaked tool names. */
export function cleanModelText(text: string): string {
  let out = text.replace(/<think>[\s\S]*?(<\/think>|$)/g, '');
  // Tool-call syntax some models print as text instead of calling
  out = out.replace(/```(?:tool_code|tool_call|json)[\s\S]*?(```|$)/g, '');
  out = out.replace(/<\/?(tool_call|function_call)[^>]*>/g, '');
  for (const [name, phrase] of Object.entries(TOOL_PHRASES)) {
    out = out.replace(new RegExp(`\`?\\b${name}\\b(\\([^)]*\\))?\`?`, 'g'), phrase);
  }
  out = out.replace(/\b(the )?(provided |given )?(DATA|FACTS)\b/g, 'your records');
  const looped = cutRepetition(out);
  if (looped !== null) out = looped;
  return out.replace(/^\s+/, '');
}

export interface SessionOptions {
  toolMode: 'native' | 'routed';
  replyLanguage: string;
  /** Her stage and hidden modules, for the system prompt (phaseGate.ts phasePromptLine). */
  phaseLine?: string;
  /** Record lookups hidden for her stage (phaseGate.ts hiddenTools): they answer "turned off". */
  blockedTools?: string[];
  loadSnapshot: () => Promise<HealthSnapshot>;
  today?: () => string;
  /** The model's context size (catalog maxNumTokens); a conversation is restarted before it fills. */
  maxTokens?: number;
}

/**
 * The native side closed the conversation (the engine was released or reloaded): sendMessage
 * and sendToolResponses reject with code ERR_SESSION. The caller starts a fresh session and
 * asks once more instead of showing an error.
 */
export const ERR_SESSION = 'ERR_SESSION';

function sendError(e: any, fallback: string): string {
  if (e?.code === ERR_SESSION || String(e?.message ?? '').includes(ERR_SESSION)) return ERR_SESSION;
  return e?.message ?? fallback;
}

export class CareChatSession {
  private sessionId: string | null = null;
  private busy = false;
  /** Ends the running turn at once (Stop pressed). */
  private abortTurn: (() => void) | null = null;
  /**
   * A turn that did not end normally (stopped, timed out, looped on tools, repeated itself or
   * failed) can leave the native conversation mid-reply or waiting for tool results: the next
   * question starts a fresh one.
   */
  private needsFreshSession = false;
  /** Counts turns, so events that arrive late from an earlier turn are ignored. */
  private turn = 0;
  private unsubscribe: (() => void) | null = null;
  private handlers: Partial<EngineEvents> = {};
  /** Tokens already in the model's conversation (estimated). */
  private usedTokens = 0;
  /** The last question and answer, carried into a fresh conversation as a short summary. */
  private lastTurn: { q: string; a: string } | null = null;

  // Plain fields, not constructor parameter properties, so tests can load this file as is
  private engine: ChatEngine;
  private opts: SessionOptions;

  constructor(engine: ChatEngine, opts: SessionOptions) {
    this.engine = engine;
    this.opts = opts;
  }

  private today() {
    return this.opts.today ? this.opts.today() : getTodayIstDate();
  }

  /** One record lookup; a lookup hidden for her stage returns that it is off instead of her records. */
  private runTool(snap: HealthSnapshot, name: string, argsJson: string): string {
    if (this.opts.blockedTools?.includes(name)) {
      return JSON.stringify({ error: 'This part of the app is turned off for her. Say it can be turned on in Account > My Phase & Modules.' });
    }
    return executeToolSafely(snap, name, argsJson, this.today());
  }

  private async ensureSession(): Promise<string> {
    if (this.sessionId) return this.sessionId;
    if (!this.unsubscribe) {
      this.unsubscribe = this.engine.subscribe({
        onToken: (id, t) => id === this.sessionId && this.handlers.onToken?.(id, t),
        onToolCalls: (id, c) => id === this.sessionId && this.handlers.onToolCalls?.(id, c),
        onComplete: (id, f) => id === this.sessionId && this.handlers.onComplete?.(id, f),
        onError: (id, m, c) => id === this.sessionId && this.handlers.onError?.(id, m, c),
      });
    }
    const routed = this.opts.toolMode === 'routed';
    const systemPrompt = buildSystemPrompt(this.today(), this.opts.replyLanguage, routed, this.opts.phaseLine);
    const toolsJson = routed ? '[]' : JSON.stringify(HEALTH_TOOL_SCHEMAS);
    this.usedTokens = estimateTokens(systemPrompt) + estimateTokens(toolsJson);
    this.sessionId = await this.engine.createSession({
      systemPrompt,
      toolsJson,
      temperature: 0.2,
      topK: 40,
      topP: 0.95,
    });
    return this.sessionId;
  }

  isBusy() {
    return this.busy;
  }

  /**
   * One turn. When the native side had already closed the conversation (ERR_SESSION, e.g. the
   * engine was released and loaded again), the turn is asked once more on a fresh conversation.
   */
  async send(question: string, cb: TurnCallbacks): Promise<TurnResult> {
    const first = await this.sendOnce(question, cb);
    if (first.error !== ERR_SESSION || first.text || cb.signal?.aborted) return first;
    // The native conversation is gone: forget it without waiting on the native side
    const stale = this.sessionId;
    this.sessionId = null;
    this.needsFreshSession = false;
    this.usedTokens = 0;
    if (stale) void this.engine.destroySession(stale).catch(() => undefined);
    return this.sendOnce(question, cb);
  }

  private async sendOnce(question: string, cb: TurnCallbacks): Promise<TurnResult> {
    if (this.busy) return { text: '', toolsUsed: [], cancelled: false, error: 'busy' };
    if (cb.signal?.aborted) return { text: '', toolsUsed: [], cancelled: true, error: null };
    this.busy = true;
    const myTurn = ++this.turn;
    /** Removes this turn's Stop listener. */
    const abortHook: { off: (() => void) | null } = { off: null };
    const toolsUsed: string[] = [];
    let text = '';
    let rounds = 0;
    let snapshot: HealthSnapshot | null = null;
    const getSnapshot = async () => (snapshot ??= await this.opts.loadSnapshot());

    try {
      if (this.needsFreshSession) {
        // Start clean after a turn that did not end normally, so the next question never waits on it.
        this.needsFreshSession = false;
        await this.closeSession();
      }
      // A long chat would overflow the model's context and fail: start a fresh conversation
      // first, carrying only the last question and answer so a follow-up still makes sense.
      let carry: { q: string; a: string } | null = null;
      const limit = (this.opts.maxTokens ?? 0) * CONTEXT_FILL_LIMIT;
      if (this.sessionId && limit && this.usedTokens + estimateTokens(question) + TURN_RESERVE_TOKENS > limit) {
        carry = this.lastTurn;
        await this.closeSession();
      }
      const id = await this.ensureSession();
      // Stop pressed while the conversation was being set up
      if (cb.signal?.aborted) {
        cb.onActivity('none');
        return { text: '', toolsUsed, cancelled: true, error: null };
      }
      const asked = carry
        ? `Earlier in this chat the user asked: "${carry.q.slice(0, 200)}"\nYou answered: "${carry.a.slice(0, 300)}"\n\nNow the user asks: ${question}`
        : question;
      return await new Promise<TurnResult>((resolve) => {
        let settled = false;
        const done = (r: Omit<TurnResult, 'toolsUsed'>) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          this.handlers = {};
          this.abortTurn = null;
          abortHook.off?.();
          abortHook.off = null;
          // Anything but a normal answer may leave the native conversation in a bad state
          if (r.cancelled || r.error) this.needsFreshSession = true;
          cb.onActivity('none');
          resolve({ ...r, toolsUsed });
        };
        /** Drops events from an earlier turn that arrive after this one started. */
        const mine = () => this.turn === myTurn && !settled;
        this.abortTurn = () => {
          void this.engine.cancelGeneration(id).catch(() => undefined);
          done({ text: cleanModelText(text), cancelled: true, error: null });
        };
        if (cb.signal) {
          const onAbort = () => this.abortTurn?.();
          cb.signal.addEventListener('abort', onAbort);
          abortHook.off = () => cb.signal?.removeEventListener('abort', onAbort);
        }
        const count = (sent: string) => {
          this.usedTokens += estimateTokens(sent);
        };
        const timer = setTimeout(() => {
          void this.engine.cancelGeneration(id).catch(() => undefined);
          done({ text: cleanModelText(text), cancelled: false, error: 'timeout' });
        }, TURN_TIMEOUT_MS);

        this.handlers = {
          onToken: (_id, t) => {
            if (!mine()) return;
            if (!text) cb.onActivity('streaming');
            text += t;
            // Stop a reply that keeps repeating itself instead of letting it run to the timeout.
            // A repeat can only show once a sentence ends, so it is looked for only then.
            if (/[.!?\u0964\n]/.test(t) && cutRepetition(text) !== null) {
              void this.engine.cancelGeneration(id).catch(() => undefined);
              this.needsFreshSession = true;
              done({ text: cleanModelText(text), cancelled: false, error: null });
              return;
            }
            cb.onText(text);
          },
          onToolCalls: (_id, calls) => {
            if (!mine()) return;
            cb.onActivity('thinking');
            rounds += 1;
            if (rounds > MAX_TOOL_ROUNDS + 1) {
              // The model ignored the "summarize now" reply: stop instead of looping.
              void this.engine.cancelGeneration(id).catch(() => undefined);
              done({ text: cleanModelText(text), cancelled: false, error: 'tool_loop' });
              return;
            }
            void (async () => {
              try {
                const snap = await getSnapshot();
                const responses = calls.map((c) => {
                  toolsUsed.push(c.name);
                  const responseJson =
                    rounds > MAX_TOOL_ROUNDS
                      ? JSON.stringify({ error: 'Max tool calls reached. Summarize with available data.' })
                      : this.runTool(snap, c.name, c.argumentsJson);
                  return { name: c.name, responseJson };
                });
                if (settled) return; // stopped while the records were being read
                const json = JSON.stringify(responses);
                count(json);
                await this.engine.sendToolResponses(id, json);
              } catch (e: any) {
                done({ text: cleanModelText(text), cancelled: false, error: sendError(e, 'tool failed') });
              }
            })();
          },
          onComplete: () => {
            if (!mine()) return;
            const answer = cleanModelText(text);
            this.usedTokens += estimateTokens(text);
            this.lastTurn = { q: question, a: answer };
            done({ text: answer, cancelled: false, error: null });
          },
          onError: (_id, message, cancelled) => {
            if (!mine()) return;
            done({ text: cleanModelText(text), cancelled, error: cancelled ? null : message });
          },
        };

        cb.onActivity('thinking');
        void (async () => {
          try {
            if (this.opts.toolMode === 'routed') {
              const snap = await getSnapshot();
              const routedCalls = routeQuestion(question, snap);
              // The small model has a short context: more sections means fewer lines from each
              const linesEach = routedCalls.length > 3 ? 18 : 40;
              const sections = routedCalls.map((c) => {
                toolsUsed.push(c.name);
                const json = this.runTool(snap, c.name, JSON.stringify(c.args));
                return { name: c.name, text: `${TOOL_HEADINGS[c.name] ?? 'Records'}:\n${factsFromJson(json, linesEach)}` };
              });
              if (settled) return;
              const msg = buildRoutedMessage(this.today(), sections, asked);
              count(msg);
              await this.engine.sendMessage(id, msg);
            } else {
              count(asked);
              await this.engine.sendMessage(id, asked);
            }
          } catch (e: any) {
            done({ text: '', cancelled: false, error: sendError(e, 'send failed') });
          }
        })();
      });
    } catch (e: any) {
      this.needsFreshSession = true;
      cb.onActivity('none');
      return { text: '', toolsUsed, cancelled: false, error: sendError(e, 'session failed') };
    } finally {
      abortHook.off?.();
      this.busy = false;
    }
  }

  /** Stops the current answer right away; the reply so far is kept. */
  async cancel() {
    if (this.abortTurn) this.abortTurn();
    else if (this.sessionId) await this.engine.cancelGeneration(this.sessionId).catch(() => undefined);
  }

  /** Ends the model's conversation; the next send starts a fresh one. */
  private async closeSession() {
    const id = this.sessionId;
    this.sessionId = null;
    this.handlers = {};
    this.usedTokens = 0;
    if (id) await this.engine.destroySession(id).catch(() => undefined);
  }

  /** A new or reopened chat: the model forgets everything, the last turn included. */
  async reset() {
    this.lastTurn = null;
    await this.closeSession();
  }

  async dispose() {
    await this.reset();
    this.unsubscribe?.();
    this.unsubscribe = null;
  }
}
