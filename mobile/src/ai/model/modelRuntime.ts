import { create } from 'zustand';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import * as FileSystem from 'expo-file-system/legacy';
import { getLiteRTLM } from '../native/LiteRTLM';
import { setAiState } from '../store';
import { createModelManager, type FsLike, type ModelState } from './modelManager';
import { withDevLoadFault } from '../../devTools/aiDebugEngine';

/** The app's single model manager, wired to the real file system, storage and engine. */
export const modelManager = createModelManager({
  fs: FileSystem as unknown as FsLike,
  kv: AsyncStorage,
  // Tester tools can fake a failed load; a store build gets the engine as is
  engine: withDevLoadFault(getLiteRTLM()),
  totalMemory: Device.totalMemory,
  resumeFromBytes: Platform.OS === 'android',
  onChange: (s) => {
    setAiState({ modelStatus: s.status });
    useModelStore.setState(s, true);
  },
});

const useModelStore = create<ModelState>(() => modelManager.getState());
export function useModelState(): ModelState { return useModelStore(); }

// Until init runs the header must not treat the phone as unable to run Alphi.
setAiState({ modelStatus: modelManager.getState().status });

let started = false;
/** Call once after login. Safe to call again. */
export function initModelRuntime() {
  if (started) return;
  started = true;
  void modelManager.init();
  // An answer that failed in the GPU driver: later loads use the CPU
  getLiteRTLM()?.addListener('onError', (e) => modelManager.noteGenerationError(e.message ?? '', e.cancelled));
  // A download cut off while the app was in the background continues when it comes back
  AppState.addEventListener('change', (next) => {
    if (next === 'active') void modelManager.onAppActive();
  });
}
