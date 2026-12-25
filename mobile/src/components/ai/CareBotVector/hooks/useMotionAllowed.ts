import { useFields } from '../../../../stores/useFields';
import { useEffect } from "react";
import { AccessibilityInfo, AppState } from "react-native";

export function useMotionAllowed() {
  const [{ active, reduce }, { active: setActive, reduce: setReduce }] = useFields(() => ({
    active: AppState.currentState === "active" || AppState.currentState == null,
    reduce: false,
  }));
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
  }, [setActive, setReduce]);
  return { active, reduce };
}
