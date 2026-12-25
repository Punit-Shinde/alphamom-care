import { useFields, field } from '../../../stores/useFields';

import { apiRequest } from '../../../api/client';
import { getTodayIstDate } from '@shared/dateUtils';
import { checkGrowthReading, checkPastDate, InputError } from '@shared/inputRules';
import { showAppAlert } from '../../../components/CommonUI/appAlertStore';
import { t, type Language } from '../../../i18n/translations';

/** Blank is no value, a number is sent as a number, anything else as typed so it is refused. */
function measurementAsTyped(text: string): number | string | null {
  const s = String(text ?? '').trim();
  if (!s) return null;
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : s;
}

export function useGrowthForm({
  lang,
  selectedChildId,
  childDob,
  loadChildDetails,
}: {
  lang: Language;
  selectedChildId: string | null;
  /** Readings cannot be dated before this */
  childDob: string | null;
  loadChildDetails: (cid: string) => Promise<void>;
}) {
  // Growth Measurement Modal
  const [{ growthOpen }, { growthOpen: setGrowthOpen }] = useFields(() => ({ growthOpen: false }));
  /** The reading being changed; null when adding one */
  const [{ editingGrowthId, gDate, gWeight, gHeight, gNotes }, {
    editingGrowthId: setEditingGrowthId,
    gDate: setGDate,
    gWeight: setGWeight,
    gHeight: setGHeight,
    gNotes: setGNotes,
  }] = useFields(() => ({
    editingGrowthId: field<string | null>(null),
    gDate: getTodayIstDate(),
    gWeight: '',
    gHeight: '',
    gNotes: '',
  }));
  /** Why the last save was refused (empty, out of range, not a number, before birth) */
  const [{ gError }, { gError: setGError }] = useFields(() => ({ gError: '' }));

  /** A new reading always starts on today, never on the last reading's day. */
  const openNewGrowth = () => {
    setEditingGrowthId(null);
    setGDate(getTodayIstDate());
    setGWeight('');
    setGHeight('');
    setGNotes('');
    setGError('');
    setGrowthOpen(true);
  };

  const openEditGrowth = (r: any) => {
    setEditingGrowthId(r.id);
    setGDate(r.recordedDate || getTodayIstDate());
    setGWeight(r.weightKg != null ? String(r.weightKg) : '');
    setGHeight(r.heightCm != null ? String(r.heightCm) : '');
    setGNotes(r.notes || '');
    setGError('');
    setGrowthOpen(true);
  };

  const saveGrowth = async () => {
    if (!selectedChildId) return;
    setGError('');
    const body = {
      recordedDate: gDate,
      weightKg: measurementAsTyped(gWeight),
      heightCm: measurementAsTyped(gHeight),
      notes: gNotes,
    };
    // Same checks as the save, shown before sending (the save repeats them)
    try {
      checkPastDate(body.recordedDate, childDob);
      checkGrowthReading(body);
    } catch (e) {
      setGError(e instanceof InputError ? t(lang, e.code) : String(e));
      return;
    }
    try {
      if (editingGrowthId) {
        await apiRequest(`/children/${selectedChildId}/growth/${editingGrowthId}`, { method: 'PUT', body });
      } else {
        await apiRequest(`/children/${selectedChildId}/growth`, { method: 'POST', body });
      }
    } catch (e) {
      setGError(e instanceof Error ? e.message : String(e));
      return;
    }
    setGrowthOpen(false);
    setEditingGrowthId(null);
    setGWeight('');
    setGHeight('');
    setGNotes('');
    await loadChildDetails(selectedChildId);
  };

  const deleteGrowth = (r: any) => {
    if (!selectedChildId || !r?.id) return;
    const childId = selectedChildId;
    showAppAlert({
      title: t(lang, 'deleteMeasurementTitle'),
      message: t(lang, 'deleteMeasurementMsg'),
      buttons: [
        {
          label: t(lang, 'delete'),
          tone: 'danger',
          onPress: () => {
            void (async () => {
              await apiRequest(`/children/${childId}/growth/${r.id}`, { method: 'DELETE' });
              await loadChildDetails(childId);
            })();
          },
        },
        { label: t(lang, 'cancel'), tone: 'cancel' },
      ],
    });
  };

  return {
    growthOpen,
    setGrowthOpen,
    editingGrowthId,
    openNewGrowth,
    openEditGrowth,
    deleteGrowth,
    childDob,
    gDate,
    setGDate,
    gWeight,
    setGWeight,
    gHeight,
    setGHeight,
    gNotes,
    setGNotes,
    saveGrowth,
    gError,
    setGError,
  };
}

export type GrowthForm = ReturnType<typeof useGrowthForm>;
