/**
 * The one "where is she now" value for the whole app. Status pills, banners, period predictions,
 * the Pregnancy page's opening tab and form defaults all read it, so they never disagree.
 *
 * It comes from her records first (an active pregnancy wins over everything, then an active IVF
 * cycle with a transfer, an active IVF cycle, an active IUI cycle) and only then from the journey
 * she picked. Kept free of React and native code so the app, the server and tests share it.
 */
export type ActiveMode = 'pregnancy' | 'transfer' | 'ivf' | 'iui' | 'period';

interface ModeRecords {
  pregnancies?: any[];
  ivfCycles?: any[];
  iuiCycles?: any[];
}

const isActive = (x: any) => x && (x.isActive === true || x.isActive === 1 || x.status === 'active');

export function deriveActiveMode(r: ModeRecords, journey?: string | null): ActiveMode {
  if ((r.pregnancies ?? []).some((p) => p && (p.isActive === true || p.isActive === 1))) return 'pregnancy';
  const ivf = (r.ivfCycles ?? []).filter(isActive);
  if (ivf.some((c) => c.embryoTransferDate)) return 'transfer';
  if (ivf.length) return 'ivf';
  if ((r.iuiCycles ?? []).some(isActive)) return 'iui';
  // No active record: the journey she picked, for a plan she has not logged yet
  if (journey === 'pregnancy') return 'pregnancy';
  if (journey === 'embryo_transfer') return 'transfer';
  if (journey === 'ivf') return 'ivf';
  if (journey === 'iui') return 'iui';
  return 'period';
}

/** The journey key (as stored and translated, journey_*) that matches a mode. */
export function modeToJourney(mode: ActiveMode, journey?: string | null): string {
  if (mode === 'pregnancy') return 'pregnancy';
  if (mode === 'transfer') return 'embryo_transfer';
  if (mode === 'ivf') return 'ivf';
  if (mode === 'iui') return 'iui';
  // Period mode keeps "child care" if that is what she chose
  return journey === 'child_care' ? 'child_care' : 'planning';
}

/**
 * A journey key for the stored "picked" journey after a pregnancy or cycle is closed. A birth
 * goes back to period tracking too: the baby shows through hasChildren, not a child-only stage.
 * `plan`: her My Phase choice. Still trying with IVF / IUI keeps that journey, so closing one
 * cycle does not turn her into "trying naturally" before the next one.
 */
export function journeyAfterClose(
  records: ModeRecords,
  plan?: { tryingToConceive?: boolean | number | null; conceptionMethod?: string | null } | null
): string {
  const mode = deriveActiveMode(records, null);
  if (mode !== 'period') return modeToJourney(mode, null);
  const trying = plan?.tryingToConceive === true || plan?.tryingToConceive === 1;
  if (trying && (plan?.conceptionMethod === 'ivf' || plan?.conceptionMethod === 'iui')) return plan.conceptionMethod;
  return 'planning';
}

/** Natural period and fertile-window predictions are paused in every mode but period. */
export function predictionsPausedFor(mode: ActiveMode): Exclude<ActiveMode, 'period'> | null {
  return mode === 'period' ? null : mode;
}
