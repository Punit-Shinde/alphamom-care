import { useEffect } from 'react';
import { useAiState } from '../../../ai/store';
import { startTourIfEmpty, useTourState } from '../store';
import type { TourId } from '../tours';

/**
 * Plays a page's tour when the user opens it while it has no data yet and they have not seen it.
 * Waits a moment so the page has laid out, and holds off while the chat or playground covers it.
 */
export function useFirstVisitTour(id: TourId | null) {
  const ready = useTourState((s) => s.ready);
  const covered = useAiState((s) => s.chatOpen || s.playgroundOpen);
  useEffect(() => {
    if (!id || !ready || covered) return;
    const timer = setTimeout(() => void startTourIfEmpty(id), 700);
    return () => clearTimeout(timer);
  }, [id, ready, covered]);
}
