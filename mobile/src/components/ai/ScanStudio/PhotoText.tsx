import { useFields } from '../../../stores/useFields';
import React, { useState, useLayoutEffect, useRef } from 'react';
import { Image, PanResponder, Pressable, View, type LayoutChangeEvent } from 'react-native';
import type { ScanWord } from './textActions';
import { styles } from './styles';

/**
 * The photo with its words on top, like a document whose text can be selected. Pinch to zoom
 * and drag to move; tap a word to select it, double-tap for its whole row, drag across words to
 * select them in reading order, long-press a word to correct it.
 */
export function PhotoText({
  uri,
  width,
  height,
  words,
  selected,
  hidden,
  marked,
  showBoxes,
  onTap,
  onRow,
  onRange,
  onLongPress,
}: {
  uri: string;
  width: number;
  height: number;
  words: ScanWord[];
  selected: Set<string>;
  hidden: Set<string>;
  /** Words of the rows "Find medicines" picked (a soft highlight). */
  marked: Set<string>;
  /** Outline every word found, like "Text actions" on a PC. */
  showBoxes: boolean;
  onTap: (id: string) => void;
  onRow: (id: string) => void;
  onRange: (fromId: string, toId: string) => void;
  onLongPress: (id: string) => void;
}) {
  const [{ frame, view }, { frame: setFrame, view: setView }] = useFields(() => ({ frame: { w: 0, h: 0 }, view: { s: 1, tx: 0, ty: 0 } }));
  const boxRef = useRef<React.ComponentRef<typeof View>>(null);
  const lastTap = useRef({ id: '', at: 0 });

  const fit = frame.w && width ? Math.min(frame.w / width, frame.h / height) : 0;
  const ox = (frame.w - width * fit) / 2;
  const oy = (frame.h - height * fit) / 2;

  // The gesture handlers read the latest values through this
  const live = useRef<Live>({ view, words, geo: { fit, ox, oy, w: frame.w, h: frame.h }, origin: { x: 0, y: 0 }, onRange });
  useLayoutEffect(() => {
    live.current.view = view;
    live.current.words = words;
    live.current.geo = { fit, ox, oy, w: frame.w, h: frame.h };
    live.current.onRange = onRange;
  });
  // The handlers read the ref only while a finger is down, never during render
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() => createPhotoGestures(live, setView));

  const onLayout = (e: LayoutChangeEvent) => {
    setFrame({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
    boxRef.current?.measureInWindow((x: number, y: number) => (live.current.origin = { x, y }));
  };

  const tap = (id: string, now: number) => {
    if (lastTap.current.id === id && now - lastTap.current.at < 320) {
      lastTap.current = { id: '', at: 0 };
      onRow(id);
      return;
    }
    lastTap.current = { id, at: now };
    onTap(id);
  };

  return (
    <View ref={boxRef} style={styles.stage} onLayout={onLayout} {...responder.panHandlers}>
      {fit ? (
        <View style={{ width: frame.w, height: frame.h, transform: [{ translateX: view.tx }, { translateY: view.ty }, { scale: view.s }] }}>
          <Image
            source={{ uri }}
            style={{ position: 'absolute', left: ox, top: oy, width: width * fit, height: height * fit }}
            resizeMode="stretch"
            accessibilityIgnoresInvertColors
          />
          {words.map((w) => {
            const isHidden = hidden.has(w.id);
            const isSel = selected.has(w.id);
            return (
              <Pressable
                key={w.id}
                onPress={(e) => tap(w.id, Number((e.nativeEvent as { timestamp?: number }).timestamp ?? (e as unknown as { timeStamp?: number }).timeStamp ?? 0))}
                onLongPress={() => onLongPress(w.id)}
                delayLongPress={450}
                accessibilityRole="button"
                accessibilityLabel={w.text}
                accessibilityState={{ selected: isSel }}
                testID={`scan-word-${w.id}`}
                style={[
                  styles.word,
                  {
                    left: ox + w.box[0] * fit - 1,
                    top: oy + w.box[1] * fit - 1,
                    width: Math.max(6, (w.box[2] - w.box[0]) * fit + 2),
                    height: Math.max(6, (w.box[3] - w.box[1]) * fit + 2),
                  },
                  showBoxes && styles.wordOutline,
                  marked.has(w.id) && styles.wordMed,
                  isSel && styles.wordSel,
                  isHidden && styles.wordHidden,
                ]}
              />
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

type View3 = { s: number; tx: number; ty: number };
interface Live {
  view: View3;
  words: ScanWord[];
  geo: { fit: number; ox: number; oy: number; w: number; h: number };
  /** Where the photo area sits on the screen (for finger positions). */
  origin: { x: number; y: number };
  onRange: (fromId: string, toId: string) => void;
}

const dist = (t: readonly { pageX: number; pageY: number }[]) => Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);

/** The word under a finger (screen point), through the zoom. */
function wordAt(l: Live, pageX: number, pageY: number): ScanWord | null {
  const g = l.geo;
  const v = l.view;
  if (!g.fit) return null;
  const cx = g.w / 2;
  const cy = g.h / 2;
  const lx = (pageX - l.origin.x - v.tx - cx) / v.s + cx;
  const ly = (pageY - l.origin.y - v.ty - cy) / v.s + cy;
  const px = (lx - g.ox) / g.fit;
  const py = (ly - g.oy) / g.fit;
  const pad = 6 / g.fit;
  return l.words.find((w) => px >= w.box[0] - pad && px <= w.box[2] + pad && py >= w.box[1] - pad && py <= w.box[3] + pad) ?? null;
}

/**
 * Two fingers zoom; one finger dragging from a word selects words in reading order, from
 * anywhere else it moves the zoomed photo. Taps are left to the words themselves.
 */
function createPhotoGestures(live: { current: Live }, setView: React.Dispatch<React.SetStateAction<View3>>) {
  const st = { mode: 'none' as 'none' | 'pan' | 'pinch' | 'select', anchor: '', dist: 0, s: 1, tx: 0, ty: 0 };
  return PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onStartShouldSetPanResponderCapture: (e) => e.nativeEvent.touches.length >= 2,
    onMoveShouldSetPanResponderCapture: (e, g) => e.nativeEvent.touches.length >= 2 || Math.hypot(g.dx, g.dy) > 8,
    onPanResponderGrant: (e) => {
      const t = e.nativeEvent.touches;
      const v = live.current.view;
      st.s = v.s;
      st.tx = v.tx;
      st.ty = v.ty;
      if (t.length >= 2) {
        st.mode = 'pinch';
        st.dist = dist(t);
        return;
      }
      const w = wordAt(live.current, e.nativeEvent.pageX, e.nativeEvent.pageY);
      st.mode = w ? 'select' : 'pan';
      st.anchor = w?.id ?? '';
    },
    onPanResponderMove: (e, g) => {
      const t = e.nativeEvent.touches;
      const l = live.current;
      if (t.length >= 2) {
        if (st.mode !== 'pinch') {
          st.mode = 'pinch';
          st.dist = dist(t);
          st.s = l.view.s;
        }
        const s = Math.max(1, Math.min(6, (st.s * dist(t)) / Math.max(1, st.dist)));
        setView((v) => ({ ...v, s, ...(s === 1 ? { tx: 0, ty: 0 } : {}) }));
        return;
      }
      if (st.mode === 'select') {
        const w = wordAt(l, e.nativeEvent.pageX, e.nativeEvent.pageY);
        if (w) l.onRange(st.anchor, w.id);
        return;
      }
      if (st.mode === 'pan' && l.view.s > 1) {
        const maxX = (l.geo.w * (l.view.s - 1)) / 2;
        const maxY = (l.geo.h * (l.view.s - 1)) / 2;
        setView((v) => ({ ...v, tx: Math.max(-maxX, Math.min(maxX, st.tx + g.dx)), ty: Math.max(-maxY, Math.min(maxY, st.ty + g.dy)) }));
      }
    },
    onPanResponderRelease: () => {
      st.mode = 'none';
    },
    onPanResponderTerminationRequest: () => false,
  });
}
