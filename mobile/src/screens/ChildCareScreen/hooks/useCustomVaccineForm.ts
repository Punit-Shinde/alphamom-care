import { useFields, field } from '../../../stores/useFields';

import { Keyboard } from 'react-native';
import { apiRequest } from '../../../api/client';
import { getTodayIstDate } from '@shared/dateUtils';
import { checkVaccineReminder, InputError } from '@shared/inputRules';
import { t, useLanguage } from '../../../i18n/translations';

export function useCustomVaccineForm({
  selectedChildId,
  selectedChild,
  loadChildDetails,
}: {
  selectedChildId: string | null;
  selectedChild: any;
  loadChildDetails: (cid: string) => Promise<void>;
}) {
  const lang = useLanguage();
  // Custom Vaccine Modal
  const [{
    customVaxOpen,
    editingVaxId,
    vName,
    vBrand,
    vDose,
    vDate,
    vAge,
    vRemDate,
    vClinic,
    vDoc,
    vNotes,
    deleteVaxTargetId,
    vaxErrors,
    vaxSaveError,
    savingVax,
  }, {
    customVaxOpen: setCustomVaxOpen,
    editingVaxId: setEditingVaxId,
    vName: setVName,
    vBrand: setVBrand,
    vDose: setVDose,
    vDate: setVDate,
    vAge: setVAge,
    vRemDate: setVRemDate,
    vClinic: setVClinic,
    vDoc: setVDoc,
    vNotes: setVNotes,
    deleteVaxTargetId: setDeleteVaxTargetId,
    vaxErrors: setVaxErrors,
    vaxSaveError: setVaxSaveError,
    savingVax: setSavingVax,
  }] = useFields(() => ({
    customVaxOpen: false,
    editingVaxId: field<string | null>(null),
    vName: '',
    vBrand: '',
    vDose: 'Dose 1',
    vDate: getTodayIstDate(),
    vAge: '',
    vRemDate: getTodayIstDate(),
    vClinic: '',
    vDoc: '',
    vNotes: '',
    deleteVaxTargetId: field<string | null>(null),
    vaxErrors: field<Record<string, string>>({}),
    vaxSaveError: '',
    savingVax: false,
  }));

  const saveCustomVaccine = async () => {
    Keyboard.dismiss();
    setVaxSaveError('');
    if (!selectedChildId) return;
    const errs: Record<string, string> = {};
    if (!vName.trim()) errs.vName = t(lang, 'errVaccineNameRequired');
    if (!vDate.trim()) errs.vDate = t(lang, 'errVaccineDateRequired');
    try {
      checkVaccineReminder(vDate.trim(), vRemDate.trim());
    } catch (e) {
      if (e instanceof InputError) errs.vRemDate = t(lang, e.code);
    }
    if (Object.keys(errs).length > 0) {
      setVaxErrors(errs);
      return;
    }
    setVaxErrors({});
    setSavingVax(true);
    try {
      const payload = {
        vaccineName: vName.trim(),
        brandName: vBrand.trim(),
        doseNumber: vDose.trim() || 'Dose 1',
        recommendedDate: vDate.trim(),
        recommendedAgeLabel: vAge.trim() || t(lang, 'vaxAgeAsAdvised'),
        reminderDate: vRemDate.trim() || vDate.trim(),
        hospitalOrClinic: vClinic.trim(),
        doctorName: vDoc.trim(),
        notes: vNotes.trim(),
      };
      if (editingVaxId) {
        await apiRequest(`/children/${selectedChildId}/vaccines/${editingVaxId}`, { method: 'PUT', body: payload });
      } else {
        await apiRequest(`/children/${selectedChildId}/vaccines/custom`, { method: 'POST', body: payload });
      }
      setCustomVaxOpen(false);
      setEditingVaxId(null);
      await loadChildDetails(selectedChildId);
    } catch (e) {
      setVaxSaveError(e instanceof Error ? e.message : t(lang, 'errSaveVaccine'));
    } finally {
      setSavingVax(false);
    }
  };

  const deleteCustomVaccine = (vaxId: string) => {
    if (!selectedChildId) return;
    setDeleteVaxTargetId(vaxId);
  };

  const confirmDeleteCustomVaccine = async () => {
    if (!selectedChildId || !deleteVaxTargetId) return;
    await apiRequest(`/children/${selectedChildId}/vaccines/${deleteVaxTargetId}`, { method: 'DELETE' });
    setDeleteVaxTargetId(null);
    await loadChildDetails(selectedChildId);
  };

  const openNewCustomVaccine = () => {
    if (!selectedChild) return;
    setEditingVaxId(null);
    setVName('');
    setVBrand('');
    setVDose('Dose 1');
    setVDate(getTodayIstDate());
    setVAge('');
    setVRemDate(getTodayIstDate());
    setVClinic(selectedChild.hospitalName || '');
    setVDoc(selectedChild.pediatricianName || '');
    setVNotes('');
    setVaxErrors({});
    setVaxSaveError('');
    setCustomVaxOpen(true);
  };

  return {
    customVaxOpen,
    setCustomVaxOpen,
    editingVaxId,
    setEditingVaxId,
    vName,
    setVName,
    vBrand,
    setVBrand,
    vDose,
    setVDose,
    vDate,
    setVDate,
    vAge,
    setVAge,
    vRemDate,
    setVRemDate,
    vClinic,
    setVClinic,
    vDoc,
    setVDoc,
    vNotes,
    setVNotes,
    deleteVaxTargetId,
    setDeleteVaxTargetId,
    vaxErrors,
    setVaxErrors,
    vaxSaveError,
    setVaxSaveError,
    savingVax,
    saveCustomVaccine,
    deleteCustomVaccine,
    confirmDeleteCustomVaccine,
    openNewCustomVaccine,
  };
}

export type CustomVaccineForm = ReturnType<typeof useCustomVaccineForm>;
