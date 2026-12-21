// In-memory stand-in for src/offline/storage (expo-sqlite / secure store do not run under node).
let db = { otpSessions: {}, tokens: {}, usersByMobile: {}, userData: {} };
export async function loadDb() {
  return db;
}
export async function saveDb(next) {
  db = next;
}
export function resetDb() {
  db = { otpSessions: {}, tokens: {}, usersByMobile: {}, userData: {} };
}
