import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Card, EmptyState, ILLUSTRATIONS, SubPageHeader } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { COLORS } from '../../../theme';
import type { IvfForm } from '../hooks/useIvfForm';
import { styles } from '../styles';
import type { SubPage } from '../utils';

export function TransferTimelinePage({
  lang,
  latestTransferCycle,
  ivf,
  setSubPage,
}: {
  lang: Language;
  latestTransferCycle: any;
  ivf: IvfForm;
  setSubPage: (page: SubPage) => void;
}) {
  const { formatDate } = useDateTimePrefs();
  const { loadIvfForEdit, resetIvfForm, setTransferModalOpen } = ivf;
  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={() => setSubPage('root')}
        breadcrumbs={[
          { label: t(lang, 'tab_pregnancy'), onPress: () => setSubPage('root') },
          { label: t(lang, 'sub_transfer') },
        ]}
        subtitle={latestTransferCycle?.clinicName ? `${t(lang, 'clinicName')}: ${latestTransferCycle.clinicName}` : t(lang, 'transferSub')}
        fullWidthAction={{
          label: latestTransferCycle ? t(lang, 'editTransferDetails') : `+ ${t(lang, 'addTransferDetails')}`,
          tone: latestTransferCycle ? 'outline' : 'teal',
          onPress: () => {
            if (latestTransferCycle) loadIvfForEdit(latestTransferCycle);
            else resetIvfForm();
            setTransferModalOpen(true);
          },
        }}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
        {!latestTransferCycle ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.ivfCare} title={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          <View style={styles.subPageItemCard}>
            <Text style={[styles.bold, { marginBottom: 6 }]}>
              {formatDate(latestTransferCycle.startDate)} • {latestTransferCycle.clinicName || t(lang, 'clinicName')}
            </Text>
            {(latestTransferCycle.timeline || []).map((step: any) => (
              <View key={step.key} style={styles.stepRow}>
                <View style={[styles.stepDot, step.status === 'completed' && { backgroundColor: COLORS.success }]} />
                <Text style={styles.stepLabel}>
                  {step.label}: {step.date ? formatDate(step.date) : t(lang, 'pendingLabel')} {step.detail ? `(${step.detail})` : ''}
                </Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}
