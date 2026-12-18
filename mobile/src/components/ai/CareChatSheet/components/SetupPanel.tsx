import { ActivityIndicator, Text, View } from 'react-native';
import { ai } from '../../../../ai/i18n';
import { formatBytes, MODELS } from '../../../../ai/model/catalog';
import { deviceCannotRunAi } from '../../../../ai/native/LiteRTLM';
import { modelManager, useModelState } from '../../../../ai/model/modelRuntime';
import { closeCareChat, setAiState } from '../../../../ai/store';
import type { Language } from '../../../../i18n/translations';
import { COLORS } from '../../../../theme';
import { PrimaryButton } from '../../../CommonUI';
import { PercentBar } from '../../charts';
import { styles } from '../styles';
import { ModelOption } from './ModelOption';
import { StatusPanel } from './StatusPanel';

export function SetupPanel({ lang }: { lang: Language }) {
  const s = useModelState();
  const size = s.model ? formatBytes(s.model.sizeBytes) : '';

  if (s.status === 'unsupported') {
    const lowRam = s.error === 'lowRam';
    const minRamGb = Math.min(...MODELS.map((m) => m.minRamGb));
    return (
      <StatusPanel
        title={ai(lang, lowRam || deviceCannotRunAi ? 'cantRunTitle' : 'unsupportedTitle')}
        body={
          lowRam
            ? `${ai(lang, 'lowRam', { ram: s.errorDetail ?? '?', min: minRamGb })} ${ai(lang, 'insightsStillWork')}`
            : deviceCannotRunAi
              ? `${ai(lang, 'deviceUnsupported')} ${ai(lang, 'insightsStillWork')}`
              : ai(lang, 'unsupportedBody')
        }
      >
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

  const minRam = Math.min(...MODELS.map((m) => m.minRamGb));
  const errorText =
    s.error === 'lowRam'
      ? ai(lang, 'lowRam', { ram: s.errorDetail ?? '?', min: minRam })
      : s.error === 'lowDisk'
        ? ai(lang, 'lowDisk', { need: s.errorDetail ?? '' })
        : s.error === 'downloadFailed'
          ? ai(lang, 'downloadFailed')
          : s.error === 'checksumFailed'
            ? ai(lang, 'checksumFailed')
            : s.error === 'interrupted'
              ? ai(lang, 'downloadInterrupted')
              : null;

  // No download yet: the user picks Lite or Full before anything is fetched.
  const choosing = s.status === 'not_installed' && s.fits.length > 0;
  return (
    <StatusPanel title={ai(lang, 'setupTitle')} body={ai(lang, 'setupBody')}>
      <Text style={styles.setupNote}>{ai(lang, 'wifiNote')}</Text>
      {errorText ? <Text style={styles.errorTxt}>{errorText}</Text> : null}

      {choosing ? (
        <View style={{ width: '100%', gap: 10 }}>
          <Text style={styles.pickTitle}>{ai(lang, 'pickModel')}</Text>
          {[...MODELS].reverse().map((m) => (
            <ModelOption key={m.id} lang={lang} model={m} fits={s.fits.includes(m.id)} suggested={s.suggestedId === m.id} ramGb={s.ramGb} />
          ))}
        </View>
      ) : null}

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

      {s.model && !choosing ? (
        <View style={styles.setupBtns}>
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
