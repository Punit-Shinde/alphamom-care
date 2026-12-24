import { StyleSheet } from 'react-native';
import { COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS } from '../../theme';

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.deepTeal,
  },
  heroSection: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    zIndex: 1,
  },
  heroInner: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  heroTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  heroBackBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.32)',
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  stepText: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 12,
    color: '#FFFFFF',
  },
  progressTrack: {
    flexDirection: 'row',
    gap: 7,
    marginTop: 14,
  },
  progressSeg: {
    flex: 1,
    height: 5,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  progressSegOn: {
    backgroundColor: '#FFFFFF',
  },
  heroTextRow: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: 16,
    minHeight: 74,
  },
  heroCopy: {
    flex: 1,
    paddingRight: 96,
    zIndex: 2,
  },
  heroMotif: {
    position: 'absolute',
    right: -12,
    bottom: -24,
    zIndex: 1,
  },
  welcome: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 13.5,
    color: 'rgba(255,255,255,0.9)',
    marginBottom: 4,
  },
  title: {
    fontFamily: FONT_FAMILY.extraBold,
    fontSize: 22,
    lineHeight: 28,
    color: '#FFFFFF',
  },
  subtitle: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.88)',
    marginTop: 5,
  },

  // Rounded White Bottom Sheet
  sheet: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: 'hidden',
    zIndex: 2,
    ...SHADOWS.z16,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 16,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  step3Group: {
    marginTop: 4,
  },
  setupPanel: {
    backgroundColor: PALETTE.grey[50],
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    padding: 16,
    marginBottom: 12,
  },
  cardTitle: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 16.5,
    lineHeight: 22,
    color: COLORS.ink,
  },
  cardSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: PALETTE.grey[600],
    marginTop: 2,
    marginBottom: 14,
  },
  fieldLabel: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.ink,
    marginBottom: 8,
    marginTop: 4,
  },
  footer: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: PALETTE.grey[200],
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  footerInner: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
});
