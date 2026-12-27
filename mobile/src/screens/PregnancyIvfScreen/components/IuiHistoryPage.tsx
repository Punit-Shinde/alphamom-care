import React from 'react';
import { ScrollView, View } from 'react-native';
import { Card, EmptyState, ILLUSTRATIONS, InfoNotice, SubPageHeader } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import type { IuiForm } from '../hooks/useIuiForm';
import { styles } from '../styles';
import { type SubPage } from '../utils';
import { CycleCard } from './CycleCard';

export function IuiHistoryPage({
  lang,
  iuiCycles,
  iui,
  setSubPage,
  onCloseCycle,
  notice,
  parentLabel,
}: {
  lang: Language;
  /** The bottom tab's name she came from (Pregnancy, IVF or IUI), first in the breadcrumb */
  parentLabel: string;
  /** Result of the last save, close or delete */
  notice?: string;
  /** Completed or cancelled: closes an active cycle. */
  onCloseCycle: (id: string) => void;
  iuiCycles: any[];
  iui: IuiForm;
  setSubPage: (page: SubPage) => void;
}) {
  const { formatDate, formatTime } = useDateTimePrefs();
  const { resetIuiForm, setIuiModalOpen, loadIuiForEdit, deleteIuiCycle } = iui;
  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={() => setSubPage('root')}
        breadcrumbs={[
          { label: parentLabel, onPress: () => setSubPage('root') },
          { label: t(lang, 'bcIuiHistory') },
        ]}
        subtitle={t(lang, 'iuiHistorySub')}
        fullWidthAction={{
          label: t(lang, 'logIuiCycle'),
          onPress: () => {
            resetIuiForm();
            setIuiModalOpen(true);
          },
        }}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
        {notice ? <InfoNotice text={notice} tone="success" /> : null}
        {iuiCycles.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.iuiCare} title={t(lang, 'iuiHistoryTitle')} description={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          iuiCycles.map((c) => (
            <CycleCard
              key={c.id}
              lang={lang}
              kind="iui"
              cycle={c}
              heading={`${
                c.startDate
                  ? formatDate(c.startDate)
                  : c.iuiProcedureDate
                    ? `${t(lang, 'iuiProcedureDate')}: ${formatDate(c.iuiProcedureDate)}`
                    : '—'
              } • ${c.clinicName || '—'}`}
              doctorExtra={
                c.triggerInjectionDate && c.triggerInjectionTime ? `${t(lang, 'histTriggerTime')}: ${formatTime(c.triggerInjectionTime)}` : ''
              }
              details={[
                ...(c.follicleMonitoring || []).map((r: any) => `${t(lang, 'histFollicle')} (${formatDate(r.date)}): ${r.details}`),
                ...(c.ovulationMonitoring || []).map((r: any) => `${t(lang, 'histOvulation')} (${formatDate(r.date)}): ${r.details}`),
              ]}
              onEdit={() => {
                loadIuiForEdit(c);
                setIuiModalOpen(true);
              }}
              onDelete={() => deleteIuiCycle(c.id)}
              onClose={() => onCloseCycle(c.id)}
            />
          ))
        )}
      </ScrollView>
    </View>
  );
}
