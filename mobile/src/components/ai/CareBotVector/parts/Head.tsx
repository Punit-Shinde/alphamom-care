import {
  Defs,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from "react-native-svg";
import { OUTLINE, POD, SW } from "../constants";
import { Art, Moving } from "../layers";
import { Eyes } from "./Eyes";
import { Shaded } from "./Shaded";
import type { AnimStyle, Blend } from "../types";

export function Head({
  size,
  blend,
  headStyle,
  blinkStyle,
}: {
  size: number;
  blend: Blend;
  headStyle: AnimStyle;
  blinkStyle: AnimStyle;
}) {
  return (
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
        <Shaded
          id="cbHead"
          dx={-2}
          dy={-9}
          shape={(p) => (
            <Path
              d="M120 45 C164 45, 186 68, 186 98 C186 126, 162 141, 134 139 C124 138.2, 116 138.2, 106 139 C78 141, 54 126, 54 98 C54 68, 76 45, 120 45 Z"
              {...p}
            />
          )}
        />
        <Path
          d="M90 69 H150 C164 69, 171 78, 171 95 C171 112, 161 122, 146 121 C134 120, 128 115, 120 115 C112 115, 106 120, 94 121 C79 122, 69 112, 69 95 C69 78, 76 69, 90 69 Z"
          fill="url(#cbVisor)"
        />
      </Art>


      <Eyes size={size} blend={blend} blinkStyle={blinkStyle} />
    </Moving>
  );
}
