import React from "react";
import { StyleSheet } from "react-native";
import Svg from "react-native-svg";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { BLEED, FRAME, origin } from "./constants";
import type { Blend, Rig } from "./types";

export function layerOpacity(bit: number, from: number, to: number, mix: number) {
  "worklet";
  return ((from >> bit) & 1) * (1 - mix) + ((to >> bit) & 1) * mix;
}

export const RigContext = React.createContext<Rig | null>(null);
export const useRig = () => React.useContext(RigContext)!;

/**
 * Full-size view driven by an effect worklet. It lives inside a Layer, so it (and its
 * per-frame work) only exists while that layer is mounted.
 */
export function Driven({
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
export function Art({ size, children }: { size: number; children: React.ReactNode }) {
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
export function Layer({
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

export function LayerOn({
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
export function Moving({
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
