import { useFields } from '../../stores/useFields';
import React, { useCallback, useEffect } from 'react';
import { AccessibilityInfo, AppState, Pressable, StyleSheet } from 'react-native';
import Animated, {
  cancelAnimation,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { BOT_IMAGES, type BotPose } from './botAssets';

interface CareBotButtonProps {
  pose: BotPose;
  onPress: () => void;
  hasUnreadAlert?: boolean;
}

export function CareBotButton({ pose, onPress, hasUnreadAlert }: CareBotButtonProps) {
  const translateY = useSharedValue(0);
  const scale = useSharedValue(1);
  const rotate = useSharedValue(0);
  const [{ reduceMotion }, { reduceMotion: setReduceMotion }] = useFields(() => ({ reduceMotion: false }));

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduceMotion(Boolean(enabled));
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      mounted = false;
      sub.remove();
    };
  }, [setReduceMotion]);

  const stopPoseMotion = useCallback(() => {
    cancelAnimation(translateY);
    cancelAnimation(scale);
    cancelAnimation(rotate);
    translateY.set(0);
    scale.set(1);
    rotate.set(0);
  }, [rotate, scale, translateY]);

  const startPoseMotion = useCallback(
    (activePose: BotPose) => {
      stopPoseMotion();
      if (reduceMotion) return;

      if (activePose === 'milestone' || activePose === 'waving') {
        translateY.set(withSequence(
          withSpring(-5, { damping: 8, stiffness: 220 }),
          withSpring(0, { damping: 12 })
        ));
        rotate.set(withSequence(
          withTiming(-6, { duration: 140 }),
          withTiming(6, { duration: 140 }),
          withTiming(0, { duration: 140 })
        ));
        return;
      }

      if (activePose === 'reminder_alert' || activePose === 'med_reminder') {
        scale.set(withRepeat(
          withSequence(withTiming(1.07, { duration: 750 }), withTiming(1, { duration: 750 })),
          -1,
          true
        ));
        return;
      }

      if (activePose === 'sleeping') {
        scale.set(withRepeat(
          withSequence(withTiming(1.03, { duration: 1800 }), withTiming(0.98, { duration: 1800 })),
          -1,
          true
        ));
        return;
      }

      // Default calm hover (idle, thinking, analyzing, question)
      translateY.set(withRepeat(
        withSequence(withTiming(-2.5, { duration: 1200 }), withTiming(0, { duration: 1200 })),
        -1,
        true
      ));
    },
    [reduceMotion, rotate, scale, stopPoseMotion, translateY]
  );

  useEffect(() => {
    startPoseMotion(pose);
    return stopPoseMotion;
  }, [pose, startPoseMotion, stopPoseMotion]);

  // Pause animations when app goes to background to conserve battery
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        startPoseMotion(pose);
      } else {
        stopPoseMotion();
      }
    });
    return () => sub.remove();
  }, [pose, startPoseMotion, stopPoseMotion]);

  const animatedContainerStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: translateY.value },
      { scale: scale.value },
      { rotate: `${rotate.value}deg` },
    ],
  }));

  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Open AlphaMom AI Assistant"
      style={[styles.button, hasUnreadAlert && styles.alertRing]}
    >
      <Animated.View style={[styles.rig, animatedContainerStyle]}>
        <Animated.Image
          key={pose}
          source={BOT_IMAGES[pose]}
          entering={reduceMotion ? undefined : FadeIn.duration(180)}
          exiting={reduceMotion ? undefined : FadeOut.duration(180)}
          style={styles.image}
          resizeMode="contain"
          fadeDuration={0}
        />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#E6F2F1',
    borderWidth: 1,
    borderColor: '#B7E4DF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertRing: {
    borderWidth: 1.5,
    borderColor: '#22C55E',
  },
  rig: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    position: 'absolute',
    width: 34,
    height: 34,
  },
});
