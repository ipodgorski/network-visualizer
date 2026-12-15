/** Losowanie zgłoszeń z wagami: już rozwiązane trafiają się rzadziej. */
import type { Ticket } from '../types';

/** Waga losowania: nowe zgłoszenie 1, rozwiązane raz 1/3, dwa razy 1/5… */
export const ticketWeight = (solvedCount: number) => 1 / (1 + 2 * solvedCount);

export function pickWeighted(list: Ticket[], solved: Record<string, number>, exclude: string | string[] | null, rnd = Math.random()): Ticket | undefined {
  const ex = exclude === null ? [] : Array.isArray(exclude) ? exclude : [exclude];
  const filtered = list.filter((t) => !ex.includes(t.id));
  const pool = filtered.length ? filtered : list;
  const total = pool.reduce((sum, t) => sum + ticketWeight(solved[t.id] ?? 0), 0);
  let r = rnd * total;
  for (const t of pool) {
    r -= ticketWeight(solved[t.id] ?? 0);
    if (r <= 0) return t;
  }
  return pool.at(-1);
}

export const loadJson = <T,>(key: string, fallback: T): T => {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    return (JSON.parse(localStorage.getItem(key) ?? '') as T) ?? fallback;
  } catch {
    return fallback;
  }
};

export const saveJson = (key: string, value: unknown) => {
  if (typeof localStorage !== 'undefined') localStorage.setItem(key, JSON.stringify(value));
};
