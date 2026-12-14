import {
  Circle,
  Ellipse,
  Path,
} from "react-native-svg";
import { FX } from "../fx";
import { ALERT, MINT, OUTLINE, L, type FxColors } from "../constants";
import { Art, Driven, Layer } from "../layers";
import type { Blend } from "../types";

export function WaveFx({
  size,
  blend,
  fx,
}: {
  size: number;
  blend: Blend;
  fx: FxColors;
}) {
  return (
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
  );
}

export function AlertFx({
  size,
  blend,
}: {
  size: number;
  blend: Blend;
}) {
  return (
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
  );
}

export function ThinkFx({
  size,
  blend,
  fx,
}: {
  size: number;
  blend: Blend;
  fx: FxColors;
}) {
  return (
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
  );
}

export function MilestoneFx({
  size,
  blend,
}: {
  size: number;
  blend: Blend;
}) {
  return (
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
  );
}

export function SleepFx({
  size,
  blend,
  fx,
}: {
  size: number;
  blend: Blend;
  fx: FxColors;
}) {
  return (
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
  );
}

export function QuestionFx({
  size,
  blend,
  fx,
}: {
  size: number;
  blend: Blend;
  fx: FxColors;
}) {
  return (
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
  );
}
