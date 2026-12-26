/**
 * Blood pressure "120/80" as numbers, or null when it can't be read. Used to flag high readings
 * the same way on every page (Health Vitals, the pregnancy Health Log, Insights).
 */
export function parseBloodPressure(bp?: string | null): { systolic: number; diastolic: number } | null {
  const m = String(bp || '').match(/(\d{2,3})\s*\/\s*(\d{2,3})/);
  if (!m) return null;
  return { systolic: Number(m[1]), diastolic: Number(m[2]) };
}

/** 140/90 or more: high for anyone, and the reading that matters most in pregnancy. */
export function isHighBloodPressure(bp?: string | null): boolean {
  const p = parseBloodPressure(bp);
  return Boolean(p && (p.systolic >= 140 || p.diastolic >= 90));
}
