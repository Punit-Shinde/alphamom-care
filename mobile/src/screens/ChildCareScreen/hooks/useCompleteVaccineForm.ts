import { useFields, field } from '../../../stores/useFields';

import { apiRequest } from '../../../api/client';
import { getTodayIstDate } from '@shared/dateUtils';
import { checkPastDate, InputError } from '@shared/inputRules';
import { showAppAlert } from '../../../components/CommonUI/appAlertStore';
import { t, type Language } from '../../../i18n/translations';

export function useCompleteVaccineForm({
  lang,
  selectedChildId,
  childDob,
  loadChildDetails,
}: {
  lang: Language;
  selectedChildId: string | null;
  /** The date given cannot be before this */
  childDob: string | null;
  loadChildDetails: (cid: string) => Promise<void>;
}) {
  // Complete Vaccine Modal
  const [{ completeModalVax }, { completeModalVax: setCompleteModalVaxRaw }] = useFields(() => ({ completeModalVax: field<any>(null) }));
  /** Why the last save was refused (a date before birth or in the future) */
  const [{ completeError }, { completeError: setCompleteError }] = useFields(() => ({ completeError: '' }));
  const setCompleteModalVax = (v: any) => {
    setCompleteError('');
    setCompleteModalVaxRaw(v);
  };
  const [{ actualDate, compClinic, compDoc }, { actualDate: setActualDate, compClinic: setCompClinic, compDoc: setCompDoc }] = useFields(() => ({ actualDate: getTodayIstDate(), compClinic: '', compDoc: '' }));

  const submitCompleteVaccine = async () => {
    if (!selectedChildId || !completeModalVax) return;
    setCompleteError('');
    try {
      checkPastDate(actualDate, childDob);
    } catch (e) {
      setCompleteError(e instanceof InputError ? t(lang, e.code) : String(e));
      return;
    }
    try {
      await apiRequest(`/children/${selectedChildId}/vaccines/${completeModalVax.id}/complete`, {
        method: 'POST',
        body: {
          actualDate,
          hospitalOrClinic: compClinic,
          doctorName: compDoc,
        },
      });
    } catch (e) {
      setCompleteError(e instanceof Error ? e.message : String(e));
      return;
    }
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
      message: `${v.vaccineName}\n\n${t(lang, 'markNotDoneMsgKeepClinic')}`,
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
    completeError,
    setCompleteError,
    childDob,
  };
}

export type CompleteVaccineForm = ReturnType<typeof useCompleteVaccineForm>;
