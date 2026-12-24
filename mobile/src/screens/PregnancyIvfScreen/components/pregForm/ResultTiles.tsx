import React from 'react';
import { Text, View } from 'react-native';
import { IconTile, formStyles as fs } from '../../../../components/FormKit';
import { t, type Language } from '../../../../i18n/translations';
import type { AppIconName } from '../../../../utils/appIcons';
import { styles } from '../../styles';
import { testResultOptions } from '../../utils';

const ICON: Record<string, AppIconName> = { '': 'result_waiting', positive: 'result_positive', negative: 'result_negative' };

/**
 * Pending / Positive / Negative as big tiles (same stored values as before: '', 'positive',
 * 'negative'). An older result typed as text keeps its own tile, so editing does not lose it.
 */
export function ResultTiles({
  lang,
  label,
  value,
  onChange,
  testIDPrefix,
}: {
  lang: Language;
  label: string;
  value: string;
  onChange: (v: string) => void;
  testIDPrefix: string;
}) {
  return (
    <View>
      <Text style={fs.label}>{label}</Text>
      <View style={[fs.row, { marginBottom: 8, flexWrap: 'wrap' }]}>
        {testResultOptions(lang, value).map((o) => (
          <IconTile
            key={o.value || 'pending'}
            testID={`${testIDPrefix}-${ICON[o.value] ? o.value || 'pending' : 'other'}`}
            icon={ICON[o.value] ?? 'note'}
            label={o.label}
            on={value === o.value}
            onPress={() => onChange(o.value)}
          />
        ))}
      </View>
      <Text style={[styles.muted, { marginBottom: 12 }]}>{t(lang, 'testResultPositiveHint')}</Text>
    </View>
  );
}
