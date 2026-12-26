import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { t, useLanguage } from '../../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, SHADOWS } from '../../theme';
import { PrimaryButton } from './PrimaryButton';

export interface BreadcrumbItem {
  label: string;
  onPress?: () => void;
}

/**
 * Standard sub-page navigation header featuring an outlined Back button,
 * interactive breadcrumb trail, optional right badge/action, and header divider.
 */
export function SubPageHeader({
  breadcrumbs,
  onBack,
  title,
  subtitle,
  left,
  right,
  fullWidthAction,
  belowHeader,
}: {
  breadcrumbs: BreadcrumbItem[];
  onBack: () => void;
  title?: string;
  subtitle?: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
  fullWidthAction?: {
    label: string;
    onPress: () => void;
    tone?: 'teal' | 'outline' | 'cancel' | 'danger';
  };
  belowHeader?: React.ReactNode;
}) {
  const lang = useLanguage();
  const hasSecondRow = Boolean(title || left || right || fullWidthAction);
  return (
    <View style={styles.subPageHeaderSurface}>
      <View style={styles.subPageHeaderInner}>
        <View style={styles.subPageTopRow}>
          <TouchableOpacity
            activeOpacity={0.78}
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel={t(lang, 'back')}
            style={styles.subPageBackHit}
          >
            {/* 44 x 44 tap area around the 34px round button (negative margins keep the row height) */}
            <View style={styles.subPageBackBtn}>
              <Ionicons name="arrow-back" size={17} color={COLORS.deepTeal} />
            </View>
          </TouchableOpacity>

          <View style={styles.breadcrumbRow} accessibilityRole="header">
            {breadcrumbs.map((bc, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <React.Fragment key={`${bc.label}-${idx}`}>
                  {idx > 0 ? (
                    <Ionicons
                      name="chevron-forward"
                      size={12}
                      color={PALETTE.grey[500]}
                      style={{ marginHorizontal: 3 }}
                    />
                  ) : null}
                  {bc.onPress && !isLast ? (
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={bc.onPress}
                      accessibilityRole="button"
                      style={styles.breadcrumbHit}
                    >
                      <Text style={styles.breadcrumbLink} numberOfLines={1}>
                        {bc.label}
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    <Text
                      style={[styles.breadcrumbCurrent, !isLast && styles.breadcrumbLink]}
                      numberOfLines={1}
                    >
                      {bc.label}
                    </Text>
                  )}
                </React.Fragment>
              );
            })}
          </View>
        </View>

        {hasSecondRow && (title || left || right) ? (
          <View style={styles.subPageTitleRow}>
            {left}
            <View style={{ flex: 1, flexShrink: 1 }}>
              {title ? (
                <Text style={styles.subPageTitle} numberOfLines={2} ellipsizeMode="tail">
                  {title}
                </Text>
              ) : null}
            </View>
            {right}
          </View>
        ) : null}
        {fullWidthAction ? (
          <View style={styles.subPageFullActionRow}>
            <PrimaryButton
              label={fullWidthAction.label}
              tone={fullWidthAction.tone}
              onPress={fullWidthAction.onPress}
              style={{ width: '100%' }}
            />
          </View>
        ) : null}

        {belowHeader ? <View style={styles.subPageBelowWrap}>{belowHeader}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  subPageHeaderSurface: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 9,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.grey[200],
  },
  subPageHeaderInner: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  subPageTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  subPageBackHit: {
    width: 44,
    height: 44,
    margin: -5,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  subPageBackBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.softAqua,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    ...SHADOWS.z1,
  },
  breadcrumbRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'nowrap',
    overflow: 'hidden',
  },
  breadcrumbHit: {
    paddingVertical: 4,
    flexShrink: 1,
  },
  breadcrumbLink: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12.5,
    color: COLORS.deepTeal,
    flexShrink: 1,
  },
  breadcrumbCurrent: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 12.5,
    color: COLORS.ink,
    flexShrink: 2,
  },
  subPageFullActionRow: {
    marginTop: 8,
  },
  subPageTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 6,
  },
  subPageTitle: {
    fontFamily: FONT_FAMILY.extraBold,
    fontSize: 16.5,
    lineHeight: 22,
    color: COLORS.ink,
  },
  subPageBelowWrap: {
    marginTop: 8,
  },
});
