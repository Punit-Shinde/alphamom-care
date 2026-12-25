import { useFields } from '../../../../stores/useFields';
import React, { useEffect } from "react";
import {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import type { BotMood } from "../../../../ai/store";
import { BLINKS, HEAD_TILT, MASK } from "../constants";
import type { Blend, BotTouch, Rig } from "../types";

const sine = Easing.inOut(Easing.sin);

/**
 * All of the bot's motion: the pose blend, the mounted layers, the per-pose loops and the
 * animated styles for each moving part.
 */
export function useBotMotion({
  pose,
  reduce,
  animate,
  k,
  touch,
}: {
  pose: BotMood;
  reduce: boolean;
  animate: boolean;
  k: number;
  touch?: BotTouch;
}) {
  const hoverY = useSharedValue(0);
  const none = useSharedValue(0);
  const tLift = touch?.lift ?? none;
  const tLean = touch?.lean ?? none;
  const tHead = touch?.head ?? none;
  const tLeft = touch?.leftArm ?? none;
  const tRight = touch?.rightArm ?? none;
  const bodyScale = useSharedValue(1);
  const headRotate = useSharedValue(HEAD_TILT[pose] ?? 0);
  const leftArmRotate = useSharedValue(0);
  const rightArmRotate = useSharedValue(0);
  const eyeScaleY = useSharedValue(1);
  const propProgress = useSharedValue(0);
  const from = useSharedValue(MASK[pose]);
  const to = useSharedValue(MASK[pose]);
  const mix = useSharedValue(1);
  const blend = React.useMemo<Blend>(
    () => ({ from, to, mix }),
    [from, to, mix],
  );

  // Mount only the layers this pose uses (plus the outgoing pose's while it fades out), so
  // hidden parts cost nothing per frame.
  const [{ shown }, { shown: setShown }] = useFields(() => ({ shown: MASK[pose] }));
  useEffect(() => {
    setShown((prev) => prev | MASK[pose]);
    const t = setTimeout(() => setShown(MASK[pose]), reduce ? 0 : 300);
    return () => clearTimeout(t);
  }, [pose, reduce, setShown]);
  const rig = React.useMemo<Rig>(
    () => ({ shown, blend, p: propProgress, k }),
    [shown, blend, propProgress, k],
  );

  // Pose blend: parts cross-fade, head springs to its tilt
  useEffect(() => {
    if (to.value !== MASK[pose]) {
      from.set(mix.value >= 0.5 ? to.value : from.value);
      to.set(MASK[pose]);
      mix.set(0);
      mix.set(withTiming(1, { duration: reduce ? 0 : 240 }));
    }
    const tilt = HEAD_TILT[pose] ?? 0;
    headRotate.set(reduce
      ? tilt
      : withSpring(tilt, { damping: 12, stiffness: 120 }));
  }, [pose, reduce, from, to, mix, headRotate]);

  // Continuous loops per pose; stopped in the background and when motion is reduced
  useEffect(() => {
    const all = [
      hoverY,
      bodyScale,
      leftArmRotate,
      rightArmRotate,
      eyeScaleY,
      propProgress,
    ];
    all.forEach((v) => cancelAnimation(v));
    if (!animate) {
      hoverY.set(withTiming(0, { duration: 150 }));
      bodyScale.set(1);
      leftArmRotate.set(withTiming(0, { duration: 150 }));
      rightArmRotate.set(withTiming(0, { duration: 150 }));
      eyeScaleY.set(1);
      propProgress.set(0.35); // effects held at a calm frame
      return;
    }

    // withRepeat restarts each cycle from the value it began at. A pose change cancels the old
    // loop mid-motion (e.g. half-way up), so a loop started there would snap back up every
    // cycle. Easing to the rest value first makes every cycle start and end at the same point.
    const fromRest = (rest: number, loop: number) =>
      withSequence(withTiming(rest, { duration: 180, easing: sine }), loop);

    const bob = (v: SharedValue<number>, amp: number, ms: number) => {
      v.set(fromRest(
        0,
        withRepeat(
          withSequence(
            withTiming(amp, { duration: ms, easing: sine }),
            withTiming(0, { duration: ms, easing: sine }),
          ),
          -1,
        ),
      ));
    };
    if (pose === "milestone") {
      hoverY.set(fromRest(
        0,
        withRepeat(
          withSequence(
            withTiming(-10, { duration: 260, easing: Easing.out(Easing.quad) }),
            withSpring(0, { damping: 7, stiffness: 180 }),
            withDelay(500, withTiming(0, { duration: 1 })),
          ),
          -1,
        ),
      ));
    } else if (pose === "alert") bob(hoverY, -4, 300);
    else if (pose === "sleeping") bob(hoverY, -3, 1800);
    else bob(hoverY, -6, 1300);

    bodyScale.set(pose === "alert"
        ? fromRest(
            1,
            withRepeat(
              withSequence(
                withTiming(1.05, { duration: 300, easing: sine }),
                withTiming(1, { duration: 300, easing: sine }),
              ),
              -1,
            ),
          )
        : withTiming(1, { duration: 200 }));

    const sway = (v: SharedValue<number>, amp: number, ms: number) => {
      v.set(withRepeat(
        withSequence(
          withTiming(amp, { duration: ms, easing: sine }),
          withTiming(-amp, { duration: ms, easing: sine }),
        ),
        -1,
        true,
      ));
    };
    if (pose === "waving") {
      sway(leftArmRotate, 3, 1600);
      rightArmRotate.set(withRepeat(
        withSequence(
          withTiming(-12, { duration: 340, easing: sine }),
          withTiming(10, { duration: 340, easing: sine }),
        ),
        -1,
        true,
      ));
    } else if (pose === "milestone") {
      sway(leftArmRotate, 6, 260);
      sway(rightArmRotate, -6, 260);
    } else if (
      pose === "alert" ||
      pose === "medReminder" ||
      pose === "thinking" ||
      pose === "analyzing"
    ) {
      leftArmRotate.set(withSpring(0));
      rightArmRotate.set(withSpring(0));
    } else {
      sway(leftArmRotate, 3, 1600);
      sway(rightArmRotate, -3, 1600);
    }

    eyeScaleY.set(BLINKS[pose]
      ? fromRest(
          1,
          withRepeat(
            withSequence(
              withDelay(3800, withTiming(0.12, { duration: 90 })),
              withTiming(1, { duration: 110 }),
            ),
            -1,
          ),
        )
      : withTiming(1, { duration: 120 }));

    propProgress.set(0);
    propProgress.set(withRepeat(
      withTiming(1, {
        duration: pose === "sleeping" ? 3200 : 2400,
        easing: Easing.linear,
      }),
      -1,
    ));

    return () => all.forEach((v) => cancelAnimation(v));
  }, [
    pose,
    animate,
    hoverY,
    bodyScale,
    leftArmRotate,
    rightArmRotate,
    eyeScaleY,
    propProgress,
  ]);

  // ---- Animated styles (all plain view transforms/opacity) ----
  const shadowStyle = useAnimatedStyle(() => {
    const up = hoverY.value + tLift.value; // the shadow shrinks as the bot rises
    return {
      transform: [{ scaleX: Math.max(0.35, (34 + up * 0.9) / 34) }],
      opacity: Math.max(0.15, 1 + up * 0.05),
    };
  });
  const bodyStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: (hoverY.value + tLift.value) * k },
      { rotate: `${tLean.value}deg` },
      { scale: bodyScale.value }, // touch play never stretches the body: it stays solid
    ],
  }));
  const headStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${headRotate.value + tHead.value}deg` }],
  }));
  const leftArmStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${leftArmRotate.value + tLeft.value}deg` }],
  }));
  const rightArmStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rightArmRotate.value + tRight.value}deg` }],
  }));
  const blinkStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: eyeScaleY.value }],
  }));

  return {
    rig,
    blend,
    shadowStyle,
    bodyStyle,
    headStyle,
    leftArmStyle,
    rightArmStyle,
    blinkStyle,
  };
}
