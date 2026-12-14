import type { ImageSourcePropType } from 'react-native';
import { ILLUSTRATIONS } from '../CommonUI';

export type BabyIllustrationVariant =
  | 'girl'
  | 'boy'
  | 'newborn'
  | 'bear'
  | 'bunny'
  | 'star'
  | 'cradle';

export interface AvatarPresetOption {
  id: string;
  label: string;
  imageSource?: ImageSourcePropType;
  babyVariant?: BabyIllustrationVariant;
}

export const MOM_AVATAR_PRESETS: AvatarPresetOption[] = [
  { id: 'preset:mom_hero', label: 'Mother', imageSource: ILLUSTRATIONS.heroMotherBaby },
  { id: 'preset:mom_pregnancy', label: 'Expecting', imageSource: ILLUSTRATIONS.pregnancy },
  { id: 'preset:mom_family', label: 'Family', imageSource: ILLUSTRATIONS.familyCare },
  { id: 'preset:mom_bloom', label: 'Bloom', imageSource: ILLUSTRATIONS.period },
];

export const BABY_AVATAR_PRESETS: AvatarPresetOption[] = [
  { id: 'preset:baby_classic', label: 'Classic', imageSource: ILLUSTRATIONS.childCare },
  { id: 'preset:baby_girl', label: 'Girl', babyVariant: 'girl' },
  { id: 'preset:baby_boy', label: 'Boy', babyVariant: 'boy' },
  { id: 'preset:baby_newborn', label: 'Newborn', babyVariant: 'newborn' },
  { id: 'preset:baby_bear', label: 'Teddy', babyVariant: 'bear' },
  { id: 'preset:baby_bunny', label: 'Bunny', babyVariant: 'bunny' },
  { id: 'preset:baby_star', label: 'Star', babyVariant: 'star' },
  { id: 'preset:baby_cradle', label: 'Lullaby', babyVariant: 'cradle' },
];

export const PRESET_MAP: Record<string, AvatarPresetOption> = Object.fromEntries(
  [...MOM_AVATAR_PRESETS, ...BABY_AVATAR_PRESETS].map((p) => [p.id, p])
);
