import {
  Circle,
  Ellipse,
  G,
  Line,
  Path,
  Rect,
} from "react-native-svg";
import { OUTLINE, POD, SHADE, SHELL, L } from "../constants";
import { Art, Layer, Moving } from "../layers";
import { Shaded } from "./Shaded";
import type { AnimStyle, Blend } from "../types";

/** Ground shadow under the hovering bot. */
export function Shadow({
  size,
  shadowStyle,
}: {
  size: number;
  shadowStyle: AnimStyle;
}) {
  return (
    <Moving style={shadowStyle} px={120} py={208}>
      <Art size={size}>
        <Ellipse cx={120} cy={208} rx={34} ry={6.5} fill="#1F4345" />
      </Art>
    </Moving>
  );
}

export function Torso({
  size,
}: {
  size: number;
}) {
  return (
    <Art size={size}>
      <Shaded
        id="cbTorso"
        dx={-3}
        dy={-7}
        shape={(p) => <Path d="M84 134 C82 164, 96 186, 120 186 C144 186, 158 164, 156 134 Z" {...p} />}
        extra={<Ellipse cx={120} cy={136} rx={44} ry={9} fill={SHADE} />}
      />
    </Art>
  );
}

export function Cradle({
  size,
  blend,
}: {
  size: number;
  blend: Blend;
}) {
  return (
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
        <Shaded
          id="cbCradleL"
          dx={1.5}
          dy={-3}
          shape={(p) => <Ellipse cx={97} cy={161} rx={14} ry={8.5} transform="rotate(14 97 161)" {...p} />}
        />
        <Shaded
          id="cbCradleR"
          dx={-1.5}
          dy={-3}
          shape={(p) => <Ellipse cx={143} cy={161} rx={14} ry={8.5} transform="rotate(-14 143 161)" {...p} />}
        />
      </Art>
    </Layer>
  );
}

export function Clipboard({
  size,
  blend,
}: {
  size: number;
  blend: Blend;
}) {
  return (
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
        <Shaded
          id="cbClipHand"
          dx={-1.5}
          dy={-2.5}
          strokeWidth={4}
          shape={(p) => <Circle cx={182} cy={162} r={8} {...p} />}
        />
      </Art>
    </Layer>
  );
}
