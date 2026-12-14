import React, { useEffect, useState } from "react";
import {
  AccessibilityInfo,
  AppState,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from "react-native-svg";
import Animated, {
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
import type { BotMood } from "../../ai/store";
import { COLORS } from "../../theme";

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

const OUTLINE = "#154B4D";
const SHELL = "#FFFFFF";
const POD = "#D6ECEE";
const MINT = "#6FF7BE";
const ALERT = COLORS.danger; // notification badge red
/** Colours of the small effects drawn around the bot (wave arcs, Zzz, sparkles, halo). */
const FX_ON_LIGHT = { wave: "#7BA6A8", zzz: "#6F9A9C", spark: "#77B9AD", halo: "#7AA4A6" };
/** Light versions so the effects stay visible over a dark backdrop. */
const FX_ON_DARK = { wave: "#E4F4F4", zzz: "#E4F4F4", spark: "#C9FBE6", halo: "#D2ECEC" };
const SW = 4.5;
/**
 * The square of the artboard that fills the component's box: just the bot's own body
 * (ears 46..194, antenna 37 to shadow 214), so every pose has the same, larger body and
 * effects (waves, hearts, ?, Zzz) draw outside the box instead of shrinking the bot.
 */
const FRAME = { x: 28, y: 33, side: 184 };
/** Extra artboard drawn around the frame so effects are not clipped by each layer's <Svg>. */
const BLEED = 60;

// ---- Layers that fade per mood (bit positions in a mask) ----
const L = {
  eyesRound: 0,
  eyesHappy: 1,
  eyesClosed: 2,
  eyesHud: 3,
  leftDown: 4,
  leftCheer: 5,
  cradle: 6,
  leftChin: 7,
  rightDown: 8,
  rightRaised: 9,
  rightCheer: 10,
  rightClipboard: 11,
  fxWave: 12,
  fxAlert: 13,
  fxThink: 14,
  fxMilestone: 15,
  fxSleep: 16,
  fxQuestion: 17,
} as const;
const bits = (...ks: number[]) => ks.reduce((m, k) => m | (1 << k), 0);

const MASK: Record<BotMood, number> = {
  idle: bits(L.eyesHappy, L.leftDown, L.rightDown),
  waving: bits(L.eyesHappy, L.leftDown, L.rightRaised, L.fxWave),
  thinking: bits(L.eyesRound, L.leftChin, L.rightDown, L.fxThink),
  analyzing: bits(L.eyesHud, L.leftDown, L.rightClipboard),
  alert: bits(L.eyesRound, L.cradle, L.fxAlert),
  medReminder: bits(L.eyesRound, L.cradle),
  milestone: bits(L.eyesHappy, L.leftCheer, L.rightCheer, L.fxMilestone),
  question: bits(L.eyesRound, L.leftDown, L.rightRaised, L.fxQuestion),
  sleeping: bits(L.eyesClosed, L.leftDown, L.rightDown, L.fxSleep),
};

const HEAD_TILT: Partial<Record<BotMood, number>> = {
  waving: -8,
  question: -7,
  thinking: -6,
};
const BLINKS: Record<BotMood, boolean> = {
  idle: true,
  waving: true,
  milestone: true,
  medReminder: true,
  alert: true,
  thinking: true,
  question: true,
  sleeping: false,
  analyzing: false,
};

/** transformOrigin for a pivot given in artboard units. */
const origin = (x: number, y: number) =>
  `${((x - FRAME.x) / FRAME.side) * 100}% ${((y - FRAME.y) / FRAME.side) * 100}%`;

function layerOpacity(bit: number, from: number, to: number, mix: number) {
  "worklet";
  return ((from >> bit) & 1) * (1 - mix) + ((to >> bit) & 1) * mix;
}

type Blend = {
  from: SharedValue<number>;
  to: SharedValue<number>;
  mix: SharedValue<number>;
};

/** What every layer needs: which layers are mounted, the blend, the effect clock, px scale. */
type Rig = { shown: number; blend: Blend; p: SharedValue<number>; k: number };
const RigContext = React.createContext<Rig | null>(null);
const useRig = () => React.useContext(RigContext)!;

/** Effect animations, each a worklet of the effect clock p (0..1) and the px scale k. */
const FX = {
  waveFade: (p: number) => {
    "worklet";
    return { opacity: 0.45 + 0.55 * Math.abs(Math.sin(p * Math.PI * 2)) };
  },
  starFade: (p: number) => {
    "worklet";
    return { opacity: 0.55 + 0.45 * Math.abs(Math.cos(p * Math.PI * 2)) };
  },
  radar: (p: number) => {
    "worklet";
    return { transform: [{ rotate: `${p * 360}deg` }] };
  },
  ripples: (p: number) => {
    "worklet";
    // Fades in, grows and fades fully out, so the restart at p = 0 is invisible
    const s = 0.9 + 0.22 * p;
    return { transform: [{ scale: s }], opacity: Math.min(1, 4 * p) * (1 - p) };
  },
  twinkle: (p: number, k: number) => {
    "worklet";
    return { transform: [{ translateY: -4 * k * Math.sin(p * Math.PI * 2) }] };
  },
  zzz: (p: number, k: number) => {
    "worklet";
    return {
      transform: [{ translateX: 5 * k * p }, { translateY: -10 * k * p }],
      opacity: Math.min(1, 1.6 * (1 - p)),
    };
  },
  question: (p: number, k: number) => {
    "worklet";
    return { transform: [{ translateY: -3 * k * Math.sin(p * Math.PI * 2) }] };
  },
  orbit: (p: number, k: number) => {
    "worklet";
    // Orb travels along the tilted halo (center 112,26; radii 44x11; -14deg); drawn at (148,20)
    const th = p * Math.PI * 2;
    const t = (-14 * Math.PI) / 180;
    const ex = 44 * Math.cos(th);
    const ey = 11 * Math.sin(th);
    const x = 112 + ex * Math.cos(t) - ey * Math.sin(t);
    const y = 26 + ex * Math.sin(t) + ey * Math.cos(t);
    return {
      transform: [{ translateX: (x - 148) * k }, { translateY: (y - 20) * k }],
    };
  },
};

/**
 * Full-size view driven by an effect worklet. It lives inside a Layer, so it (and its
 * per-frame work) only exists while that layer is mounted.
 */
function Driven({
  make,
  px = 120,
  py = 120,
  children,
}: {
  make: (p: number, k: number) => Record<string, unknown>;
  px?: number;
  py?: number;
  children: React.ReactNode;
}) {
  const { p, k } = useRig();
  const style = useAnimatedStyle(() => make(p.value, k) as any);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { transformOrigin: origin(px, py) },
        style,
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** One full-size artboard layer. */
function Art({ size, children }: { size: number; children: React.ReactNode }) {
  const k = size / FRAME.side;
  const span = FRAME.side + BLEED * 2;
  return (
    <Svg
      width={span * k}
      height={span * k}
      viewBox={`${FRAME.x - BLEED} ${FRAME.y - BLEED} ${span} ${span}`}
      fill="none"
      style={{ position: "absolute", left: -BLEED * k, top: -BLEED * k }}
      pointerEvents="none"
    >
      {children}
    </Svg>
  );
}

/** Full-size view that fades with the pose blend. */
function Layer({
  bit,
  children,
}: {
  bit: number;
  blend?: Blend;
  children: React.ReactNode;
}) {
  const { shown } = useRig();
  if (!((shown >> bit) & 1)) return null;
  return <LayerOn bit={bit}>{children}</LayerOn>;
}

function LayerOn({
  bit,
  children,
}: {
  bit: number;
  children: React.ReactNode;
}) {
  const { blend } = useRig();
  const style = useAnimatedStyle(() => ({
    opacity: layerOpacity(
      bit,
      blend.from.value,
      blend.to.value,
      blend.mix.value,
    ),
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, style]}
    >
      {children}
    </Animated.View>
  );
}

/** Full-size view moved by an animated style, pivoting at (px, py) in artboard units. */
function Moving({
  style,
  px = 120,
  py = 120,
  children,
}: {
  style: ReturnType<typeof useAnimatedStyle>;
  px?: number;
  py?: number;
  children: React.ReactNode;
}) {
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { transformOrigin: origin(px, py) },
        style,
      ]}
    >
      {children}
    </Animated.View>
  );
}

