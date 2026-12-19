import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import {
  Card,
  EmptyState,
  ILLUSTRATIONS,
  Footnote,
  SubPageHeader,
} from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { newestFirst } from '../../../utils/listOrder';
import { styles } from '../styles';
import type { ChildSubPage } from '../utils';

export function GrowthRecordsPage({
  lang,
  growthData,
  setSubPage,
  setGrowthOpen,
}: {
  lang: Language;
  growthData: any;
  setSubPage: (next: ChildSubPage) => void;
  setGrowthOpen: (open: boolean) => void;
}) {
  const { formatDate } = useDateTimePrefs();
  const records = newestFirst(growthData?.records || []);
  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={() => setSubPage('root')}
        breadcrumbs={[
          { label: t(lang, 'nav_children'), onPress: () => setSubPage('root') },
          { label: t(lang, 'bcGrowth') },
        ]}
        subtitle={t(lang, 'growthShortSub')}
        fullWidthAction={{ label: `+ ${t(lang, 'addMeasurement')}`, onPress: () => setGrowthOpen(true) }}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
        {records.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.childCare} title={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          records.map((r: any) => (
            <View key={r.id ?? r.recordedDate} style={styles.subPageItemCard}>
              <Text style={styles.bold}>{formatDate(r.recordedDate)}</Text>
              <Text style={styles.meta}>
                {t(lang, 'weightKgLabel')}: {r.weightKg ?? '—'} kg • {t(lang, 'heightCmLabel')}: {r.heightCm ?? '—'} cm
              </Text>
            </View>
          ))
        )}
        <Footnote text={t(lang, 'growthDisclaimerShort')} style={{ marginTop: 8 }} />
      </ScrollView>
    </View>
  );
}
