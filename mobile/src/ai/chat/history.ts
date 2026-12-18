import { secureKv as AsyncStorage } from '../../offline/storage/secureKv';
import type { ChatMessage } from './useCareChat';

/**
 * Saved chats, kept on this phone only. Each chat is stored under its own key so saving one
 * long conversation never rewrites the others; a small index lists them for the history page.
 */
const INDEX_KEY = 'alphamom_chats_index_v2';
const CHAT_KEY = (id: string) => `alphamom_chat_v2_${id}`;
/** The single-chat history from the previous version, moved into the list once. */
const LEGACY_KEY = 'alphamom_chat_history_v1';
/** Oldest messages of a chat drop off past this. */
export const MAX_SAVED_MESSAGES = 200;
/** Oldest chats drop off past this. */
export const MAX_SAVED_CHATS = 50;

export interface ChatSummary {
  id: string;
  title: string;
  updatedAt: number;
  count: number;
  /** Set when the user named the chat: later saves keep their name. */
  renamed?: boolean;
}

/** Longest name a chat can be given. */
export const MAX_TITLE_LENGTH = 60;

export function newChatId(): string {
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function titleOf(messages: ChatMessage[]): string {
  const first = messages.find((m) => m.role === 'user')?.text.trim() ?? '';
  return first.length > MAX_TITLE_LENGTH ? `${first.slice(0, MAX_TITLE_LENGTH - 3)}…` : first;
}

async function readIndex(): Promise<ChatSummary[]> {
  try {
    const raw = await AsyncStorage.getItem(INDEX_KEY);
    const list = raw ? (JSON.parse(raw) as ChatSummary[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

async function writeIndex(list: ChatSummary[]) {
  await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(list));
}

let migrated = false;
async function migrateLegacy() {
  if (migrated) return;
  migrated = true;
  try {
    // Chats saved before encryption sit in plain AsyncStorage: move them into the encrypted file
    await AsyncStorage.adoptFromAsyncStorage((k) => k.startsWith('alphamom_chat'));
  } catch {
    // stays where it is; read through the fallback next time
  }
  try {
    const raw = await AsyncStorage.getItem(LEGACY_KEY);
    if (!raw) return;
    const old = JSON.parse(raw) as ChatMessage[];
    if (Array.isArray(old) && old.length) await saveChat(newChatId(), old);
    await AsyncStorage.removeItem(LEGACY_KEY);
  } catch {
    // unreadable old history: nothing to move
  }
}

/** Saved chats, newest first. */
export async function listChats(): Promise<ChatSummary[]> {
  await migrateLegacy();
  return (await readIndex()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function loadChat(id: string): Promise<ChatMessage[]> {
  await migrateLegacy();
  try {
    const raw = await AsyncStorage.getItem(CHAT_KEY(id));
    const list = raw ? (JSON.parse(raw) as ChatMessage[]) : [];
    if (!Array.isArray(list)) return [];
    // An answer cut off by closing the app is shown as it was left, never as still loading
    return list
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string')
      .map((m) => (m.pending ? { ...m, pending: false, text: m.text || '…' } : m));
  } catch {
    return [];
  }
}

/** Saves one chat. A chat with no finished message is not listed. */
export async function saveChat(id: string, messages: ChatMessage[]): Promise<void> {
  try {
    const done = messages.filter((m) => !m.pending).slice(-MAX_SAVED_MESSAGES);
    if (!done.some((m) => m.role === 'user')) return;
    await AsyncStorage.setItem(CHAT_KEY(id), JSON.stringify(done));
    const all = await readIndex();
    const before = all.find((c) => c.id === id);
    const index = all.filter((c) => c.id !== id);
    const named = before?.renamed ? { title: before.title, renamed: true } : { title: titleOf(done) };
    index.unshift({ id, ...named, updatedAt: Date.now(), count: done.length });
    index.sort((a, b) => b.updatedAt - a.updatedAt);
    const dropped = index.splice(MAX_SAVED_CHATS);
    await writeIndex(index);
    await Promise.all(dropped.map((c) => AsyncStorage.removeItem(CHAT_KEY(c.id))));
  } catch {
    // storage full or unavailable: the chat still works, it just is not kept
  }
}

/** Names a chat. An empty name goes back to the first question. Does not move it in the list. */
export async function renameChat(id: string, title: string): Promise<void> {
  try {
    const name = title.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE_LENGTH);
    const index = await readIndex();
    const chat = index.find((c) => c.id === id);
    if (!chat) return;
    if (name) {
      chat.title = name;
      chat.renamed = true;
    } else {
      chat.title = titleOf(await loadChat(id));
      delete chat.renamed;
    }
    await writeIndex(index);
  } catch {
    // storage unavailable: the old name stays
  }
}

export async function deleteChat(id: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(CHAT_KEY(id));
    await writeIndex((await readIndex()).filter((c) => c.id !== id));
  } catch {
    // already gone
  }
}

/** Logout and account delete: the next person on this phone must not see these chats. */
export async function clearChatHistory(): Promise<void> {
  try {
    const index = await readIndex();
    await AsyncStorage.multiRemove([INDEX_KEY, LEGACY_KEY, ...index.map((c) => CHAT_KEY(c.id))]);
  } catch {
    // nothing saved
  }
}
