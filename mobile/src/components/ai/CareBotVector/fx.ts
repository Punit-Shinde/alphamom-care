/** Effect animations, each a worklet of the effect clock p (0..1) and the px scale k. */
export const FX = {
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
