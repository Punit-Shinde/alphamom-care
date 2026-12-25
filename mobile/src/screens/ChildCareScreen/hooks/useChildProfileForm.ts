import { useFields, field } from '../../../stores/useFields';

import { Keyboard } from 'react-native';
import { apiRequest } from '../../../api/client';
import { parseOptionalNumber } from '../utils';
import { t, useLanguage } from '../../../i18n/translations';
import { showAppAlert } from '../../../components/CommonUI/appAlertStore';
import { INPUT_LIMITS } from '@shared/inputRules';

/** At birth (same limits as the server's child profile check) */
const BIRTH_WEIGHT_KG = { min: 0.3, max: 10 };
const BIRTH_HEIGHT_CM = { min: 20, max: 80 };
export const CHILD_NAME_MAX = INPUT_LIMITS.nameMaxLength;

export function useChildProfileForm({
  setSelectedChildId,
  loadChildren,
  loadChildDetails,
}: {
  setSelectedChildId: (id: string | null) => void;
  loadChildren: () => Promise<void>;
  loadChildDetails: (cid: string) => Promise<void>;
}) {
  const lang = useLanguage();
  // Child Profile Modal
  const [{ childModalOpen, editingChildId, cName }, { childModalOpen: setChildModalOpen, editingChildId: setEditingChildId, cName: setCName }] = useFields(() => ({ childModalOpen: false, editingChildId: field<string | null>(null), cName: '' }));
  // No made-up date: a DOB of "today" saved by mistake would put every vaccine on the wrong date
  const [{
    cDob,
    cGender,
    cWeight,
    cHeight,
    cBlood,
    cPed,
    cHosp,
    cHist,
    cJeEndemic,
    cAvatarUrl,
    childErrors,
    childSaveError,
    savingChild,
  }, {
    cDob: setCDob,
    cGender: setCGender,
    cWeight: setCWeight,
    cHeight: setCHeight,
    cBlood: setCBlood,
    cPed: setCPed,
    cHosp: setCHosp,
    cHist: setCHist,
    cJeEndemic: setCJeEndemic,
    cAvatarUrl: setCAvatarUrl,
    childErrors: setChildErrors,
    childSaveError: setChildSaveError,
    savingChild: setSavingChild,
  }] = useFields(() => ({
    cDob: '',
    cGender: field<'female' | 'male' | 'other' | ''>(''),
    cWeight: '',
    cHeight: '',
    cBlood: '',
    cPed: '',
    cHosp: '',
    cHist: '',
    cJeEndemic: false,
    cAvatarUrl: 'preset:baby_classic',
    childErrors: field<Record<string, string>>({}),
    childSaveError: '',
    savingChild: false,
  }));

  const openNewChild = () => {
    setEditingChildId(null);
    setCName('');
    setCDob('');
    setCGender('');
    setCWeight('');
    setCHeight('');
    setCBlood('');
    setCPed('');
    setCHosp('');
    setCHist('');
    setCJeEndemic(false);
    setCAvatarUrl('preset:baby_classic');
    setChildErrors({});
    setChildSaveError('');
    setChildModalOpen(true);
  };

  const openEditChild = (ch: any) => {
    setEditingChildId(ch.id);
    setCName(ch.name);
    setCDob(ch.dob);
    setCGender(ch.gender || '');
    setCWeight(ch.birthWeightKg ? String(ch.birthWeightKg) : '');
    setCHeight(ch.birthHeightCm ? String(ch.birthHeightCm) : '');
    setCBlood(ch.bloodGroup || '');
    setCPed(ch.pediatricianName || '');
    setCHosp(ch.hospitalName || '');
    setCHist(ch.medicalHistory || '');
    setCJeEndemic(Boolean(ch.isJeEndemicDistrict));
    setCAvatarUrl(ch.avatarUrl || 'preset:baby_classic');
    setChildErrors({});
    setChildSaveError('');
    setChildModalOpen(true);
  };

  const saveChild = async () => {
    Keyboard.dismiss();
    setChildSaveError('');
    const errs: Record<string, string> = {};
    if (!cName.trim()) errs.cName = t(lang, 'errChildNameRequired');
    if (!cDob.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(cDob.trim())) {
      errs.cDob = t(lang, 'errChildDob');
    }
    const parsedWeight = parseOptionalNumber(cWeight);
    if (parsedWeight === 'invalid' || (typeof parsedWeight === 'number' && (parsedWeight < BIRTH_WEIGHT_KG.min || parsedWeight > BIRTH_WEIGHT_KG.max))) {
      errs.cWeight = t(lang, 'childBirthWeightRange');
    }
    const parsedHeight = parseOptionalNumber(cHeight);
    if (parsedHeight === 'invalid' || (typeof parsedHeight === 'number' && (parsedHeight < BIRTH_HEIGHT_CM.min || parsedHeight > BIRTH_HEIGHT_CM.max))) {
      errs.cHeight = t(lang, 'childBirthHeightRange');
    }

    if (Object.keys(errs).length > 0) {
      setChildErrors(errs);
      return;
    }
    setChildErrors({});
    setSavingChild(true);
    try {
      const payload = {
        name: cName.trim().slice(0, CHILD_NAME_MAX),
        dob: cDob.trim(),
        gender: cGender,
        birthWeightKg: parsedWeight === 'invalid' ? null : parsedWeight,
        birthHeightCm: parsedHeight === 'invalid' ? null : parsedHeight,
        bloodGroup: cBlood.trim(),
        pediatricianName: cPed.trim(),
        hospitalName: cHosp.trim(),
        medicalHistory: cHist.trim(),
        isJeEndemicDistrict: cJeEndemic,
        avatarUrl: cAvatarUrl,
      };
      let savedId = editingChildId;
      if (editingChildId) {
        await apiRequest(`/children/${editingChildId}`, { method: 'PUT', body: payload });
      } else {
        const res = await apiRequest<{ child: any }>('/children', { method: 'POST', body: payload });
        savedId = res.child?.id || null;
        if (savedId) setSelectedChildId(savedId);
      }
      setChildModalOpen(false);
      await loadChildren();
      if (savedId) await loadChildDetails(savedId);
    } catch (e) {
      setChildSaveError(e instanceof Error ? e.message : t(lang, 'errSaveChild'));
    } finally {
      setSavingChild(false);
    }
  };

  /** Deletes the child being edited, after a confirm that names the child and says what is kept. */
  const deleteChild = () => {
    const childId = editingChildId;
    if (!childId) return;
    showAppAlert({
      title: t(lang, 'deleteChildTitle'),
      message: `${cName.trim()}\n\n${t(lang, 'deleteChildMsg')}`,
      buttons: [
        {
          label: t(lang, 'delete'),
          tone: 'danger',
          onPress: () => {
            void (async () => {
              setSavingChild(true);
              try {
                await apiRequest(`/children/${childId}`, { method: 'DELETE' });
                setChildModalOpen(false);
                setSelectedChildId(null);
                await loadChildren();
              } catch (e) {
                setChildSaveError(e instanceof Error ? e.message : t(lang, 'errSaveChild'));
              } finally {
                setSavingChild(false);
              }
            })();
          },
        },
        { label: t(lang, 'cancel'), tone: 'cancel' },
      ],
    });
  };

  return {
    deleteChild,
    childModalOpen,
    setChildModalOpen,
    editingChildId,
    cName,
    setCName,
    cDob,
    setCDob,
    cGender,
    setCGender,
    cWeight,
    setCWeight,
    cHeight,
    setCHeight,
    cBlood,
    setCBlood,
    cPed,
    setCPed,
    cHosp,
    setCHosp,
    cHist,
    setCHist,
    cJeEndemic,
    setCJeEndemic,
    cAvatarUrl,
    setCAvatarUrl,
    childErrors,
    setChildErrors,
    childSaveError,
    savingChild,
    openNewChild,
    openEditChild,
    saveChild,
  };
}

export type ChildProfileForm = ReturnType<typeof useChildProfileForm>;
