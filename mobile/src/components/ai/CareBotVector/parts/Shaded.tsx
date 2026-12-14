import React from "react";
import { ClipPath, Defs, G } from "react-native-svg";
import { OUTLINE, SHADE, SHELL, SW } from "../constants";

/** Props a shell shape receives: fill and/or outline. */
export type ShapeProps = {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  strokeLinejoin?: "round";
};

/**
 * A white shell part with soft inner shading, the PNG look: the shape is painted in the
 * shade colour, then the white shape is laid over it shifted by (dx, dy), both clipped to
 * the shape, so a pale-teal crescent stays on the side away from the light. Gradients and
 * clip paths only (no filters), so it renders the same on Android, iOS and web.
 * `extra` is drawn inside the clip too (e.g. the head's shadow cast on the torso).
 */
export function Shaded({
  id,
  shape,
  dx,
  dy,
  strokeWidth = SW,
  extra,
}: {
  id: string;
  shape: (p: ShapeProps) => React.ReactElement;
  dx: number;
  dy: number;
  strokeWidth?: number;
  extra?: React.ReactNode;
}) {
  return (
    <>
      <Defs>
        <ClipPath id={id}>{shape({})}</ClipPath>
      </Defs>
      <G clipPath={`url(#${id})`}>
        {shape({ fill: SHADE })}
        <G transform={`translate(${dx} ${dy})`}>{shape({ fill: SHELL })}</G>
        {extra}
      </G>
      {shape({ fill: "none", stroke: OUTLINE, strokeWidth, strokeLinejoin: "round" })}
    </>
  );
}
