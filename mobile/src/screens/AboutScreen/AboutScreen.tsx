import { useFields, field } from '../../stores/useFields';
import React, { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { getAppMode, type AppMode } from '../../api/client';
import { ai } from '../../ai/i18n';
import { formatBytes, LITE_MODEL_ID } from '../../ai/model/catalog';
import { useModelState } from '../../ai/model/modelRuntime';
import { AlphaMomLogo, Card, KeyboardAwareScrollView, PrimaryButton, SectionTitle } from '../../components/CommonUI';
import { LANGUAGE_LABELS, t, type Language } from '../../i18n/translations';
import { ADMIN_TAPS, isAdminToolsOn, setAdminTools } from '../../preferences/adminTools';
import { COLORS } from '../../theme';
import { styles } from './styles';

/** About page opened from Account: a banner, four quick facts in a grid, privacy (with the terms) and the medical note. */
export function AboutScreen({ lang, onTerms }: { lang: Language; onTerms: () => void }) {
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


  const modelInstalled = model.model && ['installed', 'loading', 'ready'].includes(model.status);
  // Four quick facts in a 2 x 2 grid, like a phone's About page
  const tiles: Array<{ icon: keyof typeof Ionicons.glyphMap; label: string; value: string }> = [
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
    {
      icon: 'language-outline',
      label: t(lang, 'languagesLabel'),
      // Native names only ("हिन्दी", not "हिन्दी (Hindi)"), so the tile stays short
      value: Object.values(LANGUAGE_LABELS).map((l) => l.replace(/\s*\(.*\)\s*$/, '')).join(', '),
    },
  ];

  return (
    <View style={styles.container}>
      <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.banner}>
          <AlphaMomLogo size={64} variant="mark" />
          <Text style={styles.appName}>{t(lang, 'appName')}</Text>
          <Text style={styles.tagline}>{t(lang, 'tagline')}</Text>
          <Text style={styles.bannerBody}>{t(lang, 'aboutBody')}</Text>
        </View>

        <View style={styles.grid}>
          {tiles.map((r, i) => (
            <Pressable
              key={r.label}
              disabled={i !== 0}
              onPress={onVersionTap}
              testID={i === 0 ? 'about-version' : undefined}
              accessibilityLabel={`${r.label}: ${r.value}`}
              style={styles.tile}
            >
              <View style={styles.iconBox}>
                <Ionicons name={r.icon} size={20} color={COLORS.deepTeal} />
              </View>
              <Text style={styles.detailLabel}>{r.label}</Text>
              <Text style={styles.detailValue} numberOfLines={2}>{r.value}</Text>
            </Pressable>
          ))}
        </View>
        {adminMsg ? <Text style={[styles.tagline, { marginBottom: 12 }]}>{adminMsg}</Text> : null}

        <Card>
          <SectionTitle title={t(lang, 'privacyTitle')} subtitle={t(lang, 'privacyInfoSub')} />
          <Text style={styles.body}>{t(lang, 'privacyAboutBody')}</Text>
          <PrimaryButton label={t(lang, 'viewDisclaimer')} tone="outline" onPress={onTerms} style={{ marginTop: 14 }} />
        </Card>

        <Card>
          <SectionTitle title={t(lang, 'medicalNoteTitle')} subtitle={t(lang, 'medicalInfoSub')} />
          <Text style={styles.body}>{t(lang, 'medicalNoteBody')}</Text>
        </Card>
      </KeyboardAwareScrollView>
    </View>
  );
}
