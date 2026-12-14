import {
  Circle,
  Ellipse,
  Line,
  Path,
  Rect,
} from "react-native-svg";
import { FX } from "../fx";
import { MINT, L } from "../constants";
import { Art, Driven, Layer, Moving } from "../layers";
import type { AnimStyle, Blend } from "../types";

export function Eyes({
  size,
  blend,
  blinkStyle,
}: {
  size: number;
  blend: Blend;
  blinkStyle: AnimStyle;
}) {
  return (
    <>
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
    </>
  );
}
