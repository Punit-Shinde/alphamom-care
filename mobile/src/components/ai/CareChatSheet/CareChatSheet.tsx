import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useCareChat } from '../../../ai/chat/useCareChat';
import { ai, type AiKey } from '../../../ai/i18n';
import { modelManager, useModelState } from '../../../ai/model/modelRuntime';
import { isOnDeviceOcrSupported, recognizeImageText } from '../../../ai/native/CareAssistNative';
import { closeCareChat, deriveBotMood, setAiState, useAiState, type BotMood } from '../../../ai/store';
import { t, type Language } from '../../../i18n/translations';
import { COLORS, PALETTE } from '../../../theme';
import { PrimaryButton, useKeyboardHeight, useVoiceDictation, VoiceMicButton, showAppAlert } from '../../CommonUI';
import { CareBotVector } from '../CareBotVector';
import { Bubble } from './components/Bubble';
import { ChatHistoryList } from './components/ChatHistoryList';
import { SetupPanel } from './components/SetupPanel';
import { SlowModelNotice } from './components/SlowModelNotice';
import { ScanAttachmentBar } from './components/ScanAttachmentBar';
import { useModelAutoRelease } from '../../../ai/model/useModelAutoRelease';
import { StatusPanel } from './components/StatusPanel';
import { styles } from './styles';
import { quickPromptKeys } from '../../../ai/chat/phaseGate';
import { usePhaseProfile } from '../../../state/useActiveMode';

