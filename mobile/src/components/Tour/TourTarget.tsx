import React, { useEffect, useRef } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import type { TourTargetId } from './tours';

export interface TargetRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

type Measure = () => Promise<TargetRect | null>;
const registry = new Map<TourTargetId, Measure>();

/** Where a target sits on screen right now, or null when it is not mounted or has no size. */
export function measureTourTarget(id: TourTargetId): Promise<TargetRect | null> {
  return registry.get(id)?.() ?? Promise.resolve(null);
}

/** Marks a spot that tour steps can point at. Renders its children in a plain View. */
export function TourTarget({
  id,
  style,
  children,
}: {
  id: TourTargetId;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  useEffect(() => {
    const measure: Measure = () =>
      new Promise((resolve) => {
        const node = ref.current;
        if (!node) return resolve(null);
        node.measureInWindow((x, y, width, height) => resolve(width > 0 && height > 0 ? { x, y, width, height } : null));
      });
    registry.set(id, measure);
    return () => {
      if (registry.get(id) === measure) registry.delete(id);
    };
  }, [id]);
  return (
    <View ref={ref} collapsable={false} style={style}>
      {children}
    </View>
  );
}
