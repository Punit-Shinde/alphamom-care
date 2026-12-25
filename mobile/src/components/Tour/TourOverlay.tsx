import { useFields, field } from '../../stores/useFields';
import React, { useEffect, useRef } from 'react';
import { BackHandler, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { CareBotVector } from '../ai/CareBotVector';
import { t, type Language } from '../../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../theme';
import { endTour, nextTourStep, prevTourStep, tourSteps, useTourState } from './store';
import { measureTourTarget, type TargetRect } from './TourTarget';
import { TOURS } from './tours';

const DIM = 'rgba(16, 32, 36, 0.64)';
const PAD = 6;
const CARD_GAP = 14;
/** Round as far as the target allows: icons become circles, buttons pills, cards keep their content. */
const MAX_HOLE_RADIUS = 28;

/** The whole screen with a rounded-rectangle hole cut out (even-odd fill). */
function dimWithHole(w: number, h: number, x: number, y: number, hw: number, hh: number, r: number): string {
  return (
    `M0 0H${w}V${h}H0Z ` +
    `M${x + r} ${y}H${x + hw - r}A${r} ${r} 0 0 1 ${x + hw} ${y + r}V${y + hh - r}A${r} ${r} 0 0 1 ${x + hw - r} ${y + hh}` +
    `H${x + r}A${r} ${r} 0 0 1 ${x} ${y + hh - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`
  );
}

/**
 * Drawn inside the app's own view tree (not a Modal): a Modal is a separate Android window whose
 * origin can differ from the app's (status bar, edge to edge), which put the ring on the system
 * bars. Here the target and the overlay are measured in the same window and subtracted.
 *
 * Shows the running tour: the screen dims except a ring around the step's target, and Alphi
 * explains it in a card above or below that spot (in the middle when the step has no target or
 * the target is off screen). Back, Next and Skip move through it; Skip and Done mark it seen.
 */
export function TourOverlay({ lang }: { lang: Language }) {
  const active = useTourState((s) => s.active);
  const insets = useSafeAreaInsets();
  const rootRef = useRef<React.ComponentRef<typeof View>>(null);
  const [{ size }, { size: setSize }] = useFields(() => ({ size: { width: 0, height: 0 } }));
  const { width, height } = size;
  // Which step `rect` was measured for, so a stale rect never shows on the next step
  const [{ measured }, { measured: setMeasured }] = useFields(() => ({ measured: field<{ key: string; rect: TargetRect | null } | null>(null) }));

  // Steps pointing at a tab her phase hides are left out
  const tour = active ? { ...TOURS[active.id], steps: tourSteps(active.id) } : null;
  const step = tour && active ? tour.steps[active.step] ?? null : null;
  const stepKey = active ? `${active.id}:${active.step}` : '';

  useEffect(() => {
    if (!step) return;
    let cancelled = false;
    const target = step.target;
    if (!target) {
      setTimeout(() => !cancelled && setMeasured({ key: stepKey, rect: null }), 0);
      return () => {
        cancelled = true;
      };
    }
    const root = new Promise<TargetRect | null>((resolve) => {
      const node = rootRef.current;
      if (!node) return resolve(null);
      node.measureInWindow((x, y, w, h) => resolve({ x, y, width: w, height: h }));
    });
    void Promise.all([root, measureTourTarget(target)]).then(([origin, r]) => {
      if (cancelled) return;
      // Target position relative to this overlay
      const rel = r && origin ? { ...r, x: r.x - origin.x, y: r.y - origin.y } : null;
      const onScreen =
        rel &&
        rel.y + rel.height > insets.top &&
        rel.y < height - insets.bottom &&
        rel.x < width &&
        rel.x + rel.width > 0;
      setMeasured({ key: stepKey, rect: onScreen ? rel : null });
    });
    return () => {
      cancelled = true;
    };
  }, [step, stepKey, width, height, insets.top, insets.bottom, setMeasured]);

  // Android back ends the tour (a Modal used to do this through onRequestClose)
  useEffect(() => {
    if (!active) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      endTour();
      return true;
    });
    return () => sub.remove();
  }, [active]);

  // Always mounted (empty when idle) so its size is known before a tour starts
  if (!active || !tour || !step) {
    return (
      <View
        ref={rootRef}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
      />
    );
  }
  const ready = measured?.key === stepKey;
  const rect = ready ? measured.rect : null;
  const last = active.step === tour.steps.length - 1;

  const hole = rect
    ? {
        left: Math.max(0, rect.x - PAD),
        top: Math.max(0, rect.y - PAD),
        width: rect.width + PAD * 2,
        height: rect.height + PAD * 2,
      }
    : null;
  const holeRadius = hole ? Math.min(hole.width / 2, hole.height / 2, MAX_HOLE_RADIUS) : 0;
  // The card goes on the roomier side of the target
  const below = hole ? hole.top + hole.height / 2 < height / 2 : false;
  const cardPos = hole
    ? below
      ? { top: hole.top + hole.height + CARD_GAP }
      : { bottom: height - hole.top + CARD_GAP }
    : null;

  return (
    <View
      ref={rootRef}
      style={[StyleSheet.absoluteFill, styles.layer]}
      onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
    >
      {hole ? (
        <>
          {/* The shade is drawn with a rounded hole; the four plain views only catch taps around it */}
          <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width={width} height={height}>
            <Path d={dimWithHole(width, height, hole.left, hole.top, hole.width, hole.height, holeRadius)} fill={DIM} fillRule="evenodd" />
          </Svg>
          <View collapsable={false} style={[styles.blocker, { left: 0, right: 0, top: 0, height: hole.top }]} />
          <View collapsable={false} style={[styles.blocker, { left: 0, right: 0, top: hole.top + hole.height, bottom: 0 }]} />
          <View collapsable={false} style={[styles.blocker, { left: 0, width: hole.left, top: hole.top, height: hole.height }]} />
          <View collapsable={false} style={[styles.blocker, { left: hole.left + hole.width, right: 0, top: hole.top, height: hole.height }]} />
          <View pointerEvents="none" style={[styles.ring, hole, { borderRadius: holeRadius }]} />
        </>
      ) : (
        <View style={[styles.dim, StyleSheet.absoluteFill]} />
      )}

      {ready ? (
        <View
          style={[
            styles.cardWrap,
            cardPos ?? { top: 0, bottom: 0, justifyContent: 'center' },
            { paddingHorizontal: 16 + Math.max(insets.left, insets.right) },
          ]}
          pointerEvents="box-none"
        >
          {!hole ? (
            <View style={styles.bigBot}>
              <CareBotVector mood={step.mood} size={96} onDark />
            </View>
          ) : null}
          <View style={styles.card}>
            <View style={styles.cardHead}>
              {hole ? <CareBotVector mood={step.mood} size={48} /> : null}
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{t(lang, step.title)}</Text>
                <Text style={styles.body}>{t(lang, step.body)}</Text>
              </View>
            </View>

            <View style={styles.footer}>
              <View style={styles.dots}>
                {tour.steps.map((_, i) => (
                  <View key={i} style={[styles.dot, i === active.step && styles.dotActive]} />
                ))}
              </View>
              {!last ? (
                <TouchableOpacity onPress={() => endTour()} accessibilityRole="button" style={styles.textBtn}>
                  <Text style={styles.textBtnTxt}>{t(lang, 'skip')}</Text>
                </TouchableOpacity>
              ) : null}
              {active.step > 0 ? (
                <TouchableOpacity onPress={prevTourStep} accessibilityRole="button" style={styles.textBtn}>
                  <Text style={styles.textBtnTxt}>{t(lang, 'back')}</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity onPress={nextTourStep} accessibilityRole="button" style={styles.nextBtn}>
                <Text style={styles.nextTxt}>{t(lang, last ? 'done' : 'tourNext')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Above the floating nav and header, which sit in the same view tree
  layer: { zIndex: 1000, elevation: 1000 },
  dim: { position: 'absolute', backgroundColor: DIM },
  blocker: { position: 'absolute' },
  ring: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  cardWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bigBot: { marginBottom: 8 },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.lg,
    padding: 16,
  },
  cardHead: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  title: { fontFamily: FONT_FAMILY.extraBold, fontSize: 17, color: COLORS.ink },
  body: { fontFamily: FONT_FAMILY.regular, fontSize: 14, lineHeight: 21, color: PALETTE.grey[700], marginTop: 4 },
  footer: { flexDirection: 'row', alignItems: 'center', marginTop: 14, gap: 4 },
  dots: { flex: 1, flexDirection: 'row', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: PALETTE.grey[300] },
  dotActive: { width: 16, backgroundColor: COLORS.deepTeal },
  textBtn: { paddingHorizontal: 10, paddingVertical: 8 },
  textBtnTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 14, color: PALETTE.grey[600] },
  nextBtn: {
    minHeight: 40,
    paddingHorizontal: 18,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.deepTeal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 14, color: '#FFFFFF' },
});
