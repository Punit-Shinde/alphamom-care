import { useFields } from '../../stores/useFields';
import React, { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

/** Speed of the slide, in points per second: slow enough to read. */
const SPEED = 28;
const PAUSE_MS = 1800;

/**
 * One line of text that fits as it is, or, when it is too long for its space, slides right to
 * left so it can be read in full, pauses, and starts again. With Reduce Motion on it wraps to two
 * lines instead of moving.
 */
export function MarqueeText({ text, style }: { text: string; style?: StyleProp<TextStyle> }) {
  const [{ boxW, textW, reduce }, { boxW: setBoxW, textW: setTextW, reduce: setReduce }] = useFields(() => ({ boxW: 0, textW: 0, reduce: false }));
  const x = useSharedValue(0);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => alive && setReduce(v))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, [setReduce]);

  const overflow = boxW > 0 && textW > boxW + 1 ? textW - boxW : 0;
  useEffect(() => {
    cancelAnimation(x);
    x.value = 0;
    if (!overflow || reduce) return;
    const slide = (overflow / SPEED) * 1000;
    x.value = withRepeat(
      withSequence(
        withDelay(PAUSE_MS, withTiming(-overflow, { duration: slide, easing: Easing.linear })),
        withDelay(PAUSE_MS, withTiming(0, { duration: 0 }))
      ),
      -1
    );
    return () => cancelAnimation(x);
  }, [overflow, reduce, x]);

  const moving = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  if (reduce) {
    return (
      <Text style={style} numberOfLines={2}>
        {text}
      </Text>
    );
  }
  return (
    <View style={styles.box} onLayout={(e) => setBoxW(e.nativeEvent.layout.width)} accessible accessibilityLabel={text}>
      {/* Measured off-screen at its natural width */}
      <View style={styles.measure} pointerEvents="none">
        <Text style={style} onLayout={(e) => setTextW(e.nativeEvent.layout.width)} numberOfLines={1}>
          {text}
        </Text>
      </View>
      <Animated.View style={[styles.row, moving]}>
        <Text style={style} numberOfLines={1}>
          {text}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden', alignSelf: 'stretch' },
  measure: { position: 'absolute', opacity: 0, width: 2000, flexDirection: 'row' },
  row: { flexDirection: 'row', width: 2000 },
});
