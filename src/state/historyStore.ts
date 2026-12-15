/**
 * Historia rozwiązanych zgłoszeń i dni pracy – do ekranu „Moje postępy”.
 * Zapisywana w localStorage przeglądarki (bez serwera).
 */
import { create } from 'zustand';
import type { TicketCategory } from '../types';
import { loadJson, saveJson } from './ticketPick';

export type PlayMode = 'practice' | 'learn' | 'timed';

export interface HistoryEntry {
  at: number;
  ticketId: string;
  variantId: string;
  category: TicketCategory;
  score: number;
  timeMs: number;
  hints: number;
  wrongFixes: number;
  /** Zadowolenie użytkownika 1–5. */
  satisfaction: number;
  mode: PlayMode;
  /** Czy zmieszczono się w czasie (tylko „Dzień pracy”). */
  slaMet?: boolean;
}

export interface ShiftRecord {
  at: number;
  mode: 'learn' | 'timed';
  solved: number;
  received: number;
  slaMet: number;
  avgScore: number;
  avgSatisfaction: number;
}

interface HistoryState {
  entries: HistoryEntry[];
  shifts: ShiftRecord[];
  statsOpen: boolean;
  add: (e: HistoryEntry) => void;
  addShift: (s: ShiftRecord) => void;
  clear: () => void;
  setStatsOpen: (open: boolean) => void;
}

const MAX = 300;

export const useHistory = create<HistoryState>((set) => ({
  entries: loadJson<HistoryEntry[]>('helpdesk-history', []),
  shifts: loadJson<ShiftRecord[]>('helpdesk-shifts', []),
  statsOpen: false,
  add: (e) =>
    set((s) => {
      const entries = [e, ...s.entries].slice(0, MAX);
      saveJson('helpdesk-history', entries);
      return { entries };
    }),
  addShift: (r) =>
    set((s) => {
      const shifts = [r, ...s.shifts].slice(0, 50);
      saveJson('helpdesk-shifts', shifts);
      return { shifts };
    }),
  clear: () => {
    saveJson('helpdesk-history', []);
    saveJson('helpdesk-shifts', []);
    set({ entries: [], shifts: [] });
  },
  setStatsOpen: (statsOpen) => set({ statsOpen }),
}));

/** Statystyki zbiorcze – czysta funkcja (testowana). */
export function summarize(entries: HistoryEntry[]) {
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);
  const byCategory = new Map<TicketCategory, HistoryEntry[]>();
  entries.forEach((e) => byCategory.set(e.category, [...(byCategory.get(e.category) ?? []), e]));
  const recent = entries.slice(0, 10);
  const older = entries.slice(10, 20);
  return {
    total: entries.length,
    unique: new Set(entries.map((e) => e.ticketId)).size,
    avgScore: avg(entries.map((e) => e.score)),
    avgSatisfaction: entries.length ? Math.round((entries.reduce((a, e) => a + e.satisfaction, 0) / entries.length) * 10) / 10 : 0,
    noHint: entries.filter((e) => e.hints === 0 && e.wrongFixes === 0).length,
    /** Trend: średni wynik ostatnich 10 vs poprzednich 10. */
    trend: older.length ? avg(recent.map((e) => e.score)) - avg(older.map((e) => e.score)) : null,
    categories: [...byCategory.entries()].map(([category, es]) => ({ category, count: es.length, avgScore: avg(es.map((e) => e.score)) })),
  };
}
