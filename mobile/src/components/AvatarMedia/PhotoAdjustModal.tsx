import { useFields, field } from '../../stores/useFields';
import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  type GestureResponderEvent,
  Image,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { t, type Language } from '../../i18n/translations';
import { COLORS, FONT_FAMILY, RADII } from '../../theme';
import { clamp, clampOffset, displayedSize, rotatedDimensions, type RotationDeg } from './cropMath';
import { cropAndExportAvatar, getImageDimensions } from './pickImageAssetAsUri';

const MIN_SCALE = 1;
const MAX_SCALE = 3.5;
const ZOOM_PRESETS = [1, 1.5, 2, 3] as const;

/**
 * WhatsApp-style circular DP & child photo adjuster:
 * drag to reposition, pinch or tap zoom controls to scale, rotate 90°, and export a crisp square JPEG.
 */
export function PhotoAdjustModal({
  visible,
  lang,
  sourceUri,
  onCancel,
  onApply,
}: {
  visible: boolean;
  lang: Language;
  sourceUri: string | null;
  onCancel: () => void;
  onApply: (croppedUri: string) => void;
}) {
  const version = useRef(0);
  const cancel = () => { version.current++; onCancel(); };
  useEffect(() => { if (visible) version.current = 0; }, [visible]);
  return (
    <Modal visible={visible} animationType="fade" transparent={false} statusBarTranslucent onRequestClose={cancel}>
      {visible && sourceUri ? (
        <PhotoAdjustEditor
          key={sourceUri}
          lang={lang}
          sourceUri={sourceUri}
          onCancel={cancel}
          isCurrent={() => version.current === 0}
          onApply={onApply}
        />
      ) : null}
    </Modal>
  );
}

