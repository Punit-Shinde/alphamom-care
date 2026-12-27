import { useFields, field } from '../../stores/useFields';
import React, { useEffect } from 'react';
import { BackHandler, Pressable, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { getAppMode, type AppMode } from '../../api/client';
import { ai } from '../../ai/i18n';
import { formatBytes, LITE_MODEL_ID } from '../../ai/model/catalog';
import { useModelState } from '../../ai/model/modelRuntime';
import { AlphaMomLogo, Card, KeyboardAwareScrollView, SectionTitle, SubPageHeader } from '../../components/CommonUI';
import { LANGUAGE_LABELS, t, type Language } from '../../i18n/translations';
import { ADMIN_TAPS, isAdminToolsOn, setAdminTools } from '../../preferences/adminTools';
import { COLORS } from '../../theme';
import { styles } from './styles';

/** About page opened from Account, laid out like the pharmacy page: what the app is, version and details. */
export function AboutScreen({ lang, onBack }: { lang: Language; onBack: () => void }) {
  const [{ mode }, { mode: setMode }] = useFields(() => ({ mode: field<AppMode | null>(null) }));
  const model = useModelState();
  const version = Constants.expoConfig?.version ?? '1.0.0';
  // Hidden admin switch: 7 quick taps on the version turn admin tools on (or off again)
  const [{ taps, adminMsg }, { taps: setTaps, adminMsg: setAdminMsg }] = useFields(() => ({ taps: field<{ n: number; at: number }>({ n: 0, at: 0 }), adminMsg: '' }));
  const onVersionTap = () => {
    const now = Date.now();
    const n = now - taps.at < 1500 ? taps.n + 1 : 1;
    if (n >= ADMIN_TAPS) {
      const on = !isAdminToolsOn();
      void setAdminTools(on);
      setAdminMsg(t(lang, on ? 'adminTurnedOn' : 'adminTurnedOff'));
      setTaps({ n: 0, at: 0 });
      return;
    }
    setTaps({ n, at: now });
    // Like Android's developer options: say how many taps are left only near the end
    setAdminMsg(n >= 3 && !isAdminToolsOn() ? t(lang, 'adminTapsLeft').replace('{n}', String(ADMIN_TAPS - n)) : '');
  };

  useEffect(() => {
    void getAppMode().then(setMode);
  }, [setMode]);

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
        ? `${ai(lang, model.model!.id === LITE_MODEL_ID ? 'modelLiteTitle' : 'modelFullTitle')} · ${formatBytes(model.model!.sizeBytes)}${model.backend ? ` · ${model.backend.toUpperCase()}` : ''}`
        : t(lang, 'aiModelNone'),
    },
    { icon: 'language-outline', label: t(lang, 'languagesLabel'), value: Object.values(LANGUAGE_LABELS).join(', ') },
  ];

  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={onBack}
        breadcrumbs={[{ label: t(lang, 'tab_settings'), onPress: onBack }, { label: t(lang, 'aboutTitle') }]}
      />

      <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Card>
          <View style={styles.hero}>
            <AlphaMomLogo size={72} variant="mark" />
            <Text style={styles.appName}>{t(lang, 'appName')}</Text>
            <Text style={styles.tagline}>{t(lang, 'tagline')}</Text>
            <Pressable onPress={onVersionTap} hitSlop={10} testID="about-version">
              <Text style={styles.versionPill}>v{version}</Text>
            </Pressable>
            {adminMsg ? <Text style={styles.tagline}>{adminMsg}</Text> : null}
          </View>
          <Text style={styles.body}>{t(lang, 'aboutBody')}</Text>
        </Card>

        <Card>
          <SectionTitle title={t(lang, 'appDetailsTitle')} subtitle={t(lang, 'versionInfoSub')} />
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
          <SectionTitle title={t(lang, 'privacyTitle')} subtitle={t(lang, 'privacyInfoSub')} />
          <Text style={styles.body}>{t(lang, 'privacyAboutBody')}</Text>
        </Card>

        <Card>
          <SectionTitle title={t(lang, 'medicalNoteTitle')} subtitle={t(lang, 'medicalInfoSub')} />
          <Text style={styles.body}>{t(lang, 'medicalNoteBody')}</Text>
        </Card>
      </KeyboardAwareScrollView>
    </View>
  );
}