function useMotionAllowed() {
  const [active, setActive] = useState(
    AppState.currentState === "active" || AppState.currentState == null,
  );
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const app = AppState.addEventListener("change", (s) =>
      setActive(s === "active"),
    );
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        if (alive) setReduce(v);
      })
      .catch(() => {});
    const a11y = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduce,
    );
    return () => {
      alive = false;
      app.remove();
      a11y?.remove?.();
    };
  }, []);
  return { active, reduce };
}

const sine = Easing.inOut(Easing.sin);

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

/** Artboard geometry the touch play needs to know which part was touched. */
export const BOT_GEOMETRY = {
  frame: FRAME,
  leftShoulder: { x: 82, y: 140 },
  rightShoulder: { x: 158, y: 140 },
  /** Resting arm direction from shoulder to hand. */
  leftRest: { x: -16, y: 34 },
  rightRest: { x: 16, y: 34 },
  neckY: 128,
} as const;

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
  /** Drawn over a dark backdrop: effects use light colours. */
  onDark?: boolean;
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
  const fx = onDark ? FX_ON_DARK : FX_ON_LIGHT;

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
  const [shown, setShown] = useState(MASK[pose]);
  useEffect(() => {
    setShown((prev) => prev | MASK[pose]);
    const t = setTimeout(() => setShown(MASK[pose]), reduce ? 0 : 300);
    return () => clearTimeout(t);
  }, [pose, reduce]);
  const rig = React.useMemo<Rig>(
    () => ({ shown, blend, p: propProgress, k }),
    [shown, blend, propProgress, k],
  );

  // Pose blend: parts cross-fade, head springs to its tilt
  useEffect(() => {
    if (to.value !== MASK[pose]) {
      from.value = mix.value >= 0.5 ? to.value : from.value;
      to.value = MASK[pose];
      mix.value = 0;
      mix.value = withTiming(1, { duration: reduce ? 0 : 240 });
    }
    const tilt = HEAD_TILT[pose] ?? 0;
    headRotate.value = reduce
      ? tilt
      : withSpring(tilt, { damping: 12, stiffness: 120 });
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
      hoverY.value = withTiming(0, { duration: 150 });
      bodyScale.value = 1;
      leftArmRotate.value = withTiming(0, { duration: 150 });
      rightArmRotate.value = withTiming(0, { duration: 150 });
      eyeScaleY.value = 1;
      propProgress.value = 0.35; // effects held at a calm frame
      return;
    }

    // withRepeat restarts each cycle from the value it began at. A pose change cancels the old
    // loop mid-motion (e.g. half-way up), so a loop started there would snap back up every
    // cycle. Easing to the rest value first makes every cycle start and end at the same point.
    const fromRest = (rest: number, loop: number) =>
      withSequence(withTiming(rest, { duration: 180, easing: sine }), loop);

    const bob = (v: SharedValue<number>, amp: number, ms: number) => {
      v.value = fromRest(
        0,
        withRepeat(
          withSequence(
            withTiming(amp, { duration: ms, easing: sine }),
            withTiming(0, { duration: ms, easing: sine }),
          ),
          -1,
        ),
      );
    };
    if (pose === "milestone") {
      hoverY.value = fromRest(
        0,
        withRepeat(
          withSequence(
            withTiming(-10, { duration: 260, easing: Easing.out(Easing.quad) }),
            withSpring(0, { damping: 7, stiffness: 180 }),
            withDelay(500, withTiming(0, { duration: 1 })),
          ),
          -1,
        ),
      );
    } else if (pose === "alert") bob(hoverY, -4, 300);
    else if (pose === "sleeping") bob(hoverY, -3, 1800);
    else bob(hoverY, -6, 1300);

    bodyScale.value =
      pose === "alert"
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
        : withTiming(1, { duration: 200 });

    const sway = (v: SharedValue<number>, amp: number, ms: number) => {
      v.value = withRepeat(
        withSequence(
          withTiming(amp, { duration: ms, easing: sine }),
          withTiming(-amp, { duration: ms, easing: sine }),
        ),
        -1,
        true,
      );
    };
    if (pose === "waving") {
      sway(leftArmRotate, 3, 1600);
      rightArmRotate.value = withRepeat(
        withSequence(
          withTiming(-12, { duration: 340, easing: sine }),
          withTiming(10, { duration: 340, easing: sine }),
        ),
        -1,
        true,
      );
    } else if (pose === "milestone") {
      sway(leftArmRotate, 6, 260);
      sway(rightArmRotate, -6, 260);
    } else if (
      pose === "alert" ||
      pose === "medReminder" ||
      pose === "thinking" ||
      pose === "analyzing"
    ) {
      leftArmRotate.value = withSpring(0);
      rightArmRotate.value = withSpring(0);
    } else {
      sway(leftArmRotate, 3, 1600);
      sway(rightArmRotate, -3, 1600);
    }

    eyeScaleY.value = BLINKS[pose]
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
      : withTiming(1, { duration: 120 });

    propProgress.value = 0;
    propProgress.value = withRepeat(
      withTiming(1, {
        duration: pose === "sleeping" ? 3200 : 2400,
        easing: Easing.linear,
      }),
      -1,
    );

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

  const body = (
    <RigContext.Provider value={rig}>
      <View style={{ width: size, height: size }} pointerEvents="none">
        <Moving style={shadowStyle} px={120} py={208}>
          <Art size={size}>
            <Ellipse cx={120} cy={208} rx={34} ry={6.5} fill="#1F4345" />
          </Art>
        </Moving>

        <Moving style={bodyStyle} px={120} py={186}>
          {/* Arms behind the torso */}
          <Moving style={leftArmStyle} px={82} py={140}>
            <Layer bit={L.leftDown} blend={blend}>
              <Art size={size}>
                <Path
                  d="M84 138 C68 142, 60 162, 66 174 C71 182, 81 176, 86 162 Z"
                  fill={SHELL}
                  stroke={OUTLINE}
                  strokeWidth={SW}
                  strokeLinejoin="round"
                />
              </Art>
            </Layer>
            <Layer bit={L.leftCheer} blend={blend}>
              <Art size={size}>
                <Path
                  d="M86 136 C70 122, 52 116, 46 124 C41 131, 52 145, 82 149 Z"
                  fill={SHELL}
                  stroke={OUTLINE}
                  strokeWidth={SW}
                  strokeLinejoin="round"
                />
              </Art>
            </Layer>
          </Moving>
          <Moving style={rightArmStyle} px={158} py={140}>
            <Layer bit={L.rightDown} blend={blend}>
              <Art size={size}>
                <Path
                  d="M156 138 C172 142, 180 162, 174 174 C169 182, 159 176, 154 162 Z"
                  fill={SHELL}
                  stroke={OUTLINE}
                  strokeWidth={SW}
                  strokeLinejoin="round"
                />
              </Art>
            </Layer>
            <Layer bit={L.rightRaised} blend={blend}>
              <Art size={size}>
                <Path
                  d="M154 136 C168 122, 186 114, 193 122 C199 129, 188 144, 158 149 Z"
                  fill={SHELL}
                  stroke={OUTLINE}
                  strokeWidth={SW}
                  strokeLinejoin="round"
                />
              </Art>
            </Layer>
            <Layer bit={L.rightCheer} blend={blend}>
              <Art size={size}>
                <Path
                  d="M154 136 C170 122, 188 116, 194 124 C199 131, 188 145, 158 149 Z"
                  fill={SHELL}
                  stroke={OUTLINE}
                  strokeWidth={SW}
                  strokeLinejoin="round"
                />
              </Art>
            </Layer>
          </Moving>

          {/* Waving motion arcs */}
          <Layer bit={L.fxWave} blend={blend}>
            <Driven make={FX.waveFade}>
              <Art size={size}>
                <Path
                  d="M197 109 C202 114, 204 121, 203 128"
                  stroke={fx.wave}
                  strokeWidth={3}
                  strokeLinecap="round"
                />
                <Path
                  d="M205 104 C211 111, 214 120, 212 130"
                  stroke={fx.wave}
                  strokeWidth={3}
                  strokeLinecap="round"
                />
              </Art>
            </Driven>
          </Layer>

          {/* Torso */}
          <Art size={size}>
            <Path
              d="M84 134 C82 164, 96 186, 120 186 C144 186, 158 164, 156 134 Z"
              fill={SHELL}
              stroke={OUTLINE}
              strokeWidth={SW}
              strokeLinejoin="round"
            />
          </Art>

          {/* Hands cradling the two-tone capsule */}
          <Layer bit={L.cradle} blend={blend}>
            <Art size={size}>
              <G transform="rotate(42 120 160)">
                <Rect
                  x={108}
                  y={136}
                  width={24}
                  height={48}
                  rx={12}
                  fill={SHELL}
                  stroke={OUTLINE}
                  strokeWidth={4}
                />
                <Path
                  d="M108 148 C108 141.4, 113.4 136, 120 136 C126.6 136, 132 141.4, 132 148 V160 H108 Z"
                  fill="#7CE4A8"
                  stroke={OUTLINE}
                  strokeWidth={4}
                />
                <Line
                  x1={115}
                  y1={143}
                  x2={115}
                  y2={154}
                  stroke={SHELL}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                />
              </G>
              <Ellipse
                cx={97}
                cy={161}
                rx={14}
                ry={8.5}
                transform="rotate(14 97 161)"
                fill={SHELL}
                stroke={OUTLINE}
                strokeWidth={SW}
              />
              <Ellipse
                cx={143}
                cy={161}
                rx={14}
                ry={8.5}
                transform="rotate(-14 143 161)"
                fill={SHELL}
                stroke={OUTLINE}
                strokeWidth={SW}
              />
            </Art>
          </Layer>

          {/* Clipboard and the hand holding it */}
          <Layer bit={L.rightClipboard} blend={blend}>
            <Art size={size}>
              <G transform="rotate(14 166 156)">
                <Rect
                  x={148}
                  y={132}
                  width={36}
                  height={46}
                  rx={5}
                  fill="#9BC9CC"
                  stroke={OUTLINE}
                  strokeWidth={3.5}
                />
                <Rect
                  x={153}
                  y={138}
                  width={26}
                  height={35}
                  rx={2}
                  fill={SHELL}
                />
                <Rect
                  x={160}
                  y={128}
                  width={12}
                  height={7}
                  rx={2.5}
                  fill={POD}
                  stroke={OUTLINE}
                  strokeWidth={3}
                />
                <Line
                  x1={158}
                  y1={147}
                  x2={174}
                  y2={147}
                  stroke="#8AB8BB"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                />
                <Line
                  x1={158}
                  y1={155}
                  x2={174}
                  y2={155}
                  stroke="#8AB8BB"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                />
                <Line
                  x1={158}
                  y1={163}
                  x2={169}
                  y2={163}
                  stroke="#8AB8BB"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                />
              </G>
              <Circle
                cx={182}
                cy={162}
                r={8}
                fill={SHELL}
                stroke={OUTLINE}
                strokeWidth={4}
              />
            </Art>
          </Layer>

          {/* Head */}
          <Moving style={headStyle} px={120} py={128}>
            <Art size={size}>
              <Defs>
                <LinearGradient
                  id="cbVisor"
                  x1="120"
                  y1="69"
                  x2="120"
                  y2="121"
                  gradientUnits="userSpaceOnUse"
                >
                  <Stop offset="0" stopColor="#175251" />
                  <Stop offset="1" stopColor="#0E3B3A" />
                </LinearGradient>
              </Defs>
              <Path
                d="M104 46 C104 37, 136 37, 136 46 Z"
                fill={POD}
                stroke={OUTLINE}
                strokeWidth={SW}
                strokeLinejoin="round"
              />
              <Rect
                x={46}
                y={84}
                width={14}
                height={28}
                rx={7}
                fill={POD}
                stroke={OUTLINE}
                strokeWidth={SW}
              />
              <Rect
                x={180}
                y={84}
                width={14}
                height={28}
                rx={7}
                fill={POD}
                stroke={OUTLINE}
                strokeWidth={SW}
              />
              <Path
                d="M120 45 C164 45, 186 68, 186 98 C186 126, 162 141, 134 139 C124 138.2, 116 138.2, 106 139 C78 141, 54 126, 54 98 C54 68, 76 45, 120 45 Z"
                fill={SHELL}
                stroke={OUTLINE}
                strokeWidth={SW}
                strokeLinejoin="round"
              />
              <Path
                d="M90 69 H150 C164 69, 171 78, 171 95 C171 112, 161 122, 146 121 C134 120, 128 115, 120 115 C112 115, 106 120, 94 121 C79 122, 69 112, 69 95 C69 78, 76 69, 90 69 Z"
                fill="url(#cbVisor)"
              />
            </Art>

            <Moving style={blinkStyle} px={120} py={94}>
              <Layer bit={L.eyesRound} blend={blend}>
                <Art size={size}>
                  <Ellipse
                    cx={95}
                    cy={94}
                    rx={10}
                    ry={12.5}
                    fill={MINT}
                    fillOpacity={0.25}
                  />
                  <Ellipse
                    cx={145}
                    cy={94}
                    rx={10}
                    ry={12.5}
                    fill={MINT}
                    fillOpacity={0.25}
                  />
                  <Ellipse cx={95} cy={94} rx={7.5} ry={10} fill={MINT} />
                  <Ellipse cx={145} cy={94} rx={7.5} ry={10} fill={MINT} />
                </Art>
              </Layer>
              <Layer bit={L.eyesHappy} blend={blend}>
                <Art size={size}>
                  <Path
                    d="M84 96 C88 87, 102 87, 106 96"
                    stroke={MINT}
                    strokeOpacity={0.28}
                    strokeWidth={11}
                    strokeLinecap="round"
                  />
                  <Path
                    d="M134 96 C138 87, 152 87, 156 96"
                    stroke={MINT}
                    strokeOpacity={0.28}
                    strokeWidth={11}
                    strokeLinecap="round"
                  />
                  <Path
                    d="M84 96 C88 87, 102 87, 106 96"
                    stroke={MINT}
                    strokeWidth={6.5}
                    strokeLinecap="round"
                  />
                  <Path
                    d="M134 96 C138 87, 152 87, 156 96"
                    stroke={MINT}
                    strokeWidth={6.5}
                    strokeLinecap="round"
                  />
                </Art>
              </Layer>
            </Moving>
            <Layer bit={L.eyesClosed} blend={blend}>
              <Art size={size}>
                <Path
                  d="M84 93 C88 102, 102 102, 106 93"
                  stroke={MINT}
                  strokeOpacity={0.25}
                  strokeWidth={10}
                  strokeLinecap="round"
                />
                <Path
                  d="M134 93 C138 102, 152 102, 156 93"
                  stroke={MINT}
                  strokeOpacity={0.25}
                  strokeWidth={10}
                  strokeLinecap="round"
                />
                <Path
                  d="M84 93 C88 102, 102 102, 106 93"
                  stroke={MINT}
                  strokeWidth={6}
                  strokeLinecap="round"
                />
                <Path
                  d="M134 93 C138 102, 152 102, 156 93"
                  stroke={MINT}
                  strokeWidth={6}
                  strokeLinecap="round"
                />
              </Art>
            </Layer>
            <Layer bit={L.eyesHud} blend={blend}>
              <Driven make={FX.radar} px={96} py={95}>
                <Art size={size}>
                  <Circle
                    cx={96}
                    cy={95}
                    r={14}
                    stroke={MINT}
                    strokeWidth={2.5}
                    strokeDasharray="16 6"
                  />
                </Art>
              </Driven>
              <Art size={size}>
                <Circle
                  cx={96}
                  cy={95}
                  r={8}
                  stroke={MINT}
                  strokeOpacity={0.7}
                  strokeWidth={2}
                />
                <Rect
                  x={131}
                  y={90}
                  width={4.5}
                  height={9}
                  rx={1}
                  fill={MINT}
                />
                <Rect
                  x={138}
                  y={85}
                  width={4.5}
                  height={14}
                  rx={1}
                  fill={MINT}
                />
                <Rect
                  x={145}
                  y={88}
                  width={4.5}
                  height={11}
                  rx={1}
                  fill={MINT}
                />
                <Rect
                  x={152}
                  y={82}
                  width={4.5}
                  height={17}
                  rx={1}
                  fill={MINT}
                />
                <Line
                  x1={131}
                  y1={104}
                  x2={156}
                  y2={104}
                  stroke={MINT}
                  strokeWidth={2}
                  strokeLinecap="round"
                />
                <Line
                  x1={131}
                  y1={109}
                  x2={148}
                  y2={109}
                  stroke={MINT}
                  strokeOpacity={0.7}
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              </Art>
            </Layer>
          </Moving>

          {/* Hand on chin, in front of the head */}
          <Moving style={leftArmStyle} px={82} py={140}>
            <Layer bit={L.leftChin} blend={blend}>
              <Art size={size}>
                <Ellipse
                  cx={101}
                  cy={146}
                  rx={16}
                  ry={9.5}
                  transform="rotate(-42 101 146)"
                  fill={SHELL}
                  stroke={OUTLINE}
                  strokeWidth={SW}
                />
              </Art>
            </Layer>
          </Moving>

          {/* Alert signal ripples: same red as the notification count badge */}
          <Layer bit={L.fxAlert} blend={blend}>
            <Driven make={FX.ripples} px={120} py={24}>
              <Art size={size}>
                <Circle
                  cx={120}
                  cy={24}
                  r={6}
                  fill={ALERT}
                  fillOpacity={0.45}
                />
                <Path
                  d="M103 13 C97 19, 97 29, 103 35"
                  stroke={ALERT}
                  strokeWidth={3.5}
                  strokeLinecap="round"
                />
                <Path
                  d="M94 7 C85 16, 85 32, 94 41"
                  stroke={ALERT}
                  strokeOpacity={0.65}
                  strokeWidth={3.5}
                  strokeLinecap="round"
                />
                <Path
                  d="M137 13 C143 19, 143 29, 137 35"
                  stroke={ALERT}
                  strokeWidth={3.5}
                  strokeLinecap="round"
                />
                <Path
                  d="M146 7 C155 16, 155 32, 146 41"
                  stroke={ALERT}
                  strokeOpacity={0.65}
                  strokeWidth={3.5}
                  strokeLinecap="round"
                />
              </Art>
            </Driven>
          </Layer>

          {/* Thinking: dashed halo, travelling orb, sparkles */}
          <Layer bit={L.fxThink} blend={blend}>
            <Art size={size}>
              <Ellipse
                cx={112}
                cy={26}
                rx={44}
                ry={11}
                transform="rotate(-14 112 26)"
                stroke={fx.halo}
                strokeWidth={2.5}
                strokeDasharray="6 6"
              />
            </Art>
            <Driven make={FX.orbit}>
              <Art size={size}>
                <Circle cx={148} cy={20} r={9} fill={MINT} fillOpacity={0.28} />
                <Circle cx={148} cy={20} r={5.5} fill={MINT} />
              </Art>
            </Driven>
            <Driven make={FX.starFade}>
              <Art size={size}>
                <Path
                  d="M56 54 L59 61 L66 64 L59 67 L56 74 L53 67 L46 64 L53 61 Z"
                  fill={fx.spark}
                />
                <Path
                  d="M182 34 L185 41 L192 44 L185 47 L182 54 L179 47 L172 44 L179 41 Z"
                  fill={fx.spark}
                />
              </Art>
            </Driven>
          </Layer>

          {/* Milestone: hearts and gold stars */}
          <Layer bit={L.fxMilestone} blend={blend}>
            <Driven make={FX.twinkle}>
              <Art size={size}>
                <Path
                  d="M54 58 C54 54, 48 54, 48 58 C48 62, 54 66, 54 66 C54 66, 60 62, 60 58 C60 54, 54 54, 54 58 Z"
                  fill="#F06B5E"
                />
                <Path
                  d="M188 52 C188 47, 180 47, 180 52 C180 57, 188 63, 188 63 C188 63, 196 57, 196 52 C196 47, 188 47, 188 52 Z"
                  fill="#F06B5E"
                />
                <Path
                  d="M62 172 C62 168, 56 168, 56 172 C56 176, 62 180, 62 180 C62 180, 68 176, 68 172 C68 168, 62 168, 62 172 Z"
                  fill="#F06B5E"
                />
              </Art>
            </Driven>
            <Driven make={FX.starFade}>
              <Art size={size}>
                <Path
                  d="M76 34 L79 42 L87 45 L79 48 L76 56 L73 48 L65 45 L73 42 Z"
                  fill="#F2C057"
                />
                <Path
                  d="M196 86 L198 92 L204 94 L198 96 L196 102 L194 96 L188 94 L194 92 Z"
                  fill="#F2C057"
                />
                <Path
                  d="M168 172 L170 178 L176 180 L170 182 L168 188 L166 182 L160 180 L166 178 Z"
                  fill="#F2C057"
                />
              </Art>
            </Driven>
          </Layer>

          {/* Sleeping Zzz drifting up */}
          <Layer bit={L.fxSleep} blend={blend}>
            <Driven make={FX.zzz}>
              <Art size={size}>
                <Path
                  d="M174 44 H185 L174 56 H185"
                  stroke={fx.zzz}
                  strokeWidth={3.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <Path
                  d="M190 26 H204 L190 41 H204"
                  stroke={fx.zzz}
                  strokeWidth={3.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Art>
            </Driven>
          </Layer>

          {/* Question: ? with sparkles, no circle behind it */}
          <Layer bit={L.fxQuestion} blend={blend}>
            <Driven make={FX.question}>
              <Art size={size}>
                <Path
                  d="M180 30 C180 21, 196 21, 196 30 C196 36, 188 38, 188 45"
                  stroke={MINT}
                  strokeOpacity={0.32}
                  strokeWidth={11}
                  strokeLinecap="round"
                />
                <Path
                  d="M180 30 C180 21, 196 21, 196 30 C196 36, 188 38, 188 45"
                  stroke={OUTLINE}
                  strokeWidth={7.5}
                  strokeLinecap="round"
                />
                <Path
                  d="M180 30 C180 21, 196 21, 196 30 C196 36, 188 38, 188 45"
                  stroke={MINT}
                  strokeWidth={4}
                  strokeLinecap="round"
                />
                <Circle
                  cx={188}
                  cy={54}
                  r={4.5}
                  fill={MINT}
                  stroke={OUTLINE}
                  strokeWidth={2}
                />
              </Art>
            </Driven>
            <Driven make={FX.starFade}>
              <Art size={size}>
                <Path
                  d="M166 36 L168 41 L173 43 L168 45 L166 50 L164 45 L159 43 L164 41 Z"
                  fill={fx.spark}
                />
                <Path
                  d="M204 54 L206 59 L211 61 L206 63 L204 68 L202 63 L197 61 L202 59 Z"
                  fill={fx.spark}
                />
              </Art>
            </Driven>
          </Layer>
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
