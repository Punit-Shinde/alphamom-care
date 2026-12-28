import { useFields, field } from '../../stores/useFields';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import type { PendingDraft } from '../actions/draftTypes';
import { enrichDrafts } from '../actions/draftEnrich';
import { applyScanInstruction, assignChildOwner, parseScanRow, parseTextToDrafts, reportDrafts, scanDedupeKey, SCAN_NOTE_TITLE, type ScanOptions } from '../actions/draftParser';
import type { ScanResult } from '../../components/ai/ScanStudio';
import type { Language } from '../../i18n/translations';
import { t } from '../../i18n/translations';
import { ai } from '../i18n';
import { modelManager } from '../model/modelRuntime';
import { noteReplySpeed } from '../model/speedCheck';
import { useDateTimePrefs } from '../../preferences/dateTimePrefs';
import { openAppPage, setAiState } from '../store';
import { scanPhotoSrc } from '../../services/scanPhotos';
import { undoManage } from '../actions/runManage';
import { pageLabel } from '../../components/ai/CareChatSheet/components/RedirectCard';
import { loadHealthSnapshot } from '../tools/snapshot';
import { createDevMockEngine, createNativeEngine, isMockAiEnabled } from './engines';
import type { Clarification } from './clarify';
import { decideMessage } from './decide';
import { rewriteAsCommand, soundsLikeAction } from './commandRewrite';
import { sourcesForTools, type SourceKey } from './instantAnswers';
import { getNowIstTime, getTodayIstDate } from '@shared/dateUtils';
import { CareChatSession, cleanModelText, ERR_SESSION } from './orchestrator';
import { guardDoseAdvice } from './replyGuards';
import type { UrgentKind } from './safety';
import { deleteChat, listChats, loadChat, MAX_SAVED_MESSAGES, newChatId, renameChat as renameSavedChat, saveChat, type ChatSummary } from './history';
import { hiddenTools, isPageVisible, moduleOffReply, pageModule, phasePromptLine } from './phaseGate';
import { usePhaseProfile } from '../../state/useActiveMode';
import { devForcedQuick, devNoteAnswerPath, type AnswerPath } from '../../devTools/aiDebug';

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
  /** Which records an answer came from, shown under it ("From: medicines"). */
  sources?: SourceKey[];
  /** A danger sign: the reply shows call buttons (ambulance, helpline, her doctors). */
  urgent?: UrgentKind;
}

// Time-based so ids never clash with messages loaded from saved history
let seq = 0;
const nextId = () => `m${Date.now().toString(36)}-${++seq}`;

/** A chat keeps as many messages in memory as are saved; the oldest drop off. */
const capped = (m: ChatMessage[]) => (m.length > MAX_SAVED_MESSAGES ? m.slice(-MAX_SAVED_MESSAGES) : m);

