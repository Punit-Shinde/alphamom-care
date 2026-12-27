import { StyleSheet } from 'react-native';
import { HEADER_DIVIDER, COLORS, FONT_FAMILY, PALETTE, RADII, NAV_CLEARANCE } from '../../theme';

export const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.appBg },
  content: { padding: 16, paddingBottom: NAV_CLEARANCE },
  // Centred profile hero at the top of Account
  profileHero: { ...HEADER_DIVIDER, alignItems: 'center', gap: 4, paddingVertical: 12 },
  profileEditCorner: { position: 'absolute', top: 0, right: 0 },
  // Long names wrap inside the card (a word longer than the card breaks; web needs wordBreak).
  // Side padding keeps the first line clear of the Edit button in the corner.
  profileNameText: {
    fontFamily: FONT_FAMILY.extraBold,
    fontSize: 21,
    color: COLORS.ink,
    marginTop: 10,
    textAlign: 'center',
    alignSelf: 'stretch',
    paddingHorizontal: 8,
    ...({ wordBreak: 'break-word' } as object),
  },
  profileMetaText: { fontFamily: FONT_FAMILY.regular, fontSize: 14, color: PALETTE.grey[700], textAlign: 'center' },
  editPillBtn: {
    backgroundColor: COLORS.softAqua,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: RADII.pill,
  },
  editPillTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.deepTeal },
  modalTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 18, color: COLORS.deepTeal, marginBottom: 10 },
  backupMeta: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: PALETTE.grey[700], marginBottom: 6 },
  backupCodeBox: { backgroundColor: PALETTE.grey[100], padding: 10, borderRadius: RADII.sm },
  disclaimerText: { fontFamily: FONT_FAMILY.regular, fontSize: 13, lineHeight: 20, color: PALETTE.text.primary },
  pharmacyIllus: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: COLORS.softAqua,
  },
  notifSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  notifSwitchBorder: {
    borderTopWidth: 1,
    borderTopColor: PALETTE.grey[200],
  },
  notifIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.softAqua,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  notifTitle: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 13.5,
    color: COLORS.ink,
  },
  notifSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 11.5,
    color: PALETTE.grey[700],
    marginTop: 1,
  },
});
