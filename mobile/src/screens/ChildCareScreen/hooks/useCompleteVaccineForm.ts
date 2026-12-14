import { useState } from 'react';
import { apiRequest } from '../../../api/client';
import { getTodayIstDate } from '@shared/dateUtils';

export function useCompleteVaccineForm({
  selectedChildId,
  loadChildDetails,
}: {
  selectedChildId: string | null;
  loadChildDetails: (cid: string) => Promise<void>;
}) {
  // Complete Vaccine Modal
  const [completeModalVax, setCompleteModalVax] = useState<any>(null);
  const [actualDate, setActualDate] = useState(getTodayIstDate());
  const [compClinic, setCompClinic] = useState('');
  const [compDoc, setCompDoc] = useState('');

  const submitCompleteVaccine = async () => {
    if (!selectedChildId || !completeModalVax) return;
    await apiRequest(`/children/${selectedChildId}/vaccines/${completeModalVax.id}/complete`, {
      method: 'POST',
      body: {
        actualDate,
        hospitalOrClinic: compClinic,
        doctorName: compDoc,
      },
    });
    setCompleteModalVax(null);
    await loadChildDetails(selectedChildId);
  };

  return {
    completeModalVax,
    setCompleteModalVax,
    actualDate,
    setActualDate,
    compClinic,
    setCompClinic,
    compDoc,
    setCompDoc,
    submitCompleteVaccine,
  };
}

export type CompleteVaccineForm = ReturnType<typeof useCompleteVaccineForm>;
