import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import {
  Card,
  EmptyState,
  ILLUSTRATIONS,
  Footnote,
  SubPageHeader,
} from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { COLORS, RECORD_DIVIDER } from '../../../theme';
import { newestFirst } from '../../../utils/listOrder';
import type { GrowthForm } from '../hooks/useGrowthForm';
import { styles } from '../styles';
import { childCrumbs, type ChildSubPage } from '../utils';

export function GrowthRecordsPage({
  lang,
  childName,
  growthData,
  setSubPage,
  growthForm,
}: {
  lang: Language;
  childName?: string;
  growthData: any;
  setSubPage: (next: ChildSubPage) => void;
  growthForm: GrowthForm;
}) {
  const { formatDate } = useDateTimePrefs();
  const records = newestFirst(growthData?.records || []);
  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={() => setSubPage('root')}
        breadcrumbs={childCrumbs(t(lang, 'nav_children'), childName, t(lang, 'growthRecordsTitle'), () => setSubPage('root'))}
        subtitle={t(lang, 'growthShortSub')}
        fullWidthAction={{ label: `+ ${t(lang, 'addMeasurement')}`, onPress: growthForm.openNewGrowth }}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
        {records.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.childGrowth} title={t(lang, 'growthRecordsTitle')} description={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          records.map((r: any) => (
            <View key={r.id ?? r.recordedDate} style={styles.subPageItemCard}>
              <Text style={styles.bold}>{formatDate(r.recordedDate)}</Text>
              <Text style={styles.meta}>
                {t(lang, 'weightKgLabel')}: {r.weightKg ?? '—'} kg • {t(lang, 'heightCmLabel')}: {r.heightCm ?? '—'} cm
              </Text>
              <View style={RECORD_DIVIDER} />
              {r.id ? (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  <TouchableOpacity onPress={() => growthForm.openEditGrowth(r)} style={styles.editBtn} accessibilityRole="button">
                    <Text style={styles.editBtnText}>{t(lang, 'edit')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => growthForm.deleteGrowth(r)}
                    style={[styles.editBtn, { backgroundColor: COLORS.dangerBg }]}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.editBtnText, { color: COLORS.danger }]}>{t(lang, 'delete')}</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          ))
        )}
        <Footnote text={t(lang, 'growthDisclaimerShort')} style={{ marginTop: 8 }} />
      </ScrollView>
    </View>
  );
}
