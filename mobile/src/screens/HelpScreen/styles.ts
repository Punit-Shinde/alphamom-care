import { StyleSheet } from 'react-native';
import { COLORS, FONT_FAMILY, NAV_CLEARANCE, PALETTE } from '../../theme';

export const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.appBg },
  content: { padding: 16, paddingBottom: NAV_CLEARANCE },
  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.softAqua,
  },
  hint: { fontFamily: FONT_FAMILY.regular, fontSize: 12.5, lineHeight: 18, color: PALETTE.grey[700], marginBottom: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.grey[200],
  },
  lastRow: { borderBottomWidth: 0 },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.softAqua,
  },
  rowLabel: { flex: 1, fontFamily: FONT_FAMILY.bold, fontSize: 14, color: COLORS.ink },
  replayAll: { marginTop: 12, marginBottom: 8 },
  askRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  askTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 15, color: COLORS.ink },
  body: { fontFamily: FONT_FAMILY.regular, fontSize: 13.5, lineHeight: 20, color: COLORS.ink, marginTop: 2 },
  askBtn: { marginTop: 12 },
});
