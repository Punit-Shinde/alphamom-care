import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { ProfileAvatar } from '../../../components/AvatarMedia';
import {
  Card,
  EmptyState,
  HeaderActionButton,
  ILLUSTRATIONS,
  SectionTitle,
} from '../../../components/CommonUI';
import { formatChildAge, t, type Language } from '../../../i18n/translations';
import { styles } from '../styles';

export function ChildProfilesCard({
  lang,
  childList,
  selectedChildId,
  setSelectedChildId,
  openNewChild,
}: {
  lang: Language;
  childList: any[];
  selectedChildId: string | null;
  setSelectedChildId: (id: string | null) => void;
  openNewChild: () => void;
}) {
  return (
    <Card style={styles.heroCard}>
      <SectionTitle
        title={t(lang, 'childProfilesTitle')}
        subtitle={t(lang, 'childProfilesSub')}
        left={
          <ProfileAvatar
            value="preset:baby_classic"
            size={52}
            borderRadius={15}
            fallback={ILLUSTRATIONS.childCare}
          />
        }
        right={<HeaderActionButton label={`+ ${t(lang, 'add')}`} onPress={openNewChild} />}
      />
      {childList.length === 0 ? (
        <EmptyState imageSource={ILLUSTRATIONS.childCare} title={t(lang, 'addChildHint')} compact />
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.childChipRow}>
          {childList.map((ch) => {
            const active = ch.id === selectedChildId;
            return (
              <TouchableOpacity
                key={ch.id}
                onPress={() => setSelectedChildId(ch.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[styles.childChip, active && styles.childChipActive]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <ProfileAvatar
                    value={ch.avatarUrl}
                    size={22}
                    borderRadius={7}
                    fallback={ILLUSTRATIONS.childCare}
                  />
                  {/* A long name is cut short so the age stays visible */}
                  <Text
                    numberOfLines={1}
                    ellipsizeMode="tail"
                    style={[styles.childChipTxt, active && styles.childChipTxtActive, { maxWidth: 150 }]}
                  >
                    {ch.name}
                  </Text>
                  {formatChildAge(lang, ch.dob) ? (
                    <Text style={[styles.childChipTxt, active && styles.childChipTxtActive]}>
                      ({formatChildAge(lang, ch.dob)})
                    </Text>
                  ) : null}
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}
    </Card>
  );
}
