import { StyleSheet } from 'react-native';
import { COLORS, FONT_FAMILY, PALETTE, RADII, NAV_CLEARANCE } from '../../theme';

export const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.appBg },
  content: { padding: 16, paddingBottom: NAV_CLEARANCE },
  headerIllus: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.softAqua,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 12,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.grey[200],
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailLabel: { fontFamily: FONT_FAMILY.semiBold, fontSize: 11.5, color: PALETTE.grey[700] },
  detailValue: { fontFamily: FONT_FAMILY.bold, fontSize: 14, color: COLORS.ink, marginTop: 2 },
  linkValue: { color: COLORS.deepTeal, textDecorationLine: 'underline' },
  mapFrame: {
    borderRadius: RADII.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    backgroundColor: '#FFFFFF',
  },
  mapFooterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
  },
  mapFooterText: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: COLORS.ink, flex: 1 },
  mapFooterLink: { fontFamily: FONT_FAMILY.extraBold, fontSize: 12, color: COLORS.deepTeal },
});
