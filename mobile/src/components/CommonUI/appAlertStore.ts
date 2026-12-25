import { create } from 'zustand';
import { onSessionReset } from '../../stores/resource';
/**
 * App-styled replacement for React Native's Alert.alert (which shows the plain system dialog).
 * Call showAppAlert from anywhere; <AppAlertHost /> (mounted once in App.tsx) draws it.
 */
export type AppAlertButton = {
  label: string;
  onPress?: () => void;
  tone?: 'teal' | 'cancel' | 'danger';
};

export type AppAlert = {
  title: string;
  message?: string;
  /** Default: a single OK button. */
  buttons?: AppAlertButton[];
};

const useAlerts = create<AppAlert[]>(() => []);
onSessionReset(() => useAlerts.setState([], true));
export function showAppAlert(alert: AppAlert): void {
  useAlerts.setState(queue => [...queue, alert], true);
}
export function useCurrentAppAlert(): AppAlert | null {
  return useAlerts(queue => queue[0] ?? null);
}
export function dismissAppAlert(): void {
  useAlerts.setState(queue => queue.slice(1), true);
}
