import { useStore } from 'zustand';
import { resource } from '../../../stores/resource';
import { useFields, field } from '../../../stores/useFields';
import { useEffect, useMemo, useCallback } from 'react';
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
  const [{ modalOpen, editingItem, deleteTargetId }, {
    modalOpen: setModalOpen,
    editingItem: setEditingItem,
    deleteTargetId: setDeleteTargetId,
  }] = useFields(() => ({
    modalOpen: false,
    editingItem: field<AppointmentItem | null>(null),
    deleteTargetId: field<string | null>(null),
  }));
  const { formatDate, formatTime } = useDateTimePrefs();

  const { visits, owner } = useMemo(() => ({ visits: resource<AppointmentItem[]>(rows => !rows.length), owner: childId }), [childId]);
  const { data, status } = useStore(visits);
  const load = useCallback(async () => {
    await visits.run(async () => {
      const [res, kids] = await Promise.all([
        apiRequest<{ appointments: AppointmentItem[] }>('/appointments'),
        // Names mark a child's visit in the shared list (not needed on a child's own page)
        owner ? Promise.resolve(null) : apiRequest<{ children: any[] }>('/children').catch(() => null),
      ]);
      // On a child's page only that child's visits are shown, never a sibling's
      const list = res.appointments || [];
      const names = new Map<string, string>((kids?.children || []).map((c: any) => [c.id, c.name]));
      return (
        owner
          ? list.filter((a) => a.childId === owner)
          : list.map((a) => (a.childId && names.has(a.childId) ? { ...a, childName: names.get(a.childId) } : a))
      );
    });
  }, [owner, visits]);

  useEffect(() => {
    void load();
    return visits.cancel;
  }, [refreshTrigger, load, visits]);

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
    appointments: data ?? [],
    status,
    ready: data !== null,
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
