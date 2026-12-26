import React from 'react';
import { Text, View } from 'react-native';
import { COLORS } from '../../../theme';
import { styles } from '../styles';

/** One "label ... value" row. flag: a word in red after the value (e.g. a high BP reading). */
export function KV({ k, v, flag }: { k: string; v: string; flag?: string }) {
  return (
    <View style={styles.kv}>
      <Text style={styles.kvK}>{k}</Text>
      <Text style={[styles.kvV, flag ? { color: COLORS.danger } : null]}>
        {v}
        {flag ? ` • ${flag}` : ''}
      </Text>
    </View>
  );
}
