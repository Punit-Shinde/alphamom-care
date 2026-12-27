import { useFields } from '../../../stores/useFields';
import React, { useEffect, useMemo } from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { trimesterForWeek } from '@shared/pregnancyEngine';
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
  const [{ videoOpen, playing, sceneIdx }, { videoOpen: setVideoOpen, playing: setPlaying, sceneIdx: setSceneIdx }] = useFields(() => ({ videoOpen: false, playing: true, sceneIdx: 0 }));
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
  }, [videoOpen, playing, pulseAnim, setSceneIdx]);

  // The tracker's own week info has no trimester: worked out from the week, as the engine does
  const trimester: 1 | 2 | 3 | null = selectedWeekInfo
    ? selectedWeekInfo.trimester || trimesterForWeek(Number(selectedWeekInfo.week) || 1)
    : null;
  const trimesterText = trimester ? t(lang, trimester === 1 ? 'trimesterText1' : trimester === 2 ? 'trimesterText2' : 'trimesterText3') : '';
  /** English size name picks the picture; the text shows the translated one */
  const sizeKey: string = selectedWeekInfo?.sizeKey || selectedWeekInfo?.babySizeComparison || '';
  const fill = (key: 'weekSizeCaption' | 'whyComparedBody') =>
    t(lang, key)
      .replace('{w}', String(selectedWeekInfo?.week ?? ''))
      .replace('{size}', String(selectedWeekInfo?.babySizeComparison ?? ''));

  const scenes = selectedWeekInfo
    ? [
        {
          heading: `1. ${t(lang, 'babySizeGuide')}: ${selectedWeekInfo.babySizeComparison}`,
          caption: fill('weekSizeCaption'),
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
              ? `${t(lang, 'weekLabel')} ${selectedWeekInfo.week} • T${trimester}`
              : ''
          }
          subtitle={selectedWeekInfo?.babySizeComparison || t(lang, 'weeklyTimelineSub')}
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
              comparison={sizeKey}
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
                  comparison={sizeKey}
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
                  <Text style={videoStyles.ctrlBtnTxt}>{t(lang, playing ? 'videoPause' : 'videoPlay')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setSceneIdx((prev) => (prev + 1) % 3);
                  }}
                  accessibilityRole="button"
                  style={videoStyles.ctrlSecondary}
                >
                  <Ionicons name="play-skip-forward" size={15} color={COLORS.deepTeal} />
                  <Text style={videoStyles.ctrlSecTxt}>{t(lang, 'videoNext')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          <Text style={styles.explainHeading}>{t(lang, 'whatThisMeansTitle')}</Text>
          <Text style={styles.explainBody}>
            {selectedWeekInfo.summary || selectedWeekInfo.milestone} {trimesterText}
          </Text>
          <Text style={styles.explainHeading}>{t(lang, 'whyComparedTitle')}</Text>
          <Text style={styles.explainBody}>{fill('whyComparedBody')}</Text>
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
