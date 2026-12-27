import React from 'react';
import { ScrollView, View } from 'react-native';
import { Card, EmptyState, ILLUSTRATIONS, InfoNotice, SubPageHeader } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import type { IvfForm } from '../hooks/useIvfForm';
import { styles } from '../styles';
import { ivfCycleHeadingDate, type SubPage } from '../utils';
import { CycleCard } from './CycleCard';

/** Everything logged on the cycle, so nothing saved is hidden (behind Show details). */
function ivfDetailLines(lang: Language, c: any, formatDate: (d: string) => string): string[] {
  const lines = (
    [
      [t(lang, 'histStimNotes'), c.stimulationPhaseNotes],
      [t(lang, 'histEggsRetrieved'), c.eggsRetrieved ?? ''],
      [t(lang, 'histFertilization'), c.fertilizationUpdates],
      [t(lang, 'histFreezing'), c.freezingDetails],
      [t(lang, 'histTransferDetails'), c.embryoTransferDetails],
    ] as [string, unknown][]
  )
    .filter(([, v]) => String(v ?? '').trim())
    .map(([label, v]) => `${label}: ${String(v)}`);
  for (const ed of c.embryoDevelopment || []) lines.push(`${t(lang, 'histEmbryoDev')}${ed.day ? ` (${ed.day})` : ''}: ${ed.count}`);
  for (const fr of c.follicleRecords || []) lines.push(`${t(lang, 'histFollicle')} (${formatDate(fr.date)}): ${fr.summary}`);
  for (const ur of c.ultrasoundBloodRecords || []) lines.push(`${t(lang, 'histScanBlood')} (${formatDate(ur.date)}): ${ur.result}`);
  return lines;
}

export function IvfHistoryPage({
  lang,
  ivfCycles,
  ivf,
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
  ivfCycles: any[];
  ivf: IvfForm;
  setSubPage: (page: SubPage) => void;
}) {
  const { formatDate } = useDateTimePrefs();
  const { resetIvfForm, setIvfModalOpen, loadIvfForEdit, deleteIvfCycle } = ivf;
  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={() => setSubPage('root')}
        breadcrumbs={[
          { label: parentLabel, onPress: () => setSubPage('root') },
          { label: t(lang, 'bcIvfHistory') },
        ]}
        subtitle={t(lang, 'ivfHistorySub')}
        fullWidthAction={{
          label: t(lang, 'logIvfCycle'),
          onPress: () => {
            resetIvfForm();
            setIvfModalOpen(true);
          },
        }}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
        {notice ? <InfoNotice text={notice} tone="success" /> : null}
        {ivfCycles.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.ivfCare} title={t(lang, 'ivfHistoryTitle')} description={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          ivfCycles.map((c) => (
            <CycleCard
              key={c.id}
              lang={lang}
              kind="ivf"
              cycle={c}
              heading={`${ivfCycleHeadingDate(lang, c, formatDate)} • ${c.clinicName || '—'}`}
              doctorExtra={c.embryosFrozen != null && c.embryosFrozen !== '' ? `${t(lang, 'embryosFrozenCount')}: ${c.embryosFrozen}` : ''}
              details={ivfDetailLines(lang, c, formatDate)}
              onEdit={() => {
                loadIvfForEdit(c);
                setIvfModalOpen(true);
              }}
              onDelete={() => deleteIvfCycle(c.id)}
              onClose={() => onCloseCycle(c.id)}
            />
          ))
        )}
      </ScrollView>
    </View>
  );
}
