import { SideDrawer, DrawerHeader } from '../../SideDrawer';
import { useDrawerAnimation } from '../../useDrawerAnimation';
import { createFields, useFields } from '../../../stores/useFields';
import React, { useEffect, useLayoutEffect, useRef } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useCareChat } from '../../../ai/chat/useCareChat';
import { ai, type AiKey } from '../../../ai/i18n';
import { modelManager, useModelState } from '../../../ai/model/modelRuntime';
import { closeCareChat, deriveBotMood, setAiState, useAiState, type BotMood } from '../../../ai/store';
import { scanPhotoSrc } from '../../../services/scanPhotos';
import { ScanStudio, type ScanSource } from '../ScanStudio';
import { useScanFlow } from './useScanFlow';
import { t, type Language } from '../../../i18n/translations';
import { COLORS } from '../../../theme';
import { PrimaryButton, useKeyboardHeight, useVoiceDictation } from '../../CommonUI';
import { ChatInputRow } from './components/ChatInputRow';
import { CareBotVector } from '../CareBotVector';
import { Bubble } from './components/Bubble';
import { EmptyChat } from './components/EmptyChat';
import { ChatHistoryList } from './components/ChatHistoryList';
import { SetupPanel } from './components/SetupPanel';
import { QuickModeBanner } from './components/QuickModeBanner';
import { useDevForcedQuick } from '../../../devTools/aiDebug';
import { SlowModelNotice } from './components/SlowModelNotice';
import { ScanAttachmentBar } from './components/ScanAttachmentBar';
import { useModelAutoRelease } from '../../../ai/model/useModelAutoRelease';
import { styles } from './styles';
import { quickPromptKeys } from '../../../ai/chat/phaseGate';
import { isMockAiEnabled } from '../../../ai/chat/engines';
import { getNowIstTime } from '@shared/dateUtils';
import { usePhaseProfile } from '../../../state/useActiveMode';

/** Messages drawn at first, and added by each "Show earlier messages" tap. */
const PAGE_MESSAGES = 60;

