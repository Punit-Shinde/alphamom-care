import { onTabSessionClear } from '../../../preferences/tabSessionState';
import { useCallback, useRef, useState } from 'react';
import { apiRequest } from '../../../api/client';
import { useSessionState } from '../../../preferences/tabSessionState';

let sessionChildCache: { children: any[]; vaxByChild: Record<string, any>; growthByChild: Record<string, any> } | null = null;
// Another user signing in on this phone must never see these records
onTabSessionClear(() => {
  sessionChildCache = null;
});

export function useChildData() {
  const [selectedChildId, setSelectedChildId] = useSessionState<string | null>('child:selectedId', null);
  const selectedChildIdRef = useRef<string | null>(selectedChildId);
  selectedChildIdRef.current = selectedChildId;
  const cachedInitId = selectedChildId || sessionChildCache?.children?.[0]?.id || null;
  const [loading, setLoading] = useState(!sessionChildCache?.children?.length);
  const [children, setChildren] = useState<any[]>(sessionChildCache?.children ?? []);
  const [vaxData, setVaxData] = useState<any>(cachedInitId ? (sessionChildCache?.vaxByChild?.[cachedInitId] ?? null) : null);
  const [growthData, setGrowthData] = useState<any>(cachedInitId ? (sessionChildCache?.growthByChild?.[cachedInitId] ?? null) : null);

  /** Only the newest request may fill the page: switching child fast must not show the previous child */
  const detailsSeq = useRef(0);
  const loadChildDetails = useCallback(async (cid: string) => {
    const seq = ++detailsSeq.current;
    try {
      const [vRes, gRes] = await Promise.all([
        apiRequest(`/children/${cid}/vaccines`),
        apiRequest(`/children/${cid}/growth`),
      ]);
      if (seq === detailsSeq.current) {
        setVaxData(vRes);
        setGrowthData(gRes);
      }
      if (sessionChildCache) {
        sessionChildCache.vaxByChild[cid] = vRes;
        sessionChildCache.growthByChild[cid] = gRes;
      }
    } catch {
      // ignore
    }
  }, []);

  const loadChildren = useCallback(async () => {
    try {
      const res = await apiRequest<{ children: any[] }>('/children');
      const list = res.children || [];
      setChildren(list);
      sessionChildCache = {
        children: list,
        vaxByChild: sessionChildCache?.vaxByChild || {},
        growthByChild: sessionChildCache?.growthByChild || {},
      };
      const current = selectedChildIdRef.current;
      const activeId = current && list.some((c) => c.id === current) ? current : list[0]?.id || null;
      if (activeId && activeId !== current) {
        setSelectedChildId(activeId);
      }
      if (activeId) {
        await loadChildDetails(activeId);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [loadChildDetails, setSelectedChildId]);

  return {
    selectedChildId,
    setSelectedChildId,
    loading,
    children,
    vaxData,
    growthData,
    loadChildDetails,
    loadChildren,
  };
}
