import { useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import * as FileSystem from 'expo-file-system/legacy';
import { getLiteRTLM } from '../native/LiteRTLM';
import { setAiState } from '../store';
import { createModelManager, type FsLike, type ModelState } from './modelManager';

/** The app's single model manager, wired to the real file system, storage and engine. */
const listeners = new Set<() => void>();

export const modelManager = createModelManager({
  fs: FileSystem as unknown as FsLike,
  kv: AsyncStorage,
  engine: getLiteRTLM(),
  totalMemory: Device.totalMemory,
  resumeFromBytes: Platform.OS === 'android',
  onChange: (s) => {
    setAiState({ modelStatus: s.status });
    listeners.forEach((l) => l());
  },
});

// Until init runs the header must not treat the phone as unable to run Alphi.
setAiState({ modelStatus: modelManager.getState().status });

let started = false;
/** Call once after login. Safe to call again. */
export function initModelRuntime() {
  if (started) return;
  started = true;
  void modelManager.init();
  // A download cut off while the app was in the background continues when it comes back
  AppState.addEventListener('change', (next) => {
    if (next === 'active') void modelManager.onAppActive();
  });
}

export function useModelState(): ModelState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    modelManager.getState,
    modelManager.getState
  );
}
