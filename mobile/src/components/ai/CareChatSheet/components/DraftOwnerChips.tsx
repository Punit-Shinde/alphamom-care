import { useFields, field } from '../../../../stores/useFields';
import React, { useEffect } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { MedicineDraftData } from '../../../../ai/actions/draftTypes';
import { apiRequest, onApiMutation } from '../../../../api/client';
import { onSessionReset } from '../../../../stores/resource';
import { t, type Language } from '../../../../i18n/translations';
import { childOwner, doseOwner } from '../../../../utils/doseDisplay';
import { OwnerChip } from '../../../CommonUI';
import { COLORS, FONT_FAMILY, RADII } from '../../../../theme';

// Her children, shared by the cards on screen. Forgotten when a child is added or changed and
// when the account changes, so a new child shows and another account's children never do.
let cache: Promise<{ id: string; name: string }[]> | null = null;
const forget = () => {
  cache = null;
};
onSessionReset(forget);
onApiMutation((path) => {
  if (path.startsWith('/children')) forget();
});
const loadChildren = () =>
  (cache ??= apiRequest<{ children?: any[] }>('/children')
    .then((r) => (r.children ?? []).filter((c) => c?.id && String(c.name ?? '').trim()).map((c) => ({ id: String(c.id), name: String(c.name) })))
    .catch(() => {
      cache = null;
      return [];
    }));

/**
 * Who a medicine card is for: Mother or one of her children. Alphi picks the child named in the
 * message; she can change it here. Not shown to a mother with no children.
 */
export function DraftOwnerChips({
  lang,
  medicine,
  disabled,
  onChange,
}: {
  lang: Language;
  medicine: MedicineDraftData;
  disabled?: boolean;
  onChange: (next: MedicineDraftData) => void;
}) {
  const [{ children }, { children: setChildren }] = useFields(() => ({ children: field<{ id: string; name: string }[]>([]) }));
  useEffect(() => {
    let alive = true;
    void loadChildren().then((list) => alive && setChildren(list));
    return () => {
      alive = false;
    };
  }, [setChildren]);

  const isChild = medicine.forMemberType === 'child';
  if (!children.length) return null;
  if (disabled) {
    const owner = isChild ? childOwner(medicine.forMemberId, medicine.forMemberName) : doseOwner(lang, { forMemberType: 'self' });
    return (
      <View style={styles.ownerRow}>
        <OwnerChip owner={owner} />
      </View>
    );
  }
  const pick = (child: { id: string; name: string } | null) =>
    onChange(
      child
        ? { ...medicine, forMemberType: 'child', forMemberId: child.id, forMemberName: child.name }
        : { ...medicine, forMemberType: 'self', forMemberId: undefined, forMemberName: undefined }
    );
  const options = [{ key: 'self', label: t(lang, 'relMother'), active: !isChild, onPress: () => pick(null) }].concat(
    children.map((c) => ({ key: c.id, label: c.name, active: isChild && medicine.forMemberId === c.id, onPress: () => pick(c) }))
  );
  return (
    <View style={styles.ownerRow} accessibilityRole="radiogroup">
      <Text style={styles.ownerLabel}>{t(lang, 'medForWhomLabel')}</Text>
      {options.map((o) => (
        <TouchableOpacity
          key={o.key}
          onPress={o.onPress}
          accessibilityRole="radio"
          accessibilityState={{ checked: o.active }}
          style={[styles.miniChip, o.active && styles.miniChipActive]}
        >
          <Text style={o.active ? styles.miniChipTxtActive : styles.miniChipTxt}>{o.label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  ownerRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 6 },
  ownerLabel: { width: '100%', fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: COLORS.inkMuted },
  miniChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    backgroundColor: COLORS.softAqua,
  },
  miniChipActive: { backgroundColor: COLORS.deepTeal, borderColor: COLORS.deepTeal },
  miniChipTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 11.5, color: COLORS.deepTeal },
  miniChipTxtActive: { fontFamily: FONT_FAMILY.bold, fontSize: 11.5, color: '#FFFFFF' },
});
