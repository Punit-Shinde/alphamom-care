import { Platform } from 'react-native';
import { requireOptionalNativeModule, type EventSubscription } from 'expo';

/**
 * JS face of the local Expo module in modules/litert-lm (Android, Kotlin, LiteRT-LM).
 * Returns null in Expo Go, on web and on iOS, so every caller must handle "no engine".
 */

export interface NativeToolSchema {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface NativeToolCall {
  name: string;
  argumentsJson: string;
}

export type LiteRTEvents = {
  onToken: (e: { sessionId: string; text: string }) => void;
  onToolCalls: (e: { sessionId: string; calls: NativeToolCall[] }) => void;
  onComplete: (e: { sessionId: string; finishReason: string | null }) => void;
  onError: (e: { sessionId: string; message: string; cancelled: boolean }) => void;
};

export interface LiteRTLMNative {
  /** False on 32-bit phones: LiteRT-LM ships 64-bit native libraries only. */
  isDeviceSupported(): boolean;
  /** Hex SHA-256 of a local file, computed natively in streaming chunks. */
  sha256File(path: string): Promise<string>;
  initializeEngine(options: { modelPath: string; preferGpu: boolean; maxNumTokens: number }): Promise<{ backend: 'gpu' | 'cpu' }>;
  isEngineReady(): boolean;
  createSession(options: {
    systemPrompt: string;
    toolsJson: string;
    temperature: number;
    topK: number;
    topP: number;
  }): Promise<string>;
  sendMessage(sessionId: string, text: string): Promise<void>;
  /** JSON array of { name, responseJson } answering the last onToolCalls. */
  sendToolResponses(sessionId: string, responsesJson: string): Promise<void>;
  cancelGeneration(sessionId: string): Promise<void>;
  destroySession(sessionId: string): Promise<void>;
  releaseEngine(): Promise<void>;
  addListener<K extends keyof LiteRTEvents>(event: K, listener: LiteRTEvents[K]): EventSubscription;
}

const loaded: LiteRTLMNative | null =
  Platform.OS === 'android' ? requireOptionalNativeModule<LiteRTLMNative>('LiteRTLM') : null;

/** The module is in the build but this phone cannot run it (32-bit Android). */
export const deviceCannotRunAi: boolean = (() => {
  try {
    return loaded != null && loaded.isDeviceSupported() === false;
  } catch {
    return false;
  }
})();

// A phone that cannot run the engine is treated like a build without it: no download is offered.
const native: LiteRTLMNative | null = deviceCannotRunAi ? null : loaded;

export function getLiteRTLM(): LiteRTLMNative | null {
  return native;
}

export function isOnDeviceAiSupported(): boolean {
  return native != null;
}
