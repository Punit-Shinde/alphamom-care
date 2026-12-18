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

const queue: AppAlert[] = [];
const listeners = new Set<() => void>();

export function showAppAlert(alert: AppAlert): void {
  queue.push(alert);
  listeners.forEach((fn) => fn());
}

export function currentAppAlert(): AppAlert | null {
  return queue[0] ?? null;
}

export function dismissAppAlert(): void {
  queue.shift();
  listeners.forEach((fn) => fn());
}

export function subscribeAppAlert(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
