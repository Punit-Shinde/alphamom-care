import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ai } from '../../../../ai/i18n';
import { formatBytes, LITE_MODEL_ID, type ModelSpec } from '../../../../ai/model/catalog';
import { modelManager } from '../../../../ai/model/modelRuntime';
import type { Language } from '../../../../i18n/translations';
import { COLORS } from '../../../../theme';
import { styles } from '../styles';

/** One size choice (Lite or Full) with its download size; Full is greyed out on phones with too little memory. */
export function ModelOption({
  lang,
  model,
  fits,
  suggested,
  ramGb,
}: {
  lang: Language;
  model: ModelSpec;
  fits: boolean;
  suggested: boolean;
  ramGb: number | null;
}) {
  const lite = model.id === LITE_MODEL_ID;
  return (
    <TouchableOpacity
      disabled={!fits}
      onPress={() => void modelManager.startDownload(model.id)}
      accessibilityRole="button"
      accessibilityState={{ disabled: !fits }}
      style={[styles.option, suggested && styles.optionSuggested, !fits && { opacity: 0.5 }]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={styles.optionTitle}>{ai(lang, lite ? 'modelLiteTitle' : 'modelFullTitle')}</Text>
          {suggested ? <Text style={styles.optionBadge}>{ai(lang, 'recommended')}</Text> : null}
        </View>
        <Text style={styles.optionBody}>
          {fits
            ? ai(lang, lite ? 'modelLiteBody' : 'modelFullBody', { min: model.minRamGb })
            : ai(lang, 'modelNeedsRam', { min: model.minRamGb, ram: ramGb ?? '?' })}
        </Text>
      </View>
      <View style={styles.optionSize}>
        <Ionicons name="download-outline" size={16} color={COLORS.deepTeal} />
        <Text style={styles.optionSizeTxt}>{formatBytes(model.sizeBytes)}</Text>
      </View>
    </TouchableOpacity>
  );
}
