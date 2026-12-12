import { Platform } from 'react-native';
import { getLiteRTLM } from '../native/LiteRTLM';
import type { ChatEngine, EngineEvents } from './orchestrator';
import { routeQuestion } from './router';

/** ChatEngine backed by the native LiteRT-LM module. */
export function createNativeEngine(): ChatEngine | null {
  const n = getLiteRTLM();
  if (!n) return null;
  return {
    createSession: (o) => n.createSession(o),
    sendMessage: (id, text) => n.sendMessage(id, text),
    sendToolResponses: (id, json) => n.sendToolResponses(id, json),
    cancelGeneration: (id) => n.cancelGeneration(id),
    destroySession: (id) => n.destroySession(id),
    subscribe(ev: EngineEvents) {
      const subs = [
        n.addListener('onToken', (e) => ev.onToken(e.sessionId, e.text)),
        n.addListener('onToolCalls', (e) => ev.onToolCalls(e.sessionId, e.calls)),
        n.addListener('onComplete', (e) => ev.onComplete(e.sessionId, e.finishReason)),
        n.addListener('onError', (e) => ev.onError(e.sessionId, e.message, e.cancelled)),
      ];
      return () => subs.forEach((s) => s.remove());
    },
  };
}

/**
 * Development-only stand-in so the chat UI and tool loop can be exercised in a desktop
 * browser: open the web build with ?mockai=1. It never runs in a release build or on a
 * phone, and it does not generate health advice: it only lists the tool results it got.
 */
export function isMockAiEnabled(): boolean {
  return (
    __DEV__ &&
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    /[?&]mockai=1\b/.test(window.location?.search ?? '')
  );
}

export function createDevMockEngine(): ChatEngine {
  const listeners = new Set<EngineEvents>();
  const emit = (fn: (e: EngineEvents) => void) => listeners.forEach(fn);
  let n = 0;
  const pendingQuestion = new Map<string, string>();
  const stream = async (id: string, text: string) => {
    for (const word of text.split(/(\s+)/)) {
      await new Promise((r) => setTimeout(r, 12));
      emit((e) => e.onToken(id, word));
    }
    emit((e) => e.onComplete(id, 'stop'));
  };
  const describe = (name: string, json: string) => {
    const keys = Object.entries(JSON.parse(json) as Record<string, unknown>)
      .filter(([, v]) => typeof v === 'number' || typeof v === 'string')
      .slice(0, 4)
      .map(([k, v]) => `${k} ${v}`)
      .join(', ');
    return `- ${name}: ${keys || 'see data'}`;
  };
  return {
    async createSession(o) {
      const id = `mock-${++n}`;
      pendingQuestion.set(id, o.toolsJson === '[]' ? 'routed' : 'native');
      return id;
    },
    async sendMessage(id, text) {
      if (pendingQuestion.get(id) === 'routed') {
        const lines = text
          .split('\n')
          .filter((l) => /^\w+: \{/.test(l))
          .map((l) => describe(l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 2)));
        void stream(id, `[Mock AI, dev only]\n${lines.join('\n')}`);
        return;
      }
      setTimeout(() => {
        const calls = routeQuestion(text).map((c) => ({ name: c.name, argumentsJson: JSON.stringify(c.args) }));
        emit((e) => e.onToolCalls(id, calls));
      }, 150);
    },
    async sendToolResponses(id, json) {
      const items = JSON.parse(json) as Array<{ name: string; responseJson: string }>;
      void stream(id, `[Mock AI, dev only]\n${items.map((i) => describe(i.name, i.responseJson)).join('\n')}`);
    },
    async cancelGeneration(id) {
      emit((e) => e.onError(id, 'cancelled', true));
    },
    async destroySession(id) {
      pendingQuestion.delete(id);
    },
    subscribe(ev) {
      listeners.add(ev);
      return () => listeners.delete(ev);
    },
  };
}
