import { getTodayIstDate } from '@shared/dateUtils';
import { openAppPage } from '../../ai/store';
import { apiRequest } from '../../api/client';
import { showAppAlert } from '../../components/CommonUI/appAlertStore';
import { t, type Language } from '../../i18n/translations';
import { setTabSessionValue } from '../../preferences/tabSessionState';
import { refreshActiveMode } from '../../state/useActiveMode';

/** How a pregnancy ended, as PUT /pregnancy/:id takes it. */
export type PregnancyOutcome = 'live_birth' | 'ended';

/** Session key the Children page reads to open its Add Child form once it shows. */
export const OPEN_NEW_CHILD_KEY = 'child:openNew';

/**
 * Ending a pregnancy or closing an IVF / IUI cycle. Each asks first (app-styled dialog), then
 * saves; the phone's data layer moves the picked journey on, so the app leaves that mode.
 *
 * Ending a pregnancy asks neutrally. A live birth congratulates and offers to add the baby (the
 * Child tab turns on); an ended pregnancy closes quietly, with no celebration. Either way the
 * stage goes back to period tracking.
 */
export function askEndPregnancy(lang: Language, pregnancyId: string, after: (msg: string) => void) {
  const end = async (outcome: PregnancyOutcome) => {
    try {
      await apiRequest(`/pregnancy/${pregnancyId}`, { method: 'PUT', body: { outcome, endedAt: getTodayIstDate() } });
    } catch (e: any) {
      after(e?.message || t(lang, 'errSaveEntry'));
      return;
    }
    if (outcome === 'ended') {
      // Quiet: no celebration. A dialog, because the Pregnancy tab goes away with the stage.
      after(t(lang, 'tr_endedMsg'));
      showAppAlert({ title: t(lang, 'tr_endedTitle'), message: t(lang, 'tr_endedMsg') });
      return;
    }
    after(t(lang, 'msgPregnancyDelivered'));
    showAppAlert({
      title: t(lang, 'tr_liveBirthTitle'),
      message: t(lang, 'tr_liveBirthMsg'),
      buttons: [
        { label: t(lang, 'tr_addBaby'), tone: 'teal', onPress: () => void openAddBaby() },
        { label: t(lang, 'tr_later'), tone: 'cancel' },
      ],
    });
  };
  showAppAlert({
    title: t(lang, 'endPregnancyTitle'),
    message: t(lang, 'tr_endPregMsg'),
    buttons: [
      { label: t(lang, 'tr_outcomeLiveBirth'), tone: 'teal', onPress: () => void end('live_birth') },
      { label: t(lang, 'tr_outcomeEnded'), tone: 'teal', onPress: () => void end('ended') },
      { label: t(lang, 'cancel'), tone: 'cancel' },
    ],
  });
}

/** Opens the Children tab (on now that she has a child) with its Add Child form. */
export async function openAddBaby() {
  await refreshActiveMode().catch(() => undefined);
  setTabSessionValue(OPEN_NEW_CHILD_KEY, true);
  openAppPage('children');
}

/** Opens the Pregnancy tab, whose empty state is the form for her last period or due date. */
export async function openPregnancySetup() {
  await refreshActiveMode().catch(() => undefined);
  openAppPage('pregnancy');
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
