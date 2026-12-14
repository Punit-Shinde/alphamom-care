import { t } from '../../i18n/translations';
import { ILLUSTRATIONS, SummaryLinkCard } from '../CommonUI';
import type { AppointmentsController } from './hooks/useAppointmentsManager';

export function AppointmentsSummaryCard({
  ctrl,
  onPress,
}: {
  ctrl: AppointmentsController;
  onPress: () => void;
}) {
  const { lang, appointments } = ctrl;
  return (
    <SummaryLinkCard
      title={t(lang, 'appointmentsTitle')}
      subtitle={t(lang, 'appointmentsSub')}
      imageSource={ILLUSTRATIONS.doctorAvatar}
      count={appointments.length}
      onPress={onPress}
    />
  );
}
