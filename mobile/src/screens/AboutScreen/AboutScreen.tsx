import React, { useEffect, useState } from 'react';
import { BackHandler, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { getAppMode, type AppMode } from '../../api/client';
import { ai } from '../../ai/i18n';
import { formatBytes, LITE_MODEL_ID } from '../../ai/model/catalog';
import { useModelState } from '../../ai/model/modelRuntime';
import { AlphaMomLogo, Card, KeyboardAwareScrollView, SectionTitle, SubPageHeader } from '../../components/CommonUI';
import { LANGUAGE_LABELS, t, type Language } from '../../i18n/translations';
import { COLORS } from '../../theme';
import { styles } from './styles';

/** About page opened from Account, laid out like the pharmacy page: what the app is, version and details. */
export function AboutScreen({ lang, onBack }: { lang: Language; onBack: () => void }) {
  const [mode, setMode] = useState<AppMode | null>(null);
  const model = useModelState();
  const version = Constants.expoConfig?.version ?? '1.0.0';

  useEffect(() => {
    void getAppMode().then(setMode);
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  const modelInstalled = model.model && ['installed', 'loading', 'ready'].includes(model.status);
  const rows: Array<{ icon: keyof typeof Ionicons.glyphMap; label: string; value: string }> = [
    { icon: 'pricetag-outline', label: t(lang, 'appVersionLabel'), value: version },
    {
      icon: 'phone-portrait-outline',
      label: t(lang, 'storageModeLabel'),
      value: mode === 'server' ? t(lang, 'storageOnServer') : t(lang, 'storageOnPhone'),
    },
    {
      icon: 'sparkles-outline',
      label: t(lang, 'aiModelLabel'),
      value: modelInstalled
        ? `${ai(lang, model.model!.id === LITE_MODEL_ID ? 'modelLiteTitle' : 'modelFullTitle')} · ${formatBytes(model.model!.sizeBytes)}`
        : t(lang, 'aiModelNone'),
    },
    { icon: 'language-outline', label: t(lang, 'languagesLabel'), value: Object.values(LANGUAGE_LABELS).join(', ') },
  ];

  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={onBack}
        breadcrumbs={[{ label: t(lang, 'tab_settings'), onPress: onBack }, { label: t(lang, 'aboutTitle') }]}
        left={<AlphaMomLogo size={44} variant="mark" />}
        title={t(lang, 'appName')}
      />

      <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Card>
          <View style={styles.hero}>
            <AlphaMomLogo size={72} variant="mark" />
            <Text style={styles.appName}>{t(lang, 'appName')}</Text>
            <Text style={styles.tagline}>{t(lang, 'tagline')}</Text>
            <Text style={styles.versionPill}>v{version}</Text>
          </View>
          <Text style={styles.body}>{t(lang, 'aboutBody')}</Text>
        </Card>

        <Card>
          <SectionTitle title={t(lang, 'appDetailsTitle')} />
          {rows.map((r, i) => (
            <View key={r.label} style={[styles.detailRow, i === rows.length - 1 && styles.lastRow]}>
              <View style={styles.iconBox}>
                <Ionicons name={r.icon} size={18} color={COLORS.deepTeal} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.detailLabel}>{r.label}</Text>
                <Text style={styles.detailValue}>{r.value}</Text>
              </View>
            </View>
          ))}
        </Card>

        <Card>
          <SectionTitle title={t(lang, 'privacyTitle')} />
          <Text style={styles.body}>{t(lang, 'privacyAboutBody')}</Text>
        </Card>

        <Card>
          <SectionTitle title={t(lang, 'medicalNoteTitle')} />
          <Text style={styles.body}>{t(lang, 'medicalNoteBody')}</Text>
        </Card>
      </KeyboardAwareScrollView>
    </View>
  );
}
