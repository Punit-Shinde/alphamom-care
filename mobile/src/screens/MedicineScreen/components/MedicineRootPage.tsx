import React from 'react';
import { Image, Text, View } from 'react-native';
import {
  Card,
  HeaderActionButton,
  ILLUSTRATIONS,
  InfoNotice,
  KeyboardAwareScrollView,
  SegmentedTabs,
  SummaryLinkCard,
} from '../../../components/CommonUI';
import { AppointmentsSummaryCard } from '../../../components/AppointmentsModal';
import { usePharmacy } from '../../../preferences/pharmacyPrefs';
import { t, type Language } from '../../../i18n/translations';
import { useSessionState } from '../../../preferences/tabSessionState';
import { styles } from '../styles';
import { FAMILY_SHARING_ENABLED } from '../../../config/features';
import { showFamilyComingSoon } from '../../../config/comingSoon';

export function MedicineRootPage({
  lang,
  safetyMsg,
  todayCount,
  totalMedsCount,
  historyTotal,
  totalFamilyCount,
  apptCtrl,
  onAddMedicine,
  onOpenSubPage,
  onOpenPharmacy,
  onOpenDoctors,
}: {
  lang: Language;
  safetyMsg: string | null;
  todayCount: number;
  totalMedsCount: number;
  historyTotal: number;
  totalFamilyCount: number;
  apptCtrl: React.ComponentProps<typeof AppointmentsSummaryCard>['ctrl'];
  onAddMedicine: () => void;
  onOpenSubPage: (page: 'today' | 'all' | 'history' | 'family' | 'appointments') => void;
  onOpenPharmacy: () => void;
  onOpenDoctors?: () => void;
}) {
  // Two groups, like the Pregnancy tab: medicine tracking, and the care team (visits, doctors, pharmacy).
  const [seg, setSeg] = useSessionState<'medicines' | 'care'>('med:rootSeg', 'medicines');
  const isCare = seg === 'care';
  const { pharmacy } = usePharmacy();
  return (
    <KeyboardAwareScrollView scrollKey="tab:medicines" style={styles.container} contentContainerStyle={styles.content}>
      <Card style={styles.heroCard}>
        <View style={styles.heroRow}>
          <Image
            source={isCare ? ILLUSTRATIONS.doctorAvatar : ILLUSTRATIONS.medicine}
            style={styles.heroIllus}
            resizeMode="cover"
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>{t(lang, isCare ? 'careHeroTitle' : 'bcMedicines')}</Text>
            <Text style={styles.muted}>{t(lang, isCare ? 'careHeroSub' : 'medHeroMedsSub')}</Text>
          </View>
          <HeaderActionButton
            label={`+ ${t(lang, 'add')}`}
            onPress={isCare ? apptCtrl.openNew : onAddMedicine}
          />
        </View>
        <SegmentedTabs
          value={seg}
          onChange={(v) => setSeg(v as 'medicines' | 'care')}
          style={{ marginTop: 12 }}
          options={[
            { value: 'medicines', label: t(lang, 'bcMedicines') },
            { value: 'care', label: t(lang, 'medsSegCare') },
          ]}
        />
      </Card>

      {safetyMsg ? <InfoNotice text={safetyMsg} tone="warning" /> : null}

      {seg === 'medicines' ? (
        <>
          <SummaryLinkCard
            title={t(lang, 'todaysMedicines')}
            subtitle={t(lang, 'todayDosesSub')}
            imageSource={ILLUSTRATIONS.medicine}
            count={todayCount}
            onPress={() => onOpenSubPage('today')}
          />
          <SummaryLinkCard
            title={t(lang, 'allMedicinesTab')}
            subtitle={t(lang, 'medHeaderSub')}
            imageSource={ILLUSTRATIONS.medSchedule}
            count={totalMedsCount}
            onPress={() => onOpenSubPage('all')}
          />
          <SummaryLinkCard
            title={t(lang, 'quickMedicineHistory')}
            subtitle={t(lang, 'historyDosesSub')}
            imageSource={ILLUSTRATIONS.medHistory}
            count={historyTotal}
            onPress={() => onOpenSubPage('history')}
          />
          {FAMILY_SHARING_ENABLED ? (
            <SummaryLinkCard
              title={t(lang, 'authorizedFamilyTitle')}
              subtitle={t(lang, 'familyShortSub')}
              imageSource={ILLUSTRATIONS.familyCare}
              count={totalFamilyCount}
              onPress={() => onOpenSubPage('family')}
            />
          ) : (
            <SummaryLinkCard
              title={t(lang, 'authorizedFamilyTitle')}
              subtitle={t(lang, 'familyShortSub')}
              imageSource={ILLUSTRATIONS.familyCare}
              badgeText={t(lang, 'comingSoonBadge')}
              badgeTone="muted"
              badgeSmall
              onPress={() => showFamilyComingSoon(lang)}
            />
          )}
        </>
      ) : (
        <>
          <AppointmentsSummaryCard ctrl={apptCtrl} onPress={() => onOpenSubPage('appointments')} />
          {onOpenDoctors ? (
            <SummaryLinkCard
              title={t(lang, 'doctorsClinicsTitle')}
              subtitle={t(lang, 'doctorContactsSub')}
              imageSource={ILLUSTRATIONS.doctorAvatar}
              onPress={onOpenDoctors}
            />
          ) : null}
          <SummaryLinkCard
            title={t(lang, 'yourPharmacyTitle')}
            subtitle={pharmacy?.name || t(lang, 'pharmacyEmptyTitle')}
            imageSource={ILLUSTRATIONS.pharmacy}
            onPress={onOpenPharmacy}
          />
        </>
      )}
    </KeyboardAwareScrollView>
  );
}
