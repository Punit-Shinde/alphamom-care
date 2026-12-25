import { useFields, field } from '../../stores/useFields';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import type { PendingDraft } from '../actions/draftTypes';
import { enrichDrafts } from '../actions/draftEnrich';
import { applyScanInstruction, assignChildOwner, parseScanRow, parseTextToDrafts, reportDrafts, SCAN_NOTE_TITLE, type ScanOptions } from '../actions/draftParser';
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
import { CareChatSession } from './orchestrator';
import { deleteChat, listChats, loadChat, newChatId, renameChat as renameSavedChat, saveChat, type ChatSummary } from './history';
import { isPageVisible, moduleOffReply, pageModule, phasePromptLine } from './phaseGate';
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
  /** Which records an answer came from, shown under it ("From: medicines"). */
  sources?: SourceKey[];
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
  const [{ messages, busy, chatId, chats }, { messages: setMessages, busy: setBusy, chatId: setChatId, chats: setChats }] = useFields(() => ({
    messages: field<ChatMessage[]>([]),
    busy: false,
    chatId: newChatId(),
    chats: field<ChatSummary[]>([]),
  }));
  /** Set by a new question; opening an old chat must not move it to the top of the list. */
  const dirtyRef = useRef(false);
  const messagesRef = useRef(messages);
  useEffect(() => { messagesRef.current = messages; }, [messages]);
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
      if (messagesRef.current.length) return; // a question was already sent in a new chat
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
      maxTokens: mock ? undefined : model!.maxNumTokens,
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

      // One decision for the message (decide.ts): a card, "that part is off", an instant answer
      // from her records, a choice for an unclear question, or the model. Only the last needs it.
      const snapshot = await loadHealthSnapshot().catch(() => null);
      const decision = decideMessage(q, {
        source,
        snapshot,
        profile,
        skipClarify: opts.skipClarify,
        ctx: { lang, today: getTodayIstDate(), now: getNowIstTime(), formatDate, formatTime },
      });
      // A chosen clarification already shows the question; only the answer is added
      const userMsg: ChatMessage[] = opts.skipClarify ? [] : [{ id: nextId(), role: 'user', text: q }];
      const reply = (msg: Omit<ChatMessage, 'id' | 'role'>) => {
        dirtyRef.current = true;
        setMessages((m) => [...m, ...userMsg, { id: nextId(), role: 'assistant', ...msg }]);
      };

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
        if (ok) {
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
      if (!mock && !['installed', 'loading', 'ready'].includes(status)) {
        const cannot = status === 'unsupported';
        return reply({ text: `${ai(lang, 'ia_needsModel')}\n\n${ai(lang, cannot ? 'ia_needsModelNoRam' : 'ia_needsModelSetup')}` });
      }
      if (!mock && !(await modelManager.ensureEngine())) return;
      // Sounds like something to save but no pattern caught it: the model rewrites it as a plain
      // command and the same confirm card is built from that (nothing is saved without her tap)
      if (!mock && soundsLikeAction(q)) {
        const engine = createNativeEngine();
        setBusy(true);
        setAiState({ activity: 'thinking' });
        const cmd = engine ? await rewriteAsCommand(engine, q, getTodayIstDate()) : '';
        setAiState({ activity: 'none' });
        setBusy(false);
        const again = cmd
          ? decideMessage(cmd, { source, snapshot, profile, skipClarify: true, ctx: { lang, today: getTodayIstDate(), now: getNowIstTime(), formatDate, formatTime } })
          : null;
        if (again?.type === 'drafts') {
          const drafts = await enrichDrafts(again.drafts, cmd, { formatDate, formatTime }).catch(() => again.drafts);
          return reply({ text: ai(lang, 'mg_understood', { cmd }), drafts });
        }
      }
      const session = getSession();
      if (!session) return;
      const answerId = nextId();
      dirtyRef.current = true;
      setMessages((m) => [...m, ...userMsg, { id: answerId, role: 'assistant', text: '', pending: true }]);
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
      else
        update({
          text: result.text || (result.cancelled ? '…' : ai(lang, 'errorReply')),
          pending: false,
          sources: result.text ? sourcesForTools(result.toolsUsed) : undefined,
        });
      dirtyRef.current = true;
      setBusy(false);
    },
    [busy, getSession, lang, mock, formatDate, formatTime, profile, setMessages, setBusy]
  );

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
    [lang, setMessages]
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
    [busy, send, setMessages]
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
          const key = d.medicine.medicineName.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]/g, '');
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
      setMessages((m) => [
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
      ]);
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

  const stop = useCallback(() => {
    void sessionRef.current?.cancel();
  }, []);

  /** Starts an empty chat; the current one stays in the history list. */
  const newChat = useCallback(async () => {
    await sessionRef.current?.reset();
    dirtyRef.current = false;
    setMessages([]);
    setChatId(newChatId());
  }, [setChatId, setMessages]);

  /** Opens a saved chat. Alphi starts a fresh conversation in the model, the messages are shown. */
  const openChat = useCallback(
    async (id: string) => {
      if (busy) return;
      await sessionRef.current?.reset();
      dirtyRef.current = false;
      setMessages(await loadChat(id));
      setChatId(id);
    },
    [busy, setChatId, setMessages]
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
