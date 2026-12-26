import React, { useEffect, useRef } from 'react';
import { Platform, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useStore, type StoreApi } from 'zustand';
import { ai } from '../../../../ai/i18n';
import { t, type Language } from '../../../../i18n/translations';
import { COLORS, PALETTE } from '../../../../theme';
import { VoiceMicButton } from '../../../CommonUI';
import { MicLangSwitch } from './MicLangSwitch';
import { styles } from '../styles';

/** How long she pauses typing before the model starts loading. */
const WARM_AFTER_MS = 1500;

/**
 * The message box, its icons and the send button. It reads the text on its own, so a key press
 * re-renders only this row, not the whole chat: on slow phones that made letters stall and then
 * appear all at once.
 */
export const ChatInputRow = React.memo(function ChatInputRow({
  lang,
  store,
  inputRef,
  busy,
  hasAttachment,
  listening,
  onTyped,
  onWarm,
  onSubmit,
  onStop,
  onScan,
  onVoice,
}: {
  lang: Language;
  store: StoreApi<{ input: string }>;
  inputRef: React.RefObject<React.ComponentRef<typeof TextInput> | null>;
  busy: boolean;
  hasAttachment: boolean;
  listening: boolean;
  /** Typing takes over from the mic */
  onTyped: () => void;
  /** Loads the model; heavy, so never while she is typing */
  onWarm: () => void;
  onSubmit: () => void;
  onStop: () => void;
  onScan: () => void;
  onVoice: () => void;
}) {
  const input = useStore(store, (s) => s.input);
  const canSend = !!input.trim() || hasAttachment;

  // Loading the model (up to 2.6 GB) competes with the keyboard for memory and CPU, so it
  // starts once she pauses, not on focus or on each key.
  const warmTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearWarm = () => {
    if (warmTimer.current) clearTimeout(warmTimer.current);
    warmTimer.current = null;
  };
  useEffect(() => clearWarm, []);

  const submit = () => {
    clearWarm();
    onSubmit();
  };

  return (
    <View style={styles.inputRow}>
      {/* The box holds the text and its end icons side by side, so they never overlap */}
      <View style={styles.inputBox}>
        <TextInput
          ref={inputRef}
          value={input}
          onChangeText={(v) => {
            onTyped();
            store.setState({ input: v });
            clearWarm();
            if (v.trim()) warmTimer.current = setTimeout(onWarm, WARM_AFTER_MS);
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
            onPress={onScan}
            accessibilityRole="button"
            accessibilityLabel={t(lang, 'scanBillBtn')}
            hitSlop={4}
            style={styles.inputIconBtn}
            testID="alphi-scan-btn"
          >
            <Ionicons name="scan-outline" size={20} color={COLORS.deepTeal} />
          </TouchableOpacity>
          <MicLangSwitch lang={lang} />
          <VoiceMicButton listening={listening} onPress={onVoice} />
        </View>
      </View>
      {busy ? (
        <TouchableOpacity onPress={onStop} accessibilityRole="button" accessibilityLabel={ai(lang, 'stop')} style={[styles.sendBtn, { backgroundColor: PALETTE.error.main }]}>
          <Ionicons name="stop" size={18} color="#FFFFFF" />
        </TouchableOpacity>
      ) : (
        <TouchableOpacity
          onPress={submit}
          disabled={!canSend}
          accessibilityRole="button"
          accessibilityLabel={ai(lang, 'send')}
          style={[styles.sendBtn, !canSend && { opacity: 0.45 }]}
        >
          <Ionicons name="arrow-up" size={20} color="#FFFFFF" />
        </TouchableOpacity>
      )}
    </View>
  );
});
