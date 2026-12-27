import { useFields } from '../../../stores/useFields';
import React, { useEffect } from 'react';
import { Image, Modal, StyleSheet, Text, TouchableOpacity, View, type LayoutChangeEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ai } from '../../../ai/i18n';
import type { ScanSource } from '../../../ai/actions/draftTypes';
import { t, type Language } from '../../../i18n/translations';
import { scanPhotoSrc } from '../../../services/scanPhotos';
import { COLORS, FONT_FAMILY } from '../../../theme';

/** A kept prescription or report photo full screen; the lines a card came from are outlined. */
export function PhotoViewer({
  visible,
  lang,
  photo,
  highlight,
  onClose,
}: {
  visible: boolean;
  lang: Language;
  photo: string;
  highlight?: Pick<ScanSource, 'box' | 'width' | 'height'>;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [{ frame, size, failed }, { frame: setFrame, size: setSize, failed: setFailed }] = useFields(() => ({ frame: { w: 0, h: 0 }, size: { w: 0, h: 0 }, failed: false }));
  const src = scanPhotoSrc(photo);
  // The photo's own size (the web's onLoad does not carry it)
  useEffect(() => {
    let live = true;
    Image.getSize(
      src,
      (w, h) => live && setSize({ w, h }),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [src, setFailed, setSize]);
  const fit = frame.w && size.w ? Math.min(frame.w / size.w, frame.h / size.h) : 0;
  const ox = (frame.w - size.w * fit) / 2;
  const oy = (frame.h - size.h * fit) / 2;
  // The box was measured on the photo before it was shrunk to keep: scale it to the kept size
  const k = highlight && size.w ? size.w / highlight.width : 1;

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={[s.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]} testID="photo-viewer">
        <View style={s.top}>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>{ai(lang, 'sc_viewPhoto')}</Text>
            <Text style={s.subtitle}>{t(lang, 'photoPreviewSub')}</Text>
          </View>
          <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel={ai(lang, 'close')} style={s.close}>
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
        <View style={{ flex: 1 }} onLayout={(e: LayoutChangeEvent) => setFrame({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
          {failed ? (
            <Text style={s.msg}>{ai(lang, 'sc_photoMissing')}</Text>
          ) : (
            <>
              <Image
                source={{ uri: src }}
                onError={() => setFailed(true)}
                style={fit ? { position: 'absolute', left: ox, top: oy, width: size.w * fit, height: size.h * fit } : { flex: 1 }}
                resizeMode="contain"
                accessibilityIgnoresInvertColors
              />
              {fit && highlight ? (
                <View
                  pointerEvents="none"
                  style={[
                    s.box,
                    {
                      left: ox + highlight.box[0] * k * fit - 4,
                      top: oy + highlight.box[1] * k * fit - 4,
                      width: (highlight.box[2] - highlight.box[0]) * k * fit + 8,
                      height: (highlight.box[3] - highlight.box[1]) * k * fit + 8,
                    },
                  ]}
                />
              ) : null}
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#101415' },
  top: { borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.24)', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8 },
  subtitle: { color: COLORS.aquaBorder, fontSize: 12, marginTop: 2 },
  title: { fontFamily: FONT_FAMILY.bold, fontSize: 15, color: '#FFFFFF' },
  close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  msg: { fontFamily: FONT_FAMILY.semiBold, fontSize: 13, color: '#FFFFFF', textAlign: 'center', marginTop: 40 },
  box: { position: 'absolute', borderWidth: 3, borderColor: COLORS.deepTeal, borderRadius: 6, backgroundColor: 'rgba(122, 214, 222, 0.18)' },
});
