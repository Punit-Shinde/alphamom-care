import { openAppPage } from '../../ai/store';
import { apiRequest } from '../../api/client';
import { setTabSessionValue } from '../../preferences/tabSessionState';

/**
 * Insights > Child Vaccines "Open vaccines": closes Insights and opens that child's Govt vaccine
 * schedule on the Children tab. The shell opens the tab on its main page (openAppPage), then the
 * child and the sub-page are set, the same session keys the Children tab reads.
 */
export async function openChildVaccines(childName: string): Promise<void> {
  let id: string | null = null;
  try {
    const res = await apiRequest<{ children: { id: string; name: string }[] }>('/children');
    id = (res.children || []).find((c) => c.name === childName)?.id ?? null;
  } catch {
    // Offline or failed: still open the Children tab
  }
  openAppPage('children');
  if (!id) return;
  setTabSessionValue('child:selectedId', id);
  setTabSessionValue('child:subTab', 'vaccines');
  setTabSessionValue('child:statusFilter', 'all');
  setTabSessionValue('child:subPage', 'govVaccines');
}

/** Insights > Pregnancy Progress "Open Pregnancy": the Pregnancy tab on its main page. */
export function openPregnancyTab(): void {
  openAppPage('pregnancy');
}
