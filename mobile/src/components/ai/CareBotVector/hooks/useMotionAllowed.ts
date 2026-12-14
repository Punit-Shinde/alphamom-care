import { useEffect, useState } from "react";
import { AccessibilityInfo, AppState } from "react-native";

export function useMotionAllowed() {
  const [active, setActive] = useState(
    AppState.currentState === "active" || AppState.currentState == null,
  );
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const app = AppState.addEventListener("change", (s) =>
      setActive(s === "active"),
    );
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        if (alive) setReduce(v);
      })
      .catch(() => {});
    const a11y = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduce,
    );
    return () => {
      alive = false;
      app.remove();
      a11y?.remove?.();
    };
  }, []);
  return { active, reduce };
}
