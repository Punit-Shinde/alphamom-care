import { getAppMode, getAuthToken } from '../api/client';
import { countOfflineRows, loadDb } from '../offline/storage';
import { getTodayIstDate } from '@shared/dateUtils';
import { getVisibleTabs } from '@shared/phaseProfile';
import type { ActiveModeState } from '../state/useActiveMode';

/** Tester tools: what the app currently believes, read from the stores and the offline data. */
export interface InspectorRecord {
  id: string;
  dates: string;
  status: string;
}

export interface InspectorData {
  today: string;
  appMode: string;
  userId: string | null;
  pregnancies: InspectorRecord[];
  ivfCycles: InspectorRecord[];
  iuiCycles: InspectorRecord[];
  rows: Record<string, number>;
  loadedAt: string;
}

const isOpen = (x: any) => x && (x.isActive === true || x.isActive === 1 || x.status === 'active');
const pick = (r: any, keys: string[]) => keys.filter((k) => r?.[k]).map((k) => `${k}=${r[k]}`).join(', ') || '-';
const toRecord = (r: any, keys: string[]): InspectorRecord => ({
  id: String(r?.id ?? '?'),
  dates: pick(r, keys),
  status: String(r?.status ?? (isOpen(r) ? 'active' : '-')),
});

export async function loadInspectorData(): Promise<InspectorData> {
  const token = await getAuthToken();
  const db = await loadDb(token);
  const userId = token ? db.tokens[token] ?? null : null;
  const ud: any = userId ? db.userData[userId] : null;
  const rows = await countOfflineRows().catch(() => ({}));
  return {
    today: getTodayIstDate(),
    appMode: await getAppMode(),
    userId,
    pregnancies: (ud?.pregnancies ?? []).filter(isOpen).map((p: any) => toRecord(p, ['lmpDate', 'eddDate', 'conceptionMethod'])),
    ivfCycles: (ud?.ivfCycles ?? []).filter(isOpen).map((c: any) => toRecord(c, ['startDate', 'eggRetrievalDate', 'embryoTransferDate'])),
    iuiCycles: (ud?.iuiCycles ?? []).filter(isOpen).map((c: any) => toRecord(c, ['startDate', 'iuiProcedureDate'])),
    rows,
    loadedAt: new Date().toLocaleTimeString(),
  };
}

/** Plain text of everything shown, for pasting into a bug report. */
export function inspectorText(mode: ActiveModeState, data: InspectorData | null): string {
  const p = mode.profile;
  const lines = [
    'AlphaMom state',
    `today (app): ${data?.today ?? getTodayIstDate()}`,
    `app mode: ${data?.appMode ?? '?'}`,
    `user id: ${data?.userId ?? '-'}`,
    `active mode: ${mode.mode}, journey: ${mode.journey}, pregnancy week: ${mode.pregnancyWeek ?? '-'}`,
    `profile: stage=${p.stage}, method=${p.method ?? '-'}, hasChildren=${p.hasChildren}, middleView=${p.middleView}, onboardingCompleted=${p.onboardingCompleted}`,
    `visible tabs: ${getVisibleTabs(p).join(', ')}`,
  ];
  if (data) {
    const list = (title: string, items: InspectorRecord[]) => {
      lines.push(`${title}: ${items.length ? '' : 'none'}`);
      for (const r of items) lines.push(`  ${r.id} [${r.status}] ${r.dates}`);
    };
    list('active pregnancy', data.pregnancies);
    list('open IVF cycles', data.ivfCycles);
    list('open IUI cycles', data.iuiCycles);
    lines.push('rows:');
    for (const [table, n] of Object.entries(data.rows)) lines.push(`  ${table}: ${n}`);
    lines.push(`read at ${data.loadedAt}`);
  }
  return lines.join('\n');
}
