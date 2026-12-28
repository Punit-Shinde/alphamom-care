import { useFields } from '../../stores/useFields';
import React, { useEffect, type ComponentRef } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  type ScrollViewProps,
} from 'react-native';
import { useRememberedScroll } from './rememberedScroll';

export function useKeyboardHeight(enabled = true): number {
  const [{ height }, { height: setHeight }] = useFields(() => ({ height: 0 }));
  useEffect(() => {
    // Off (a closed sheet): no re-render on every keyboard show and hide elsewhere in the app
    if (!enabled) return;
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const subShow = Keyboard.addListener(showEvent, (e) => {
      setHeight(e.endCoordinates?.height || 0);
    });
    const subHide = Keyboard.addListener(hideEvent, () => {
      setHeight(0);
    });
    return () => {
      subShow.remove();
      subHide.remove();
      setHeight(0);
    };
  }, [enabled, setHeight]);
  return enabled ? height : 0;
}

export function KeyboardAwareScrollView({
  children,
  style,
  contentContainerStyle,
  scrollKey,
  scrollerRef,
  ...props
}: ScrollViewProps & {
  /** Give a page a key to come back to the same scroll position after a sub page. */
  scrollKey?: string;
  /** Lets the page scroll itself, for example to bring a card that just opened to the top. */
  scrollerRef?: React.RefObject<ComponentRef<typeof ScrollView> | null>;
}) {
  const kbHeight = useKeyboardHeight();
  const { scrollRef, ...remembered } = useRememberedScroll(scrollKey);
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      enabled={Platform.OS === 'ios'}
    >
      <ScrollView
        style={style}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          contentContainerStyle,
          kbHeight > 0 ? { paddingBottom: 140 } : null,
        ]}
        {...props}
        ref={(node) => {
          scrollRef(node);
          if (scrollerRef) scrollerRef.current = node;
        }}
        scrollEventThrottle={props.scrollEventThrottle ?? 64}
        onLayout={(e) => {
          remembered.onLayout(e);
          props.onLayout?.(e);
        }}
        onContentSizeChange={(w, h) => {
          remembered.onContentSizeChange(w, h);
          props.onContentSizeChange?.(w, h);
        }}
        onScroll={(e) => {
          remembered.onScroll(e);
          props.onScroll?.(e);
        }}
        onScrollBeginDrag={(e) => {
          remembered.onScrollBeginDrag();
          props.onScrollBeginDrag?.(e);
        }}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
