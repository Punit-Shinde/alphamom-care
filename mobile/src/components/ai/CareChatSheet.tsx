import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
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
import { ai, type AiKey } from '../../ai/i18n';
import { formatBytes } from '../../ai/model/catalog';
import { modelManager, useModelState } from '../../ai/model/modelRuntime';
import { closeCareChat, setAiState, useAiState, type BotMood } from '../../ai/store';
import type { Language } from '../../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../theme';
import { PrimaryButton } from '../CommonUI';
import { CareBotVector } from './CareBotVector';
import { PercentBar } from './charts';

const QUICK_PROMPTS: AiKey[] = ['qp_cycles', 'qp_meds', 'qp_visit', 'qp_child'];

export function CareChatSheet({ lang }: { lang: Language }) {
  const open = useAiState((s) => s.chatOpen);
  const seedPrompt = useAiState((s) => s.seedPrompt);
  const model = useModelState();
  const insets = useSafeAreaInsets();
  const chat = useCareChat(lang);
  const [input, setInput] = useState('');
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const chatReady = chat.mock || ['installed', 'loading', 'ready'].includes(model.status);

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
    <Modal visible={open} transparent animationType="slide" onRequestClose={closeCareChat} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={closeCareChat} accessibilityLabel={ai(lang, 'close')} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheetWrap} pointerEvents="box-none">
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <View style={styles.grabber} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{ai(lang, 'chatTitle')}</Text>
              <Text style={styles.sub}>{ai(lang, 'chatSub')}</Text>
            </View>
            {chatReady && chat.messages.length > 0 ? (
              <TouchableOpacity onPress={() => void chat.newChat()} accessibilityRole="button" accessibilityLabel={ai(lang, 'newChat')} style={styles.iconBtn}>
                <Ionicons name="refresh" size={18} color={COLORS.deepTeal} />
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity onPress={closeCareChat} accessibilityRole="button" accessibilityLabel={ai(lang, 'close')} style={styles.iconBtn}>
              <Ionicons name="close" size={20} color={COLORS.deepTeal} />
            </TouchableOpacity>
          </View>

          {!chatReady ? (
            <SetupPanel lang={lang} />
          ) : !chat.mock && model.status === 'loading' ? (
            <StatusPanel mood="thinking" title={ai(lang, 'loadingModel')}>
              <ActivityIndicator size="small" color={COLORS.deepTeal} />
            </StatusPanel>
          ) : !chat.mock && model.error === 'loadFailed' ? (
            <StatusPanel mood="alert" title={ai(lang, 'startFailedTitle')} body={ai(lang, 'errorReply')}>
              <PrimaryButton label={ai(lang, 'retry')} onPress={() => modelManager.ensureEngine()} style={{ width: '100%' }} />
            </StatusPanel>
          ) : (
            <>
              <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={styles.msgList} keyboardShouldPersistTaps="handled">
                {chat.messages.length === 0 ? (
                  <>
                    {/* Waiting for the first question; leaves once a message is sent, returns on New chat */}
                    <View style={styles.emptyBot}>
                      <CareBotVector mood="question" size={120} />
                    </View>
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
 * this one layout: bot, title, text and actions, centered in the sheet.
 */
function StatusPanel({
  mood,
  title,
  body,
  children,
}: {
  mood: BotMood;
  title: string;
  body?: string;
  children?: React.ReactNode;
}) {
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.setup}>
      <CareBotVector mood={mood} size={120} />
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
    return (
      <StatusPanel mood="sleeping" title={ai(lang, 'unsupportedTitle')} body={ai(lang, 'unsupportedBody')}>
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

  const errorText =
    s.error === 'lowRam'
      ? ai(lang, 'lowRam', { ram: s.errorDetail ?? '?' })
      : s.error === 'lowDisk'
        ? ai(lang, 'lowDisk', { need: s.errorDetail ?? '' })
        : s.error === 'downloadFailed'
          ? ai(lang, 'downloadFailed')
          : s.error === 'checksumFailed'
            ? ai(lang, 'checksumFailed')
            : null;

  const busy = s.status === 'downloading' || s.status === 'verifying';
  return (
    <StatusPanel mood={busy ? 'thinking' : errorText ? 'alert' : 'sleeping'} title={ai(lang, 'setupTitle')} body={ai(lang, 'setupBody', { size })}>
      {s.model ? <Text style={styles.setupNote}>{ai(lang, 'wifiNote')}</Text> : null}
      {errorText ? <Text style={styles.errorTxt}>{errorText}</Text> : null}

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

      {s.model && s.error !== 'lowRam' ? (
        <View style={styles.setupBtns}>
          {s.status === 'not_installed' ? (
            <PrimaryButton label={ai(lang, 'download', { size })} onPress={() => modelManager.startDownload()} style={{ flex: 1 }} />
          ) : null}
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

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(16, 32, 36, 0.45)' },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    height: '85%',
    backgroundColor: COLORS.appBg,
    borderTopLeftRadius: RADII.lg,
    borderTopRightRadius: RADII.lg,
    overflow: 'hidden',
  },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: PALETTE.grey[400], marginTop: 8 },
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
  msgList: { padding: 14, gap: 10 },
  emptyBot: { alignItems: 'center', paddingTop: 28, paddingBottom: 8 },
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
});
