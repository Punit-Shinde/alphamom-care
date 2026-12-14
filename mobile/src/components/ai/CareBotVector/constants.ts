import type { BotMood } from "../../../ai/store";
import { COLORS } from "../../../theme";

export const OUTLINE = "#154B4D";
export const SHELL = "#FFFFFF";
export const POD = "#D6ECEE";
/** Soft pale-teal shading on the white shell (matches the PNG set). */
export const SHADE = "#CFE4E7";
export const MINT = "#6FF7BE";
export const ALERT = COLORS.danger; // notification badge red
/** Colours of the small effects drawn around the bot (wave arcs, Zzz, sparkles, halo). */
export const FX_ON_LIGHT = { wave: "#7BA6A8", zzz: "#6F9A9C", spark: "#77B9AD", halo: "#7AA4A6" };
/** Light versions so the effects stay visible over a dark backdrop. */
export const FX_ON_DARK = { wave: "#E4F4F4", zzz: "#E4F4F4", spark: "#C9FBE6", halo: "#D2ECEC" };
export const SW = 4.5;
/**
 * The square of the artboard that fills the component's box: just the bot's own body
 * (ears 46..194, antenna 37 to shadow 214), so every pose has the same, larger body and
 * effects (waves, hearts, ?, Zzz) draw outside the box instead of shrinking the bot.
 */
export const FRAME = { x: 28, y: 33, side: 184 };
/** Extra artboard drawn around the frame so effects are not clipped by each layer's <Svg>. */
export const BLEED = 60;

// ---- Layers that fade per mood (bit positions in a mask) ----
export const L = {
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
export const bits = (...ks: number[]) => ks.reduce((m, k) => m | (1 << k), 0);

export const MASK: Record<BotMood, number> = {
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

export const HEAD_TILT: Partial<Record<BotMood, number>> = {
  waving: -8,
  question: -7,
  thinking: -6,
};
export const BLINKS: Record<BotMood, boolean> = {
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
export const origin = (x: number, y: number) =>
  `${((x - FRAME.x) / FRAME.side) * 100}% ${((y - FRAME.y) / FRAME.side) * 100}%`;
/** Effect colours, light or dark backdrop. */
export type FxColors = typeof FX_ON_LIGHT;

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
