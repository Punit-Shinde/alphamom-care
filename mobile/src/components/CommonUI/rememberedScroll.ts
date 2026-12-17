import { useCallback, useRef, type ComponentRef } from 'react';
import { onTabSessionClear } from '../../preferences/tabSessionState';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollView } from 'react-native';

/**
 * Remembers how far a page was scrolled, so coming back from a sub page (or another tab)
 * lands where the user left it instead of at the top. Sub pages replace the root page, so
 * the root's ScrollView is unmounted and would otherwise start again at 0.
 *
 * Kept in memory only: a fresh app start opens every page at the top.
 */
const offsets = new Map<string, number>();
// A new user starts every page at the top
onTabSessionClear(() => offsets.clear());

/** Forget saved positions, e.g. when the user taps the tab they are already on to go back to its top. */
export function forgetScroll(prefix?: string) {
  if (!prefix) return offsets.clear();
  for (const k of [...offsets.keys()]) if (k.startsWith(prefix)) offsets.delete(k);
}

/** `scrollRef` goes on the ScrollView's ref, the rest are its props; pass no key to opt out. */
export function useRememberedScroll(key: string | undefined) {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  /** Where to go back to, read once when the page opens. */
  const target = useRef<number | null>(null);
  /** False until the old position is reached (or the user scrolls first): until then nothing is saved. */
  const restored = useRef(false);
  const viewHeight = useRef(0);
  const contentHeight = useRef(0);

  const getTarget = () => {
    if (target.current === null) target.current = key ? offsets.get(key) ?? 0 : 0;
    if (target.current <= 0) restored.current = true;
    return target.current;
  };

  // The page often grows after its data loads: keep moving towards the old spot until it fits
  const restore = useCallback(
    (contentHeight: number) => {
      const y = getTarget();
      if (restored.current || !key || viewHeight.current <= 0) return;
      const reachable = Math.max(0, contentHeight - viewHeight.current);
      ref.current?.scrollTo({ y: Math.min(y, reachable), animated: false });
      if (reachable >= y) restored.current = true;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key]
  );

  // Layout and content size arrive in either order: try again with whichever came second
  const onLayout = useCallback(
    (e: LayoutChangeEvent) => {
      viewHeight.current = e.nativeEvent.layout.height;
      if (contentHeight.current > 0) restore(contentHeight.current);
    },
    [restore]
  );

  const onContentSizeChange = useCallback(
    (_w: number, h: number) => {
      contentHeight.current = h;
      restore(h);
    },
    [restore]
  );

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (key && restored.current) offsets.set(key, e.nativeEvent.contentOffset.y);
    },
    [key]
  );

  // The user's own scroll wins over an unfinished restore
  const onScrollBeginDrag = useCallback(() => {
    restored.current = true;
  }, []);

  // A callback ref, so the ScrollView can take it without reading a ref object during render
  const setRef = useCallback((node: ComponentRef<typeof ScrollView> | null) => {
    ref.current = node;
  }, []);

  return { scrollRef: setRef, onLayout, onContentSizeChange, onScroll, onScrollBeginDrag, scrollEventThrottle: 64 };
}
