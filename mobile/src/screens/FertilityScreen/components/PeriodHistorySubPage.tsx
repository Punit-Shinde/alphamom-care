import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Card, EmptyState, ILLUSTRATIONS, InfoNotice, SubPageHeader } from '../../../components/CommonUI';
import { formatPeriodMarkingsLine } from '../../../components/PeriodMarkingsFields';
import { t, type Language } from '../../../i18n/translations';
import { styles } from '../styles';

export function PeriodHistorySubPage({
  lang,
  periodHistory,
  formatDate,
  onBack,
  onAddPeriod,
  onEditPeriod,
}: {
  lang: Language;
  periodHistory: any[];
  formatDate: (value: string | null | undefined) => string;
  onBack: () => void;
  onAddPeriod: () => void;
  onEditPeriod: (cycle: any) => void;
}) {
  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={onBack}
        breadcrumbs={[
          { label: t(lang, 'tab_periods'), onPress: onBack },
          { label: t(lang, 'periodHistoryTitle') },
        ]}
        fullWidthAction={{
          label: `+ ${t(lang, 'logPastCycle')}`,
          onPress: onAddPeriod,
        }}
      />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.subPageScrollBody}
        showsVerticalScrollIndicator={false}
      >
        <InfoNotice text={t(lang, 'periodHistoryHint')} tone="info" />
        {periodHistory.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.periodHistory} title={t(lang, 'periodHistoryTitle')} description={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          periodHistory.map((vc: any) => (
            <View key={vc.id} style={styles.subPageRowCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.calEditText}>
                  {formatDate(vc.startDate)} → {vc.endDate ? formatDate(vc.endDate) : t(lang, 'endDateNotSet')}
                </Text>
                {formatPeriodMarkingsLine(lang, vc) ? (
                  <Text style={styles.muted}>{formatPeriodMarkingsLine(lang, vc)}</Text>
                ) : null}
                {vc.notes ? (
                  <Text style={styles.muted} numberOfLines={3}>
                    {vc.notes}
                  </Text>
                ) : null}
              </View>
              <TouchableOpacity onPress={() => onEditPeriod(vc)} style={styles.smallBtn}>
                <Text style={styles.smallBtnTxt}>
                  {vc.endDate ? t(lang, 'edit') : t(lang, 'addEndDate')}
                </Text>
              </TouchableOpacity>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}
