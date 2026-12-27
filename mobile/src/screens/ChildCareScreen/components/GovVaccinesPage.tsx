import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import {
  Card,
  EmptyState,
  ILLUSTRATIONS,
  InfoNotice,
  PillBadge,
  SubPageHeader,
} from '../../../components/CommonUI';
import { t, translateStatusLabel, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { pendingVaccinesFirst } from '../../../utils/listOrder';
import { getTodayIstDate } from '@shared/dateUtils';
import type { CompleteVaccineForm } from '../hooks/useCompleteVaccineForm';
import { COLORS, RECORD_DIVIDER } from '../../../theme';
import { styles } from '../styles';
import { childCrumbs, filterList, type ChildSubPage, type VaccineStatusFilter } from '../utils';
import { StatusFilterChips } from './StatusFilterChips';
import { statusIcon } from '../../../utils/appIcons';

export function GovVaccinesPage({
  lang,
  selectedChild,
  vaxData,
  statusFilter,
  setStatusFilter,
  setSubPage,
  completeForm,
}: {
  lang: Language;
  selectedChild: any;
  vaxData: any;
  statusFilter: VaccineStatusFilter;
  setStatusFilter: (next: VaccineStatusFilter) => void;
  setSubPage: (next: ChildSubPage) => void;
  completeForm: CompleteVaccineForm;
}) {
  const { formatDate } = useDateTimePrefs();
  const { setCompleteModalVax, setActualDate, setCompClinic, setCompDoc, openEditCompletion, markNotDone } = completeForm;
  const govItems = pendingVaccinesFirst(filterList(vaxData?.governmentSchedule || [], statusFilter));
  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={() => setSubPage('root')}
        breadcrumbs={childCrumbs(t(lang, 'nav_children'), selectedChild?.name, t(lang, 'childGovVaxTitle'), () => setSubPage('root'))}
        subtitle={t(lang, 'govScheduleShortSub')}
        belowHeader={<StatusFilterChips lang={lang} statusFilter={statusFilter} setStatusFilter={setStatusFilter} />}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
        {vaxData?.governmentMetadata ? (
          <InfoNotice
            text={`${vaxData.governmentMetadata.sourceName} • ${vaxData.governmentMetadata.lastUpdated}`}
            tone="info"
          />
        ) : null}
        {govItems.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.govVaccine} title={t(lang, 'childGovVaxTitle')} description={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          govItems.map((v: any) => (
            <View key={v.id} style={styles.subPageItemCard}>
              <View style={styles.rowBetween}>
                <Text style={[styles.bold, { flex: 1 }]}>{v.vaccineName}</Text>
                <PillBadge
                  icon={statusIcon(v.status)}
                  label={translateStatusLabel(lang, v.status)}
                  tone={v.status === 'completed' ? 'success' : v.status === 'missed' ? 'danger' : v.status === 'due' ? 'warning' : 'teal'}
                />
              </View>
              <Text style={styles.meta}>
                {v.recommendedAgeLabel} • {t(lang, 'dueWord')}: {formatDate(v.recommendedDate)}
                {v.actualDate ? ` • ${t(lang, 'givenWord')}: ${formatDate(v.actualDate)}` : ''}
              </Text>
              <View style={RECORD_DIVIDER} />
              {v.status !== 'completed' ? (
                <TouchableOpacity
                  onPress={() => {
                    setCompleteModalVax(v);
                    setActualDate(getTodayIstDate());
                    setCompClinic(selectedChild.hospitalName || '');
                    setCompDoc(selectedChild.pediatricianName || '');
                  }}
                  style={styles.completeBtn}
                >
                  <Text style={styles.completeBtnText}>✓ {t(lang, 'markCompleted')}</Text>
                </TouchableOpacity>
              ) : (
                // Given: change the date or clinic, or undo a mark made by mistake
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  <TouchableOpacity onPress={() => openEditCompletion(v)} style={styles.editBtn} accessibilityRole="button">
                    <Text style={styles.editBtnText}>{t(lang, 'editCompletion')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => markNotDone(v)}
                    style={[styles.editBtn, { backgroundColor: COLORS.dangerBg }]}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.editBtnText, { color: COLORS.danger }]}>{t(lang, 'markNotDone')}</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}
