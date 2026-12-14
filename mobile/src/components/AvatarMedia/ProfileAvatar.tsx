import {
  Image,
  View,
  type ImageSourcePropType,
  type ImageStyle,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { ILLUSTRATIONS } from '../CommonUI';
import { COLORS } from '../../theme';
import { BabyAvatarSvg } from './BabyAvatarSvg';
import { PRESET_MAP } from './utils';

/**
 * Renders either a user-uploaded photo URI, a built-in illustration preset,
 * or a fallback image in a consistent rounded-square container.
 */
export function ProfileAvatar({
  value,
  size = 44,
  borderRadius = 14,
  fallback = ILLUSTRATIONS.heroMotherBaby,
  style,
}: {
  value?: string | null;
  size?: number;
  borderRadius?: number;
  fallback?: ImageSourcePropType;
  style?: StyleProp<ViewStyle>;
}) {
  const trimmed = (value || '').trim();
  const preset = trimmed ? PRESET_MAP[trimmed] : undefined;

  if (preset?.babyVariant) {
    return (
      <View
        style={[
          {
            width: size,
            height: size,
            borderRadius,
            overflow: 'hidden',
            backgroundColor: '#FFF3E8',
          },
          style,
        ]}
      >
        <BabyAvatarSvg variant={preset.babyVariant} size={size} />
      </View>
    );
  }

  const imgSource: ImageSourcePropType = preset?.imageSource
    ? preset.imageSource
    : trimmed
      ? { uri: trimmed }
      : fallback;

  return (
    <Image
      source={imgSource}
      style={[
        {
          width: size,
          height: size,
          borderRadius,
          backgroundColor: COLORS.softAqua,
        },
        style as StyleProp<ImageStyle>,
      ]}
      resizeMode="cover"
    />
  );
}