/** Chat state for the sheet. One session object lives as long as the sheet's owner. */
export function useCareChat(lang: Language) {
  // Choice labels built from her records use her date and time formats
  const { formatDate, formatTime } = useDateTimePrefs();
  /** Her stage: hidden modules get no drafts, links or chips, and the model is told about it */
  const profile = usePhaseProfile();
  const phaseLine = phasePromptLine(profile);
  // Changes only with the stage, like phaseLine (which restarts the session when it changes)
  const blockedKey = hiddenTools(profile).join(',');
  const phaseRef = useRef(phaseLine);
  const [{ messages, busy, chatId, chats }, { messages: setMessages, busy: setBusy, chatId: setChatId, chats: setChats }] = useFields(() => ({
    messages: field<ChatMessage[]>([]),
    busy: false,
    chatId: newChatId(),
    chats: field<ChatSummary[]>([]),
  }));
  /** Set by a new question; opening an old chat must not move it to the top of the list. */
  const dirtyRef = useRef(false);
  const messagesRef = useRef(messages);
  useLayoutEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  /**
   * A turn is running. Set at once when she sends (state updates only on the next render), so a
   * second tap on Send or a chip cannot start another turn.
   */
  const busyRef = useRef(false);
  /** Stop for the running turn: ends the wait for the model, the rewrite and the answer. */
  const abortRef = useRef<AbortController | null>(null);
  /** A clarify choice tapped while a turn runs: asked as soon as that turn ends, not dropped. */
  const queuedRef = useRef<string | null>(null);
  const sendRef = useRef<((question: string, source?: 'chat' | 'voice', opts?: { skipClarify?: boolean }) => Promise<void>) | null>(null);
  const sessionRef = useRef<CareChatSession | null>(null);
  const langRef = useRef(lang);
  const mock = isMockAiEnabled();
  const refreshChats = useCallback(async () => setChats(await listChats()), [setChats]);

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
      // A question was already sent in a new chat
      if (messagesRef.current.length || busyRef.current) return;
      setChatId(latest.id);
      setMessages(saved);
    })();
    return () => {
      alive = false;
    };
  }, [setChatId, setChats, setMessages]);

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

  /** Saves the open chat now, before switching away from it (a card's "added" must not be lost). */
  const saveNow = useCallback(async () => {
    if (!dirtyRef.current) return;
    dirtyRef.current = false;
    await saveChat(chatIdRef.current, messagesRef.current);
    await refreshChats();
  }, [refreshChats]);

  const genRef = useRef(modelManager.getGeneration());
  const modelKeyRef = useRef('');
  const getSession = useCallback((): CareChatSession | null => {
    // The model was unloaded while the chat was closed: its sessions went with it
    const gen = modelManager.getGeneration();
    const model = modelManager.getState().model;
    // Another model has its own tool mode and context size: a switch starts a new session
    const modelKey = mock ? 'mock' : (model?.id ?? '');
    if (
      sessionRef.current &&
      langRef.current === lang &&
      phaseRef.current === phaseLine &&
      genRef.current === gen &&
      modelKeyRef.current === modelKey
    )
      return sessionRef.current;
    genRef.current = gen;
    modelKeyRef.current = modelKey;
    // Language and stage are part of the system prompt, so a change starts a new session.
    void sessionRef.current?.dispose();
    sessionRef.current = null;
    langRef.current = lang;
    phaseRef.current = phaseLine;
    const engine = mock ? createDevMockEngine() : createNativeEngine();
    if (!engine || (!mock && !model)) return null;
    sessionRef.current = new CareChatSession(engine, {
      toolMode: mock ? 'native' : model!.toolMode,
      replyLanguage: ai(lang, 'replyLanguage'),
      phaseLine,
      blockedTools: blockedKey ? blockedKey.split(',') : [],
      loadSnapshot: () => loadHealthSnapshot(),
      maxTokens: mock ? undefined : model!.maxNumTokens,
    });
    return sessionRef.current;
  }, [lang, mock, phaseLine, blockedKey]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      void sessionRef.current?.dispose();
      sessionRef.current = null;
      setAiState({ activity: 'none' });
    },
    []
  );

  const send = useCallback(
    async (question: string, source: 'chat' | 'voice' = 'chat', opts: { skipClarify?: boolean } = {}) => {
      const q = question.trim();
      if (!q || busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      const ac = new AbortController();
      abortRef.current = ac;
      // Right after an Alphi reply, "yes" or "why?" is a follow-up, not a new topic
      const last = messagesRef.current[messagesRef.current.length - 1];
      const followUp = last?.role === 'assistant' && !last.pending && !!last.text;
      // Her message and a waiting reply show at once, whatever happens next.
      // A chosen clarification already shows the question; only the answer is added.
      const turnChat = chatIdRef.current;
      const answerId = nextId();
      dirtyRef.current = true;
      setMessages((m) =>
        capped([
          ...m,
          ...(opts.skipClarify ? [] : [{ id: nextId(), role: 'user' as const, text: q }]),
          { id: answerId, role: 'assistant', text: '', pending: true },
        ])
      );
      /** Fills the waiting reply. An answer for a chat she has since left is dropped. */
      const update = (patch: Partial<ChatMessage>) => {
        if (chatIdRef.current !== turnChat) return;
        setMessages((m) => m.map((x) => (x.id === answerId ? { ...x, ...patch } : x)));
      };
      /** Which step answered, for the tester tools only (no-op unless turned on there) */
      let path: AnswerPath = 'error';
      let pathDetail = '';
      const reply = (msg: Omit<ChatMessage, 'id' | 'role'>) => {
        devNoteAnswerPath(answerId, q, path, pathDetail);
        dirtyRef.current = true;
        update({ pending: false, ...msg });
      };
      const stopped = () => reply({ text: ai(lang, 'ch_stopped') });
      const ctx = () => ({ lang, today: getTodayIstDate(), now: getNowIstTime(), formatDate, formatTime });

      try {
        // One decision for the message (decide.ts): danger signs, dose questions, a card, "that
        // part is off", an instant answer, a choice for an unclear question, or the model.
        const snapshot = await loadHealthSnapshot().catch(() => null);
        if (ac.signal.aborted) return stopped();
        const decision = decideMessage(q, { source, snapshot, profile, skipClarify: opts.skipClarify, followUp, ctx: ctx() });
        path = decision.type;

        if (decision.type === 'urgent')
          return reply({ text: ai(lang, decision.kind === 'mind' ? 'ch_urgentMind' : 'ch_urgent'), urgent: decision.kind });
        if (decision.type === 'dose') return reply({ text: ai(lang, 'ch_doseSafe') });
        if (decision.type === 'smalltalk') return reply({ text: ai(lang, decision.key) });
        if (decision.type === 'off') return reply({ text: moduleOffReply(lang, decision.module) });
        if (decision.type === 'open') {
          // "open my medicines": the page itself, at once (unless that part is off for her stage)
          if (!isPageVisible(profile, decision.page)) {
            const mod = pageModule(decision.page);
            if (mod) return reply({ text: moduleOffReply(lang, mod) });
          }
          reply({ text: ai(lang, 'mg_opening', { page: pageLabel(lang, decision.page) }) });
          setTimeout(() => openAppPage(decision.page), 350);
          return;
        }
        if (decision.type === 'undo') {
          // The latest change from chat that can still be undone (2 minutes)
          const nowMs = Date.now();
          let hit: { msgId: string; draft: PendingDraft } | null = null;
          for (const msg of [...messagesRef.current].reverse()) {
            const d = msg.drafts?.find(
              (x) => x.kind === 'manage' && x.status === 'added' && x.manage?.undo && !x.manage.undone && (x.manage.undoUntil ?? 0) > nowMs
            );
            if (d) {
              hit = { msgId: msg.id, draft: d };
              break;
            }
          }
          if (!hit) return reply({ text: ai(lang, 'mg_nothingToUndo') });
          const ok = await undoManage(hit.draft.manage!);
          if (ok && chatIdRef.current === turnChat) {
            const { msgId, draft } = hit;
            setMessages((m) =>
              m.map((msg) =>
                msg.id === msgId && msg.drafts
                  ? { ...msg, drafts: msg.drafts.map((x) => (x.id === draft.id ? { ...x, manage: { ...x.manage!, undone: true } } : x)) }
                  : msg
              )
            );
          }
          return reply({ text: ai(lang, ok ? 'mg_undoneReply' : 'mg_undoFailed') });
        }
        if (decision.type === 'drafts') {
          // Choices from the user's records (saved doctors, today's doses); questions are asked, not guessed
          const drafts = await enrichDrafts(decision.drafts, q, { formatDate, formatTime }).catch(() => decision.drafts);
          return reply({
            text: drafts.every((d) => d.kind === 'redirect' || (d.kind === 'manage' && !d.asks?.length))
              ? ''
              : drafts.some((d) => d.asks?.length)
                ? t(lang, 'askIntro')
                : `${t(lang, 'draftPreviewTitle')}:`,
            drafts,
          });
        }
        if (decision.type === 'instant') return reply({ text: decision.answer.text, sources: decision.answer.sources });
        if (decision.type === 'clarify') return reply({ text: '', clarify: { ...decision.clarify, original: q } });

        // Only open questions need the model. Without one, say what Alphi can still do.
        const status = modelManager.getState().status;
        // The tester tools can force quick mode (devTools/aiDebug.ts); otherwise false
        if (devForcedQuick(modelManager.getState().model?.id) || (!mock && !['installed', 'loading', 'ready'].includes(status))) {
          path = 'quick';
          const cannot = status === 'unsupported';
          return reply({ text: `${ai(lang, 'ia_needsModel')}\n\n${ai(lang, cannot ? 'ia_needsModelNoRam' : 'ia_needsModelSetup')}` });
        }
        if (!mock) {
          setAiState({ activity: 'thinking' });
          const ready = await modelManager.ensureEngine().catch(() => false);
          if (ac.signal.aborted) return stopped();
          // Her question stays; she is told the model did not start and what still works
          if (!ready) {
            path = 'modelFailed';
            return reply({ text: ai(lang, 'ch_modelFailed'), error: true });
          }
        }
        // Sounds like something to save but no pattern caught it: the model rewrites it as a plain
        // command and the same confirm card is built from that (nothing is saved without her tap)
        if (!mock && soundsLikeAction(q)) {
          const engine = createNativeEngine();
          setAiState({ activity: 'thinking' });
          const cmd = engine ? await rewriteAsCommand(engine, q, getTodayIstDate(), 20000, ac.signal) : '';
          setAiState({ activity: 'none' });
          if (ac.signal.aborted) return stopped();
          const again = cmd ? decideMessage(cmd, { source, snapshot, profile, skipClarify: true, ctx: ctx() }) : null;
          if (again?.type === 'drafts') {
            const drafts = await enrichDrafts(again.drafts, cmd, { formatDate, formatTime }).catch(() => again.drafts);
            path = 'rewrite';
            return reply({ text: ai(lang, 'mg_understood', { cmd }), drafts });
          }
        }
        const session = getSession();
        if (!session) {
          path = 'modelFailed';
          return reply({ text: ai(lang, 'ch_modelFailed'), error: true });
        }
        // Streamed text is shown about 12 times a second, not on every token: each update
        // re-renders the chat, which made slow phones stutter while Alphi was answering. It is
        // cleaned (thinking blocks, tool names) only then, not on every token.
        let shown = '';
        let latest = '';
        let flushTimer: ReturnType<typeof setTimeout> | null = null;
        const flush = () => {
          flushTimer = null;
          if (latest !== shown) {
            shown = latest;
            update({ text: cleanModelText(latest) });
          }
        };
        const startedAt = Date.now();
        const result = await session.send(q, {
          onText: (text) => {
            latest = text;
            if (!flushTimer) flushTimer = setTimeout(flush, 80);
          },
          onActivity: (a) => setAiState({ activity: a }),
          signal: ac.signal,
        });
        if (flushTimer) clearTimeout(flushTimer);
        path = result.error && !result.text ? 'modelFailed' : 'model';
        pathDetail = [mock ? 'mock' : '', result.toolsUsed.join(' ') || 'no tools', result.error ?? ''].filter(Boolean).join(', ');
        if (!mock && result.text && !result.cancelled) noteReplySpeed(result.text.length, Date.now() - startedAt);
        if (result.error && !result.text) {
          return reply({ text: ai(lang, result.error === ERR_SESSION ? 'ch_modelFailed' : 'errorReply'), error: true });
        }
        if (result.cancelled && !result.text) return stopped();
        // A small model may still suggest changing a dose: that part is taken out, the safe line added
        reply({
          text: result.text ? guardDoseAdvice(result.text, ai(lang, 'ch_doseSafe')) : ai(lang, 'errorReply'),
          error: !result.text || undefined,
          sources: result.text ? sourcesForTools(result.toolsUsed) : undefined,
        });
      } catch {
        path = 'error';
        reply({ text: ai(lang, 'errorReply'), error: true });
      } finally {
        if (abortRef.current === ac) abortRef.current = null;
        busyRef.current = false;
        setAiState({ activity: 'none' });
        setBusy(false);
        const queued = queuedRef.current;
        queuedRef.current = null;
        // Same chat: New chat, History and switching are blocked while a turn runs
        if (queued && chatIdRef.current === turnChat) void sendRef.current?.(queued, 'chat', { skipClarify: true });
      }
    },
    [getSession, lang, mock, formatDate, formatTime, profile, setMessages, setBusy]
  );
  useLayoutEffect(() => {
    sendRef.current = send;
  }, [send]);

  const proposeScanDrafts = useCallback(
    async (ocrText: string, opts: ScanOptions & { imageUri?: string } = {}) => {
      const trimmed = ocrText.trim();
      if (!trimmed) return;
      const instruction = opts.instruction?.trim() || '';
      const parsed = parseTextToDrafts(trimmed, 'scan', undefined, { intent: opts.intent, instruction }).map((d) =>
        d.note?.title === SCAN_NOTE_TITLE ? { ...d, note: { ...d.note, title: t(lang, 'scanNoteTitle') } } : d
      );
      // "for Aarav" in her words makes the medicines from the photo his
      const children = instruction ? ((await loadHealthSnapshot().catch(() => null))?.children ?? []) : [];
      const drafts = instruction ? assignChildOwner(parsed, instruction, children) : parsed;
      dirtyRef.current = true;
      setMessages((m) =>
        capped([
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
        ])
      );
    },
    [lang, setMessages]
  );

  /** A choice on a clarification card: lock the card and ask the clearer question. */
  const answerClarify = useCallback(
    (messageId: string, label: string, question: string) => {
      const card = messagesRef.current.find((msg) => msg.id === messageId);
      // One waiting choice at most: a second card tapped mid-answer stays open
      if (!card?.clarify || card.clarify.chosen || (busyRef.current && queuedRef.current)) return;
      dirtyRef.current = true;
      // The card locks on her choice at once, even while Alphi is still answering
      setMessages((m) =>
        m.map((msg) => (msg.id === messageId && msg.clarify ? { ...msg, clarify: { ...msg.clarify, chosen: label } } : msg))
      );
      if (busyRef.current) {
        queuedRef.current = question;
        return;
      }
      void send(question, 'chat', { skipClarify: true });
    },
    [send, setMessages]
  );

  /**
   * Cards from the scan screen: each line she chose becomes a medicine card that remembers where
   * on the photo it was read; note text becomes one note. Her typed words ("for 2 weeks after
   * food", "only iron for 10 days") are applied to the medicines they name.
   */
  const proposeScanResult = useCallback(
    async (r: ScanResult, opts: { instruction?: string; asNote?: boolean } = {}) => {
      const instruction = opts.instruction?.trim() || '';
      const today = getTodayIstDate();
      const meds: PendingDraft[] = [];
      const seen = new Set<string>();
      let noteText = r.noteText;
      if (opts.asNote) noteText = [noteText, ...r.rows.map((x) => x.text)].filter(Boolean).join('\n');
      else {
        for (const row of r.rows) {
          const d = parseScanRow(row.text, today);
          if (!d?.medicine) continue;
          // Name and strength (and schedule): "Progesterone 200 mg" and "100 mg" stay two cards
          const key = scanDedupeKey(d);
          if (seen.has(key)) continue;
          seen.add(key);
          const photo = r.photos[row.page] || '';
          const size = r.sizes[row.page];
          meds.push({
            ...d,
            medicine: { ...d.medicine, ...(photo ? { photoUri: photo } : {}) },
            ...(photo && size ? { scanSource: { photo, box: row.box, width: size.width, height: size.height } } : {}),
          });
        }
      }
      let drafts: PendingDraft[] = meds;
      if (instruction && meds.length) {
        const children = (await loadHealthSnapshot().catch(() => null))?.children ?? [];
        drafts = assignChildOwner(applyScanInstruction(meds, instruction, today), instruction, children);
      }
      if (noteText.trim()) {
        // A lab or ultrasound report: its numbers go to Vitals and Scans; the report stays a note
        const fromReport = reportDrafts(noteText, 'scan', today);
        drafts.push(...fromReport);
        const [note] = parseTextToDrafts(noteText, 'scan', today, { intent: 'note' });
        // The note is dated like the report, not the day it was scanned
        const reportDay = fromReport[0]?.pregScan?.date ?? fromReport[0]?.health?.date;
        if (note?.note && reportDay) note.note.date = reportDay;
        const photo = r.photos.find(Boolean) || '';
        if (note?.note) drafts.push({ ...note, note: { ...note.note, title: t(lang, 'scanNoteTitle'), ...(photo ? { photoUri: photo } : {}) } });
      }
      const firstPhoto = r.photos.find(Boolean) || '';
      dirtyRef.current = true;
      setMessages((m) =>
        capped([
          ...m,
          {
            id: nextId(),
            role: 'user',
            text: instruction || `[${t(lang, 'scanBillBtn')}]`,
            imageUri: firstPhoto ? scanPhotoSrc(firstPhoto) : undefined,
          },
          {
            id: nextId(),
            role: 'assistant',
            text: drafts.length ? `${t(lang, 'draftPreviewTitle')}:` : t(lang, 'scanNoText'),
            drafts,
          },
        ])
      );
    },
    [lang, setMessages]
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
  }, [setMessages]);

  /** Stops the running turn at any step: waiting for the model, the rewrite or the answer. */
  const stop = useCallback(() => {
    abortRef.current?.abort();
    void sessionRef.current?.cancel();
  }, []);

  /** Starts an empty chat; the current one is saved first and stays in the history list. */
  const newChat = useCallback(async () => {
    if (busyRef.current) return;
    await saveNow();
    await sessionRef.current?.reset();
    dirtyRef.current = false;
    setMessages([]);
    setChatId(newChatId());
  }, [saveNow, setChatId, setMessages]);

  /** Opens a saved chat (the open one is saved first). Alphi starts a fresh conversation in the model. */
  const openChat = useCallback(
    async (id: string) => {
      if (busyRef.current) return;
      await saveNow();
      await sessionRef.current?.reset();
      const loaded = await loadChat(id);
      dirtyRef.current = false;
      setMessages(loaded);
      setChatId(id);
    },
    [saveNow, setChatId, setMessages]
  );

  const removeChat = useCallback(
    async (id: string) => {
      if (id === chatIdRef.current && busyRef.current) return;
      await deleteChat(id);
      await refreshChats();
      if (id === chatIdRef.current) {
        // Deleted: nothing of it is saved again
        dirtyRef.current = false;
        await newChat();
      }
    },
    [newChat, refreshChats]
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
    proposeScanResult,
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
