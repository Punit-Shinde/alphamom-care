import { useCallback, useEffect, useRef, useState } from 'react';
import type { Language } from '../../i18n/translations';
import { ai } from '../i18n';
import { modelManager } from '../model/modelRuntime';
import { setAiState } from '../store';
import { loadHealthSnapshot } from '../tools/snapshot';
import { createDevMockEngine, createNativeEngine, isMockAiEnabled } from './engines';
import { CareChatSession } from './orchestrator';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  error?: boolean;
  pending?: boolean;
}

let seq = 0;
const nextId = () => `m${++seq}`;

/** Chat state for the sheet. One session object lives as long as the sheet's owner. */
export function useCareChat(lang: Language) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const sessionRef = useRef<CareChatSession | null>(null);
  const langRef = useRef(lang);
  const mock = isMockAiEnabled();

  const getSession = useCallback((): CareChatSession | null => {
    if (sessionRef.current && langRef.current === lang) return sessionRef.current;
    // Language is part of the system prompt, so a language change starts a new session.
    void sessionRef.current?.dispose();
    sessionRef.current = null;
    langRef.current = lang;
    const engine = mock ? createDevMockEngine() : createNativeEngine();
    const model = modelManager.getState().model;
    if (!engine || (!mock && !model)) return null;
    sessionRef.current = new CareChatSession(engine, {
      toolMode: mock ? 'native' : model!.toolMode,
      replyLanguage: ai(lang, 'replyLanguage'),
      loadSnapshot: () => loadHealthSnapshot(),
    });
    return sessionRef.current;
  }, [lang, mock]);

  useEffect(
    () => () => {
      void sessionRef.current?.dispose();
      sessionRef.current = null;
      setAiState({ activity: 'none' });
    },
    []
  );

  const send = useCallback(
    async (question: string) => {
      const q = question.trim();
      if (!q || busy) return;
      if (!mock && !(await modelManager.ensureEngine())) return;
      const session = getSession();
      if (!session) return;
      const answerId = nextId();
      setMessages((m) => [
        ...m,
        { id: nextId(), role: 'user', text: q },
        { id: answerId, role: 'assistant', text: '', pending: true },
      ]);
      setBusy(true);
      const update = (patch: Partial<ChatMessage>) =>
        setMessages((m) => m.map((x) => (x.id === answerId ? { ...x, ...patch } : x)));
      const result = await session.send(q, {
        onText: (text) => update({ text }),
        onActivity: (a) => setAiState({ activity: a }),
      });
      if (result.error && !result.text) update({ text: ai(lang, 'errorReply'), error: true, pending: false });
      else update({ text: result.text || (result.cancelled ? '…' : ai(lang, 'errorReply')), pending: false });
      setBusy(false);
    },
    [busy, getSession, lang, mock]
  );

  const stop = useCallback(() => {
    void sessionRef.current?.cancel();
  }, []);

  const newChat = useCallback(async () => {
    await sessionRef.current?.reset();
    setMessages([]);
  }, []);

  return { messages, busy, send, stop, newChat, mock };
}
