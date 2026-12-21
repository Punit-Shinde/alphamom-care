import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { t, translateFoodInstruction, useLanguage } from '../../i18n/translations';
import { formatDoseAmount } from '../../screens/MedicineScreen/doseUnits';
import { useDateTimePrefs } from '../../preferences/dateTimePrefs';
import { COLORS, FONT_FAMILY, PALETTE, RADII, SHADOWS } from '../../theme';
import { ILLUSTRATIONS } from './illustrations';
import { Card } from './Card';
import { SectionTitle } from './SectionTitle';
import { SubPageHeader } from './SubPageHeader';
import { SummaryLinkCard } from './SummaryLinkCard';
import { EmptyState } from './EmptyState';

export function JourneyMedicinesCard({
  medicines,
  contexts,
  title,
  onPress,
}: {
  medicines: any[];
  contexts: string[];
  title: string;
  onPress?: () => void;
}) {
  const { formatTime } = useDateTimePrefs();
  const lang = useLanguage();
  const viewKey = contexts.includes('pregnancy') ? 'managedInMedModulePreg' : 'managedInMedModule';
  const filtered = medicines.filter(
    (m) => contexts.includes(m.journeyContext) || m.journeyContext === 'general'
  );
  // General medicines show on every stage's card: say so, so the same count on IVF, Transfer
  // and IUI does not look like each stage has that many of its own
  const shared = filtered.filter((m) => !contexts.includes(m.journeyContext)).length;
  const subtitle =
    shared > 0
      ? `${filtered.length - shared} ${t(lang, 'medsThisStage')} • ${shared} ${t(lang, 'medsAllStages')}`
      : t(lang, viewKey);
  if (onPress) {
    return (
      <SummaryLinkCard
        title={title}
        subtitle={subtitle}
        imageSource={ILLUSTRATIONS.medicine}
        count={filtered.length}
        onPress={onPress}
      />
    );
  }
  return (
    <Card>
      <SectionTitle
        title={title}
        subtitle={subtitle}
        left={<Image source={ILLUSTRATIONS.medicine} style={styles.miniIllus} resizeMode="cover" />}
      />
      {filtered.length === 0 ? (
        <Text style={styles.sectionSubtitle}>{t(lang, 'noActiveMedPhase')}</Text>
      ) : (
        filtered.map((m) => (
          <View key={m.id} style={styles.journeyMedRow}>
            <Text style={styles.journeyMedTitle}>
              {m.medicineName} {m.strength ? `(${m.strength})` : ''}
            </Text>
            <Text style={styles.sectionSubtitle}>
              {formatDoseAmount(lang, m.quantityValue, m.quantityUnit)} • {translateFoodInstruction(lang, m.foodInstruction, m.foodInstructionLabel)} •{' '}
              {(m.reminderTimes || []).map((tm: string) => formatTime(tm)).join(', ')}
            </Text>
          </View>
        ))
      )}
    </Card>
  );
}

export function JourneyMedicinesSubPage({
  title,
  medicines,
  contexts,
  parentBreadcrumb,
  onBack,
  onManage,
}: {
  title: string;
  medicines: any[];
  contexts: string[];
  parentBreadcrumb: string;
  onBack: () => void;
  onManage?: () => void;
}) {
  const { formatTime } = useDateTimePrefs();
  const lang = useLanguage();
  const viewKey = contexts.includes('pregnancy') ? 'managedInMedModulePreg' : 'managedInMedModule';
  const filtered = medicines.filter(
    (m) => contexts.includes(m.journeyContext) || m.journeyContext === 'general'
  );
  return (
    <View style={styles.subPageShell}>
      <SubPageHeader
        onBack={onBack}
        breadcrumbs={[
          { label: parentBreadcrumb, onPress: onBack },
          { label: title },
        ]}
        subtitle={t(lang, viewKey)}
        fullWidthAction={
          onManage ? { label: t(lang, 'manageMedicinesBtn'), tone: 'outline', onPress: onManage } : undefined
        }
      />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.subPageScrollBody}
        showsVerticalScrollIndicator={false}
      >
        {filtered.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState
              imageSource={ILLUSTRATIONS.medicine}
              title={t(lang, 'noActiveMedPhase')}
              subtitle={t(lang, viewKey)}
              compact
            />
          </Card>
        ) : (
          filtered.map((m) => (
            <View key={m.id} style={styles.subPageMedCard}>
              <Text style={styles.journeyMedTitle}>
                {m.medicineName} {m.strength ? `(${m.strength})` : ''}
              </Text>
              <Text style={styles.sectionSubtitle}>
                {formatDoseAmount(lang, m.quantityValue, m.quantityUnit)} •{' '}
                {translateFoodInstruction(lang, m.foodInstruction, m.foodInstructionLabel)} •{' '}
                {(m.reminderTimes || []).map((tm: string) => formatTime(tm)).join(', ')}
              </Text>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  miniIllus: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.softAqua,
  },
  journeyMedRow: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.grey[200],
  },
  journeyMedTitle: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 14,
    color: COLORS.ink,
  },
  sectionSubtitle: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13,
    lineHeight: 19,
    color: PALETTE.grey[700],
    marginTop: 2,
    flexShrink: 1,
  },
  subPageShell: {
    flex: 1,
    backgroundColor: COLORS.appBg,
  },
  subPageScrollBody: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 28,
  },
  subPageMedCard: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    padding: 14,
    marginBottom: 8,
    ...SHADOWS.z1,
  },
});
