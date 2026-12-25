import { useFields } from '../../../stores/useFields';
import React, { useState, useEffect, useRef } from 'react';
import { Image, PanResponder, View, type LayoutChangeEvent } from 'react-native';
import { styles } from './styles';

export type Rect = { x: number; y: number; w: number; h: number };

/**
 * The photo full screen with a crop frame: drag a corner to cut off the table, the shadow and
 * the edges, so they are not read as text. The frame is in the photo's own pixels.
 */
export function CheckPhoto({
  uri,
  width,
  height,
  crop,
  onCrop,
}: {
  uri: string;
  width: number;
  height: number;
  crop: Rect;
  onCrop: (r: Rect) => void;
}) {
  const [{ frame }, { frame: setFrame }] = useFields(() => ({ frame: { w: 0, h: 0 } }));
  const fit = frame.w && width ? Math.min(frame.w / width, frame.h / height) : 0;
  const ox = (frame.w - width * fit) / 2;
  const oy = (frame.h - height * fit) / 2;
  const live = useRef({ crop, fit, width, height, onCrop });
  useEffect(() => {
    live.current = { crop, fit, width, height, onCrop };
  });

  /** One draggable corner: 0 top-left, 1 top-right, 2 bottom-right, 3 bottom-left. */
  const corner = (i: 0 | 1 | 2 | 3) =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        start.current = { ...live.current.crop };
      },
      onPanResponderMove: (_e, g) => {
        const { fit: f, width: W, height: H, onCrop: set } = live.current;
        if (!f) return;
        const s = start.current;
        const dx = g.dx / f;
        const dy = g.dy / f;
        const min = Math.min(W, H) * 0.1;
        let x1 = s.x;
        let y1 = s.y;
        let x2 = s.x + s.w;
        let y2 = s.y + s.h;
        if (i === 0 || i === 3) x1 = Math.max(0, Math.min(x2 - min, s.x + dx));
        if (i === 1 || i === 2) x2 = Math.min(W, Math.max(x1 + min, s.x + s.w + dx));
        if (i === 0 || i === 1) y1 = Math.max(0, Math.min(y2 - min, s.y + dy));
        if (i === 2 || i === 3) y2 = Math.min(H, Math.max(y1 + min, s.y + s.h + dy));
        set({ x: x1, y: y1, w: x2 - x1, h: y2 - y1 });
      },
    });
  const start = useRef<Rect>(crop);
  // The handlers read the refs only while a finger is down, never during render
  // eslint-disable-next-line react-hooks/refs
  const [handles] = useState(() => [corner(0), corner(1), corner(2), corner(3)]);

  const onLayout = (e: LayoutChangeEvent) => setFrame({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  const L = ox + crop.x * fit;
  const T = oy + crop.y * fit;
  const R = L + crop.w * fit;
  const B = T + crop.h * fit;
  const imgR = ox + width * fit;
  const imgB = oy + height * fit;
  const points: [number, number][] = [
    [L, T],
    [R, T],
    [R, B],
    [L, B],
  ];

  return (
    <View style={styles.stage} onLayout={onLayout}>
      {fit ? (
        <>
          <Image
            source={{ uri }}
            style={{ position: 'absolute', left: ox, top: oy, width: width * fit, height: height * fit }}
            resizeMode="stretch"
            accessibilityIgnoresInvertColors
          />
          {/* Outside the frame is shaded: that part is cut off */}
          <View pointerEvents="none" style={[styles.shade, { left: ox, top: oy, width: width * fit, height: Math.max(0, T - oy) }]} />
          <View pointerEvents="none" style={[styles.shade, { left: ox, top: B, width: width * fit, height: Math.max(0, imgB - B) }]} />
          <View pointerEvents="none" style={[styles.shade, { left: ox, top: T, width: Math.max(0, L - ox), height: B - T }]} />
          <View pointerEvents="none" style={[styles.shade, { left: R, top: T, width: Math.max(0, imgR - R), height: B - T }]} />
          <View pointerEvents="none" style={[styles.cropFrame, { left: L, top: T, width: R - L, height: B - T }]} />
          {points.map(([x, y], i) => (
            <View
              key={i}
              {...handles[i].panHandlers}
              accessibilityLabel={`crop-corner-${i}`}
              testID={`crop-corner-${i}`}
              hitSlop={14}
              style={[styles.cropHandle, { left: x - 14, top: y - 14 }]}
            />
          ))}
        </>
      ) : null}
    </View>
  );
}
