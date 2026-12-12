import { getTodayIstDate } from '../../offline/dateUtils';
import { executeToolSafely, HEALTH_TOOL_SCHEMAS, type HealthSnapshot } from '../tools/healthTools';
import { routeQuestion } from './router';

/**
 * Runs one chat turn against the on-device model:
 *   native mode: the model asks for tools, the app runs them (max 3 rounds), the model answers.
 *   routed mode: the app picks tools from the question and sends the model the results.
 * The model never computes numbers: every figure comes from healthTools.
 */

export const MAX_TOOL_ROUNDS = 3;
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
  onText(fullText: string): void;
  onActivity(a: 'thinking' | 'streaming' | 'none'): void;
}

export interface TurnResult {
  text: string;
  toolsUsed: string[];
  cancelled: boolean;
  error: string | null;
}

export function buildSystemPrompt(today: string, replyLanguage: string, routed: boolean): string {
  return [
    'You are AlphaMom Care AI, a private health tracking assistant that runs offline on the user\'s phone.',
    `Today is ${today}.`,
    'RULES:',
    routed
      ? '1. Each question comes with DATA computed from the user\'s own records. Use only that DATA for numbers and dates. Never calculate dates, averages or percentages yourself.'
      : '1. Never compute dates, cycle averages or medication percentages yourself. Always call the provided tools first.',
    '2. Only cite facts, dates and numbers from the tool results. If there is no data, say it has not been logged yet.',
    '3. Answer in 2 to 6 short bullet points. Be warm and plain.',
    '4. MEDICAL SAFETY: you are not a doctor. Never diagnose, never judge whether a pregnancy is viable, never suggest changing a medicine or dose. When something looks unusual, suggest a question to ask their doctor.',
    `5. ${replyLanguage}`,
  ].join('\n');
}

/** Removes reasoning blocks some small models emit even with thinking off. */
export function cleanModelText(text: string): string {
  return text.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').replace(/^\s+/, '');
}

export class CareChatSession {
  private sessionId: string | null = null;
  private busy = false;
  private unsubscribe: (() => void) | null = null;
  private handlers: Partial<EngineEvents> = {};

  constructor(
    private engine: ChatEngine,
    private opts: {
      toolMode: 'native' | 'routed';
      replyLanguage: string;
      loadSnapshot: () => Promise<HealthSnapshot>;
      today?: () => string;
    }
  ) {}

  private today() {
    return this.opts.today ? this.opts.today() : getTodayIstDate();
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
    this.sessionId = await this.engine.createSession({
      systemPrompt: buildSystemPrompt(this.today(), this.opts.replyLanguage, routed),
      toolsJson: routed ? '[]' : JSON.stringify(HEALTH_TOOL_SCHEMAS),
      temperature: 0.2,
      topK: 40,
      topP: 0.95,
    });
    return this.sessionId;
  }

  isBusy() {
    return this.busy;
  }

  async send(question: string, cb: TurnCallbacks): Promise<TurnResult> {
    if (this.busy) return { text: '', toolsUsed: [], cancelled: false, error: 'busy' };
    this.busy = true;
    const toolsUsed: string[] = [];
    let text = '';
    let rounds = 0;
    let snapshot: HealthSnapshot | null = null;
    const getSnapshot = async () => (snapshot ??= await this.opts.loadSnapshot());

    try {
      const id = await this.ensureSession();
      return await new Promise<TurnResult>((resolve) => {
        let settled = false;
        const done = (r: Omit<TurnResult, 'toolsUsed'>) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          this.handlers = {};
          cb.onActivity('none');
          resolve({ ...r, toolsUsed });
        };
        const timer = setTimeout(() => {
          void this.engine.cancelGeneration(id).catch(() => undefined);
          done({ text: cleanModelText(text), cancelled: false, error: 'timeout' });
        }, TURN_TIMEOUT_MS);

        this.handlers = {
          onToken: (_id, t) => {
            if (!text) cb.onActivity('streaming');
            text += t;
            cb.onText(cleanModelText(text));
          },
          onToolCalls: (_id, calls) => {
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
                      : executeToolSafely(snap, c.name, c.argumentsJson, this.today());
                  return { name: c.name, responseJson };
                });
                await this.engine.sendToolResponses(id, JSON.stringify(responses));
              } catch (e: any) {
                done({ text: cleanModelText(text), cancelled: false, error: e?.message ?? 'tool failed' });
              }
            })();
          },
          onComplete: () => done({ text: cleanModelText(text), cancelled: false, error: null }),
          onError: (_id, message, cancelled) =>
            done({ text: cleanModelText(text), cancelled, error: cancelled ? null : message }),
        };

        cb.onActivity('thinking');
        void (async () => {
          try {
            if (this.opts.toolMode === 'routed') {
              const snap = await getSnapshot();
              const routedCalls = routeQuestion(question, snap);
              const data = routedCalls
                .map((c) => {
                  toolsUsed.push(c.name);
                  return `${c.name}: ${executeToolSafely(snap, c.name, JSON.stringify(c.args), this.today())}`;
                })
                .join('\n');
              await this.engine.sendMessage(id, `QUESTION: ${question}\n\nDATA:\n${data}`);
            } else {
              await this.engine.sendMessage(id, question);
            }
          } catch (e: any) {
            done({ text: '', cancelled: false, error: e?.message ?? 'send failed' });
          }
        })();
      });
    } catch (e: any) {
      cb.onActivity('none');
      return { text: '', toolsUsed, cancelled: false, error: e?.message ?? 'session failed' };
    } finally {
      this.busy = false;
    }
  }

  async cancel() {
    if (this.sessionId) await this.engine.cancelGeneration(this.sessionId).catch(() => undefined);
  }

  /** Ends the conversation; the next send starts a fresh one (clears the model's memory). */
  async reset() {
    const id = this.sessionId;
    this.sessionId = null;
    this.handlers = {};
    if (id) await this.engine.destroySession(id).catch(() => undefined);
  }

  async dispose() {
    await this.reset();
    this.unsubscribe?.();
    this.unsubscribe = null;
  }
}
