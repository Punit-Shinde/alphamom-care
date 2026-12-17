import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import {
  isOnDeviceOcrSupported,
  isVoiceInputSupported,
  recognizeImageText,
  startVoiceDictation,
} from '../../../ai/native/CareAssistNative';
import { closeCareChat, deriveBotMood, setAiState, useAiState, type BotMood } from '../../../ai/store';
import { t, type Language } from '../../../i18n/translations';
import { COLORS, PALETTE } from '../../../theme';
import { PrimaryButton, useKeyboardHeight } from '../../CommonUI';
import { CareBotVector } from '../CareBotVector';
import { Bubble } from './components/Bubble';
import { ChatHistoryList } from './components/ChatHistoryList';
import { SetupPanel } from './components/SetupPanel';
import { StatusPanel } from './components/StatusPanel';
import { styles } from './styles';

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
  const [listening, setListening] = useState(false);
  const [scanning, setScanning] = useState(false);
  const stopVoiceRef = useRef<(() => void) | null>(null);
  /** The text in the box came from dictation (typing over it makes it typed text again). */
  const dictatedRef = useRef(false);

  // Closing the sheet or leaving the screen turns the microphone off
  useEffect(() => {
    if (open) return;
    // The session's onEnd turns the mic icon off once the last words are in
    stopVoiceRef.current?.();
  }, [open]);
  useEffect(() => () => stopVoiceRef.current?.(), []);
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
    const source = dictatedRef.current ? 'voice' : 'chat';
    dictatedRef.current = false;
    void chat.send(q, source);
  };

  const toggleVoice = () => {
    if (listening) {
      stopVoiceRef.current?.();
      stopVoiceRef.current = null;
      setListening(false);
      return;
    }
    if (!isVoiceInputSupported()) {
      Alert.alert(t(lang, 'voiceInputBtn'), t(lang, 'voiceUnsupported'));
      return;
    }
    setListening(true);
    stopVoiceRef.current = startVoiceDictation(lang, {
      onTranscript: (text, isFinal) => {
        setInput(text);
        dictatedRef.current = true;
        if (isFinal) setListening(false);
      },
      onEnd: () => {
        setListening(false);
        stopVoiceRef.current = null;
      },
      onError: (msg) => {
        setListening(false);
        stopVoiceRef.current = null;
        Alert.alert(t(lang, 'voiceInputBtn'), msg);
      },
    });
  };

  const handlePickAndScan = async (fromCamera: boolean) => {
    if (!isOnDeviceOcrSupported()) {
      Alert.alert(t(lang, 'scanBillBtn'), t(lang, 'scanUnsupported'));
      return;
    }
    try {
      const perm = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(t(lang, 'scanBillBtn'), 'Permission is needed to read your bill or prescription image.');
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
        Alert.alert(t(lang, 'scanBillBtn'), 'No readable text found in that image.');
        return;
      }
      chat.proposeScanDrafts(text);
    } catch (e: any) {
      setScanning(false);
      Alert.alert(t(lang, 'scanBillBtn'), e?.message || 'Failed to scan image');
    }
  };

  const promptScanSource = () => {
    Alert.alert(t(lang, 'scanBillBtn'), t(lang, 'selectOptionSub'), [
      { text: t(lang, 'scanTakePhoto'), onPress: () => void handlePickAndScan(true) },
      { text: t(lang, 'scanChooseGallery'), onPress: () => void handlePickAndScan(false) },
      { text: t(lang, 'cancel'), style: 'cancel' },
    ]);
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
              onRename={(id, title) => void chat.renameChat(id, title)}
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
                  chat.messages.map((m) => (
                    <Bubble key={m.id} message={m} lang={lang} onUpdateDraft={chat.updateDraft} />
                  ))
                )}
              </ScrollView>
              <Text style={styles.disclaimer}>{ai(lang, 'chatDisclaimer')}</Text>
              <View style={styles.quickActionBar}>
                <TouchableOpacity
                  onPress={toggleVoice}
                  accessibilityRole="button"
                  style={[styles.assistChip, listening && styles.assistChipActive]}
                >
                  <Ionicons name={listening ? 'mic' : 'mic-outline'} size={15} color={listening ? '#FFFFFF' : COLORS.deepTeal} />
                  <Text style={[styles.assistChipTxt, listening && styles.assistChipTxtActive]}>
                    {listening ? t(lang, 'voiceListening') : t(lang, 'voiceInputBtn')}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={promptScanSource}
                  disabled={scanning}
                  accessibilityRole="button"
                  style={styles.assistChip}
                >
                  <Ionicons name="scan-outline" size={15} color={COLORS.deepTeal} />
                  <Text style={styles.assistChipTxt}>
                    {scanning ? t(lang, 'scanProcessing') : t(lang, 'scanBillBtn')}
                  </Text>
                </TouchableOpacity>
              </View>
              <View style={styles.inputRow}>
                <TextInput
                  value={input}
                  onChangeText={(v) => {
                    dictatedRef.current = false;
                    setInput(v);
                  }}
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
