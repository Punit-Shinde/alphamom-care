import { useEffect } from 'react';
import { apiRequest } from '../../api/client';
import { field, useFields } from '../../stores/useFields';
import { applyDoseActionToLocalNotification } from '../../services/localNotifications';

/**
 * Whether she has any medicine at all, so an empty Needs Attention can say "No medicines yet"
 * instead of "All caught up". With a dose today or a missed one the answer is known; only an
 * empty dashboard asks for the medicine list. Undefined while not known.
 */
export function useHasMedicines(data: any): boolean | undefined {
  const [{ hasMedicines }, { hasMedicines: setHasMedicines }] = useFields(() => ({ hasMedicines: field<boolean | undefined>(undefined) }));
  const knownYes = Boolean(data && ((data.todaysMedicines || []).length > 0 || (data.missedMedicineDoses || []).length > 0));
  useEffect(() => {
    if (!data) return undefined;
    if (knownYes) {
      setHasMedicines(true);
      return undefined;
    }
    let live = true;
    apiRequest<{ active?: any[]; paused?: any[]; completedOrDiscontinued?: any[] }>('/medicines')
      .then((res) => {
        const n = (res.active?.length ?? 0) + (res.paused?.length ?? 0) + (res.completedOrDiscontinued?.length ?? 0);
        if (live) setHasMedicines(n > 0);
      })
      .catch(() => {
        if (live) setHasMedicines(undefined);
      });
    return () => {
      live = false;
    };
  }, [data, knownYes, setHasMedicines]);
  return hasMedicines;
}

/**
 * Skips each dose in turn with the same request as the Skip button (there is no bulk action),
 * clearing its reminder. Stops at the first failure and throws it; the doses before it stay skipped.
 */
export async function skipDosesInTurn(doses: any[], notes: string): Promise<void> {
  for (const dose of doses) {
    await apiRequest(`/medicines/doses/${dose.id}/action`, {
      method: 'POST',
      body: { action: 'skip', snoozeMinutes: 15, notes },
    });
    await applyDoseActionToLocalNotification(dose, 'skip', 15).catch(() => {});
  }
}
