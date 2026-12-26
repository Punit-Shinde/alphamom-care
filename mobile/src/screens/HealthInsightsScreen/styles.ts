import { StyleSheet } from 'react-native';
import { COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS, NAV_CLEARANCE } from '../../theme';

export const styles = StyleSheet.create({
  loaderCenter: { paddingBottom: NAV_CLEARANCE, flex: 1, alignItems: 'center', justifyContent: 'center' },
  shell: { flex: 1, backgroundColor: COLORS.appBg },
  scroll: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: NAV_CLEARANCE + 24 },
  statRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  stat: { flex: 1, backgroundColor: COLORS.softAqua, borderRadius: RADII.sm, paddingVertical: 10, alignItems: 'center' },
  statVal: { fontFamily: FONT_FAMILY.extraBold, fontSize: 17, color: COLORS.deepTeal },
  statLbl: { fontFamily: FONT_FAMILY.semiBold, fontSize: 11.5, color: PALETTE.grey[700], marginTop: 2, textAlign: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 },
  caption: { fontFamily: FONT_FAMILY.bold, fontSize: 12.5, color: PALETTE.grey[700] },
  muted: { fontFamily: FONT_FAMILY.regular, fontSize: 13, color: PALETTE.grey[700] },
  small: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: PALETTE.grey[700], marginTop: 4 },
  big: { fontFamily: FONT_FAMILY.extraBold, fontSize: 22, color: COLORS.pinkDeep, marginBottom: 8 },
  kvList: { marginTop: 12, gap: 6 },
  kv: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  kvK: { fontFamily: FONT_FAMILY.regular, fontSize: 13, color: PALETTE.grey[700], flexShrink: 1 },
  kvV: { fontFamily: FONT_FAMILY.bold, fontSize: 13, color: COLORS.ink, flexShrink: 0, textAlign: 'right' },
  medRow: { marginTop: 10 },
  medName: { fontFamily: FONT_FAMILY.bold, fontSize: 13.5, color: COLORS.ink, flexShrink: 1 },
  medPct: { fontFamily: FONT_FAMILY.bold, fontSize: 13, color: COLORS.deepTeal },
  apptRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: PALETTE.grey[200] },
  apptWhen: { backgroundColor: COLORS.softAqua, borderRadius: RADII.sm, paddingHorizontal: 8, paddingVertical: 6, minWidth: 72, alignItems: 'center' },
  apptWhenTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 11.5, color: COLORS.deepTeal },
  askLink: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, paddingHorizontal: 10, borderRadius: RADII.pill, backgroundColor: COLORS.softAqua },
  askLinkTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.deepTeal },
  block: { marginTop: 14 },
  // Chart card header: title + actions, then badge, then the card's tabs, then a divider
  cardHead: { paddingBottom: 12, marginBottom: 12, borderBottomWidth: 1, borderBottomColor: PALETTE.grey[200] },
  cardHeadRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { flex: 1, fontFamily: FONT_FAMILY.bold, fontSize: 17, lineHeight: 23, color: COLORS.ink },
  cardActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  // Badge first, then the subtitle, both under the title on the left
  cardSubRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 6 },
  cardSub: { flexShrink: 1, fontFamily: FONT_FAMILY.regular, fontSize: 13, color: PALETTE.grey[700] },
  detailsBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, paddingHorizontal: 10, borderRadius: RADII.pill, backgroundColor: COLORS.softAqua },
  detailsBtnTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.deepTeal },
  // Second chart in a card
  chartSection: { marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: PALETTE.grey[200] },
  tipTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12.5, color: COLORS.deepTeal },
  // Ask Alphi button at the end of the page
  stickyWrap: { alignItems: 'center', marginTop: 8 },
  // Streak line: left-aligned under the bar, same as the bar's start
  streakTxt: { alignSelf: 'flex-start', textAlign: 'left' },
  stickyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.deepTeal,
    paddingHorizontal: 18,
    minHeight: 46,
    borderRadius: RADII.pill,
    ...SHADOWS.primary,
  },
  stickyTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 14, color: '#FFFFFF' },
});
