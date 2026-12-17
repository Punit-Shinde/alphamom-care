import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Card, EmptyState, ILLUSTRATIONS, PillBadge, SubPageHeader } from '../../../components/CommonUI';
import { t, translateFoodInstruction, translateRouteOfAdmin, translateStatusLabel, type Language } from '../../../i18n/translations';
import { styles } from '../styles';

export function MedicineHistorySubPage({
  lang,
  history,
  formatDate,
  formatTime,
  onBack,
}: {
  lang: Language;
  history: any[];
  formatDate: (iso: string) => string;
  formatTime: (hhmm: string) => string;
  onBack: () => void;
}) {
  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={onBack}
        breadcrumbs={[
          { label: t(lang, 'tab_medicines'), onPress: onBack },
          { label: t(lang, 'bcHistory') },
        ]}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
        {history.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.medicine} title={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          history.map((h) => (
            <View key={h.id} style={styles.subPageItemCard}>
              <View style={styles.rowBetween}>
                <Text style={[styles.bold, { flex: 1 }]}>
                  {h.medicineName} • {h.quantity}
                </Text>
                <PillBadge
                  label={translateStatusLabel(lang, h.status)}
                  tone={h.status === 'taken' ? 'success' : h.status === 'missed' ? 'danger' : 'warning'}
                />
              </View>
              <Text style={styles.meta}>
                {formatDate(h.scheduledDate)} {formatTime(h.scheduledTime)}
                {h.routeOfAdministration ? ` • ${translateRouteOfAdmin(lang, h.routeOfAdministration)}` : ''} •{' '}
                {translateFoodInstruction(lang, h.foodInstruction, h.foodInstructionLabel)}
              </Text>
              {h.notes ? (
                <Text style={styles.meta}>
                  {t(lang, 'statusReasonLabel')}: {h.notes}
                </Text>
              ) : null}
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}
