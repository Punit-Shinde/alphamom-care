import type { SharedValue, useAnimatedStyle } from "react-native-reanimated";

export type Blend = {
  from: SharedValue<number>;
  to: SharedValue<number>;
  mix: SharedValue<number>;
};

/** What every layer needs: which layers are mounted, the blend, the effect clock, px scale. */
export type Rig = { shown: number; blend: Blend; p: SharedValue<number>; k: number };

/** An animated style made with useAnimatedStyle. */
export type AnimStyle = ReturnType<typeof useAnimatedStyle>;

/**
 * Extra motion driven from outside (the playground's touch play), added on top of the pose:
 * lift (artboard units, negative is up), lean / head /
 * leftArm / rightArm (degrees).
 */
export interface BotTouch {
  lift: SharedValue<number>;
  lean: SharedValue<number>;
  head: SharedValue<number>;
  leftArm: SharedValue<number>;
  rightArm: SharedValue<number>;
}