export function CareChatSheet({ lang }: { lang: Language }) {
  const open = useAiState((s) => s.chatOpen);
  const seedPrompt = useAiState((s) => s.seedPrompt);
  const scanRequest = useAiState((s) => s.scanRequest);
  const model = useModelState();
  const insets = useSafeAreaInsets();
  const kbHeight = useKeyboardHeight(open);
  const androidKb = Platform.OS === 'android' ? kbHeight : 0;
  const chat = useCareChat(lang);
  // Suggestion chips never point at a module that is off for her stage
  const phase = usePhaseProfile();
  const quickPrompts = quickPromptKeys(phase).map((k) => (k.startsWith('tr_') ? t(lang, k as any) : ai(lang, k as AiKey)));
  const [input, setInput] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [scanning, setScanning] = useState(false);
  const dictation = useVoiceDictation();
  /** The text in the box came from dictation (typing over it makes it typed text again). */
  const dictatedRef = useRef(false);

  // Closing the sheet or leaving the screen turns the microphone off
  const stopDictation = dictation.stop;
  useEffect(() => {
    if (!open) stopDictation();
  }, [open, stopDictation]);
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

  // Warm the engine when she starts typing, not when the sheet opens: a scan or a look at an
  // old chat needs no model, and loading the Full one (about 2.6 GB) slowed the whole phone.
  const warmEngine = () => {
    if (!chat.mock && model.status === 'installed' && !model.error) void modelManager.ensureEngine();
  };
  // Unload it again once the chat has been closed for a while
  useModelAutoRelease(open, chat.busy);

  // "Ask about these charts" opens the sheet with a question to send right away.
  useEffect(() => {
    if (open && seedPrompt && chatReady && !chat.busy) {
      setAiState({ seedPrompt: null });
      void chat.send(seedPrompt);
    }
  }, [open, seedPrompt, chatReady, chat]);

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

  /** The photo's text, read as soon as she picked it, waiting for what to do with it. */
  const [attachment, setAttachment] = useState<{ uri: string; text: string } | null>(null);
  const sendPhoto = (intent: 'medicines' | 'note', instruction = '') => {
    if (!attachment) return;
    chat.proposeScanDrafts(attachment.text, { intent, instruction, imageUri: attachment.uri });
    setAttachment(null);
    setInput('');
    Keyboard.dismiss();
  };

  const submit = () => {
    const q = input.trim();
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
      input,
      (text) => {
        setInput(text);
        dictatedRef.current = true;
      },
      // Adds to what is already in the box, so a second tap doesn't wipe the first part
      { maxLength: 500 }
    );

  /** direct: from the Add medicine form, where the photo is surely medicines; no question. */
  const handlePickAndScan = async (fromCamera: boolean, direct = false) => {
    if (!isOnDeviceOcrSupported()) {
      showAppAlert({ title: t(lang, 'scanBillBtn'), message: t(lang, 'scanUnsupported') });
      return;
    }
    try {
      const perm = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        showAppAlert({ title: t(lang, 'scanBillBtn'), message: t(lang, 'scanPermissionNeeded') });
        return;
      }
      const res = fromCamera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
      if (res.canceled || !res.assets?.[0]?.uri) return;
      setScanning(true);
      const text = await recognizeImageText(res.assets[0].uri);
      setScanning(false);
      if (!text.trim()) {
        showAppAlert({ title: t(lang, 'scanBillBtn'), message: t(lang, 'scanNoText') });
        return;
      }
      if (direct) chat.proposeScanDrafts(text, { intent: 'medicines', imageUri: res.assets[0].uri });
      // Otherwise the photo waits above the box: she says what it is for, or types what to do
      else setAttachment({ uri: res.assets[0].uri, text });
    } catch (e: any) {
      setScanning(false);
      showAppAlert({ title: t(lang, 'scanBillBtn'), message: e?.message || t(lang, 'scanFailed') });
    }
  };

  const promptScanSource = (direct = false) => {
    showAppAlert({
      title: t(lang, 'scanBillBtn'),
      message: t(lang, 'selectOptionSub'),
      buttons: [
        { label: t(lang, 'scanTakePhoto'), onPress: () => void handlePickAndScan(true, direct) },
        { label: t(lang, 'scanChooseGallery'), onPress: () => void handlePickAndScan(false, direct) },
        { label: t(lang, 'cancel'), tone: 'cancel' },
      ],
    });
  };

  // "Scan prescription or bill" from the Add medicine form opens the photo picker right away.
  // Reading the photo needs no AI model; without one the setup panel shows instead.
  useEffect(() => {
    if (!open || !scanRequest) return;
    setAiState({ scanRequest: false });
    if (chatReady) promptScanSource(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, scanRequest, chatReady]);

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
        <View style={[styles.sheet, { paddingBottom: androidKb > 0 ? 10 : Math.max(insets.bottom, 10) }]}>
          <View style={styles.header}>
            {/* Alphi sits beside its name in a circle it pops out of at the top; the header bot
                hides while the chat is open */}
            <View style={styles.avatar} pointerEvents="none">
              <View style={styles.avatarCircle} />
              <View style={styles.avatarBot}>
                <CareBotVector mood={botMood} size={70} onDark="top" />
              </View>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{ai(lang, 'chatTitle')}</Text>
              {/* "Runs fully on your phone" would contradict the panel below when it cannot run here */}
              <Text style={styles.sub}>
                {!chatReady && model.status === 'unsupported' ? t(lang, 'alphiUnavailableSubtitle') : ai(lang, 'chatSub')}
              </Text>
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
              onRename={(id, title) => void chat.renameChat(id, title)}
            />
          ) : (
            <>
              <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={styles.msgList} keyboardShouldPersistTaps="handled">
                {chat.messages.length === 0 ? (
                  <>
                    <Bubble message={{ id: 'hello', role: 'assistant', text: ai(lang, 'chatHello') }} lang={lang} />
                    <View style={styles.chips}>
                      {quickPrompts.map((label) => (
                        <TouchableOpacity key={label} onPress={() => void chat.send(label)} accessibilityRole="button" style={styles.chip}>
                          <Text style={styles.chipTxt}>{label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                ) : (
                  chat.messages.map((m) => (
                    <Bubble key={m.id} message={m} lang={lang} onUpdateDraft={chat.updateDraft} onClarify={chat.answerClarify} />
                  ))
                )}
              </ScrollView>
              {attachment ? (
                <ScanAttachmentBar
                  lang={lang}
                  uri={attachment.uri}
                  onMedicines={() => sendPhoto('medicines', input.trim())}
                  onNote={() => sendPhoto('note')}
                  onRemove={() => setAttachment(null)}
                />
              ) : null}
              <SlowModelNotice lang={lang} />
              <Text style={styles.disclaimer}>{ai(lang, 'chatDisclaimer')}</Text>
              <View style={styles.inputRow}>
                {/* The box holds the text and its end icons side by side, so they never overlap */}
                <View style={styles.inputBox}>
                  <TextInput
                    ref={mainInputRef}
                    onFocus={warmEngine}
                    value={input}
                    onChangeText={(v) => {
                      // Typing takes over from the mic
                      if (dictation.listening) dictation.cancel();
                      dictatedRef.current = false;
                      setInput(v);
                    }}
                    placeholder={ai(lang, 'placeholder')}
                    placeholderTextColor={PALETTE.grey[500]}
                    style={styles.input}
                    multiline
                    maxLength={500}
                    onSubmitEditing={submit}
                    submitBehavior="blurAndSubmit"
                    // The web ignores submitBehavior on a multi-line box: Enter sends, Shift+Enter is a new line
                    onKeyPress={
                      Platform.OS === 'web'
                        ? (e) => {
                            const k = e.nativeEvent as unknown as { key: string; shiftKey?: boolean; isComposing?: boolean };
                            if (k.key === 'Enter' && !k.shiftKey && !k.isComposing) {
                              e.preventDefault();
                              submit();
                            }
                          }
                        : undefined
                    }
                    returnKeyType="send"
                  />
                  {/* End icons: scan a bill or prescription, then voice */}
                  <View style={styles.inputIcons}>
                    <TouchableOpacity
                      onPress={() => promptScanSource()}
                      disabled={scanning}
                      accessibilityRole="button"
                      accessibilityLabel={scanning ? t(lang, 'scanProcessing') : t(lang, 'scanBillBtn')}
                      hitSlop={4}
                      style={styles.inputIconBtn}
                    >
                      {scanning ? (
                        <ActivityIndicator size="small" color={COLORS.deepTeal} />
                      ) : (
                        <Ionicons name="scan-outline" size={20} color={COLORS.deepTeal} />
                      )}
                    </TouchableOpacity>
                    <VoiceMicButton listening={dictation.listening} onPress={toggleVoice} />
                  </View>
                </View>
                {chat.busy ? (
                  <TouchableOpacity onPress={chat.stop} accessibilityRole="button" accessibilityLabel={ai(lang, 'stop')} style={[styles.sendBtn, { backgroundColor: PALETTE.error.main }]}>
                    <Ionicons name="stop" size={18} color="#FFFFFF" />
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    onPress={submit}
                    disabled={!input.trim() && !attachment}
                    accessibilityRole="button"
                    accessibilityLabel={ai(lang, 'send')}
                    style={[styles.sendBtn, !input.trim() && !attachment && { opacity: 0.45 }]}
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
