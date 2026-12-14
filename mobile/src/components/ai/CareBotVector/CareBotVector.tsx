import React from "react";
import {
  Pressable,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import type { BotMood } from "../../../ai/store";
import { FRAME, FX_ON_DARK, FX_ON_LIGHT } from "./constants";
import { useBotMotion } from "./hooks/useBotMotion";
import { useMotionAllowed } from "./hooks/useMotionAllowed";
import { Moving, RigContext } from "./layers";
import { BackArms, ChinHand } from "./parts/Arms";
import { Clipboard, Cradle, Shadow, Torso } from "./parts/Body";
import {
  AlertFx,
  MilestoneFx,
  QuestionFx,
  SleepFx,
  ThinkFx,
  WaveFx,
} from "./parts/Effects";
import { Head } from "./parts/Head";
import type { BotTouch } from "./types";

/**
 * The care bot as one animated vector rig (240x240 artboard).
 *
 * Every moving part is its own small <Svg> layer inside an Animated.View, and all motion is
 * done with Reanimated *style* transforms/opacity (useAnimatedStyle) around pivots set with
 * transformOrigin. Nothing animates SVG props directly: animating `matrix`/`opacity` on
 * react-native-svg groups through animatedProps crashed Expo Go on Android, while view
 * styles are Reanimated's most stable path on native and web alike.
 *
 * A mood change cross-fades parts (eyes, arms, effects) and springs the head, so poses blend
 * instead of swapping pictures.
 */

export const CareBotVector = React.memo(function CareBotVector({
  mood,
  size = 34,
  onPress,
  hasUnreadAlert,
  style,
  accessibilityLabel,
  still = false,
  touch,
  onDark = false,
}: {
  mood: BotMood;
  size?: number;
  /** Draws the pose without any motion, e.g. small previews in a picker. */
  still?: boolean;
  /** Motion from touch play, added on top of the pose. */
  touch?: BotTouch;
  /**
   * Light effect colours for a dark backdrop. 'top': only the effects above the head (Zzz,
   * sparkles, thinking halo) are over the dark part, e.g. the bot rising out of the chat header.
   */
  onDark?: boolean | 'top';
  onPress?: () => void;
  /** Shows the alert pose while something unread needs attention. */
  hasUnreadAlert?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const pose: BotMood =
    hasUnreadAlert && (mood === "idle" || mood === "sleeping") ? "alert" : mood;
  const { active, reduce } = useMotionAllowed();
  const animate = active && !reduce && !still;
  const k = size / FRAME.side; // artboard units -> px
  const fx =
    onDark === 'top'
      ? { ...FX_ON_LIGHT, zzz: FX_ON_DARK.zzz, spark: FX_ON_DARK.spark, halo: FX_ON_DARK.halo }
      : onDark
        ? FX_ON_DARK
        : FX_ON_LIGHT;
  const {
    rig,
    blend,
    shadowStyle,
    bodyStyle,
    headStyle,
    leftArmStyle,
    rightArmStyle,
    blinkStyle,
  } = useBotMotion({ pose, reduce, animate, k, touch });

  const body = (
    <RigContext.Provider value={rig}>
      <View style={{ width: size, height: size }} pointerEvents="none">
        <Shadow size={size} shadowStyle={shadowStyle} />

        <Moving style={bodyStyle} px={120} py={186}>
          {/* Arms behind the torso */}
          <BackArms
            size={size}
            blend={blend}
            leftArmStyle={leftArmStyle}
            rightArmStyle={rightArmStyle}
          />

          {/* Waving motion arcs */}
          <WaveFx size={size} blend={blend} fx={fx} />

          {/* Torso */}
          <Torso size={size} />

          {/* Hands cradling the two-tone capsule */}
          <Cradle size={size} blend={blend} />

          {/* Clipboard and the hand holding it */}
          <Clipboard size={size} blend={blend} />

          {/* Head */}
          <Head
            size={size}
            blend={blend}
            headStyle={headStyle}
            blinkStyle={blinkStyle}
          />

          {/* Hand on chin, in front of the head */}
          <ChinHand size={size} blend={blend} leftArmStyle={leftArmStyle} />

          {/* Alert signal ripples: same red as the notification count badge */}
          <AlertFx size={size} blend={blend} />

          {/* Thinking: dashed halo, travelling orb, sparkles */}
          <ThinkFx size={size} blend={blend} fx={fx} />

          {/* Milestone: hearts and gold stars */}
          <MilestoneFx size={size} blend={blend} />

          {/* Sleeping Zzz drifting up */}
          <SleepFx size={size} blend={blend} fx={fx} />

          {/* Question: ? with sparkles, no circle behind it */}
          <QuestionFx size={size} blend={blend} fx={fx} />
        </Moving>
      </View>
    </RigContext.Provider>
  );

  if (!onPress) return body;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={6}
      style={[
        {
          width: size,
          height: size,
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      {body}
    </Pressable>
  );
});
