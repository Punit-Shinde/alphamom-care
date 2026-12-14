import { useState } from 'react';
import { apiRequest } from '../../../api/client';
import { getTodayIstDate } from '@shared/dateUtils';

export function useGrowthForm({
  selectedChildId,
  loadChildDetails,
}: {
  selectedChildId: string | null;
  loadChildDetails: (cid: string) => Promise<void>;
}) {
  // Growth Measurement Modal
  const [growthOpen, setGrowthOpen] = useState(false);
  const [gDate, setGDate] = useState(getTodayIstDate());
  const [gWeight, setGWeight] = useState('');
  const [gHeight, setGHeight] = useState('');
  const [gNotes, setGNotes] = useState('');

  const saveGrowth = async () => {
    if (!selectedChildId) return;
    await apiRequest(`/children/${selectedChildId}/growth`, {
      method: 'POST',
      body: {
        recordedDate: gDate,
        weightKg: gWeight ? Number(gWeight) : null,
        heightCm: gHeight ? Number(gHeight) : null,
        notes: gNotes,
      },
    });
    setGrowthOpen(false);
    setGWeight('');
    setGHeight('');
    setGNotes('');
    await loadChildDetails(selectedChildId);
  };

  return {
    growthOpen,
    setGrowthOpen,
    gDate,
    setGDate,
    gWeight,
    setGWeight,
    gHeight,
    setGHeight,
    gNotes,
    setGNotes,
    saveGrowth,
  };
}

export type GrowthForm = ReturnType<typeof useGrowthForm>;
