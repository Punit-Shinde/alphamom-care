import { useFields } from '../../stores/useFields';

import { t, type Language } from '../../i18n/translations';
import { AppointmentsModals } from './AppointmentsModals';
import { AppointmentsSubPage } from './AppointmentsSubPage';
import { AppointmentsSummaryCard } from './AppointmentsSummaryCard';
import { useAppointmentsManager } from './hooks/useAppointmentsManager';

export function AppointmentsManager({
  lang,
  defaultType = 'Gynecologist',
  childId = null,
  refreshTrigger,
  onChanged,
}: {
  lang: Language;
  defaultType?: string;
  childId?: string | null;
  refreshTrigger?: number;
  onChanged?: () => void;
}) {
  const ctrl = useAppointmentsManager({ lang, defaultType, childId, refreshTrigger, onChanged });
  const [{ open }, { open: setOpen }] = useFields(() => ({ open: false }));

  return (
    <>
      {open ? (
        <AppointmentsSubPage
          ctrl={ctrl}
          parentBreadcrumb={t(lang, 'tab_children')}
          onBack={() => setOpen(false)}
        />
      ) : (
        <AppointmentsSummaryCard ctrl={ctrl} onPress={() => setOpen(true)} />
      )}
      <AppointmentsModals ctrl={ctrl} />
    </>
  );
}
