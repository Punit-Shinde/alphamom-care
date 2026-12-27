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
import { COLORS, RECORD_DIVIDER } from '../../../theme';
import { pendingVaccinesFirst } from '../../../utils/listOrder';
import { getTodayIstDate } from '@shared/dateUtils';
import type { CompleteVaccineForm } from '../hooks/useCompleteVaccineForm';
import type { CustomVaccineForm } from '../hooks/useCustomVaccineForm';
import { styles } from '../styles';
import { childCrumbs, filterList, type ChildSubPage, type VaccineStatusFilter } from '../utils';
import { StatusFilterChips } from './StatusFilterChips';
import { statusIcon } from '../../../utils/appIcons';

export function CustomVaccinesPage({
  lang,
  childName,
  vaxData,
  statusFilter,
  setStatusFilter,
  setSubPage,
  completeForm,
  vaxForm,
}: {
  lang: Language;
  childName?: string;
  vaxData: any;
  statusFilter: VaccineStatusFilter;
  setStatusFilter: (next: VaccineStatusFilter) => void;
  setSubPage: (next: ChildSubPage) => void;
  completeForm: CompleteVaccineForm;
  vaxForm: CustomVaccineForm;
}) {
  const { formatDate } = useDateTimePrefs();
  const { setCompleteModalVax, setActualDate, setCompClinic, setCompDoc, markNotDone, openEditCompletion } = completeForm;
  const {
    setEditingVaxId,
    setVName,
    setVBrand,
    setVDose,
    setVDate,
    setVAge,
    setVRemDate,
    setVClinic,
    setVDoc,
    setVNotes,
    setVaxErrors,
    setVaxSaveError,
    setCustomVaxOpen,
    deleteCustomVaccine,
    openNewCustomVaccine,
  } = vaxForm;
  const allCustom: any[] = vaxData?.customVaccines || [];
  const customItems = pendingVaccinesFirst(filterList(allCustom, statusFilter));
  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={() => setSubPage('root')}
        breadcrumbs={childCrumbs(t(lang, 'nav_children'), childName, t(lang, 'childCustomVaxTitle'), () => setSubPage('root'))}
        subtitle={t(lang, 'customVaxShortSub')}
        fullWidthAction={{ label: `+ ${t(lang, 'addCustomVaccine')}`, onPress: openNewCustomVaccine }}
        // Nothing to filter until a vaccine is added
        belowHeader={
          allCustom.length > 0 ? (
            <StatusFilterChips lang={lang} statusFilter={statusFilter} setStatusFilter={setStatusFilter} />
          ) : undefined
        }
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
        <InfoNotice text={t(lang, 'customVaxInfo')} tone="info" />
        {customItems.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.customVaccine} title={t(lang, 'childCustomVaxTitle')} description={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          customItems.map((v: any) => (
            <View key={v.id} style={[styles.subPageItemCard, { borderColor: COLORS.peach }]}>
              <View style={styles.rowBetween}>
                <Text style={[styles.bold, { flex: 1 }]}>{v.vaccineName} ({v.doseNumber})</Text>
                <PillBadge
                  icon={statusIcon(v.status)}
                  label={translateStatusLabel(lang, v.status)}
                  tone={v.status === 'completed' ? 'success' : v.status === 'missed' ? 'danger' : 'peach'}
                />
              </View>
              <Text style={styles.meta}>
                {v.brandName ? `${v.brandName} • ` : ''}{v.recommendedAgeLabel} • {t(lang, 'dueWord')}: {formatDate(v.recommendedDate)}
              </Text>
              <View style={RECORD_DIVIDER} />
              {v.actualDate ? <Text style={styles.meta}>{t(lang, 'givenWord')}: {formatDate(v.actualDate)}</Text> : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                {v.status !== 'completed' ? (
                  <TouchableOpacity
                    onPress={() => {
                      setCompleteModalVax(v);
                      setActualDate(getTodayIstDate());
                      setCompClinic(v.hospitalOrClinic || '');
                      setCompDoc(v.doctorName || '');
                    }}
                    style={styles.completeBtn}
                  >
                    <Text style={styles.completeBtnText}>✓ {t(lang, 'markCompleted')}</Text>
                  </TouchableOpacity>
                ) : (
                  <>
                    {/* Given: change the date given or clinic, as on Govt vaccines */}
                    <TouchableOpacity onPress={() => openEditCompletion(v)} style={styles.editBtn} accessibilityRole="button">
                      <Text style={styles.editBtnText}>{t(lang, 'editDateGiven')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => markNotDone(v)} style={styles.editBtn} accessibilityRole="button">
                      <Text style={styles.editBtnText}>{t(lang, 'markNotDone')}</Text>
                    </TouchableOpacity>
                  </>
                )}
                <TouchableOpacity
                  onPress={() => {
                    setEditingVaxId(v.id);
                    setVName(v.vaccineName);
                    setVBrand(v.brandName || '');
                    setVDose(v.doseNumber || '');
                    setVDate(v.recommendedDate);
                    setVAge(v.recommendedAgeLabel || '');
                    setVRemDate(v.reminderDate || v.recommendedDate);
                    setVClinic(v.hospitalOrClinic || '');
                    setVDoc(v.doctorName || '');
                    setVNotes(v.notes || '');
                    setVaxErrors({});
                    setVaxSaveError('');
                    setCustomVaxOpen(true);
                  }}
                  style={styles.editBtn}
                >
                  <Text style={styles.editBtnText}>{t(lang, 'edit')}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => deleteCustomVaccine(v.id)} style={[styles.editBtn, { backgroundColor: COLORS.dangerBg }]}>
                  <Text style={[styles.editBtnText, { color: COLORS.danger }]}>{t(lang, 'delete')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}
