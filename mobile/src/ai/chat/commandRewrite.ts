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

/** Asks the model for the command; '' when it says NONE, fails or takes too long. */
export async function rewriteAsCommand(engine: ChatEngine, text: string, today: string, timeoutMs = 20000): Promise<string> {
  let sessionId = '';
  let out = '';
  let unsub: (() => void) | null = null;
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
    sessionId = await engine.createSession({
      systemPrompt: `${SYSTEM}\nToday is ${today}.`,
      toolsJson: '[]',
      temperature: 0,
      topK: 1,
      topP: 1,
    });
    await engine.sendMessage(sessionId, text);
    let timer: ReturnType<typeof setTimeout> | null = null;
    await Promise.race([done, new Promise<void>((r) => (timer = setTimeout(r, timeoutMs)))]);
    if (timer) clearTimeout(timer);
  } catch {
    out = '';
  } finally {
    (unsub as (() => void) | null)?.();
    if (sessionId) await engine.destroySession(sessionId).catch(() => {});
  }
  const line = out.replace(/<[^>]+>/g, '').split('\n').map((l) => l.trim()).find(Boolean) ?? '';
  const cmd = line.replace(/^["'`]+|["'`]+$/g, '').replace(/^(?:command|answer)\s*:\s*/i, '').trim();
  if (!cmd || /^none\b/i.test(cmd) || cmd.length > 200) return '';
  return cmd;
}
