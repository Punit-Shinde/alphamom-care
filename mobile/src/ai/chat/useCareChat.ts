import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PendingDraft } from '../actions/draftTypes';
import { enrichDrafts } from '../actions/draftEnrich';
import { parseTextToDrafts, SCAN_NOTE_TITLE, type ScanOptions } from '../actions/draftParser';
import type { Language } from '../../i18n/translations';
import { t } from '../../i18n/translations';
import { ai } from '../i18n';
import { modelManager } from '../model/modelRuntime';
import { noteReplySpeed } from '../model/speedCheck';
import { useDateTimePrefs } from '../../preferences/dateTimePrefs';
import { setAiState } from '../store';
import { loadHealthSnapshot } from '../tools/snapshot';
import { createDevMockEngine, createNativeEngine, isMockAiEnabled } from './engines';
import { clarifyQuestion, type Clarification } from './clarify';
import { CareChatSession } from './orchestrator';
import { deleteChat, listChats, loadChat, newChatId, renameChat as renameSavedChat, saveChat, type ChatSummary } from './history';
import { hiddenModuleFor, moduleOffReply, phasePromptLine } from './phaseGate';
import { usePhaseProfile } from '../../state/useActiveMode';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  error?: boolean;
  pending?: boolean;
  drafts?: PendingDraft[];
  /** Choices for an unclear question; `chosen` is the label picked (then the card is locked). */
  clarify?: Clarification & { original: string; chosen?: string };
  /** A photo she sent (shown small in her bubble; it may be gone later, the text stays). */
  imageUri?: string;
}

// Time-based so ids never clash with messages loaded from saved history
let seq = 0;
const nextId = () => `m${Date.now().toString(36)}-${++seq}`;

