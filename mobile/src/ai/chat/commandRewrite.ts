import { commandShapes } from '../actions/registry';
import type { ChatEngine } from './orchestrator';

/**
 * Model help when the patterns miss: "I'll be taking iron twice from Monday" has no command
 * word the parser knows, but is clearly something to save. The model rewrites it into one plain
 * English command ("add iron twice daily from monday"), and the normal parser builds the same
 * confirm card from that. The model never saves anything itself; nothing is saved without her tap.
 */

/** Sounds like something to save or change, not a question. Only these go to the model for a rewrite. */
const ACTION_HINT =
  /\b(?:i(?:'ll| will| am going to|'m going to| need to| have to| should)?\s+(?:be\s+)?(?:taking|take|start(?:ing)?|begin)|start(?:ing)?\s+(?:on|from)|from\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|today)|doctor\s+(?:said|told|asked|prescribed|gave)|prescribed|(?:put|keep)\s+me\s+on|remember\s+(?:that|to)|lena hai|leni hai|shuru karna)\b|लेना है|लेनी है|शुरू करना|घ्यायच|सुरू करायच/i;
const QUESTION = /[?？]\s*$|^(?:what|when|why|how|which|who|is|are|can|should|do|does|will|kya|kab|kaise|kyun)\b/i;

export function soundsLikeAction(text: string): boolean {
  const q = text.trim();
  return q.length >= 6 && q.length <= 240 && !QUESTION.test(q) && ACTION_HINT.test(q);
}

const SYSTEM = `You turn one message from a mother using a health app into ONE short English command the app understands, or NONE.
Commands look like these:
${commandShapes()}
Keep medicine names, numbers, dates and times exactly as she said them. Translate Hindi, Marathi and Hinglish.
If it is a question or not something to save or change, answer NONE.
Answer with the command only, one line, no quotes, no explanation.`;

/**
 * Asks the model for the command; '' when it says NONE, fails, takes too long or Stop is pressed
 * (signal): Stop ends the wait at once and cancels the model's work.
 */
export async function rewriteAsCommand(engine: ChatEngine, text: string, today: string, timeoutMs = 20000, signal?: AbortSignal): Promise<string> {
  if (signal?.aborted) return '';
  let sessionId = '';
  let out = '';
  let unsub: (() => void) | null = null;
  let stopped = false;
  let wake: (() => void) | null = null;
  const onAbort = () => {
    stopped = true;
    if (sessionId) void engine.cancelGeneration(sessionId).catch(() => {});
    (wake as (() => void) | null)?.();
  };
  signal?.addEventListener('abort', onAbort);
  try {
    const done = new Promise<void>((resolve) => {
      unsub = engine.subscribe({
        onToken: (id, t) => {
          if (id === sessionId) out += t;
        },
        onToolCalls: () => {},
        onComplete: (id) => id === sessionId && resolve(),
        onError: (id) => id === sessionId && resolve(),
      });
    });
    const aborted = new Promise<void>((r) => (wake = r));
    sessionId = await engine.createSession({
      systemPrompt: `${SYSTEM}\nToday is ${today}.`,
      toolsJson: '[]',
      temperature: 0,
      topK: 1,
      topP: 1,
    });
    if (stopped) return '';
    await engine.sendMessage(sessionId, text);
    let timer: ReturnType<typeof setTimeout> | null = null;
    await Promise.race([done, aborted, new Promise<void>((r) => (timer = setTimeout(r, timeoutMs)))]);
    if (timer) clearTimeout(timer);
    if (stopped) return '';
  } catch {
    out = '';
  } finally {
    signal?.removeEventListener('abort', onAbort);
    (unsub as (() => void) | null)?.();
    if (sessionId) await engine.destroySession(sessionId).catch(() => {});
  }
  const line = out.replace(/<[^>]+>/g, '').split('\n').map((l) => l.trim()).find(Boolean) ?? '';
  const cmd = line.replace(/^["'`]+|["'`]+$/g, '').replace(/^(?:command|answer)\s*:\s*/i, '').trim();
  if (!cmd || /^none\b/i.test(cmd) || cmd.length > 200) return '';
  return cmd;
}
