/** Below this the Full model feels stuck: about 3 words a second, load and tool time included. */
const MIN_CHARS_PER_SEC = 12;
/** Short replies say little about speed */
const MIN_CHARS = 80;

/** True when this reply shows the Full model is too slow on this phone. */
export function isSlowReply(chars: number, ms: number, backend: 'gpu' | 'cpu' | null): boolean {
  if (backend === 'cpu') return true;
  if (chars < MIN_CHARS || ms <= 0) return false;
  return chars / (ms / 1000) < MIN_CHARS_PER_SEC;
}
