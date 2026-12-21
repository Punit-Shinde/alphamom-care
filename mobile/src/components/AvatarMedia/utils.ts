import type { ImageSourcePropType } from 'react-native';
import { ILLUSTRATIONS } from '../CommonUI';
import type { en } from '../../i18n/translations/en';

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
  /** English name; the picker shows `labelKey` translated. */
  label: string;
  labelKey: keyof typeof en;
  imageSource?: ImageSourcePropType;
  babyVariant?: BabyIllustrationVariant;
}

export const MOM_AVATAR_PRESETS: AvatarPresetOption[] = [
  { id: 'preset:mom_hero', label: 'Mother', labelKey: 'avatarMother', imageSource: ILLUSTRATIONS.heroMotherBaby },
  { id: 'preset:mom_pregnancy', label: 'Expecting', labelKey: 'avatarExpecting', imageSource: ILLUSTRATIONS.pregnancy },
  { id: 'preset:mom_family', label: 'Family', labelKey: 'avatarFamily', imageSource: ILLUSTRATIONS.familyCare },
  { id: 'preset:mom_bloom', label: 'Bloom', labelKey: 'avatarBloom', imageSource: ILLUSTRATIONS.period },
];

export const BABY_AVATAR_PRESETS: AvatarPresetOption[] = [
  { id: 'preset:baby_classic', label: 'Classic', labelKey: 'avatarClassic', imageSource: ILLUSTRATIONS.childCare },
  { id: 'preset:baby_girl', label: 'Girl', labelKey: 'avatarGirl', babyVariant: 'girl' },
  { id: 'preset:baby_boy', label: 'Boy', labelKey: 'avatarBoy', babyVariant: 'boy' },
  { id: 'preset:baby_newborn', label: 'Newborn', labelKey: 'avatarNewborn', babyVariant: 'newborn' },
  { id: 'preset:baby_bear', label: 'Teddy', labelKey: 'avatarTeddy', babyVariant: 'bear' },
  { id: 'preset:baby_bunny', label: 'Bunny', labelKey: 'avatarBunny', babyVariant: 'bunny' },
  { id: 'preset:baby_star', label: 'Star', labelKey: 'avatarStar', babyVariant: 'star' },
  { id: 'preset:baby_cradle', label: 'Lullaby', labelKey: 'avatarLullaby', babyVariant: 'cradle' },
];

export const PRESET_MAP: Record<string, AvatarPresetOption> = Object.fromEntries(
  [...MOM_AVATAR_PRESETS, ...BABY_AVATAR_PRESETS].map((p) => [p.id, p])
);
