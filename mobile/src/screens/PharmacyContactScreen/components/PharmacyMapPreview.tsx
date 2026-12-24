import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { PHARMACY_INFO } from '../../../constants/pharmacy';
import { t, type Language } from '../../../i18n/translations';
import { COLORS } from '../../../theme';
import { styles } from '../styles';

/** Tappable map preview of the pharmacy's location. */
export function PharmacyMapPreview({ lang, onPress }: { lang: Language; onPress: () => void }) {
  return (
    <TouchableOpacity
      activeOpacity={0.86}
      onPress={onPress}
      style={styles.mapFrame}
      accessibilityRole="button"
      accessibilityLabel={t(lang, 'openInMapsTitle')}
    >
      <Svg width="100%" height="190" viewBox="0 0 360 190">
        {/* Map Background & City Blocks */}
        <Rect x="0" y="0" width="360" height="190" fill="#EDF6F5" />
        <Rect x="16" y="14" width="96" height="58" rx="8" fill="#E1EFEA" />
        <Rect x="134" y="14" width="104" height="58" rx="8" fill="#E6F2EC" />
        <Rect x="258" y="14" width="88" height="58" rx="8" fill="#DCEEEB" />
        <Rect x="16" y="102" width="110" height="72" rx="8" fill="#E3EFE8" />
        <Rect x="148" y="102" width="102" height="72" rx="8" fill="#DAEBE7" />
        <Rect x="268" y="102" width="78" height="72" rx="8" fill="#E5F1EC" />

        {/* Streets */}
        <Line x1="0" y1="86" x2="360" y2="86" stroke="#FFFFFF" strokeWidth="14" />
        <Line x1="0" y1="86" x2="360" y2="86" stroke="#CFE3E0" strokeWidth="1.5" strokeDasharray="6 4" />
        <Line x1="124" y1="0" x2="124" y2="190" stroke="#FFFFFF" strokeWidth="12" />
        <Line x1="250" y1="0" x2="250" y2="190" stroke="#FFFFFF" strokeWidth="10" />

        {/* Road Labels */}
        <SvgText x="32" y="90" fill="#4E6B6E" fontSize="9.5" fontWeight="700">
          Khamla Road
        </SvgText>
        <SvgText x="134" y="164" fill="#4E6B6E" fontSize="9" fontWeight="700">
          Deonagar, Nagpur
        </SvgText>

        {/* Location Pin for the pharmacy */}
        <Circle cx="186" cy="86" r="22" fill="#2B6E70" opacity="0.16" />
        <Path
          d="M 186 42 C 173 42, 163 52, 163 64 C 163 79, 186 98, 186 98 C 186 98, 209 79, 209 64 C 209 52, 199 42, 186 42 Z"
          fill="#FF5630"
        />
        <Circle cx="186" cy="64" r="8" fill="#FFFFFF" />

        {/* Pin Label Bubble */}
        <Rect x="128" y="104" width="116" height="24" rx="12" fill="#FFFFFF" stroke="#B7E4DF" strokeWidth="1.5" />
        <SvgText x="186" y="119.5" textAnchor="middle" fill="#1F6E75" fontSize="10.5" fontWeight="800">
          {PHARMACY_INFO.storeName}
        </SvgText>
      </Svg>

      <View style={styles.mapFooterBar}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
          <Ionicons name="navigate-circle" size={18} color={COLORS.deepTeal} />
          {/* Full address on up to 2 lines, not cut short */}
          <Text style={[styles.mapFooterText, { flexShrink: 1 }]} numberOfLines={2}>
            {PHARMACY_INFO.area}
          </Text>
        </View>
        <Text style={styles.mapFooterLink}>{t(lang, 'openMapsBtn')}</Text>
      </View>
    </TouchableOpacity>
  );
}
