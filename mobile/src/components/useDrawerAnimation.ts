import { useEffect, useState } from 'react';
import { Animated, Dimensions } from 'react-native';

/** Slides a full-screen drawer in from the right and fades its backdrop. */
export function useDrawerAnimation(drawerOpen: boolean, setDrawerOpen: (open: boolean) => void) {
  const drawerWidth = Dimensions.get('window').width;
  const [slideAnim] = useState(() => new Animated.Value(drawerWidth));
  const [fadeAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (drawerOpen) {
      slideAnim.setValue(drawerWidth);
      fadeAnim.setValue(0);
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 240,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [drawerOpen, slideAnim, fadeAnim, drawerWidth]);

  const closeDrawer = () => {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: drawerWidth,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => { if (finished) setDrawerOpen(false); });
  };

  return { slideAnim, fadeAnim, closeDrawer };
}
