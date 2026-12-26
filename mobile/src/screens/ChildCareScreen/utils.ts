export type ChildSubTab = 'vaccines' | 'growth' | 'appointments';

export type ChildSubPage =
  'root' | 'govVaccines' | 'customVaccines' | 'vaxTimeline' | 'growthRecords' | 'devMilestones' | 'appointments';

export type VaccineStatusFilter = 'all' | 'upcoming' | 'due' | 'completed' | 'missed' | 'catchup';

export const parseOptionalNumber = (raw: string): number | null | 'invalid' => {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return null;
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return 'invalid';
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? num : 'invalid';
};

export const filterList = (list: any[], statusFilter: VaccineStatusFilter) => {
  if (statusFilter === 'all') return list;
  if (statusFilter === 'catchup') return list.filter((v) => v.isCatchUp);
  return list.filter((v) => v.status === statusFilter);
};

/**
 * Breadcrumbs of a child's own page: "Children > Aarohi > Govt Vaccine Schedule", so with two
 * children it is always clear whose vaccines or growth are open.
 */
export const childCrumbs = (childrenLabel: string, childName: string | undefined, label: string, goRoot: () => void) => [
  { label: childrenLabel, onPress: goRoot },
  ...(childName ? [{ label: childName, onPress: goRoot }] : []),
  { label },
];
