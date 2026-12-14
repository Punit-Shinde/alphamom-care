import { useEffect, useState } from 'react';
import { apiRequest } from '../../../api/client';
import type { Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import type { AppointmentItem } from '../utils';

export function useAppointmentsManager({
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
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AppointmentItem | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const { formatDate, formatTime } = useDateTimePrefs();

  const load = async () => {
    try {
      const res = await apiRequest<{ appointments: AppointmentItem[] }>('/appointments');
      setAppointments(res.appointments);
    } catch {
      // handled gracefully
    }
  };

  useEffect(() => {
    load();
  }, [refreshTrigger]);

  const openNew = () => {
    setEditingItem(null);
    setModalOpen(true);
  };

  const openEdit = (item: AppointmentItem) => {
    setEditingItem(item);
    setModalOpen(true);
  };

  const deleteAppointment = (id: string) => {
    setDeleteTargetId(id);
  };

  const confirmDeleteAppointment = async () => {
    if (!deleteTargetId) return;
    await apiRequest(`/appointments/${deleteTargetId}`, { method: 'DELETE' });
    setDeleteTargetId(null);
    await load();
    onChanged?.();
  };

  return {
    lang,
    defaultType,
    childId,
    appointments,
    modalOpen,
    setModalOpen,
    editingItem,
    deleteTargetId,
    setDeleteTargetId,
    formatDate,
    formatTime,
    load,
    openNew,
    openEdit,
    deleteAppointment,
    confirmDeleteAppointment,
    onChanged,
  };
}

export type AppointmentsController = ReturnType<typeof useAppointmentsManager>;
