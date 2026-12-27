import React, { useRef } from 'react';
import { ScrollView, View } from 'react-native';
import {
  AccordionHeaderBar,
  Card,
  EmptyState,
  ILLUSTRATIONS,
  InfoNotice,
  SubPageHeader,
} from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { COLORS, PALETTE } from '../../../theme';
import { MedicineCard } from './MedicineCard';
import { styles } from '../styles';

type MedGroupKey = 'active' | 'paused' | 'completed';

export function AllMedicinesSubPage({
  lang,
  medicines,
  expandedMedGroup,
  setExpandedMedGroup,
  formatDate,
  formatTimeWithTag,
  onBack,
  onAddMedicine,
  onEditMedicine,
  onPauseResume,
  onDeleteMedicine,
}: {
  lang: Language;
  medicines: { active: any[]; paused: any[]; completedOrDiscontinued: any[] };
  expandedMedGroup: MedGroupKey | null;
  setExpandedMedGroup: (next: (prev: MedGroupKey | null) => MedGroupKey | null) => void;
  formatDate: (iso: string) => string;
  formatTimeWithTag: (hhmm: string) => string;
  onBack: () => void;
  onAddMedicine: () => void;
  onEditMedicine: (m: any) => void;
  onPauseResume: (target: { medicine: any; mode: 'pause' | 'resume' }) => void;
  onDeleteMedicine: (id: string, name: string) => void;
}) {
  const medAllScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const renderMedicineCard = (m: any) => (
    <MedicineCard
      key={m.id}
      m={m}
      lang={lang}
      formatDate={formatDate}
      formatTimeWithTag={formatTimeWithTag}
      onEdit={onEditMedicine}
      onPauseResume={onPauseResume}
      onDelete={onDeleteMedicine}
    />
  );

  const nodes: React.ReactNode[] = [<InfoNotice key="med-manual" text={t(lang, 'manualMedicineNotice')} tone="info" />];
  const stickyIndices: number[] = [];

  const pushGroup = (
    key: 'active' | 'paused' | 'completed',
    title: string,
    list: any[],
    dotColor: string
  ) => {
    const expanded = expandedMedGroup === key;
    if (expanded) stickyIndices.push(nodes.length);
    nodes.push(
      <AccordionHeaderBar
        key={`mg-hdr-${key}`}
        title={title}
        count={list.length}
        indicator={<View style={[styles.accDot, { backgroundColor: dotColor }]} />}
        expanded={expanded}
        onPress={() => {
          setExpandedMedGroup((prev) => (prev === key ? null : key));
          medAllScrollRef.current?.scrollTo({ y: 0, animated: false });
        }}
      />
    );
    if (expanded) {
      if (list.length === 0) {
        nodes.push(
          <Card key={`mg-empty-${key}`} style={{ marginBottom: 10 }}>
            <EmptyState imageSource={ILLUSTRATIONS.medSchedule} title={t(lang, 'allMedicinesTab')} description={t(lang, 'noItemsYet')} compact />
          </Card>
        );
      } else {
        nodes.push(...list.map(renderMedicineCard));
      }
    }
  };

  pushGroup('active', t(lang, 'activeMedicines'), medicines.active, COLORS.deepTeal);
  pushGroup('paused', t(lang, 'pausedMedicines'), medicines.paused, PALETTE.warning.dark);
  pushGroup('completed', t(lang, 'completedMedicines'), medicines.completedOrDiscontinued, PALETTE.grey[600]);

  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={onBack}
        breadcrumbs={[
          { label: t(lang, 'tab_medicines'), onPress: onBack },
          { label: t(lang, 'allMedicinesTab') },
        ]}
        fullWidthAction={{
          label: `+ ${t(lang, 'addMedicineBtn')}`,
          onPress: onAddMedicine,
        }}
      />
      <ScrollView
        ref={medAllScrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={styles.subPageScrollBody}
        showsVerticalScrollIndicator={false}
        stickyHeaderIndices={stickyIndices.length > 0 ? stickyIndices : undefined}
      >
        {nodes}
      </ScrollView>
    </View>
  );
}
