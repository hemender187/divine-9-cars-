import { useSyncExternalStore } from 'react';

// Small per-device lists kept in localStorage: cars to compare and recently viewed cars.
const listeners = new Set<() => void>();
const cache = new Map<string, string[]>();

function read(key: string): string[] {
  if (!cache.has(key)) {
    let v: string[] = [];
    try { const raw = localStorage.getItem(key); const p = raw ? JSON.parse(raw) : []; if (Array.isArray(p)) v = p.filter((x) => typeof x === 'string'); } catch { /* ignore */ }
    cache.set(key, v);
  }
  return cache.get(key)!;
}
function write(key: string, v: string[]) {
  cache.set(key, v);
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* ignore */ }
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; }

export const COMPARE_MAX = 3;
const COMPARE = 'd9.compare';
const RECENT = 'd9.recent';

export function useCompare() { return useSyncExternalStore(subscribe, () => read(COMPARE)); }
export function useRecent() { return useSyncExternalStore(subscribe, () => read(RECENT)); }

/** Adds/removes a car from the compare list. Returns false when the list is already full. */
export function toggleCompare(id: string): boolean {
  const cur = read(COMPARE);
  if (cur.includes(id)) { write(COMPARE, cur.filter((x) => x !== id)); return true; }
  if (cur.length >= COMPARE_MAX) return false;
  write(COMPARE, [...cur, id]);
  return true;
}
export function clearCompare() { write(COMPARE, []); }
export function addRecent(id: string) { write(RECENT, [id, ...read(RECENT).filter((x) => x !== id)].slice(0, 12)); }
