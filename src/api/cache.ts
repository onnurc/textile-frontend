/** Lightweight in-memory cache shared across API modules. */

interface Entry<T> { data: T; ts: number }
const store: Record<string, Entry<unknown>> = {};

export function memGet<T>(key: string, ttlMs: number): T | null {
  const e = store[key];
  if (e && Date.now() - e.ts < ttlMs) return e.data as T;
  return null;
}

export function memSet<T>(key: string, data: T): void {
  store[key] = { data, ts: Date.now() };
}

export function memDel(key: string): void {
  delete store[key];
}
