import { StyleSheet, Text, View } from 'react-native';
import { COLORS, FONT_FAMILY, PALETTE } from '../../theme';

/** Standard two-part dialog header used in FormModal headers. */
export function DialogHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  return (
    <View style={{ flexShrink: 1 }}>
      <Text accessibilityRole="header" style={styles.dialogHeaderTitle}>{title}</Text>
      {subtitle ? (
        <Text style={styles.dialogHeaderSub} numberOfLines={2} ellipsizeMode="tail">
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  dialogHeaderTitle: {
    fontFamily: FONT_FAMILY.extraBold,
    fontSize: 18,
    color: COLORS.deepTeal,
  },
  dialogHeaderSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12.5,
    color: PALETTE.grey[700],
    marginTop: 2,
  },
});
