import React, { createContext, useCallback, useContext, useRef } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { PALETTE, RADII, SHADOWS } from '../../theme';
import { useKeyboardHeight } from './KeyboardAware';

const FormScrollContext = createContext<{ scrollIntoView: (delta?: number) => void } | null>(null);

export function useFormScroll() {
  return useContext(FormScrollContext);
}

export function FormModal({
  visible,
  onRequestClose,
  animationType = 'none',
  stickyHeaderIndices,
  header,
  footer,
  children,
}: {
  visible: boolean;
  onRequestClose?: () => void;
  animationType?: 'slide' | 'fade' | 'none';
  stickyHeaderIndices?: number[];
  header?: React.ReactNode;
  footer?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const kbHeight = useKeyboardHeight();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const currentY = useRef(0);

  const scrollIntoView = useCallback((delta = 180) => {
    setTimeout(() => {
      scrollRef.current?.scrollTo({ y: Math.max(0, currentY.current + delta), animated: true });
    }, 90);
  }, []);

  return (
    <Modal
      visible={visible}
      animationType={animationType}
      transparent
      statusBarTranslucent
      onRequestClose={onRequestClose}
    >
      <View
        style={[
          styles.formModalOverlay,
          {
            paddingBottom: Math.max(16, kbHeight + 10),
            justifyContent: kbHeight > 0 ? 'flex-end' : 'center',
          },
        ]}
      >
        <View style={styles.formModalCard}>
          {header ? <View style={styles.formModalHeader}>{header}</View> : null}
          {children ? (
            <FormScrollContext.Provider value={{ scrollIntoView }}>
              <ScrollView
                ref={scrollRef}
                style={styles.formModalBody}
                keyboardShouldPersistTaps="always"
                showsVerticalScrollIndicator={false}
                stickyHeaderIndices={stickyHeaderIndices}
                onScroll={(e) => {
                  currentY.current = e.nativeEvent.contentOffset.y;
                }}
                scrollEventThrottle={32}
              >
                {children}
              </ScrollView>
            </FormScrollContext.Provider>
          ) : null}
          {footer ? <View style={styles.formModalFooter}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  formModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(20,26,33,0.52)',
    paddingHorizontal: 14,
    paddingTop: 32,
  },
  formModalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.lg,
    padding: 16,
    maxHeight: '90%',
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    ...SHADOWS.dialog,
  },
  formModalHeader: {
    paddingBottom: 10,
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.grey[200],
  },
  formModalBody: {
    flexShrink: 1,
  },
  formModalFooter: {
    paddingTop: 8,
    marginTop: 8,
  },
});
