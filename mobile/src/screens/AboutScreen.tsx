import React, { useEffect, useState } from 'react';
import { BackHandler, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { getAppMode, type AppMode } from '../api/client';
import { ai } from '../ai/i18n';
import { formatBytes, LITE_MODEL_ID } from '../ai/model/catalog';
import { useModelState } from '../ai/model/modelRuntime';
import { AlphaMomLogo, Card, KeyboardAwareScrollView, SectionTitle, SubPageHeader } from '../components/CommonUI';
import { LANGUAGE_LABELS, t, type Language } from '../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, NAV_CLEARANCE } from '../theme';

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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.appBg },
  content: { padding: 16, paddingBottom: NAV_CLEARANCE },
  hero: { alignItems: 'center', gap: 4, paddingVertical: 8, marginBottom: 8 },
  appName: { fontFamily: FONT_FAMILY.extraBold, fontSize: 20, color: COLORS.deepTeal, marginTop: 8 },
  tagline: { fontFamily: FONT_FAMILY.semiBold, fontSize: 13, color: PALETTE.grey[700], textAlign: 'center' },
  versionPill: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 12,
    color: COLORS.deepTeal,
    backgroundColor: COLORS.softAqua,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginTop: 6,
    overflow: 'hidden',
  },
  body: { fontFamily: FONT_FAMILY.regular, fontSize: 13.5, lineHeight: 20, color: COLORS.ink },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 12,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.grey[200],
  },
  lastRow: { borderBottomWidth: 0, paddingBottom: 0, marginBottom: 0 },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.softAqua,
  },
  detailLabel: { fontFamily: FONT_FAMILY.semiBold, fontSize: 11.5, color: PALETTE.grey[700] },
  detailValue: { fontFamily: FONT_FAMILY.bold, fontSize: 14, color: COLORS.ink, marginTop: 2 },
});
