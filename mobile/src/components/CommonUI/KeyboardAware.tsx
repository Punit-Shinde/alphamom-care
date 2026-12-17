import { useEffect, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  type ScrollViewProps,
} from 'react-native';
import { useRememberedScroll } from './rememberedScroll';

export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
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
    };
  }, []);
  return height;
}

export function KeyboardAwareScrollView({
  children,
  style,
  contentContainerStyle,
  scrollKey,
  ...props
}: ScrollViewProps & {
  /** Give a page a key to come back to the same scroll position after a sub page. */
  scrollKey?: string;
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
        ref={scrollRef}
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
