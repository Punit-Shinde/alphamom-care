import { useFields, field } from '../../stores/useFields';
import React, { useEffect, useMemo, useRef } from 'react';
import {
  Modal,
  PanResponder,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type PanResponderGestureState,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Easing, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import type { BotMood } from '../../ai/store';
import { t, type Language } from '../../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../theme';
import { BOT_GEOMETRY, CareBotVector, type BotTouch } from './CareBotVector';

const TILE_BOT = 46;
const MOODS: BotMood[] = [
  'idle',
  'waving',
  'thinking',
  'analyzing',
  'alert',
  'medReminder',
  'milestone',
  'question',
  'sleeping',
];

/** Under this much finger travel (px) and time (ms) a touch is a tap. */
const TAP_MOVE = 8;
const TAP_MS = 250;
const HOLD_MS = 650;
/** Finger travel back and forth on the tummy (px) before it counts as a proper rub. */
const RUB_DONE = 220;

type Zone = 'head' | 'body' | 'left' | 'right';
type Say =
  | 'botSayPat'
  | 'botSayBoop'
  | 'botSayTickle'
  | 'botSayRub'
  | 'botSayHand'
  | 'botSayHighFive'
  | 'botSayLift'
  | 'botSayLand'
  | 'botSaySleep'
  | 'botSayWake';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const wobble = { damping: 6, stiffness: 170 };

/**
 * Full-screen page (Settings > Advanced & Demo Tools) to play with Alphi like a pet:
 * pat the head, rub the tummy, pull a hand, lift it up and drop it, hold to put it to sleep.
 * The pose picker below shows each mood as a still picture.
 */
export function BotPlayground({ lang, visible, onClose }: { lang: Language; visible: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  /** The pose picked below; none at first, and Alphi idles until one is picked. */
  const [{ mood }, { mood: setMood }] = useFields(() => ({ mood: field<BotMood | null>(null) }));
  /** A short reaction pose shown over the picked mood (e.g. cheering while lifted). */
  const [{ reaction, say }, { reaction: setReaction, say: setSay }] = useFields(() => ({ reaction: field<BotMood | null>(null), say: field<Say | null>(null) }));
  const botSize = Math.round(Math.min(width * 0.55, height * 0.26, 300));

  const lift = useSharedValue(0);
  const lean = useSharedValue(0);
  const head = useSharedValue(0);
  const leftArm = useSharedValue(0);
  const rightArm = useSharedValue(0);
  // Shared values never change identity, so this object is stable across renders
  const touch = useMemo<BotTouch>(
    () => ({ lift, lean, head, leftArm, rightArm }),
    [lift, lean, head, leftArm, rightArm],
  );

  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms));
  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  const asleep = useRef(false);
  const react = (pose: BotMood | null, text: Say | null, ms = 1600) => {
    clearTimers();
    setReaction(pose);
    setSay(text);
    if (ms > 0) {
      later(() => {
        setReaction(asleep.current ? 'sleeping' : null);
        setSay(asleep.current ? 'botSaySleep' : null);
      }, ms);
    }
  };

  const settle = () => {
    const v = touch;
    v.leftArm.set(withSpring(0, wobble));
    v.rightArm.set(withSpring(0, wobble));
    v.lean.set(withSpring(0, wobble));
    v.head.set(withSpring(0, wobble));
  };

  // State of the touch in progress
  const g = useRef({
    zone: 'body' as Zone,
    startX: 0,
    startY: 0,
    startAt: 0,
    mode: 'none' as 'none' | 'rub' | 'lift' | 'pull' | 'pet',
    rub: 0,
    lastDx: 0,
    held: false,
  });

  const responder = useMemo(() => {
    const { frame, leftShoulder, rightShoulder, leftRest, rightRest, neckY } = BOT_GEOMETRY;
    /** Screen px inside the bot box -> artboard units. */
    const toArt = (x: number, y: number) => ({
      x: frame.x + (x / botSize) * frame.side,
      y: frame.y + (y / botSize) * frame.side,
    });
    const zoneAt = (x: number, y: number): Zone => {
      const p = toArt(x, y);
      if (p.y < neckY) return 'head';
      if (p.x < 94) return 'left';
      if (p.x > 146) return 'right';
      return 'body';
    };
    /** Arm angle (deg) that points the hand at the finger, relative to the resting arm. */
    const armAngle = (side: 'left' | 'right', x: number, y: number) => {
      const p = toArt(x, y);
      const sh = side === 'left' ? leftShoulder : rightShoulder;
      const rest = side === 'left' ? leftRest : rightRest;
      const a = Math.atan2(p.y - sh.y, p.x - sh.x) - Math.atan2(rest.y, rest.x);
      const deg = (((a * 180) / Math.PI + 540) % 360) - 180;
      return side === 'left' ? clamp(deg, -40, 150) : clamp(deg, -150, 40);
    };

    const tap = (zone: Zone) => {
      const v = touch;
      if (asleep.current) {
        asleep.current = false;
        v.lift.set(withSequence(withTiming(-8, { duration: 160 }), withSpring(0, wobble)));
        react('waving', 'botSayWake');
        return;
      }
      if (zone === 'head') {
        // Boop: a quick nod and a small dip, the body keeps its shape
        v.lift.set(withSequence(withTiming(3, { duration: 90 }), withSpring(0, wobble)));
        v.head.set(withSequence(withTiming(-10, { duration: 90 }), withSpring(0, wobble)));
        react('idle', 'botSayBoop', 1100);
      } else if (zone === 'body') {
        // Tickle: a quick giggle shake
        v.lean.set(
          withSequence(
            withTiming(-7, { duration: 70 }),
            withTiming(7, { duration: 90 }),
            withTiming(-5, { duration: 90 }),
            withTiming(4, { duration: 90 }),
            withSpring(0, wobble),
          ),
        );
        react('milestone', 'botSayTickle');
      } else {
        // High five: the tapped hand swings up and back
        const arm = zone === 'left' ? v.leftArm : v.rightArm;
        arm.set(withSequence(withTiming(zone === 'left' ? 120 : -120, { duration: 160 }), withSpring(0, wobble)));
        react('idle', 'botSayHighFive', 1300);
      }
    };

    // The handlers read refs only while a finger is down, never during render
    // eslint-disable-next-line react-hooks/refs
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e: GestureResponderEvent) => {
        const { locationX, locationY, timestamp } = e.nativeEvent;
        const s = g.current;
        s.zone = zoneAt(locationX, locationY);
        s.startX = locationX;
        s.startY = locationY;
        s.startAt = timestamp;
        s.mode = 'none';
        s.rub = 0;
        s.lastDx = 0;
        s.held = false;
        // Hold still to put Alphi to sleep
        later(() => {
          if (g.current.mode === 'none' && !asleep.current) {
            g.current.held = true;
            asleep.current = true;
            settle();
            react('sleeping', 'botSaySleep', 0);
          }
        }, HOLD_MS);
      },
      onPanResponderMove: (_e, gs: PanResponderGestureState) => {
        const s = g.current;
        const v = touch;
        if (s.held || asleep.current) return;
        const x = s.startX + gs.dx;
        const y = s.startY + gs.dy;
        if (s.mode === 'none') {
          if (Math.abs(gs.dx) < TAP_MOVE && Math.abs(gs.dy) < TAP_MOVE) return;
          clearTimers();
          if (s.zone === 'left' || s.zone === 'right') {
            s.mode = 'pull';
            react('idle', 'botSayHand', 0);
          } else if (s.zone === 'body' && gs.dy < 0 && Math.abs(gs.dy) > Math.abs(gs.dx)) {
            s.mode = 'lift';
            react('milestone', 'botSayLift', 0);
          } else if (s.zone === 'head') {
            s.mode = 'pet';
            react('idle', 'botSayPat', 0);
          } else {
            s.mode = 'rub';
          }
        }

        const artPerPx = BOT_GEOMETRY.frame.side / botSize;
        if (s.mode === 'pull') {
          const deg = armAngle(s.zone as 'left' | 'right', x, y);
          (s.zone === 'left' ? v.leftArm : v.rightArm).set(deg);
          // The whole body leans toward the pull, the head tips away a little
          v.lean.set(clamp((s.zone === 'left' ? -1 : 1) * Math.abs(deg) * 0.06, -8, 8));
          v.head.set(clamp(-v.lean.get() * 0.8, -8, 8));
        } else if (s.mode === 'lift') {
          v.lift.set(clamp(gs.dy * artPerPx, -70, 0));
          v.lean.set(clamp(gs.dx * 0.08, -10, 10));
        } else if (s.mode === 'pet') {
          v.head.set(clamp(gs.dx * 0.25, -14, 14));
        } else if (s.mode === 'rub') {
          s.rub += Math.abs(gs.dx - s.lastDx);
          s.lastDx = gs.dx;
          v.lean.set(clamp(gs.dx * 0.12, -9, 9));
          if (s.rub > RUB_DONE) react('milestone', 'botSayRub', 0);
        }
      },
      onPanResponderRelease: (e, gs) => {
        const s = g.current;
        const v = touch;
        if (s.held) {
          s.held = false;
          return; // stays asleep until the next tap
        }
        const quick = e.nativeEvent.timestamp - s.startAt < TAP_MS + HOLD_MS;
        if (s.mode === 'none') {
          clearTimers();
          if (quick && Math.abs(gs.dx) < TAP_MOVE && Math.abs(gs.dy) < TAP_MOVE) tap(s.zone);
          return;
        }
        if (s.mode === 'lift') {
          // Drop and land with a small bounce (no squash: the bot is solid)
          const fall = Math.min(360, 140 + Math.abs(v.lift.get()) * 3);
          v.lift.set(
            withSequence(
              withTiming(0, { duration: fall, easing: Easing.in(Easing.quad) }),
              withTiming(-7, {
                duration: 120,
                easing: Easing.out(Easing.quad),
              }),
              withTiming(0, { duration: 140, easing: Easing.in(Easing.quad) }),
            ),
          );
          settle();
          later(() => react('idle', 'botSayLand', 1400), fall);
          return;
        }
        settle();
        react(s.mode === 'rub' && s.rub > RUB_DONE ? 'milestone' : 'idle', null, 900);
      },
      onPanResponderTerminate: () => {
        const v = touch;
        v.lift.set(withSpring(0, wobble));
        settle();
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [botSize, touch]);

  const pickMood = (m: BotMood) => {
    asleep.current = false;
    clearTimers();
    setReaction(null);
    setSay(null);
    setMood(m);
  };
  const shown = reaction ?? mood ?? 'idle';

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View
        style={[
          styles.page,
          {
            paddingTop: insets.top + 8,
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{t(lang, 'botPlayTitle')}</Text>
            <Text style={styles.sub}>{t(lang, 'botPlaySub')}</Text>
          </View>
          <TouchableOpacity
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t(lang, 'close')}
            style={styles.closeBtn}
          >
            <Ionicons name="close" size={22} color={COLORS.deepTeal} />
          </TouchableOpacity>
        </View>

        <View style={styles.stage}>
          {/* What Alphi says: a speech bubble with an arrow pointing down at the bot. Keeps its
              space when empty so the bot does not jump. */}
          <View style={[styles.bubble, { transform: [{ translateX: botSize * 0.22 }] }, !say && { opacity: 0 }]}>
            <Text style={styles.bubbleTxt}>{say ? t(lang, say) : ' '}</Text>
            <View style={styles.bubbleArrow} />
          </View>
          <View style={{ width: botSize, height: botSize }} {...responder.panHandlers}>
            <CareBotVector mood={shown} size={botSize} touch={touch} />
          </View>
          {mood ? (
            <>
              <Text style={styles.moodName}>{t(lang, `botMood_${mood}` as any)}</Text>
              <Text style={styles.moodWhen}>{t(lang, `botWhen_${mood}` as any)}</Text>
            </>
          ) : null}
        </View>

        {/* Each pose as a still picture of the bot, in one row that scrolls sideways */}
        <ScrollView
          horizontal
          style={styles.pickerScroll}
          contentContainerStyle={styles.picker}
          showsHorizontalScrollIndicator={false}
        >
          {MOODS.map((m) => {
            const active = m === mood;
            return (
              <TouchableOpacity
                key={m}
                onPress={() => pickMood(m)}
                accessibilityRole="button"
                accessibilityLabel={t(lang, `botMood_${m}` as any)}
                accessibilityState={{ selected: active }}
                style={[styles.tile, active && styles.tileActive]}
              >
                <CareBotVector mood={m} size={TILE_BOT} still />
                <Text style={[styles.tileTxt, active && styles.tileTxtActive]} numberOfLines={1}>
                  {t(lang, `botMood_${m}` as any)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: COLORS.appBg },
  header: {
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.grey[200],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  title: {
    fontFamily: FONT_FAMILY.extraBold,
    fontSize: 20,
    color: COLORS.deepTeal,
  },
  sub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13,
    color: PALETTE.grey[700],
  },
  closeBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.softAqua,
  },
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 6,
  },
  bubble: {
    maxWidth: '80%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    paddingHorizontal: 13,
    paddingVertical: 10,
    marginBottom: 14,
    // Alphi is drawn after the bubble and its effects (waves, ?, hearts, halo) and hops
    // reach outside its box, so lift the bubble above it or they paint over the text.
    zIndex: 2,
  },
  // A square turned 45 degrees with only its lower two edges drawn: the arrow under the bubble
  bubbleArrow: {
    position: 'absolute',
    left: 18,
    bottom: -7,
    width: 12,
    height: 12,
    backgroundColor: '#FFFFFF',
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: PALETTE.grey[200],
    transform: [{ rotate: '45deg' }],
  },
  bubbleTxt: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 14,
    lineHeight: 21,
    color: COLORS.ink,
  },
  moodName: {
    fontFamily: FONT_FAMILY.extraBold,
    fontSize: 20,
    color: COLORS.ink,
    marginTop: 14,
    textAlign: 'center',
  },
  moodWhen: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: PALETTE.grey[700],
    textAlign: 'center',
  },
  pickerScroll: { flexGrow: 0 },
  picker: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
  },
  tile: {
    width: 88,
    alignItems: 'center',
    gap: 4,
    paddingTop: 10,
    paddingBottom: 8,
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: COLORS.aquaBorder,
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.md,
  },
  tileActive: {
    borderColor: COLORS.deepTeal,
    backgroundColor: COLORS.softAqua,
  },
  tileTxt: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 11.5,
    color: COLORS.deepTeal,
    textAlign: 'center',
  },
  tileTxtActive: { color: COLORS.ink },
});
