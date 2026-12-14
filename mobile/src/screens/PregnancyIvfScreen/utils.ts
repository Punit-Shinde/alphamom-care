export type SubSection = 'pregnancy' | 'ivf' | 'transfer' | 'iui';
export type PregLogTab = 'milestones' | 'health' | 'scans';

export type SubPage =
  | 'root'
  | 'ivfHistory'
  | 'iuiHistory'
  | 'transferTimeline'
  | 'milestones'
  | 'motherHealth'
  | 'scans'
  | 'pregHistory'
  | 'medicines';

export function journeyToSub(activeJourney?: string): SubSection {
  if (activeJourney === 'ivf') return 'ivf';
  if (activeJourney === 'embryo_transfer') return 'transfer';
  if (activeJourney === 'iui') return 'iui';
  return 'pregnancy';
}
