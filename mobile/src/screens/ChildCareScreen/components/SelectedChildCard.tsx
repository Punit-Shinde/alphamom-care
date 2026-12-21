import React from 'react';
import { Text, View } from 'react-native';
import { ProfileAvatar } from '../../../components/AvatarMedia';
import {
  Card,
  HeaderActionButton,
  ILLUSTRATIONS,
  SegmentedTabs,
} from '../../../components/CommonUI';
import { formatChildAge, t, translateGenderLabel, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { styles } from '../styles';
import type { ChildSubTab } from '../utils';

export function SelectedChildCard({
  lang,
  selectedChild,
  subTab,
  setSubTab,
  openEditChild,
}: {
  lang: Language;
  selectedChild: any;
  subTab: ChildSubTab;
  setSubTab: (next: ChildSubTab) => void;
  openEditChild: (ch: any) => void;
}) {
  const { formatDate } = useDateTimePrefs();
  return (
    <Card>
      <View style={styles.profileSummary}>
        <ProfileAvatar
          value={selectedChild.avatarUrl}
          size={48}
          borderRadius={14}
          fallback={ILLUSTRATIONS.childCare}
        />
        <View style={{ flex: 1 }}>
          <Text style={styles.bold}>
            {selectedChild.name}
            {formatChildAge(lang, selectedChild.dob) ? ` • ${formatChildAge(lang, selectedChild.dob)}` : ''}
          </Text>
          <Text style={styles.meta}>
            {t(lang, 'dob')}: {formatDate(selectedChild.dob)}{selectedChild.gender ? ` • ${translateGenderLabel(lang, selectedChild.gender)}` : ''}{selectedChild.bloodGroup ? ` • ${selectedChild.bloodGroup}` : ''}
          </Text>
          {selectedChild.pediatricianName ? (
            <Text style={styles.meta}>{t(lang, 'pediatrician')}: {selectedChild.pediatricianName}</Text>
          ) : null}
        </View>
        <HeaderActionButton label={t(lang, 'edit')} tone="soft" onPress={() => openEditChild(selectedChild)} />
      </View>
      <View style={styles.selectedChildTabsWrap}>
        <SegmentedTabs
          value={subTab}
          onChange={(v) => setSubTab(v as 'vaccines' | 'growth' | 'appointments')}
          options={[
            { value: 'vaccines', label: t(lang, 'vaccinationsTabLabel') },
            { value: 'growth', label: t(lang, 'growthTabLabel') },
            { value: 'appointments', label: t(lang, 'pediatricVisitsTabLabel') },
          ]}
        />
      </View>
    </Card>
  );
}
