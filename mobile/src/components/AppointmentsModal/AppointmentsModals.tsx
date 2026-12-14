import { t } from '../../i18n/translations';
import { ConfirmDialog } from '../CommonUI';
import { AppointmentFormModal } from './AppointmentFormModal';
import type { AppointmentsController } from './hooks/useAppointmentsManager';

export function AppointmentsModals({ ctrl }: { ctrl: AppointmentsController }) {
  const {
    lang,
    editingItem,
    defaultType,
    childId,
    modalOpen,
    setModalOpen,
    load,
    onChanged,
    deleteTargetId,
    setDeleteTargetId,
    confirmDeleteAppointment,
  } = ctrl;
  return (
    <>
      <AppointmentFormModal
        visible={modalOpen}
        lang={lang}
        editingItem={editingItem}
        defaultType={defaultType}
        childId={childId}
        onClose={() => setModalOpen(false)}
        onSaved={async () => {
          await load();
          onChanged?.();
        }}
      />
      <ConfirmDialog
        visible={Boolean(deleteTargetId)}
        title={t(lang, 'confirmDelete')}
        message={t(lang, 'deleteApptConfirm')}
        confirmLabel={t(lang, 'delete')}
        cancelLabel={t(lang, 'cancel')}
        onCancel={() => setDeleteTargetId(null)}
        onConfirm={confirmDeleteAppointment}
      />
    </>
  );
}
