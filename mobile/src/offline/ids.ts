/** Random id for rows created on the device (offline mode, demo data). */
export function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `am_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}
