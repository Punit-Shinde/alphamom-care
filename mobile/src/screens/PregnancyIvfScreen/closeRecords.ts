import { getTodayIstDate } from '@shared/dateUtils';
import { apiRequest } from '../../api/client';
import { showAppAlert } from '../../components/CommonUI/appAlertStore';
import { t, type Language } from '../../i18n/translations';

/**
 * Ending a pregnancy or closing an IVF / IUI cycle. Each asks first (app-styled dialog), then
 * saves; the phone's data layer moves the picked journey on, so the app leaves that mode.
 */
export function askEndPregnancy(lang: Language, pregnancyId: string, after: (msg: string) => void) {
  const end = async (status: 'delivered' | 'ended') => {
    try {
      await apiRequest(`/pregnancy/${pregnancyId}`, {
        method: 'PUT',
        body: { isActive: false, status, endedAt: getTodayIstDate() },
      });
      after(t(lang, status === 'delivered' ? 'msgPregnancyDelivered' : 'msgPregnancyEnded'));
    } catch (e: any) {
      after(e?.message || t(lang, 'errSaveEntry'));
    }
  };
  showAppAlert({
    title: t(lang, 'endPregnancyTitle'),
    message: t(lang, 'endPregnancyMsg'),
    buttons: [
      { label: t(lang, 'endPregnancyBorn'), tone: 'teal', onPress: () => void end('delivered') },
      { label: t(lang, 'endPregnancyEnded'), tone: 'teal', onPress: () => void end('ended') },
      { label: t(lang, 'cancel'), tone: 'cancel' },
    ],
  });
}

export function askCloseCycle(
  lang: Language,
  kind: 'ivf' | 'iui',
  cycleId: string,
  after: (msg: string) => void
) {
  const close = async (status: 'completed' | 'cancelled') => {
    try {
      await apiRequest(`/${kind}/${cycleId}`, { method: 'PUT', body: { status } });
      after(t(lang, status === 'completed' ? 'msgCycleCompleted' : 'msgCycleCancelled'));
    } catch (e: any) {
      after(e?.message || t(lang, 'errSaveEntry'));
    }
  };
  showAppAlert({
    title: t(lang, 'closeCycleTitle'),
    message: t(lang, 'closeCycleMsg'),
    buttons: [
      { label: t(lang, 'closeCycleCompleted'), tone: 'teal', onPress: () => void close('completed') },
      { label: t(lang, 'closeCycleCancelled'), tone: 'teal', onPress: () => void close('cancelled') },
      { label: t(lang, 'cancel'), tone: 'cancel' },
    ],
  });
}

/** True once the due date is past: the tracker then offers to close the pregnancy. */
export function isPastDueDate(eddDate?: string | null, today = getTodayIstDate()) {
  return typeof eddDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(eddDate) && today > eddDate;
}
