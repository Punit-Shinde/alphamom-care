import { useFields } from '../../../stores/useFields';
import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View, type LayoutChangeEvent } from 'react-native';
import { ai } from '../../../ai/i18n';
import type { ScanSource } from '../../../ai/actions/draftTypes';
import type { Language } from '../../../i18n/translations';
import { scanPhotoSrc } from '../../../services/scanPhotos';
import { COLORS, FONT_FAMILY, PALETTE } from '../../../theme';
import { PhotoViewer } from './PhotoViewer';

const STRIP_H = 58;

/**
 * The strip of the photo a scanned card was read from, zoomed on its line, so she can check the
 * card against the prescription itself. Tap for the whole photo with the line outlined.
 */
export function ScanSourceStrip({ source, lang }: { source: ScanSource; lang: Language }) {
  const [{ w, open }, { w: setW, open: setOpen }] = useFields(() => ({ w: 0, open: false }));
  const [b0, b1, b2, b3] = source.box;
  const bw = Math.max(1, b2 - b0);
  const bh = Math.max(1, b3 - b1);
  // The line fills the strip's width (with a margin), and never more than its height allows
  const margin = bw * 0.08;
  const scale = w ? Math.min(w / (bw + margin * 2), (STRIP_H - 10) / bh) : 0;
  const left = w ? (w - bw * scale) / 2 - b0 * scale : 0;
  const top = (STRIP_H - bh * scale) / 2 - b1 * scale;
  const hasBox = b2 > b0 && b3 > b1;

  return (
    <>
      <TouchableOpacity
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={ai(lang, 'sc_viewPhoto')}
        onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
        style={s.strip}
        testID="scan-source-strip"
      >
        {w && hasBox ? (
          <>
            <Image
              source={{ uri: scanPhotoSrc(source.photo) }}
              style={{ position: 'absolute', left, top, width: source.width * scale, height: source.height * scale }}
              resizeMode="stretch"
              accessibilityIgnoresInvertColors
            />
            <View
              pointerEvents="none"
              style={[s.line, { left: left + b0 * scale - 3, top: top + b1 * scale - 3, width: bw * scale + 6, height: bh * scale + 6 }]}
            />
          </>
        ) : null}
        <Text style={s.tag}>{ai(lang, 'sc_readFrom')}</Text>
      </TouchableOpacity>
      {open ? <PhotoViewer visible lang={lang} photo={source.photo} highlight={source} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

const s = StyleSheet.create({
  strip: {
    height: STRIP_H,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: PALETTE.grey[200],
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    marginBottom: 6,
  },
  line: { position: 'absolute', borderWidth: 2, borderColor: COLORS.deepTeal, borderRadius: 4 },
  tag: {
    position: 'absolute',
    right: 4,
    bottom: 3,
    fontFamily: FONT_FAMILY.bold,
    fontSize: 9.5,
    color: '#FFFFFF',
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    overflow: 'hidden',
  },
});
