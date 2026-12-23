import AsyncStorage from '@react-native-async-storage/async-storage';
import { setAiState } from '../store';
import { LITE_MODEL_ID } from './catalog';
import { modelManager } from './modelRuntime';
import { isSlowReply } from './speedRule';

const DISMISS_KEY = 'alphi_slow_hint_dismissed';
/**
 * Called after each finished reply. When the Full model runs on the CPU (the GPU would not start)
 * or answers slowly, the chat suggests the Lite model, once, until she dismisses it.
 */
export function noteReplySpeed(chars: number, ms: number): void {
  const s = modelManager.getState();
  if (!s.model || s.model.id === LITE_MODEL_ID || !s.fits.includes(LITE_MODEL_ID)) return;
  if (!isSlowReply(chars, ms, s.backend)) return;
  const modelId = s.model.id;
  void AsyncStorage.getItem(DISMISS_KEY)
    .then((v) => {
      if (v !== modelId) setAiState({ slowModel: true });
    })
    .catch(() => undefined);
}

/** "Keep Full": the hint stays away for this model. */
export function dismissSlowHint(): void {
  setAiState({ slowModel: false });
  const id = modelManager.getState().model?.id;
  if (id) void AsyncStorage.setItem(DISMISS_KEY, id).catch(() => undefined);
}
