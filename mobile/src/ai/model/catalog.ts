/**
 * On-device model bundles. Sizes and SHA-256 come from the Hugging Face LFS metadata
 * (litert-community, both Apache-2.0 and not gated). Set MODEL_BASE_URL to a server you
 * control before release so downloads do not depend on Hugging Face availability.
 */
export const MODEL_BASE_URL: string | null = null;

export type ToolMode = 'native' | 'routed';

export interface ModelSpec {
  id: string;
  label: string;
  repo: string;
  file: string;
  sizeBytes: number;
  sha256: string;
  maxNumTokens: number;
  minRamGb: number;
  /**
   * native: the model emits tool calls itself.
   * routed: the app picks the tools from the question and hands the model the results,
   * because very small models are unreliable at tool calling.
   */
  toolMode: ToolMode;
}

export const MODELS: ModelSpec[] = [
  {
    id: 'gemma-4-e2b',
    label: 'Gemma 4 E2B',
    repo: 'litert-community/gemma-4-E2B-it-litert-lm',
    file: 'gemma-4-E2B-it.litertlm',
    sizeBytes: 2588147712,
    sha256: '181938105e0eefd105961417e8da75903eacda102c4fce9ce90f50b97139a63c',
    maxNumTokens: 3072,
    minRamGb: 8,
    toolMode: 'native',
  },
  {
    id: 'qwen3-0.6b',
    label: 'Qwen3 0.6B',
    repo: 'litert-community/Qwen3-0.6B',
    file: 'Qwen3-0.6B.litertlm',
    sizeBytes: 613722264,
    sha256: 'c5f39b4191926786c3e6668b62af4d6eb15248dfc7a5348252a9b406f33f2108',
    maxNumTokens: 2048,
    minRamGb: 6,
    toolMode: 'routed',
  },
];

export function modelUrl(m: ModelSpec): string {
  return MODEL_BASE_URL
    ? `${MODEL_BASE_URL.replace(/\/$/, '')}/${m.file}`
    : `https://huggingface.co/${m.repo}/resolve/main/${m.file}`;
}

/** Phones report total RAM slightly under the marketing number (an "8 GB" phone shows ~7.4 GB). */
export function fitsRam(m: ModelSpec, totalRamBytes: number | null | undefined): boolean {
  if (!totalRamBytes) return false;
  return totalRamBytes / 1024 ** 3 >= m.minRamGb * 0.9;
}

/** The largest model the phone can hold: the one suggested first. */
export function pickModelForRam(totalRamBytes: number | null | undefined): ModelSpec | null {
  return MODELS.find((m) => fitsRam(m, totalRamBytes)) ?? null;
}

/** The smallest model: shown as Lite. Every other model is Full. */
export const LITE_MODEL_ID = MODELS[MODELS.length - 1].id;

export function formatBytes(n: number): string {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(1)} GB`;
  return `${Math.round(n / 1024 ** 2)} MB`;
}
