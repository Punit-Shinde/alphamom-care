import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { AppIcon, LabeledInput } from '../../../../components/CommonUI';
import { t, type Language } from '../../../../i18n/translations';
import type { MedicineFormController } from '../../hooks/useMedicineForm';
import { FieldError, IconChip, formStyles as fs } from '../../../../components/FormKit';

/** Me (Mom) / Child at the top of the form; for a child, her children's names in one tap. */
export function WhoSwitch({
  lang,
  f,
  childrenList,
}: {
  lang: Language;
  f: MedicineFormController;
  childrenList: { id: string; name: string }[];
}) {
  const pick = (who: 'self' | 'child') => {
    f.setForMemberType(who);
    f.clearFieldError('forMember');
    const first = who === 'child' ? childrenList[0] : undefined;
    f.setForMemberId(first?.id ?? '');
    f.setForMemberName(first?.name ?? '');
  };
  return (
    <View>
      <View style={fs.segment} accessibilityRole="tablist">
        {(
          [
            { key: 'self', icon: 'person_mother', label: t(lang, 'medForMe' as any) },
            { key: 'child', icon: 'person_child', label: t(lang, 'medForChildTab' as any) },
          ] as const
        ).map((o) => {
          const on = f.forMemberType === o.key;
          return (
            <TouchableOpacity
              key={o.key}
              testID={`med-for-${o.key}`}
              onPress={() => pick(o.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={[fs.segBtn, on && fs.segBtnOn]}
            >
              <AppIcon name={o.icon} size={18} />
              <Text style={[fs.segText, on && fs.segTextOn]}>{o.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {f.forMemberType === 'child' ? (
        childrenList.length > 0 ? (
          <>
            <View style={fs.wrap}>
              {childrenList.map((c) => (
                <IconChip
                  key={c.id}
                  icon="person_child"
                  label={c.name}
                  on={f.forMemberId === c.id}
                  onPress={() => {
                    f.setForMemberId(c.id);
                    f.setForMemberName(c.name);
                    f.clearFieldError('forMember');
                  }}
                />
              ))}
            </View>
            <FieldError text={f.fieldErrors.forMember} />
          </>
        ) : (
          <LabeledInput
            label={t(lang, 'selectPersonLabel')}
            value={f.forMemberName}
            onChangeText={(v) => {
              f.setForMemberName(v);
              if (v.trim()) f.clearFieldError('forMember');
            }}
            error={f.fieldErrors.forMember}
            placeholder={t(lang, 'childName')}
          />
        )
      ) : null}
    </View>
  );
}
