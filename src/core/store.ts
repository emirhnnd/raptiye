import { BoxSchema, type Box } from './schema.ts';

const NS = 'raptiye:v1';
export const wallKey = (user: string) => `${NS}:duvar:${user}`;
const apiKeyKey = (user: string) => `${NS}:anahtar:${user}`;
const PEOPLE = `${NS}:kisiler`;
const SESSION = `${NS}:oturum`;

export interface Person {
  name: string;
  salt: string;
  hash: string;
}

function readJson(key: string): unknown {
  const s = localStorage.getItem(key);
  if (s === null) return null;
  try {
    return JSON.parse(s);
  } catch {
    return undefined;
  }
}

/** Bozuk kayıt sayfayı çökertmez: sağlam kutular kurtarılır, kayıt yedeklenir. */
export function loadWall(user: string): { boxes: Box[]; dropped: number } {
  const raw = readJson(wallKey(user));
  if (raw === null) return { boxes: [], dropped: 0 };
  const list = (raw as { boxes?: unknown } | undefined)?.boxes;
  const boxes: Box[] = [];
  let dropped = Array.isArray(list) ? 0 : 1;
  for (const item of Array.isArray(list) ? list : []) {
    const b = BoxSchema.safeParse(item);
    if (b.success) boxes.push(b.data);
    else dropped++;
  }
  if (dropped) localStorage.setItem(`${wallKey(user)}:yedek`, localStorage.getItem(wallKey(user))!);
  return { boxes, dropped };
}

export function saveWall(user: string, boxes: Box[]): boolean {
  try {
    localStorage.setItem(wallKey(user), JSON.stringify({ v: 1, boxes }));
    return true;
  } catch {
    return false;
  }
}

const keepKey = (user: string) => `${NS}:kalsin:${user}`;
/** "Kalsın" denen kutular: duvar bunları bir daha indirmeyi önermez. */
export const loadKept = (user: string): string[] => {
  const v = readJson(keepKey(user));
  return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
};
export const saveKept = (user: string, ids: string[]) => localStorage.setItem(keepKey(user), JSON.stringify(ids.slice(-200)));

export const loadApiKey = (user: string) => localStorage.getItem(apiKeyKey(user)) ?? '';
export const saveApiKey = (user: string, key: string) =>
  key ? localStorage.setItem(apiKeyKey(user), key) : localStorage.removeItem(apiKeyKey(user));

const people = () => (readJson(PEOPLE) ?? {}) as Record<string, Person>;
export const userId = (name: string) => name.trim().toLocaleLowerCase('tr');
export const personExists = (name: string) => Object.hasOwn(people(), userId(name));

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

async function hashPassword(password: string, salt: string): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 150_000 }, k, 256));
}

export interface Session {
  id: string;
  name: string;
}

/** Ad kayıtlıysa parolayı denetler, değilse yeni duvar açar. */
export async function signIn(name: string, password: string): Promise<Session | null> {
  const id = userId(name);
  const all = people();
  const known = Object.hasOwn(all, id) ? all[id] : undefined;
  if (known) {
    if ((await hashPassword(password, known.salt)) !== known.hash) return null;
  } else {
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    all[id] = { name: name.trim(), salt, hash: await hashPassword(password, salt) };
    localStorage.setItem(PEOPLE, JSON.stringify(all));
  }
  localStorage.setItem(SESSION, id);
  return { id, name: all[id]!.name };
}

export function currentSession(): Session | null {
  const id = localStorage.getItem(SESSION);
  const p = id ? people()[id] : undefined;
  return id && p ? { id, name: p.name } : null;
}
export const signOut = () => localStorage.removeItem(SESSION);
