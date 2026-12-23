import { StyleSheet, Text, View } from 'react-native';
import type { Owner } from '../../utils/doseDisplay';
import { FONT_FAMILY } from '../../theme';
import { AppIcon } from './AppIcon';

/** Whose medicine or vaccine this is: "Mother", "Yuvan". One colour per person across the app. */
export function OwnerChip({ owner, size = 'md' }: { owner: Owner; size?: 'md' | 'lg' }) {
  const lg = size === 'lg';
  return (
    <View
      accessibilityLabel={owner.label}
      style={[styles.chip, lg && styles.chipLg, { backgroundColor: owner.color.bg, borderColor: owner.color.border }]}
    >
      <AppIcon name={owner.key === 'self' ? 'person_mother' : 'person_child'} size={lg ? 17 : 14} color={owner.color.fg} />
      <Text style={[styles.txt, lg && styles.txtLg, { color: owner.color.fg }]} numberOfLines={1}>
        {owner.label}
      </Text>
    </View>
  );
}

/** A list section heading for one person: the chip, large, with how many rows follow. */
export function OwnerHeader({ owner, count }: { owner: Owner; count?: number }) {
  return (
    <View style={styles.header}>
      <OwnerChip owner={owner} size="lg" />
      {count != null ? <Text style={[styles.count, { color: owner.color.fg }]}>{count}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: '100%',
  },
  chipLg: { paddingHorizontal: 12, paddingVertical: 5, gap: 6 },
  txt: { fontFamily: FONT_FAMILY.bold, fontSize: 12.5, flexShrink: 1 },
  txtLg: { fontSize: 15.5 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, marginBottom: 6 },
  count: { fontFamily: FONT_FAMILY.bold, fontSize: 14 },
});
