import { useState } from 'react';
import { apiRequest } from '../../../api/client';
import { getTodayIstDate } from '@shared/dateUtils';
import { showAppAlert } from '../../../components/CommonUI/appAlertStore';
import { t, type Language } from '../../../i18n/translations';

export function useCompleteVaccineForm({
  lang,
  selectedChildId,
  loadChildDetails,
}: {
  lang: Language;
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

  /** Opens the same form with what was saved, to change the date given or the clinic. */
  const openEditCompletion = (v: any) => {
    setCompleteModalVax(v);
    setActualDate(v.actualDate || getTodayIstDate());
    setCompClinic(v.hospitalOrClinic || '');
    setCompDoc(v.doctorName || '');
  };

  /** Marked done by mistake: back to not done, after a confirm. */
  const markNotDone = (v: any) => {
    if (!selectedChildId) return;
    const childId = selectedChildId;
    showAppAlert({
      title: t(lang, 'markNotDoneTitle'),
      message: `${v.vaccineName}\n\n${t(lang, 'markNotDoneMsg')}`,
      buttons: [
        {
          label: t(lang, 'markNotDone'),
          tone: 'danger',
          onPress: () => {
            void (async () => {
              await apiRequest(`/children/${childId}/vaccines/${v.id}/uncomplete`, { method: 'POST' });
              await loadChildDetails(childId);
            })();
          },
        },
        { label: t(lang, 'cancel'), tone: 'cancel' },
      ],
    });
  };

  return {
    openEditCompletion,
    markNotDone,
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