function PhotoAdjustEditor({
  isCurrent,
  lang,
  sourceUri,
  onCancel,
  onApply,
}: {
  lang: Language;
  sourceUri: string;
  isCurrent: () => boolean;
  onCancel: () => void;
  onApply: (croppedUri: string) => void;
}) {
  const { width: winW, height: winH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const topInset = insets.top > 0 ? insets.top : Platform.OS === 'android' ? 24 : 0;
  const bottomInset = insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 16 : 0;
  const frameSize = Math.max(220, Math.min(320, Math.round(winW - 44), Math.round(winH * 0.44)));

  const [{ natSize, rotation, scale, offset, failed, busy }, {
    natSize: setNatSize,
    rotation: setRotation,
    scale: setScale,
    offset: setOffset,
    failed: setFailed,
    busy: setBusy,
  }] = useFields(() => ({
    natSize: field<{ width: number; height: number }>({ width: 320, height: 320 }),
    rotation: field<RotationDeg>(0),
    scale: 1,
    offset: { tx: 0, ty: 0 },
    failed: false,
    busy: false,
  }));

  // Refs keep live gesture math synced across pan & pinch frames
  const mounted = useRef(false);
  const saving = useRef(false);
  const stateRef = useRef({ scale: 1, tx: 0, ty: 0, rotW: 320, rotH: 320, frameSize });
  const gestureStartRef = useRef({ x: 0, y: 0, tx: 0, ty: 0, scale: 1, pinchDist: 0 });

  useEffect(() => {
    mounted.current = true;
    let active = true;
    getImageDimensions(sourceUri)
      .then((d) => {
        if (active && d.width > 0 && d.height > 0) setNatSize(d);
      })
      .catch(() => { if (active) setFailed(true); });
    return () => {
      active = false;
      mounted.current = false;
    };
  }, [sourceUri, setNatSize, setFailed]);

  const rotDims = rotatedDimensions(natSize.width, natSize.height, rotation);
  const { totalScale } = displayedSize(rotDims.width, rotDims.height, frameSize, scale);

  useEffect(() => {
    stateRef.current = {
      scale,
      tx: offset.tx,
      ty: offset.ty,
      rotW: rotDims.width,
      rotH: rotDims.height,
      frameSize,
    };
  }, [scale, offset.tx, offset.ty, rotDims.width, rotDims.height, frameSize]);

  const applyScaleAndClamp = (nextScaleRaw: number, nextTx = stateRef.current.tx, nextTy = stateRef.current.ty) => {
    const s = stateRef.current;
    const nextScale = clamp(nextScaleRaw, MIN_SCALE, MAX_SCALE);
    const clamped = clampOffset(nextTx, nextTy, s.rotW, s.rotH, s.frameSize, nextScale);
    setScale(nextScale);
    setOffset(clamped);
  };

  const handleResponderGrant = (evt: GestureResponderEvent) => {
    const touches = evt.nativeEvent.touches || [];
    const primary = touches[0] ?? evt.nativeEvent;
    let pinchDist = 0;
    if (touches.length >= 2) {
      const dx = touches[0].pageX - touches[1].pageX;
      const dy = touches[0].pageY - touches[1].pageY;
      pinchDist = Math.hypot(dx, dy);
    }
    gestureStartRef.current = {
      x: primary.pageX,
      y: primary.pageY,
      tx: stateRef.current.tx,
      ty: stateRef.current.ty,
      scale: stateRef.current.scale,
      pinchDist,
    };
  };

  const handleResponderMove = (evt: GestureResponderEvent) => {
    const touches = evt.nativeEvent.touches || [];
    const primary = touches[0] ?? evt.nativeEvent;
    const dxMove = primary.pageX - gestureStartRef.current.x;
    const dyMove = primary.pageY - gestureStartRef.current.y;
    const s = stateRef.current;

    if (touches.length >= 2) {
      const dxPinch = touches[0].pageX - touches[1].pageX;
      const dyPinch = touches[0].pageY - touches[1].pageY;
      const dist = Math.hypot(dxPinch, dyPinch);
      if (gestureStartRef.current.pinchDist > 0) {
        const nextScale = clamp(
          gestureStartRef.current.scale * (dist / gestureStartRef.current.pinchDist),
          MIN_SCALE,
          MAX_SCALE
        );
        const clamped = clampOffset(
          gestureStartRef.current.tx + dxMove,
          gestureStartRef.current.ty + dyMove,
          s.rotW,
          s.rotH,
          s.frameSize,
          nextScale
        );
        setScale(nextScale);
        setOffset(clamped);
        return;
      }
      gestureStartRef.current.pinchDist = dist;
      gestureStartRef.current.scale = s.scale;
    }

    const clamped = clampOffset(
      gestureStartRef.current.tx + dxMove,
      gestureStartRef.current.ty + dyMove,
      s.rotW,
      s.rotH,
      s.frameSize,
      s.scale
    );
    setOffset(clamped);
  };

  const handleRotate = () => {
    setRotation((r) => ((r + 90) % 360) as RotationDeg);
    setOffset({ tx: 0, ty: 0 });
  };

  const handleReset = () => {
    setRotation(0);
    setScale(1);
    setOffset({ tx: 0, ty: 0 });
  };

  const handleSave = async () => {
    if (saving.current) return;
    saving.current = true;
    setFailed(false);
    setBusy(true);
    try {
      const out = await cropAndExportAvatar({
        sourceUri,
        rotation,
        frameSize,
        scale,
        tx: offset.tx,
        ty: offset.ty,
      });
      if (mounted.current && isCurrent()) onApply(out);
    } catch {
      if (mounted.current && isCurrent()) setFailed(true);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const unrotDispW = natSize.width * totalScale;
  const unrotDispH = natSize.height * totalScale;
  const imgLeft = frameSize / 2 + offset.tx - unrotDispW / 2;
  const imgTop = frameSize / 2 + offset.ty - unrotDispH / 2;
  const r = frameSize / 2 - 2;
  const cx = frameSize / 2;
  const cy = frameSize / 2;
  const maskPath = [
    `M 0 0 H ${frameSize} V ${frameSize} H 0 Z`,
    `M ${cx} ${cy - r}`,
    `A ${r} ${r} 0 1 0 ${cx} ${cy + r}`,
    `A ${r} ${r} 0 1 0 ${cx} ${cy - r} Z`,
  ].join(' ');
  const third = frameSize / 3;

  return (
    <View style={[styles.backdrop, { paddingTop: topInset + 8, paddingBottom: bottomInset + 14 }]}>
      {/* Header Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={onCancel} accessibilityRole="button" accessibilityLabel={t(lang, 'cancel')} style={styles.iconAction}>
          <Ionicons name="close" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t(lang, 'adjustPhotoTitle')}</Text>
        <TouchableOpacity onPress={handleRotate} accessibilityRole="button" accessibilityLabel={t(lang, 'rotatePhotoBtn')} style={styles.iconAction}>
          <Ionicons name="refresh" size={21} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <Text style={styles.hintText}>{t(lang, failed ? 'actionFailed' : 'adjustPhotoHint')}</Text>

      {/* Interactive Circular Crop Stage */}
      <View style={styles.stageCenter}>
        <View
          style={[styles.cropFrame, { width: frameSize, height: frameSize }]}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={handleResponderGrant}
          onResponderMove={handleResponderMove}
        >
          <Image
            source={{ uri: sourceUri }}
            resizeMode="cover"
            style={{
              position: 'absolute',
              left: imgLeft,
              top: imgTop,
              width: unrotDispW,
              height: unrotDispH,
              transform: [{ rotate: `${rotation}deg` }],
            }}
          />

          {/* WhatsApp-style circular mask + subtle 3x3 alignment grid */}
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={frameSize} height={frameSize}>
              <Path d={maskPath} fill="rgba(11, 18, 21, 0.68)" fillRule="evenodd" />
              <Line x1={third} y1={0} x2={third} y2={frameSize} stroke="rgba(255,255,255,0.18)" strokeWidth={1} />
              <Line x1={third * 2} y1={0} x2={third * 2} y2={frameSize} stroke="rgba(255,255,255,0.18)" strokeWidth={1} />
              <Line x1={0} y1={third} x2={frameSize} y2={third} stroke="rgba(255,255,255,0.18)" strokeWidth={1} />
              <Line x1={0} y1={third * 2} x2={frameSize} y2={third * 2} stroke="rgba(255,255,255,0.18)" strokeWidth={1} />
              <Circle cx={cx} cy={cy} r={r} fill="none" stroke="#FFFFFF" strokeWidth={2} />
            </Svg>
          </View>
        </View>
      </View>

      {/* Zoom Controls */}
      <View style={styles.controlsWrap}>
        <View style={styles.zoomBar}>
          <TouchableOpacity
            onPress={() => applyScaleAndClamp(scale - 0.25)}
            accessibilityRole="button"
            accessibilityLabel={t(lang, 'zoomOutLabel')}
            style={styles.zoomStepBtn}
          >
            <Ionicons name="remove" size={19} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={styles.zoomPresetRow}>
            {ZOOM_PRESETS.map((z) => {
              const active = Math.abs(scale - z) < 0.16;
              return (
                <TouchableOpacity
                  key={z}
                  onPress={() => applyScaleAndClamp(z)}
                  accessibilityRole="button"
                  style={[styles.zoomChip, active && styles.zoomChipActive]}
                >
                  <Text style={[styles.zoomChipTxt, active && styles.zoomChipTxtActive]}>{`${z}×`}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <TouchableOpacity
            onPress={() => applyScaleAndClamp(scale + 0.25)}
            accessibilityRole="button"
            accessibilityLabel={t(lang, 'zoomInLabel')}
            style={styles.zoomStepBtn}
          >
            <Ionicons name="add" size={19} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* Footer Actions */}
        <View style={styles.footerRow}>
          <TouchableOpacity onPress={handleReset} accessibilityRole="button" style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnTxt}>{t(lang, 'resetPhotoBtn')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleSave}
            disabled={busy}
            accessibilityRole="button"
            style={[styles.primaryBtn, busy && { opacity: 0.7 }]}
          >
            {busy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryBtnTxt}>{t(lang, 'done')}</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#0B1215',
    paddingHorizontal: 18,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconAction: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 17,
    color: '#FFFFFF',
  },
  hintText: {
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.24)',
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12.5,
    color: 'rgba(255,255,255,0.72)',
    textAlign: 'center',
    marginTop: 6,
  },
  stageCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cropFrame: {
    overflow: 'hidden',
    borderRadius: 16,
    backgroundColor: '#121E23',
    position: 'relative',
  },
  controlsWrap: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    gap: 14,
  },
  zoomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  zoomStepBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomPresetRow: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  zoomChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  zoomChipActive: {
    backgroundColor: COLORS.deepTeal,
  },
  zoomChipTxt: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12.5,
    color: 'rgba(255,255,255,0.85)',
  },
  zoomChipTxtActive: {
    fontFamily: FONT_FAMILY.bold,
    color: '#FFFFFF',
  },
  footerRow: {
    flexDirection: 'row',
    gap: 12,
  },
  secondaryBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.32)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnTxt: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 14.5,
    color: '#FFFFFF',
  },
  primaryBtn: {
    flex: 1.5,
    minHeight: 48,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.deepTeal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnTxt: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 15,
    color: '#FFFFFF',
  },
});
