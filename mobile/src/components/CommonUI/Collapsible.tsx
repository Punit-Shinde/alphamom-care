import { useFields } from '../../stores/useFields';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { t, useLanguage } from '../../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS } from '../../theme';
import { useFormScroll } from './FormModal';

/**
 * Collapsible container for optional or advanced medical form fields.
 * Starts collapsed by default so primary forms stay clean and unintimidating.
 */
export function CollapsibleSection({
  title,
  subtitle,
  badgeText,
  defaultExpanded = false,
  children,
}: {
  title?: string;
  subtitle?: string;
  badgeText?: string;
  defaultExpanded?: boolean;
  children: React.ReactNode;
}) {
  const lang = useLanguage();
  const [{ expanded }, { expanded: setExpanded }] = useFields(() => ({ expanded: defaultExpanded }));
  const formScroll = useFormScroll();

  return (
    <View style={styles.collapsibleWrap}>
      <TouchableOpacity
        activeOpacity={0.78}
        onPress={() => {
          setExpanded((prev) => {
            const next = !prev;
            if (next) formScroll?.scrollIntoView(180);
            return next;
          });
        }}
        style={[styles.collapsibleHeader, expanded && styles.collapsibleHeaderOpen]}
      >
        <View style={styles.collapsibleIconBox}>
          <Ionicons name="options-outline" size={17} color={COLORS.deepTeal} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.collapsibleTitle}>{title ?? t(lang, 'advMedicalDetails')}</Text>
          {subtitle ? <Text style={styles.collapsibleSub}>{subtitle}</Text> : null}
        </View>
        {badgeText ? (
          <View style={styles.collapsibleBadge}>
            <Text style={styles.collapsibleBadgeTxt}>{badgeText}</Text>
          </View>
        ) : null}
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={19}
          color={COLORS.deepTeal}
        />
      </TouchableOpacity>
      {expanded ? <View style={styles.collapsibleBody}>{children}</View> : null}
    </View>
  );
}

/**
 * Shows the first `limit` items with a "Show all (n)" / "Show less" button, so long lists do not
 * push the next section far down the page. Pass items with the most relevant ones first.
 */
export function CollapsibleList<T>({
  items,
  limit = 3,
  renderItem,
}: {
  items: T[];
  limit?: number;
  renderItem: (item: T, index: number) => React.ReactNode;
}) {
  const lang = useLanguage();
  const [{ expanded }, { expanded: setExpanded }] = useFields(() => ({ expanded: false }));
  const visible = expanded ? items : items.slice(0, limit);
  return (
    <>
      {visible.map((item, i) => (
        <React.Fragment key={String((item as any)?.id ?? i)}>{renderItem(item, i)}</React.Fragment>
      ))}
      {items.length > limit ? (
        <TouchableOpacity
          activeOpacity={0.78}
          onPress={() => setExpanded((e) => !e)}
          style={styles.showMoreBtn}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
        >
          <Text style={styles.showMoreTxt}>
            {expanded ? t(lang, 'showLessItems') : `${t(lang, 'showAllItems')} (${items.length})`}
          </Text>
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={COLORS.deepTeal} />
        </TouchableOpacity>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  showMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 8,
    paddingVertical: 9,
    borderRadius: RADII.md,
    backgroundColor: COLORS.softAqua,
  },
  showMoreTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12.5, color: COLORS.deepTeal },
  collapsibleWrap: {
    marginBottom: 12,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: PALETTE.grey[300],
    backgroundColor: PALETTE.grey[100],
    overflow: 'hidden',
  },
  collapsibleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 10,
  },
  collapsibleHeaderOpen: {
    backgroundColor: COLORS.softAqua,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.aquaBorder,
  },
  collapsibleIconBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.z1,
  },
  collapsibleTitle: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 13.5,
    color: COLORS.deepTeal,
  },
  collapsibleSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 11.5,
    color: COLORS.inkMuted,
  },
  collapsibleBadge: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
  },
  collapsibleBadgeTxt: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 11,
    color: COLORS.deepTeal,
  },
  collapsibleBody: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 2,
    backgroundColor: '#FFFFFF',
  },
});
