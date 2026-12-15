/** Losowanie zgłoszeń z wagami: już rozwiązane trafiają się rzadziej. */
import type { Ticket, TicketVariant } from '../types';

/** Waga losowania: nowe zgłoszenie 1, rozwiązane raz 1/3, dwa razy 1/5… */
export const ticketWeight = (solvedCount: number) => 1 / (1 + 2 * solvedCount);

/** Jak często trafia się wariant, który kończy się samą decyzją albo przekazaniem (bez pracy w narzędziach). */
export const DECISION_WEIGHT = 0.35;

/** Czy wariant wymaga pracy: zmiany w narzędziach (terminal, AD, pulpit…) albo czynności przy sprzęcie. */
export function handsOn(t: Ticket, v: TicketVariant): boolean {
  const f = t.fixes.find((x) => x.id === v.correctFix);
  return !!f && (!!f.actions?.length || f.via === 'desk' || f.via === 'rack');
}

/** Waga za rodzaj pracy: same decyzje/przekazania trafiają się rzadziej niż praca w terminalu, AD czy przy biurku. */
export function workWeight(t: Ticket): number {
  const share = t.variants.filter((v) => handsOn(t, v)).length / Math.max(1, t.variants.length);
  return DECISION_WEIGHT + (1 - DECISION_WEIGHT) * share;
}

export function pickWeighted(list: Ticket[], solved: Record<string, number>, exclude: string | string[] | null, rnd = Math.random()): Ticket | undefined {
  const ex = exclude === null ? [] : Array.isArray(exclude) ? exclude : [exclude];
  const filtered = list.filter((t) => !ex.includes(t.id));
  const pool = filtered.length ? filtered : list;
  const w = (t: Ticket) => ticketWeight(solved[t.id] ?? 0) * workWeight(t);
  const total = pool.reduce((sum, t) => sum + w(t), 0);
  let r = rnd * total;
  for (const t of pool) {
    r -= w(t);
    if (r <= 0) return t;
  }
  return pool.at(-1);
}

/** Losowanie wariantu: warianty z pracą w narzędziach częściej niż te kończące się samą decyzją. */
export function pickVariant(t: Ticket, rnd = Math.random()): TicketVariant {
  const w = (v: TicketVariant) => (handsOn(t, v) ? 1 : DECISION_WEIGHT);
  let r = rnd * t.variants.reduce((sum, v) => sum + w(v), 0);
  for (const v of t.variants) {
    r -= w(v);
    if (r <= 0) return v;
  }
  return t.variants[t.variants.length - 1];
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
