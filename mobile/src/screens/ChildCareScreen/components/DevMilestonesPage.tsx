import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import {
  Card,
  EmptyState,
  ILLUSTRATIONS,
  SubPageHeader,
} from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { styles } from '../styles';
import type { ChildSubPage } from '../utils';

export function DevMilestonesPage({
  lang,
  growthData,
  setSubPage,
}: {
  lang: Language;
  growthData: any;
  setSubPage: (next: ChildSubPage) => void;
}) {
  const milestones = growthData?.developmentalMilestonesInfo || [];
  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={() => setSubPage('root')}
        breadcrumbs={[
          { label: t(lang, 'nav_children'), onPress: () => setSubPage('root') },
          { label: t(lang, 'bcDevMilestones') },
        ]}
        subtitle={t(lang, 'devMilestonesSub')}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
        {milestones.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.devMilestones} title={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          milestones.map((m: any, idx: number) => (
            <View key={m.ageRange ?? idx} style={styles.subPageItemCard}>
              <Text style={styles.bold}>{m.ageRange}</Text>
              <Text style={styles.meta}>{m.items.join(' • ')}</Text>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}
