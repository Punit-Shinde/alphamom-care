import { StyleSheet } from 'react-native';
import { HEADER_DIVIDER, COLORS, FONT_FAMILY, PALETTE, NAV_CLEARANCE } from '../../theme';

export const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.appBg },
  content: { padding: 16, paddingBottom: NAV_CLEARANCE },
  hero: { ...HEADER_DIVIDER, alignItems: 'center', gap: 4, paddingVertical: 8, marginBottom: 8 },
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
