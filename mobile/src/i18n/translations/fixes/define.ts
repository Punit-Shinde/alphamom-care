/**
 * Strings added by the 2026-12-21 QA fixes, one file per area so they can be added side by side.
 * Every English key must have a Hindi and a Marathi string (checked by the type).
 */
export function defineStrings<E extends Record<string, string>>(s: {
  en: E;
  hi: Record<keyof E, string>;
  mr: Record<keyof E, string>;
}) {
  return s;
}
