import {
  Ellipse,
  Path,
} from "react-native-svg";
import { OUTLINE, SHELL, SW, L } from "../constants";
import { Art, Layer, Moving } from "../layers";
import type { AnimStyle, Blend } from "../types";

export function BackArms({
  size,
  blend,
  leftArmStyle,
  rightArmStyle,
}: {
  size: number;
  blend: Blend;
  leftArmStyle: AnimStyle;
  rightArmStyle: AnimStyle;
}) {
  return (
    <>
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
    </>
  );
}

export function ChinHand({
  size,
  blend,
  leftArmStyle,
}: {
  size: number;
  blend: Blend;
  leftArmStyle: AnimStyle;
}) {
  return (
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
  );
}
