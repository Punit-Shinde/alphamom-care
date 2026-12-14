import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useCareChat, type ChatMessage } from '../../ai/chat/useCareChat';
import type { ChatSummary } from '../../ai/chat/history';
import { ai, type AiKey } from '../../ai/i18n';
import { formatBytes, LITE_MODEL_ID, MODELS, type ModelSpec } from '../../ai/model/catalog';
import { deviceCannotRunAi } from '../../ai/native/LiteRTLM';
import { modelManager, useModelState } from '../../ai/model/modelRuntime';
import { closeCareChat, deriveBotMood, setAiState, useAiState, type BotMood } from '../../ai/store';
import type { Language } from '../../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../theme';
import { PrimaryButton, useKeyboardHeight } from '../CommonUI';
import { CareBotVector } from './CareBotVector';
import { PercentBar } from './charts';

const QUICK_PROMPTS: AiKey[] = ['qp_cycles', 'qp_meds', 'qp_visit', 'qp_child'];

export function CareChatSheet({ lang }: { lang: Language }) {
  const open = useAiState((s) => s.chatOpen);
  const seedPrompt = useAiState((s) => s.seedPrompt);
  const model = useModelState();
  const insets = useSafeAreaInsets();
  const kbHeight = useKeyboardHeight();
  const androidKb = Platform.OS === 'android' ? kbHeight : 0;
  const chat = useCareChat(lang);
  const [input, setInput] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const chatReady = chat.mock || ['installed', 'loading', 'ready'].includes(model.status);
  const liveMood = useAiState(deriveBotMood);
  // Alphi stands above the sheet (never inside it) and shows what the chat is doing.
  const botMood: BotMood = !chatReady
    ? model.status === 'unsupported'
      ? 'sleeping'
      : model.status === 'downloading' || model.status === 'verifying'
        ? 'thinking'
        : model.error
          ? 'alert'
          : 'waving'
    : !chat.mock && model.status === 'loading'
      ? 'thinking'
      : !chat.mock && model.error === 'loadFailed'
        ? 'alert'
        : chat.busy
          ? liveMood
          : chat.messages.length === 0
            ? 'question'
            : 'idle';

  // Warm the engine as soon as the sheet opens so the first answer is not delayed.
  useEffect(() => {
    if (open && !chat.mock && model.status === 'installed' && !model.error) void modelManager.ensureEngine();
  }, [open, chat.mock, model.status, model.error]);

  // "Ask about these charts" opens the sheet with a question to send right away.
  useEffect(() => {
    if (open && seedPrompt && chatReady && !chat.busy) {
      setAiState({ seedPrompt: null });
      void chat.send(seedPrompt);
    }
  }, [open, seedPrompt, chatReady, chat]);

  useEffect(() => {
    const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(t);
  }, [chat.messages]);

  const submit = () => {
    const q = input.trim();
    if (!q) return;
    setInput('');
    void chat.send(q);
  };

  return (
    // Closes only with the X: no swipe, no back gesture, no tap outside.
    <Modal visible={open} transparent animationType="slide" onRequestClose={() => undefined} statusBarTranslucent>
      <View style={styles.backdrop} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        // Android does not resize a modal for the keyboard (edge to edge), so lift the sheet
        // by the keyboard's height ourselves; the sheet shrinks to fit the space left.
        style={[styles.sheetWrap, { paddingTop: insets.top }, androidKb > 0 && { paddingBottom: androidKb }]}
        pointerEvents="box-none"
      >
        <View style={styles.botAbove} pointerEvents="none">
          <CareBotVector mood={botMood} size={84} onDark />
        </View>
        <View style={[styles.sheet, { paddingBottom: androidKb > 0 ? 10 : Math.max(insets.bottom, 10) }]}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{ai(lang, 'chatTitle')}</Text>
              <Text style={styles.sub}>{ai(lang, 'chatSub')}</Text>
            </View>
            {chatReady ? (
              <>
                <TouchableOpacity
                  onPress={() => {
                    void chat.refreshChats();
                    setShowHistory((v) => !v);
                  }}
                  disabled={chat.busy}
                  accessibilityRole="button"
                  accessibilityLabel={ai(lang, 'chatHistory')}
                  style={[styles.iconBtn, showHistory && styles.iconBtnOn, chat.busy && { opacity: 0.45 }]}
                >
                  <Ionicons name="time-outline" size={19} color={showHistory ? '#FFFFFF' : COLORS.deepTeal} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setShowHistory(false);
                    void chat.newChat();
                  }}
                  disabled={chat.busy || (chat.messages.length === 0 && !showHistory)}
                  accessibilityRole="button"
                  accessibilityLabel={ai(lang, 'newChat')}
                  style={[styles.iconBtn, (chat.busy || (chat.messages.length === 0 && !showHistory)) && { opacity: 0.45 }]}
                >
                  <Ionicons name="add" size={22} color={COLORS.deepTeal} />
                </TouchableOpacity>
              </>
            ) : null}
            <TouchableOpacity onPress={closeCareChat} accessibilityRole="button" accessibilityLabel={ai(lang, 'close')} style={styles.iconBtn}>
              <Ionicons name="close" size={20} color={COLORS.deepTeal} />
            </TouchableOpacity>
          </View>

          {!chatReady ? (
            <SetupPanel lang={lang} />
          ) : !chat.mock && model.status === 'loading' ? (
            <StatusPanel title={ai(lang, 'loadingModel')}>
              <ActivityIndicator size="small" color={COLORS.deepTeal} />
            </StatusPanel>
          ) : !chat.mock && model.error === 'loadFailed' ? (
            <StatusPanel title={ai(lang, 'startFailedTitle')} body={ai(lang, 'errorReply')}>
              <PrimaryButton label={ai(lang, 'retry')} onPress={() => modelManager.ensureEngine()} style={{ width: '100%' }} />
            </StatusPanel>
          ) : showHistory ? (
            <ChatHistoryList
              lang={lang}
              chats={chat.chats}
              currentId={chat.chatId}
              onOpen={(id) => {
                setShowHistory(false);
                void chat.openChat(id);
              }}
              onDelete={(id) => void chat.removeChat(id)}
            />
          ) : (
            <>
              <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={styles.msgList} keyboardShouldPersistTaps="handled">
                {chat.messages.length === 0 ? (
                  <>
                    <Bubble message={{ id: 'hello', role: 'assistant', text: ai(lang, 'chatHello') }} lang={lang} />
                    <View style={styles.chips}>
                      {QUICK_PROMPTS.map((k) => (
                        <TouchableOpacity key={k} onPress={() => void chat.send(ai(lang, k))} accessibilityRole="button" style={styles.chip}>
                          <Text style={styles.chipTxt}>{ai(lang, k)}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                ) : (
                  chat.messages.map((m) => <Bubble key={m.id} message={m} lang={lang} />)
                )}
              </ScrollView>
              <Text style={styles.disclaimer}>{ai(lang, 'chatDisclaimer')}</Text>
              <View style={styles.inputRow}>
                <TextInput
                  value={input}
                  onChangeText={setInput}
                  placeholder={ai(lang, 'placeholder')}
                  placeholderTextColor={PALETTE.grey[500]}
                  style={styles.input}
                  multiline
                  maxLength={500}
                  onSubmitEditing={submit}
                  blurOnSubmit
                  returnKeyType="send"
                />
                {chat.busy ? (
                  <TouchableOpacity onPress={chat.stop} accessibilityRole="button" accessibilityLabel={ai(lang, 'stop')} style={[styles.sendBtn, { backgroundColor: PALETTE.error.main }]}>
                    <Ionicons name="stop" size={18} color="#FFFFFF" />
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    onPress={submit}
                    disabled={!input.trim()}
                    accessibilityRole="button"
                    accessibilityLabel={ai(lang, 'send')}
                    style={[styles.sendBtn, !input.trim() && { opacity: 0.45 }]}
                  >
                    <Ionicons name="arrow-up" size={20} color="#FFFFFF" />
                  </TouchableOpacity>
                )}
              </View>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Saved chats, newest first. Tap to open; the bin asks once inline before deleting. */
function ChatHistoryList({
  lang,
  chats,
  currentId,
  onOpen,
  onDelete,
}: {
  lang: Language;
  chats: ChatSummary[];
  currentId: string;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  if (chats.length === 0) {
    return (
      <View style={styles.setup}>
        <Ionicons name="chatbubbles-outline" size={34} color={PALETTE.grey[500]} />
        <Text style={styles.setupBody}>{ai(lang, 'noChats')}</Text>
      </View>
    );
  }
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.msgList}>
      <Text style={styles.historyHeading}>{ai(lang, 'chatHistory')}</Text>
      {chats.map((c) => {
        const confirming = confirmId === c.id;
        const when = new Date(c.updatedAt);
        return (
          <View key={c.id} style={[styles.historyRow, c.id === currentId && styles.historyRowOn]}>
            {confirming ? (
              <>
                <Text style={[styles.historyTitle, { flex: 1 }]}>{ai(lang, 'deleteChatConfirm')}</Text>
                <TouchableOpacity onPress={() => setConfirmId(null)} accessibilityRole="button" style={styles.historyBtn}>
                  <Text style={styles.historyBtnTxt}>{ai(lang, 'cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setConfirmId(null);
                    onDelete(c.id);
                  }}
                  accessibilityRole="button"
                  style={[styles.historyBtn, styles.historyBtnDanger]}
                >
                  <Text style={[styles.historyBtnTxt, { color: '#FFFFFF' }]}>{ai(lang, 'deleteBtn')}</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <TouchableOpacity style={{ flex: 1, gap: 2 }} onPress={() => onOpen(c.id)} accessibilityRole="button">
                  <Text style={styles.historyTitle} numberOfLines={2}>
                    {c.title || ai(lang, 'newChat')}
                  </Text>
                  <Text style={styles.historyMeta}>
                    {when.toLocaleDateString()} · {when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ·{' '}
                    {ai(lang, 'msgCount', { n: c.count })}
                    {c.id === currentId ? ` · ${ai(lang, 'currentChat')}` : ''}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setConfirmId(c.id)}
                  accessibilityRole="button"
                  accessibilityLabel={ai(lang, 'deleteChat')}
                  style={styles.binBtn}
                >
                  <Ionicons name="trash-outline" size={18} color={PALETTE.error.main} />
                </TouchableOpacity>
              </>
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}

function Bubble({ message, lang }: { message: ChatMessage; lang: Language }) {
  const mine = message.role === 'user';
  if (message.pending && !message.text) {
    return (
      <View style={[styles.bubble, styles.botBubble, styles.pendingRow]}>
        <ActivityIndicator size="small" color={COLORS.deepTeal} />
        <Text style={styles.botTxt}>{ai(lang, 'thinking')}</Text>
      </View>
    );
  }
  return (
    <View style={[styles.bubble, mine ? styles.userBubble : styles.botBubble, message.error && styles.errBubble]}>
      {mine ? <Text style={styles.userTxt}>{message.text}</Text> : <SimpleMarkdown text={message.text} />}
    </View>
  );
}

/** Bullets and **bold** only: enough for the short answers the prompt asks for. */
function SimpleMarkdown({ text }: { text: string }) {
  const lines = text.split('\n').filter((l, i, all) => l.trim() || (i > 0 && all[i - 1].trim()));
  return (
    <View style={{ gap: 4 }}>
      {lines.map((line, i) => {
        const bullet = /^\s*([-*•]|\d+\.)\s+/.exec(line);
        const body = bullet ? line.slice(bullet[0].length) : line.replace(/^#+\s*/, '');
        const parts = body.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
        const rendered = parts.map((p, j) =>
          p.startsWith('**') && p.endsWith('**') ? (
            <Text key={j} style={{ fontFamily: FONT_FAMILY.bold }}>
              {p.slice(2, -2)}
            </Text>
          ) : (
            p
          )
        );
        return bullet ? (
          <View key={i} style={{ flexDirection: 'row', gap: 6 }}>
            <Text style={styles.botTxt}>•</Text>
            <Text style={[styles.botTxt, { flex: 1 }]}>{rendered}</Text>
          </View>
        ) : (
          <Text key={i} style={styles.botTxt}>
            {rendered}
          </Text>
        );
      })}
    </View>
  );
}

/**
 * Every full-sheet state in the chat (not available, setup/download, starting, failed) uses
 * this one layout: title, text and actions, centered in the sheet. Alphi sits above the sheet.
 */
function StatusPanel({ title, body, children }: { title: string; body?: string; children?: React.ReactNode }) {
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.setup}>
      <Text style={styles.setupTitle}>{title}</Text>
      {body ? <Text style={styles.setupBody}>{body}</Text> : null}
      {children}
    </ScrollView>
  );
}

function SetupPanel({ lang }: { lang: Language }) {
  const s = useModelState();
  const size = s.model ? formatBytes(s.model.sizeBytes) : '';

  if (s.status === 'unsupported') {
    const lowRam = s.error === 'lowRam';
    const minRamGb = Math.min(...MODELS.map((m) => m.minRamGb));
    return (
      <StatusPanel
        title={ai(lang, lowRam || deviceCannotRunAi ? 'cantRunTitle' : 'unsupportedTitle')}
        body={
          lowRam
            ? `${ai(lang, 'lowRam', { ram: s.errorDetail ?? '?', min: minRamGb })} ${ai(lang, 'insightsStillWork')}`
            : deviceCannotRunAi
              ? `${ai(lang, 'deviceUnsupported')} ${ai(lang, 'insightsStillWork')}`
              : ai(lang, 'unsupportedBody')
        }
      >
        <PrimaryButton
          label={ai(lang, 'openInsights')}
          onPress={() => {
            closeCareChat();
            setAiState({ insightsOpen: true });
          }}
          style={{ width: '100%' }}
        />
      </StatusPanel>
    );
  }

  const minRam = Math.min(...MODELS.map((m) => m.minRamGb));
  const errorText =
    s.error === 'lowRam'
      ? ai(lang, 'lowRam', { ram: s.errorDetail ?? '?', min: minRam })
      : s.error === 'lowDisk'
        ? ai(lang, 'lowDisk', { need: s.errorDetail ?? '' })
        : s.error === 'downloadFailed'
          ? ai(lang, 'downloadFailed')
          : s.error === 'checksumFailed'
            ? ai(lang, 'checksumFailed')
            : null;

  // No download yet: the user picks Lite or Full before anything is fetched.
  const choosing = s.status === 'not_installed' && s.fits.length > 0;
  return (
    <StatusPanel title={ai(lang, 'setupTitle')} body={ai(lang, 'setupBody')}>
      <Text style={styles.setupNote}>{ai(lang, 'wifiNote')}</Text>
      {errorText ? <Text style={styles.errorTxt}>{errorText}</Text> : null}

      {choosing ? (
        <View style={{ width: '100%', gap: 10 }}>
          <Text style={styles.pickTitle}>{ai(lang, 'pickModel')}</Text>
          {[...MODELS].reverse().map((m) => (
            <ModelOption key={m.id} lang={lang} model={m} fits={s.fits.includes(m.id)} suggested={s.suggestedId === m.id} ramGb={s.ramGb} />
          ))}
        </View>
      ) : null}

      {s.status === 'downloading' || s.status === 'paused' ? (
        <View style={{ width: '100%', gap: 6 }}>
          <PercentBar percent={Math.round(s.progress * 100)} color={COLORS.deepTeal} />
          <Text style={styles.setupNote}>
            {Math.round(s.progress * 100)}% · {formatBytes(s.bytesWritten)} / {size}
          </Text>
        </View>
      ) : null}
      {s.status === 'verifying' ? (
        <View style={styles.loadingBar}>
          <ActivityIndicator size="small" color={COLORS.deepTeal} />
          <Text style={styles.loadingTxt}>{ai(lang, 'verifying')}</Text>
        </View>
      ) : null}

      {s.model && !choosing ? (
        <View style={styles.setupBtns}>
          {s.status === 'downloading' ? (
            <PrimaryButton label={ai(lang, 'pause')} tone="outline" onPress={() => modelManager.pauseDownload()} style={{ flex: 1 }} />
          ) : null}
          {s.status === 'paused' ? (
            <PrimaryButton label={ai(lang, 'resume')} onPress={() => modelManager.resumeDownload()} style={{ flex: 1 }} />
          ) : null}
          {s.status === 'downloading' || s.status === 'paused' ? (
            <PrimaryButton label={ai(lang, 'cancel')} tone="cancel" onPress={() => modelManager.cancelDownload()} style={{ flex: 1 }} />
          ) : null}
        </View>
      ) : null}
    </StatusPanel>
  );
}

/** One size choice (Lite or Full) with its download size; Full is greyed out on phones with too little memory. */
function ModelOption({
  lang,
  model,
  fits,
  suggested,
  ramGb,
}: {
  lang: Language;
  model: ModelSpec;
  fits: boolean;
  suggested: boolean;
  ramGb: number | null;
}) {
  const lite = model.id === LITE_MODEL_ID;
  return (
    <TouchableOpacity
      disabled={!fits}
      onPress={() => void modelManager.startDownload(model.id)}
      accessibilityRole="button"
      accessibilityState={{ disabled: !fits }}
      style={[styles.option, suggested && styles.optionSuggested, !fits && { opacity: 0.5 }]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={styles.optionTitle}>{ai(lang, lite ? 'modelLiteTitle' : 'modelFullTitle')}</Text>
          {suggested ? <Text style={styles.optionBadge}>{ai(lang, 'recommended')}</Text> : null}
        </View>
        <Text style={styles.optionBody}>
          {fits
            ? ai(lang, lite ? 'modelLiteBody' : 'modelFullBody', { min: model.minRamGb })
            : ai(lang, 'modelNeedsRam', { min: model.minRamGb, ram: ramGb ?? '?' })}
        </Text>
      </View>
      <View style={styles.optionSize}>
        <Ionicons name="download-outline" size={16} color={COLORS.deepTeal} />
        <Text style={styles.optionSizeTxt}>{formatBytes(model.sizeBytes)}</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(16, 32, 36, 0.45)' },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  botAbove: { alignItems: 'center', marginBottom: -6, zIndex: 1 },
  sheet: {
    height: '78%',
    flexShrink: 1,
    backgroundColor: COLORS.appBg,
    borderTopLeftRadius: RADII.lg,
    borderTopRightRadius: RADII.lg,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.grey[200],
  },
  title: { fontFamily: FONT_FAMILY.extraBold, fontSize: 17, color: COLORS.deepTeal },
  sub: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: PALETTE.grey[700] },
  iconBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.softAqua },
  iconBtnOn: { backgroundColor: COLORS.deepTeal },
  historyHeading: { fontFamily: FONT_FAMILY.bold, fontSize: 13, color: PALETTE.grey[700], marginBottom: 2 },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    paddingLeft: 14,
    paddingRight: 8,
    paddingVertical: 10,
    minHeight: 60,
  },
  historyRowOn: { borderColor: COLORS.aquaBorder, backgroundColor: COLORS.softAqua },
  historyTitle: { fontFamily: FONT_FAMILY.semiBold, fontSize: 14, color: COLORS.ink },
  historyMeta: { fontFamily: FONT_FAMILY.regular, fontSize: 11.5, color: PALETTE.grey[600] },
  binBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  historyBtn: { paddingHorizontal: 12, minHeight: 34, borderRadius: RADII.pill, justifyContent: 'center', backgroundColor: PALETTE.grey[200] },
  historyBtnDanger: { backgroundColor: PALETTE.error.main },
  historyBtnTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12.5, color: COLORS.ink },
  msgList: { padding: 14, gap: 10 },
  bubble: { maxWidth: '88%', borderRadius: 16, paddingHorizontal: 13, paddingVertical: 10 },
  userBubble: { alignSelf: 'flex-end', backgroundColor: COLORS.deepTeal, borderBottomRightRadius: 4 },
  botBubble: { alignSelf: 'flex-start', backgroundColor: '#FFFFFF', borderBottomLeftRadius: 4, borderWidth: 1, borderColor: PALETTE.grey[200] },
  errBubble: { borderColor: PALETTE.error.light, backgroundColor: PALETTE.error.lighter },
  pendingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  userTxt: { fontFamily: FONT_FAMILY.semiBold, fontSize: 14, lineHeight: 20, color: '#FFFFFF' },
  botTxt: { fontFamily: FONT_FAMILY.regular, fontSize: 14, lineHeight: 21, color: COLORS.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: { borderWidth: 1.5, borderColor: COLORS.aquaBorder, backgroundColor: '#FFFFFF', borderRadius: RADII.pill, paddingHorizontal: 12, minHeight: 36, justifyContent: 'center' },
  chipTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12.5, color: COLORS.deepTeal },
  disclaimer: { fontFamily: FONT_FAMILY.regular, fontSize: 11, color: PALETTE.grey[600], textAlign: 'center', paddingHorizontal: 16, paddingBottom: 6 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingTop: 6 },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 110,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: COLORS.aquaBorder,
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingTop: 11,
    paddingBottom: 11,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 14,
    color: COLORS.ink,
  },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.deepTeal, alignItems: 'center', justifyContent: 'center' },
  loadingBar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, justifyContent: 'center' },
  loadingTxt: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12.5, color: COLORS.deepTeal },
  errorTxt: { fontFamily: FONT_FAMILY.semiBold, fontSize: 13, color: PALETTE.error.dark, textAlign: 'center', paddingHorizontal: 16 },
  // Centered in the sheet both ways; still scrolls when the content is taller than the sheet
  setup: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 20, paddingBottom: 48, gap: 12 },
  setupTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 18, color: COLORS.ink, textAlign: 'center' },
  setupBody: { fontFamily: FONT_FAMILY.regular, fontSize: 14, lineHeight: 21, color: PALETTE.grey[700], textAlign: 'center' },
  setupNote: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: PALETTE.grey[600], textAlign: 'center' },
  setupBtns: { flexDirection: 'row', gap: 10, width: '100%' },
  pickTitle: { fontFamily: FONT_FAMILY.bold, fontSize: 13.5, color: COLORS.ink, textAlign: 'center', marginTop: 4 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: RADII.md,
    borderWidth: 1.5,
    borderColor: PALETTE.grey[300],
    backgroundColor: '#FFFFFF',
  },
  optionSuggested: { borderColor: COLORS.deepTeal, backgroundColor: COLORS.softAqua },
  optionTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 15, color: COLORS.ink },
  optionBadge: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 10.5,
    color: '#FFFFFF',
    backgroundColor: COLORS.deepTeal,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  optionBody: { fontFamily: FONT_FAMILY.regular, fontSize: 12.5, lineHeight: 18, color: PALETTE.grey[700] },
  optionSize: { alignItems: 'center', gap: 2 },
  optionSizeTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.deepTeal },
});
