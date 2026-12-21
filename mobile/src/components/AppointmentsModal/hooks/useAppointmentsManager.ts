import { useEffect, useRef, useState } from 'react';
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

  /** Only the newest load may fill the list: switching child fast must not show the previous child's visits */
  const loadSeq = useRef(0);
  const load = async () => {
    const seq = ++loadSeq.current;
    try {
      const [res, kids] = await Promise.all([
        apiRequest<{ appointments: AppointmentItem[] }>('/appointments'),
        // Names mark a child's visit in the shared list (not needed on a child's own page)
        childId ? Promise.resolve(null) : apiRequest<{ children: any[] }>('/children').catch(() => null),
      ]);
      if (seq !== loadSeq.current) return;
      // On a child's page only that child's visits are shown, never a sibling's
      const list = res.appointments || [];
      const names = new Map<string, string>((kids?.children || []).map((c: any) => [c.id, c.name]));
      setAppointments(
        childId
          ? list.filter((a) => a.childId === childId)
          : list.map((a) => (a.childId && names.has(a.childId) ? { ...a, childName: names.get(a.childId) } : a))
      );
    } catch {
      // handled gracefully
    }
  };

  useEffect(() => {
    load();
    // Switching child reloads the list for the new child
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshTrigger, childId]);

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
