import React from 'react';
import { Text, View } from 'react-native';
import { BabySizeIllustration } from '../../../components/BabySizeIllustration';
import { DialogHeader, FormModal, PrimaryButton } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { styles } from '../styles';

export function WeekInfoModal({
  lang,
  selectedWeekInfo,
  setSelectedWeekInfo,
}: {
  lang: Language;
  selectedWeekInfo: any | null;
  setSelectedWeekInfo: (info: any | null) => void;
}) {
  return (
    <FormModal
      visible={Boolean(selectedWeekInfo)}
      onRequestClose={() => setSelectedWeekInfo(null)}
      header={
        <DialogHeader
          title={
            selectedWeekInfo
              ? `${t(lang, 'weekLabel')} ${selectedWeekInfo.week} • T${selectedWeekInfo.trimester}`
              : ''
          }
          subtitle={selectedWeekInfo?.babySizeComparison || ''}
        />
      }
      footer={
        <PrimaryButton
          label={t(lang, 'close')}
          tone="cancel"
          onPress={() => setSelectedWeekInfo(null)}
        />
      }
    >
      {selectedWeekInfo ? (
        <View style={styles.weekExplainWrap}>
          <View style={styles.weekExplainHero}>
            <BabySizeIllustration
              comparison={selectedWeekInfo.babySizeComparison}
              size={84}
              bgColor="#FFF8F5"
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.bold}>{selectedWeekInfo.babySizeComparison}</Text>
              <Text style={[styles.muted, { marginTop: 4 }]}>
                {selectedWeekInfo.milestone}
              </Text>
            </View>
          </View>
          <Text style={styles.explainHeading}>{t(lang, 'whatThisMeansTitle')}</Text>
          <Text style={styles.explainBody}>
            {selectedWeekInfo.summary || selectedWeekInfo.milestone}{' '}
            {selectedWeekInfo.trimester === 1
              ? 'Trimester 1 focuses on early cell division, implantation, and forming the foundational organs and heartbeat.'
              : selectedWeekInfo.trimester === 2
                ? 'Trimester 2 is a period of steady growth, strengthening bones, active movements, and major organ maturation.'
                : 'Trimester 3 prepares baby for birth through rapid weight gain, brain connections, and lung maturity.'}
          </Text>
          <Text style={styles.explainHeading}>{t(lang, 'whyComparedTitle')}</Text>
          <Text style={styles.explainBody}>
            Obstetric guides compare fetal size at Week {selectedWeekInfo.week} to a{' '}
            {selectedWeekInfo.babySizeComparison} so parents can picture approximate length and scale using familiar everyday seeds and fruits—moving from tiny millimeters in early weeks to fuller newborn proportions later. Every baby grows at a slightly unique pace; ultrasound scans provide exact measurements.
          </Text>
        </View>
      ) : null}
    </FormModal>
  );
}
