import React from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { APP_ICONS, type AppIconName } from '../../utils/appIcons';

/** An icon from the app's one icon list (src/utils/appIcons.ts), in its own colour unless one is given. */
export function AppIcon({ name, size = 20, color }: { name: AppIconName; size?: number; color?: string }) {
  const spec = APP_ICONS[name];
  return (
    <MaterialCommunityIcons
      name={spec.name as React.ComponentProps<typeof MaterialCommunityIcons>['name']}
      size={size}
      color={color ?? spec.color}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}
