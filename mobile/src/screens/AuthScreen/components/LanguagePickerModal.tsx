import { DialogHeader } from '../../../components/CommonUI';
import React from 'react';
import { Modal, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LANGUAGE_LABELS, t, type Language } from '../../../i18n/translations';
import { COLORS } from '../../../theme';
import { styles } from '../styles';

export function LanguagePickerModal({
  lang,
  onChangeLang,
  langMenuOpen,
  setLangMenuOpen,
  topInset,
}: {
  lang: Language;
  onChangeLang: (l: Language) => void;
  langMenuOpen: boolean;
  setLangMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  topInset: number;
}) {
  return (
    <Modal
      visible={langMenuOpen}
      animationType="none"
      transparent
      statusBarTranslucent
      onRequestClose={() => setLangMenuOpen(false)}
    >
      <TouchableOpacity
        style={styles.langBackdrop}
        activeOpacity={1}
        onPress={() => setLangMenuOpen(false)}
      >
        <View style={[styles.langPopover, { top: topInset + 56 }]}>
          <View style={styles.langPopoverTitle}>
            <DialogHeader title={t(lang, 'selectLanguage')} subtitle={LANGUAGE_LABELS[lang]} />
          </View>
          {(['en', 'hi', 'mr'] as Language[]).map((l) => (
            <TouchableOpacity
              key={l}
              onPress={() => {
                onChangeLang(l);
                setLangMenuOpen(false);
              }}
              style={[styles.langOption, lang === l && styles.langOptionActive]}
            >
              <Text style={[styles.langOptionText, lang === l && styles.langOptionTextActive]}>
                {LANGUAGE_LABELS[l]}
              </Text>
              {lang === l ? <Ionicons name="checkmark" size={17} color={COLORS.deepTeal} /> : null}
            </TouchableOpacity>
          ))}
        </View>
      </TouchableOpacity>
    </Modal>
  );
}