/** Chat state for the sheet. One session object lives as long as the sheet's owner. */
export function useCareChat(lang: Language) {
  // Choice labels built from her records use her date and time formats
  const { formatDate, formatTime } = useDateTimePrefs();
  /** Her stage: hidden modules get no drafts, links or chips, and the model is told about it */
  const profile = usePhaseProfile();
  const phaseLine = phasePromptLine(profile);
  const phaseRef = useRef(phaseLine);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [chatId, setChatId] = useState(newChatId);
  const [chats, setChats] = useState<ChatSummary[]>([]);
  /** Set by a new question; opening an old chat must not move it to the top of the list. */
  const dirtyRef = useRef(false);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const sessionRef = useRef<CareChatSession | null>(null);
  const langRef = useRef(lang);
  const mock = isMockAiEnabled();
  const refreshChats = useCallback(async () => setChats(await listChats()), []);

  // Opening the app continues the most recent chat; older ones are in the history list.
  useEffect(() => {
    let alive = true;
    void (async () => {
      const list = await listChats();
      if (!alive) return;
      setChats(list);
      const latest = list[0];
      if (!latest) return;
      const saved = await loadChat(latest.id);
      if (!alive) return;
      if (messagesRef.current.length) return; // a question was already sent in a new chat
      setChatId(latest.id);
      setMessages(saved);
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Save finished turns (not every streamed token) of the open chat. Edits typed into a save
  // card are saved once she pauses, not on every key: each save rewrites the whole chat.
  const chatIdRef = useRef(chatId);
  // Layout effect: updated before the save effect's cleanup below runs
  useLayoutEffect(() => {
    chatIdRef.current = chatId;
  }, [chatId]);
  useEffect(() => {
    if (busy || !dirtyRef.current) return;
    const save = () => {
      dirtyRef.current = false;
      void saveChat(chatId, messages).then(refreshChats);
    };
    const timer = setTimeout(save, 700);
    return () => {
      clearTimeout(timer);
      // Switching to another chat must not drop the last edits of this one
      if (dirtyRef.current && chatIdRef.current !== chatId) save();
    };
  }, [messages, busy, chatId, refreshChats]);

  const genRef = useRef(modelManager.getGeneration());
  const getSession = useCallback((): CareChatSession | null => {
    // The model was unloaded while the chat was closed: its sessions went with it
    const gen = modelManager.getGeneration();
    if (
      sessionRef.current &&
      langRef.current === lang &&
      phaseRef.current === phaseLine &&
      genRef.current === gen
    )
      return sessionRef.current;
    genRef.current = gen;
    // Language and stage are part of the system prompt, so a change starts a new session.
    void sessionRef.current?.dispose();
    sessionRef.current = null;
    langRef.current = lang;
    phaseRef.current = phaseLine;
    const engine = mock ? createDevMockEngine() : createNativeEngine();
    const model = modelManager.getState().model;
    if (!engine || (!mock && !model)) return null;
    sessionRef.current = new CareChatSession(engine, {
      toolMode: mock ? 'native' : model!.toolMode,
      replyLanguage: ai(lang, 'replyLanguage'),
      phaseLine,
      loadSnapshot: () => loadHealthSnapshot(),
    });
    return sessionRef.current;
  }, [lang, mock, phaseLine]);

  useEffect(
    () => () => {
      void sessionRef.current?.dispose();
      sessionRef.current = null;
      setAiState({ activity: 'none' });
    },
    []
  );

  const send = useCallback(
    async (question: string, source: 'chat' | 'voice' = 'chat', opts: { skipClarify?: boolean } = {}) => {
      const q = question.trim();
      if (!q || busy) return;

      // Check if the user is asking Alphi to add/log a medicine, note, period, health record, or appointment.
      // Never auto-save: show a structured verification preview card first!
      let parsedDrafts = parseTextToDrafts(q, source);
      // Saving into (or opening) a module that is off for her stage: say so, save nothing
      const offModule = hiddenModuleFor(parsedDrafts, profile, q);
      if (offModule) {
        dirtyRef.current = true;
        setMessages((m) => [
          ...m,
          { id: nextId(), role: 'user', text: q },
          { id: nextId(), role: 'assistant', text: moduleOffReply(lang, offModule) },
        ]);
        return;
      }
      if (parsedDrafts.length > 0) {
        // Choices from the user's records (saved doctors, today's doses); questions are asked, not guessed
        parsedDrafts = await enrichDrafts(parsedDrafts, q, { formatDate, formatTime }).catch(() => parsedDrafts);
        dirtyRef.current = true;
        setMessages((m) => [
          ...m,
          { id: nextId(), role: 'user', text: q },
          {
            id: nextId(),
            role: 'assistant',
            text: parsedDrafts.every((d) => d.kind === 'redirect')
              ? ''
              : parsedDrafts.some((d) => d.asks?.length)
                ? t(lang, 'askIntro')
                : `${t(lang, 'draftPreviewTitle')}:`,
            drafts: parsedDrafts,
          },
        ]);
        return;
      }

      // An unclear question gets choices first, so Alphi answers what was meant instead of guessing
      if (!opts.skipClarify) {
        const snapshot = await loadHealthSnapshot().catch(() => null);
        const clarify = snapshot ? clarifyQuestion(q, snapshot, lang, undefined, profile) : null;
        if (clarify) {
          dirtyRef.current = true;
          setMessages((m) => [
            ...m,
            { id: nextId(), role: 'user', text: q },
            { id: nextId(), role: 'assistant', text: '', clarify: { ...clarify, original: q } },
          ]);
          return;
        }
      }

      if (!mock && !(await modelManager.ensureEngine())) return;
      const session = getSession();
      if (!session) return;
      const answerId = nextId();
      dirtyRef.current = true;
      setMessages((m) => [
        ...m,
        // A chosen clarification already shows the question; only the answer is added
        ...(opts.skipClarify ? [] : [{ id: nextId(), role: 'user' as const, text: q }]),
        { id: answerId, role: 'assistant', text: '', pending: true },
      ]);
      setBusy(true);
      const update = (patch: Partial<ChatMessage>) =>
        setMessages((m) => m.map((x) => (x.id === answerId ? { ...x, ...patch } : x)));
      // Streamed text is shown about 12 times a second, not on every token: each update
      // re-renders the chat, which made slow phones stutter while Alphi was answering.
      let shown = '';
      let latest = '';
      let flushTimer: ReturnType<typeof setTimeout> | null = null;
      const flush = () => {
        flushTimer = null;
        if (latest !== shown) {
          shown = latest;
          update({ text: latest });
        }
      };
      const startedAt = Date.now();
      const result = await session.send(q, {
        onText: (text) => {
          latest = text;
          if (!flushTimer) flushTimer = setTimeout(flush, 80);
        },
        onActivity: (a) => setAiState({ activity: a }),
      });
      if (flushTimer) clearTimeout(flushTimer);
      if (!mock && result.text && !result.cancelled) noteReplySpeed(result.text.length, Date.now() - startedAt);
      if (result.error && !result.text) update({ text: ai(lang, 'errorReply'), error: true, pending: false });
      else update({ text: result.text || (result.cancelled ? '…' : ai(lang, 'errorReply')), pending: false });
      dirtyRef.current = true;
      setBusy(false);
    },
    [busy, getSession, lang, mock, formatDate, formatTime, profile]
  );

  const proposeScanDrafts = useCallback(
    (ocrText: string, opts: ScanOptions & { imageUri?: string } = {}) => {
      const trimmed = ocrText.trim();
      if (!trimmed) return;
      const instruction = opts.instruction?.trim() || '';
      const drafts = parseTextToDrafts(trimmed, 'scan', undefined, { intent: opts.intent, instruction }).map((d) =>
        d.note?.title === SCAN_NOTE_TITLE ? { ...d, note: { ...d.note, title: t(lang, 'scanNoteTitle') } } : d
      );
      dirtyRef.current = true;
      setMessages((m) => [
        ...m,
        // Her words when she typed some; otherwise what was read from the photo
        {
          id: nextId(),
          role: 'user',
          text: instruction || `[${t(lang, 'scanBillBtn')}]\n${trimmed.slice(0, 280)}`,
          imageUri: opts.imageUri,
        },
        {
          id: nextId(),
          role: 'assistant',
          text: `${t(lang, 'draftPreviewTitle')}:`,
          drafts,
        },
      ]);
    },
    [lang]
  );

  /** A choice on a clarification card: lock the card and ask the clearer question. */
  const answerClarify = useCallback(
    (messageId: string, label: string, question: string) => {
      if (busy) return;
      dirtyRef.current = true;
      setMessages((m) =>
        m.map((msg) => (msg.id === messageId && msg.clarify ? { ...msg, clarify: { ...msg.clarify, chosen: label } } : msg))
      );
      void send(question, 'chat', { skipClarify: true });
    },
    [busy, send]
  );

  const updateDraft = useCallback((messageId: string, nextDraft: PendingDraft) => {
    dirtyRef.current = true;
    setMessages((m) =>
      m.map((msg) =>
        msg.id === messageId && msg.drafts
          ? { ...msg, drafts: msg.drafts.map((d) => (d.id === nextDraft.id ? nextDraft : d)) }
          : msg
      )
    );
  }, []);

  const stop = useCallback(() => {
    void sessionRef.current?.cancel();
  }, []);

  /** Starts an empty chat; the current one stays in the history list. */
  const newChat = useCallback(async () => {
    await sessionRef.current?.reset();
    dirtyRef.current = false;
    setMessages([]);
    setChatId(newChatId());
  }, []);

  /** Opens a saved chat. Alphi starts a fresh conversation in the model, the messages are shown. */
  const openChat = useCallback(
    async (id: string) => {
      if (busy) return;
      await sessionRef.current?.reset();
      dirtyRef.current = false;
      setMessages(await loadChat(id));
      setChatId(id);
    },
    [busy]
  );

  const removeChat = useCallback(
    async (id: string) => {
      await deleteChat(id);
      await refreshChats();
      if (id === chatId) await newChat();
    },
    [chatId, newChat, refreshChats]
  );

  const renameChat = useCallback(
    async (id: string, title: string) => {
      await renameSavedChat(id, title);
      await refreshChats();
    },
    [refreshChats]
  );

  return {
    messages,
    busy,
    send,
    proposeScanDrafts,
    updateDraft,
    answerClarify,
    stop,
    newChat,
    openChat,
    removeChat,
    renameChat,
    refreshChats,
    chats,
    chatId,
    mock,
  };
}