export function CareChatSheet({ lang }: { lang: Language }) {
  const open = useAiState((s) => s.chatOpen);
  const seedPrompt = useAiState((s) => s.seedPrompt);
  const scanRequest = useAiState((s) => s.scanRequest);
  const insets = useSafeAreaInsets();
  const kbHeight = useKeyboardHeight(open);
  const androidKb = Platform.OS === 'android' ? kbHeight : 0;
  const chat = useCareChat(lang);
  // Suggestion chips never point at a module that is off for her stage
  const phase = usePhaseProfile();
  const model = useModelState();
  // Tester tools can force quick mode: the chip shows and the model is not warmed (false otherwise)
  const forcedQuick = useDevForcedQuick(model.model?.id);
  const modelUsable = ['installed', 'loading', 'ready'].includes(model.status);
  const istHour = Number(getNowIstTime().slice(0, 2));
  const quickPrompts = quickPromptKeys(phase, { hour: istHour, modelUsable: modelUsable || isMockAiEnabled() }).map((k) =>
    k.startsWith('tr_') ? t(lang, k as any) : ai(lang, k as AiKey)
  );
  const [{ showHistory, shownCount, awayFromEnd }, { showHistory: setShowHistory, shownCount: setShownCount, awayFromEnd: setAwayFromEnd }] = useFields(() => ({
    showHistory: false,
    /** Scrolled up from the latest message: shows the jump-down button */
    awayFromEnd: false,
    /** How many of the latest messages are drawn; a long chat stays quick ("Show earlier" adds more). */
    shownCount: PAGE_MESSAGES,
  }));
  // Another chat opens at its latest messages
  useEffect(() => setShownCount(PAGE_MESSAGES), [chat.chatId, setShownCount]);
  const visible = chat.messages.length > shownCount ? chat.messages.slice(-shownCount) : chat.messages;
  const hiddenCount = chat.messages.length - visible.length;
  // The box's text lives in its own store: only the input row re-renders on a key press
  const [{ textFields }] = useFields(() => ({ textFields: createFields({ input: '' }) }));
  const getInput = () => textFields.store.getState().input;
  const setInput = textFields.setters.input;
  const dictation = useVoiceDictation();
  /** The text in the box came from dictation (typing over it makes it typed text again). */
  const dictatedRef = useRef(false);

  // Closing the sheet or leaving the screen turns the microphone off
  const stopDictation = dictation.stop;
  useEffect(() => {
    if (!open) stopDictation();
  }, [open, stopDictation]);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  // The chat is always open: cards, instant answers, scan and voice need no model (decide.ts).
  // The setup panel shows only when she asks for it from the quick-mode bar.
  const [{ showSetup }, { showSetup: setShowSetup }] = useFields(() => ({ showSetup: false }));
  const liveMood = useAiState(deriveBotMood);
  // Alphi stands above the sheet (never inside it) and shows what the chat is doing.
  const botMood: BotMood = chat.busy
    ? liveMood
    : !chat.mock && (model.status === 'loading' || model.status === 'downloading' || model.status === 'verifying')
      ? 'thinking'
      : !chat.mock && model.error === 'loadFailed'
        ? 'alert'
        : chat.messages.length === 0
          ? 'question'
          : 'idle';

  // Warm the engine once she pauses typing (ChatInputRow), not when the sheet opens or the box
  // gets focus: loading the Full model (about 2.6 GB) slowed the whole phone, keyboard included.
  const warmEngine = () => {
    if (!chat.mock && !forcedQuick && model.status === 'installed' && !model.error) void modelManager.ensureEngine();
  };
  // Unload it again once the chat has been closed for a while
  useModelAutoRelease(open, chat.busy);

  // "Ask about these charts" opens the sheet with a question to send right away.
  useEffect(() => {
    if (open && seedPrompt && !chat.busy) {
      setAiState({ seedPrompt: null });
      void chat.send(seedPrompt);
    }
  }, [open, seedPrompt, chat]);

  // Follow the chat to the end when a message arrives, a reply streams in, or a card moves to
  // its next step. Typing in a save card changes nothing here, so the box she is typing in
  // stays where it is.
  const lastMsg = chat.messages[chat.messages.length - 1];
  const scrollKey = lastMsg
    ? `${chat.messages.length}:${lastMsg.id}:${lastMsg.text?.length ?? 0}:${(lastMsg.drafts ?? [])
        .map((d) => `${d.status}${d.asks?.length ?? 0}`)
        .join(',')}`
    : '';
  const mainInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      // Never pull the list away from a box in a card that has the keyboard
      const focused = TextInput.State.currentlyFocusedInput?.();
      if (focused && (focused as unknown) !== mainInputRef.current) return;
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 50);
    return () => clearTimeout(t);
  }, [scrollKey]);

  // Scan: photos or a PDF, the scan screen, then what she chose waits above the box
  const scan = useScanFlow(lang, { open, scanRequest, onDirect: (r) => void chat.proposeScanResult(r) });
  const attachment = scan.attachment;
  const sendPhoto = (intent: 'medicines' | 'note', instruction = '') => {
    if (!attachment) return;
    void chat.proposeScanResult(attachment, { instruction, asNote: intent === 'note' });
    scan.setAttachment(null);
    setInput('');
    Keyboard.dismiss();
  };

  const submit = () => {
    const q = getInput().trim();
    if (attachment) {
      // Her words go with the photo. "Save it as a note" is a note; anything else is medicines.
      const wantsNote = /\b(note|notes)\b|नोट|नोंद/i.test(q) && !/\b(med|meds|medicine|medicines|tablet|tablets|dose)\b|दवा|औषध/i.test(q);
      sendPhoto(wantsNote ? 'note' : 'medicines', q);
      return;
    }
    if (!q) return;
    // Sending ends dictation; words still arriving must not refill the box
    dictation.cancel();
    setInput('');
    // Close the keyboard so the reply is not hidden behind it
    Keyboard.dismiss();
    const source = dictatedRef.current ? 'voice' : 'chat';
    dictatedRef.current = false;
    void chat.send(q, source);
  };

  const toggleVoice = () =>
    dictation.toggle(
      getInput(),
      (text) => {
        setInput(text);
        dictatedRef.current = true;
      },
      // Adds to what is already in the box, so a second tap doesn't wipe the first part
      { maxLength: 500 }
    );

  // Stable handlers that call the latest closures, so the memoised input row skips parent renders
  const latest = useRef({ submit, toggleVoice, warmEngine, dictation, scan, chat });
  useLayoutEffect(() => {
    latest.current = { submit, toggleVoice, warmEngine, dictation, scan, chat };
  });
  const [{ rowHandlers }] = useFields(() => ({ rowHandlers: {
    onTyped: () => {
      const l = latest.current;
      if (l.dictation.listening) l.dictation.cancel();
      dictatedRef.current = false;
    },
    onWarm: () => latest.current.warmEngine(),
    onSubmit: () => latest.current.submit(),
    onStop: () => latest.current.chat.stop(),
    onAttach: (source: ScanSource) => void latest.current.scan.start(false, source),
    onVoice: () => latest.current.toggleVoice(),
  } }));

  const { fadeAnim, slideAnim, closeDrawer } = useDrawerAnimation(open, closeCareChat);
  return (
    <SideDrawer visible={open} onBack={closeDrawer} fadeAnim={fadeAnim} slideAnim={slideAnim}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        // Android does not resize a modal for the keyboard (edge to edge), so lift the sheet
        // by the keyboard's height ourselves; the sheet shrinks to fit the space left.
        style={[styles.sheetWrap, { paddingTop: insets.top }, androidKb > 0 && { paddingBottom: androidKb }]}
        pointerEvents="box-none"
      >
        <View style={[styles.sheet, { paddingBottom: androidKb > 0 ? 10 : Math.max(insets.bottom, 10) }]}>
          <DrawerHeader
            lang={lang}
            title={ai(lang, 'chatTitle')}
            /* "Runs fully on your phone" would be wrong where the model cannot run: quick mode there */
            subtitle={!chat.mock && model.status === 'unsupported' ? ai(lang, 'qm_subtitle') : ai(lang, 'chatSub')}
            onClose={closeDrawer}
            style={styles.header}
            left={
              <>
                {/* Alphi sits beside its name in a circle it pops out of at the top */}
                <View style={styles.avatar} pointerEvents="none">
                  <View style={styles.avatarCircle} />
                  <View style={styles.avatarBot}>
                    <CareBotVector mood={botMood} size={52} onDark="top" />
                  </View>
                </View>
              </>
            }
            actions={
              <>
                {!showSetup ? (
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
                      <Ionicons name="create-outline" size={20} color={COLORS.deepTeal} />
                    </TouchableOpacity>
                  </>
                ) : null}
              </>
            }
          />

          {showSetup ? (
            <View style={{ flex: 1 }}>
              <SetupPanel lang={lang} />
              <PrimaryButton label={ai(lang, 'qm_backToChat')} tone="outline" onPress={() => setShowSetup(false)} style={{ marginHorizontal: 16, marginBottom: 12 }} />
            </View>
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
              onRename={(id, title) => void chat.renameChat(id, title)}
            />
          ) : (
            <>
              {!chat.mock || forcedQuick ? <QuickModeBanner lang={lang} onSetup={() => setShowSetup(true)} /> : null}
              <View style={{ flex: 1 }}>
                <ScrollView
                  ref={scrollRef}
                  style={{ flex: 1 }}
                  contentContainerStyle={[styles.msgList, chat.messages.length === 0 && { flexGrow: 1 }]}
                  keyboardShouldPersistTaps="handled"
                  scrollEventThrottle={100}
                  onScroll={(e) => {
                    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
                    const away = contentSize.height - contentOffset.y - layoutMeasurement.height > 240;
                    if (away !== awayFromEnd) setAwayFromEnd(away);
                  }}
                >
                  {chat.messages.length === 0 ? (
                    <EmptyChat lang={lang} prompts={quickPrompts} busy={chat.busy} onPick={(p) => void chat.send(p)} />
                  ) : (
                    <>
                      {hiddenCount > 0 ? (
                        <TouchableOpacity
                          onPress={() => setShownCount((n) => n + PAGE_MESSAGES)}
                          accessibilityRole="button"
                          style={[styles.chip, { alignSelf: 'center', marginBottom: 8 }]}
                        >
                          <Text style={styles.chipTxt}>{ai(lang, 'ch_showEarlier')}</Text>
                        </TouchableOpacity>
                      ) : null}
                      {visible.map((m) => (
                        <Bubble key={m.id} message={m} lang={lang} onUpdateDraft={chat.updateDraft} onClarify={chat.answerClarify} />
                      ))}
                    </>
                  )}
                </ScrollView>
                {awayFromEnd && chat.messages.length > 0 ? (
                  <TouchableOpacity
                    onPress={() => scrollRef.current?.scrollToEnd({ animated: true })}
                    accessibilityRole="button"
                    accessibilityLabel={ai(lang, 'jumpLatest')}
                    style={styles.jumpBtn}
                  >
                    <Ionicons name="arrow-down" size={20} color={COLORS.deepTeal} />
                  </TouchableOpacity>
                ) : null}
              </View>
              {attachment ? (
                <ScanAttachmentBar
                  lang={lang}
                  uri={scanPhotoSrc(attachment.photos.find(Boolean))}
                  onMedicines={() => sendPhoto('medicines', getInput().trim())}
                  onNote={() => sendPhoto('note')}
                  onRemove={() => scan.setAttachment(null)}
                />
              ) : null}
              <SlowModelNotice lang={lang} />
              <ChatInputRow
                lang={lang}
                store={textFields.store}
                inputRef={mainInputRef}
                busy={chat.busy}
                hasAttachment={!!attachment}
                listening={dictation.listening}
                {...rowHandlers}
              />
              {/* Under the box in small print, like "… can make mistakes" in other AI apps */}
              <Text style={styles.disclaimer}>{ai(lang, 'chatDisclaimer')}</Text>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
      <ScanStudio
        key={scan.studio ? scan.studio.uris.join('|') : 'none'}
        visible={!!scan.studio}
        lang={lang}
        uris={scan.studio?.uris ?? []}
        onClose={scan.close}
        onDone={scan.done}
      />
    </SideDrawer>
  );
}
