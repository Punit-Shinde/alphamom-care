import { listChats } from '../../ai/chat/history';
import { apiRequest } from '../../api/client';
import type { TourId } from './tours';

const len = (v: unknown) => (Array.isArray(v) ? v.length : 0);

async function medicinesEmpty() {
  const r = await apiRequest<{ all?: unknown[] }>('/medicines');
  return len(r?.all) === 0;
}
async function childrenEmpty() {
  const r = await apiRequest<{ children?: unknown[] }>('/children');
  return len(r?.children) === 0;
}
async function fertilityEmpty() {
  const r = await apiRequest<{ profile?: unknown; periodHistory?: unknown[] }>('/fertility');
  return !r?.profile && len(r?.periodHistory) === 0;
}
async function pregnancyEmpty() {
  const [p, ivf, iui] = await Promise.all([
    apiRequest<{ history?: unknown[] }>('/pregnancy'),
    apiRequest<{ cycles?: unknown[] }>('/ivf'),
    apiRequest<{ cycles?: unknown[] }>('/iui'),
  ]);
  return len(p?.history) === 0 && len(ivf?.cycles) === 0 && len(iui?.cycles) === 0;
}

/**
 * Whether a page has nothing of the user's in it yet, which is when its tour plays by itself.
 * Home counts as empty only when every page is; Alphi when there is no saved chat. Account always
 * has the profile, so its tour only plays from Get help. A failed check counts as not empty.
 */
const CHECKS: Partial<Record<TourId, () => Promise<boolean>>> = {
  home: async () => {
    const all = await Promise.all([medicinesEmpty(), childrenEmpty(), fertilityEmpty(), pregnancyEmpty()]);
    return all.every(Boolean);
  },
  alphi: async () => (await listChats()).length === 0,
  fertility: fertilityEmpty,
  pregnancy: pregnancyEmpty,
  children: childrenEmpty,
  medicines: medicinesEmpty,
};

export async function isTourPageEmpty(id: TourId): Promise<boolean> {
  const check = CHECKS[id];
  if (!check) return false;
  try {
    return await check();
  } catch {
    return false;
  }
}
