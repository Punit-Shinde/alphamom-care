// In-memory stand-in for src/api/client (AsyncStorage / fetch do not run under node).
const kv = new Map();
export async function getStoredValue(key) {
  return kv.has(key) ? kv.get(key) : null;
}
export async function setStoredValue(key, value) {
  kv.set(key, value);
}
export async function removeStoredValue(key) {
  kv.delete(key);
}
export function setApiLanguage() {}
export const LOCAL_ONLY = true;
