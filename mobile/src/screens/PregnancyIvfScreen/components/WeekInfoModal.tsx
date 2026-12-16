import React, { useEffect, useMemo, useState } from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BabySizeIllustration } from '../../../components/BabySizeIllustration';
import { DialogHeader, FormModal, PrimaryButton } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../../theme';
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
  const [videoOpen, setVideoOpen] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [sceneIdx, setSceneIdx] = useState(0);
  const pulseAnim = useMemo(() => new Animated.Value(1), []);

  const closeModal = () => {
    setVideoOpen(false);
    setSceneIdx(0);
    setPlaying(true);
    setSelectedWeekInfo(null);
  };

  useEffect(() => {
    if (!videoOpen || !playing) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.07, duration: 900, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 900, useNativeDriver: true }),
      ])
    );
    loop.start();
    const timer = setInterval(() => {
      setSceneIdx((prev) => (prev + 1) % 3);
    }, 4500);
    return () => {
      loop.stop();
      clearInterval(timer);
    };
  }, [videoOpen, playing, pulseAnim]);

  const trimesterText = !selectedWeekInfo
    ? ''
    : selectedWeekInfo.trimester === 1
      ? 'Trimester 1 focuses on early cell division, implantation, and forming the foundational organs and heartbeat.'
      : selectedWeekInfo.trimester === 2
        ? 'Trimester 2 is a period of steady growth, strengthening bones, active movements, and major organ maturation.'
        : 'Trimester 3 prepares baby for birth through rapid weight gain, brain connections, and lung maturity.';

  const scenes = selectedWeekInfo
    ? [
        {
          heading: `1. ${t(lang, 'babySizeGuide')}: ${selectedWeekInfo.babySizeComparison}`,
          caption: `At Week ${selectedWeekInfo.week}, baby's approximate length and scale matches a ${selectedWeekInfo.babySizeComparison}.`,
        },
        {
          heading: `2. ${t(lang, 'whatThisMeansTitle')}`,
          caption: `${selectedWeekInfo.summary || selectedWeekInfo.milestone} ${trimesterText}`,
        },
        {
          heading: `3. ${t(lang, 'milestonePrefix')}`,
          caption: selectedWeekInfo.milestone,
        },
      ]
    : [];

  return (
    <FormModal
      visible={Boolean(selectedWeekInfo)}
      onRequestClose={closeModal}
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
          onPress={closeModal}
        />
      }
    >
      {selectedWeekInfo ? (
        <View style={styles.weekExplainWrap}>
          <View style={[styles.weekExplainHero, { flexDirection: 'column', alignItems: 'center', paddingVertical: 16 }]}>
            <BabySizeIllustration
              comparison={selectedWeekInfo.babySizeComparison}
              size={136}
              bgColor="#FFF8F5"
            />
            <Text style={[styles.bold, { fontSize: 17, marginTop: 8, textAlign: 'center' }]}>
              {selectedWeekInfo.babySizeComparison}
            </Text>
            <Text style={[styles.muted, { marginTop: 4, textAlign: 'center' }]}>
              {selectedWeekInfo.milestone}
            </Text>
          </View>

          <PrimaryButton
            label={videoOpen ? t(lang, 'hideExplainVideo') : t(lang, 'watchExplainVideo')}
            tone={videoOpen ? 'outline' : 'teal'}
            onPress={() => {
              setVideoOpen((v) => !v);
              setSceneIdx(0);
              setPlaying(true);
            }}
          />

          {videoOpen && scenes.length > 0 ? (
            <View style={videoStyles.playerCard}>
              <Animated.View style={{ transform: [{ scale: pulseAnim }], alignSelf: 'center', marginBottom: 10 }}>
                <BabySizeIllustration
                  comparison={selectedWeekInfo.babySizeComparison}
                  size={104}
                  bgColor="#FFF8F5"
                />
              </Animated.View>
              <Text style={videoStyles.sceneHeading}>{scenes[sceneIdx].heading}</Text>
              <Text style={videoStyles.sceneCaption}>{scenes[sceneIdx].caption}</Text>

              <View style={videoStyles.progressRow}>
                {[0, 1, 2].map((i) => (
                  <TouchableOpacity
                    key={i}
                    onPress={() => setSceneIdx(i)}
                    style={[
                      videoStyles.progressBar,
                      i === sceneIdx && videoStyles.progressBarActive,
                      i < sceneIdx && videoStyles.progressBarDone,
                    ]}
                  />
                ))}
              </View>

              <View style={videoStyles.controlsRow}>
                <TouchableOpacity
                  onPress={() => setPlaying((p) => !p)}
                  accessibilityRole="button"
                  style={videoStyles.ctrlBtn}
                >
                  <Ionicons name={playing ? 'pause' : 'play'} size={16} color="#FFFFFF" />
                  <Text style={videoStyles.ctrlBtnTxt}>{playing ? 'Pause' : 'Play'}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setSceneIdx((prev) => (prev + 1) % 3);
                  }}
                  accessibilityRole="button"
                  style={videoStyles.ctrlSecondary}
                >
                  <Ionicons name="play-skip-forward" size={15} color={COLORS.deepTeal} />
                  <Text style={videoStyles.ctrlSecTxt}>Next</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          <Text style={styles.explainHeading}>{t(lang, 'whatThisMeansTitle')}</Text>
          <Text style={styles.explainBody}>
            {selectedWeekInfo.summary || selectedWeekInfo.milestone} {trimesterText}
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

const videoStyles = StyleSheet.create({
  playerCard: {
    backgroundColor: '#12343B',
    borderRadius: RADII.md,
    padding: 14,
  },
  sceneHeading: {
    fontFamily: FONT_FAMILY.extraBold,
    fontSize: 14,
    color: '#FFFFFF',
    textAlign: 'center',
  },
  sceneCaption: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: '#DCEFF2',
    textAlign: 'center',
    marginTop: 6,
  },
  progressRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 12,
  },
  progressBar: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  progressBarDone: {
    backgroundColor: COLORS.pastelTeal,
  },
  progressBarActive: {
    backgroundColor: '#FFFFFF',
  },
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    marginTop: 12,
  },
  ctrlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.deepTeal,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADII.pill,
  },
  ctrlBtnTxt: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 12.5,
    color: '#FFFFFF',
  },
  ctrlSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: PALETTE.grey[100],
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADII.pill,
  },
  ctrlSecTxt: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 12.5,
    color: COLORS.deepTeal,
  },
});
