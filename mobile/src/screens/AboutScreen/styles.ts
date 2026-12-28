import { StyleSheet } from 'react-native';
import { COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS } from '../../theme';

export const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.appBg },
  content: { padding: 16, paddingBottom: 24 },
  // Top banner: logo, name, tagline and what the app does
  banner: {
    alignItems: 'center',
    gap: 4,
    paddingVertical: 20,
    paddingHorizontal: 18,
    marginBottom: 12,
    borderRadius: RADII.lg,
    backgroundColor: COLORS.softAqua,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
  },
  appName: { fontFamily: FONT_FAMILY.extraBold, fontSize: 20, color: COLORS.deepTeal, marginTop: 8 },
  tagline: { fontFamily: FONT_FAMILY.semiBold, fontSize: 13, color: PALETTE.grey[700], textAlign: 'center' },
  bannerBody: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.ink,
    textAlign: 'center',
    marginTop: 8,
  },
  body: { fontFamily: FONT_FAMILY.regular, fontSize: 13.5, lineHeight: 20, color: COLORS.ink },
  // Quick facts: 2 columns x 2 rows
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12, marginBottom: 12 },
  tile: {
    width: '48.4%',
    minHeight: 118,
    padding: 14,
    borderRadius: RADII.md,
    backgroundColor: COLORS.cardBg,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    ...SHADOWS.z1,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.softAqua,
    marginBottom: 10,
  },
  detailLabel: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: PALETTE.grey[700] },
  detailValue: { fontFamily: FONT_FAMILY.bold, fontSize: 14, lineHeight: 19, color: COLORS.ink, marginTop: 2 },
});
