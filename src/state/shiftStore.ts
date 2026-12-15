/**
 * Dzień pracy na Help Desku: zgłoszenia przychodzą same w ciągu dnia, każde ma termin (SLA) zależny od priorytetu.
 *  - „Nauka”: bez zegara i terminów, w kolejce zawsze czekają 2–3 zgłoszenia.
 *  - „Dzień pracy”: zegar 8:00–16:00 (1 minuta w grze = 6 sekund), terminy i ponaglenia.
 * UPROSZCZENIE: SLA liczy czas do rozwiązania (w firmach zwykle osobno: czas reakcji i czas rozwiązania).
 */
import { create } from 'zustand';
import { QUICK_CALLS } from '../data/quickCalls';
import { tickets } from '../data/tickets';
import type { LocalizedText, Ticket } from '../types';
import { useHistory } from './historyStore';
import { pickWeighted } from './ticketPick';
import { pickCast } from '../engine/cast';
import { availableTickets } from './levels';

export type ShiftMode = 'learn' | 'timed';

/** Minuty gry na sekundę rzeczywistą: 10 s gry / 1 s = 1 minuta gry co 6 sekund. */
export const GAME_MIN_PER_SEC = 1 / 6;
export const DAY_START = 8 * 60;
export const DAY_LENGTH = 8 * 60;
/** Czas na rozwiązanie (minuty gry). */
export const SLA_MIN: Record<Ticket['priority'], number> = { high: 60, medium: 120, low: 240 };
const ARRIVAL = { min: 35, max: 70 };
/** Przerywające telefony: co ile minut gry (tylko w trakcie pracy nad zgłoszeniem). */
const INTERRUPT = { min: 45, max: 90 };
/** Ile minut gry kosztuje odebranie krótkiego telefonu. */
export const INTERRUPT_COST = 4;

export type InterruptChoice = 'answer-ok' | 'answer-wrong' | 'defer' | 'reject';

export interface ShiftTicket {
  uid: number;
  ticketId: string;
  variantId: string;
  /** Wylosowana osoba zgłaszająca. */
  castTo?: string;
  arrived: number;
  deadline: number | null;
  status: 'new' | 'open' | 'done';
  score?: number;
  satisfaction?: number;
  slaMet?: boolean;
  doneAt?: number;
}

interface ShiftState {
  mode: ShiftMode | null;
  /** Minuty od 8:00 (czas gry). */
  minutes: number;
  paused: boolean;
  queue: ShiftTicket[];
  nextArrival: number;
  currentUid: number | null;
  toast: { text: LocalizedText; id: number } | null;
  summaryOpen: boolean;
  /** Ułamek sekundy do naliczenia (tick co ~1 s). */
  lastReal: number;
  /** Dzwoni drugi telefon (id z QUICK_CALLS). */
  interrupt: string | null;
  nextInterrupt: number;
  calls: { ok: number; total: number };
  resolveInterrupt: (choice: InterruptChoice) => boolean;
  lastCall: string | null;

  start: (mode: ShiftMode, solved: Record<string, number>) => void;
  tick: (nowMs: number, solved: Record<string, number>) => void;
  togglePause: () => void;
  setCurrent: (uid: number | null) => void;
  complete: (score: number, satisfaction: number, solved: Record<string, number>) => { slaMet?: boolean } | null;
  endDay: () => void;
  close: () => void;
  dismissToast: () => void;
}

let uidSeq = 1;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

function draw(queue: ShiftTicket[], solved: Record<string, number>, at: number, mode: ShiftMode): ShiftTicket | null {
  const busy = queue.filter((q) => q.status !== 'done').map((q) => q.ticketId);
  const pool = availableTickets(solved);
  const t = pickWeighted(pool.length ? pool : tickets, solved, busy);
  if (!t) return null;
  const v = t.variants[Math.floor(Math.random() * t.variants.length)];
  return { uid: uidSeq++, ticketId: t.id, variantId: v.id, castTo: pickCast(t), arrived: at, deadline: mode === 'timed' ? at + SLA_MIN[t.priority] : null, status: 'new' };
}

export const fmtClock = (minutes: number) => {
  const m = Math.floor(DAY_START + minutes);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

export const useShift = create<ShiftState>((set, get) => ({
  mode: null,
  minutes: 0,
  paused: false,
  queue: [],
  nextArrival: 0,
  currentUid: null,
  toast: null,
  summaryOpen: false,
  lastReal: 0,
  interrupt: null,
  nextInterrupt: 0,
  calls: { ok: 0, total: 0 },
  lastCall: null,

  start: (mode, solved) => {
    const queue: ShiftTicket[] = [];
    for (let i = 0; i < (mode === 'learn' ? 3 : 2); i++) {
      const q = draw(queue, solved, 0, mode);
      if (q) queue.push(q);
    }
    set({ mode, minutes: 0, paused: false, queue, nextArrival: rand(ARRIVAL.min, ARRIVAL.max) * 0.5, currentUid: null, toast: null, summaryOpen: false, lastReal: Date.now(), interrupt: null, nextInterrupt: rand(20, 40), calls: { ok: 0, total: 0 } });
  },

  tick: (now, solved) => {
    const s = get();
    const dt = Math.min(5, (now - s.lastReal) / 1000);
    if (s.mode !== 'timed' || s.paused || s.summaryOpen) {
      set({ lastReal: now });
      return;
    }
    const minutes = s.minutes + dt * GAME_MIN_PER_SEC;
    let { queue, nextArrival } = s;
    let toast = s.toast;
    if (minutes >= nextArrival && nextArrival < DAY_LENGTH - 30) {
      const q = draw(queue, solved, nextArrival, 'timed');
      if (q) {
        queue = [...queue, q];
        const tk = tickets.find((x) => x.id === q.ticketId)!;
        toast = { text: { pl: `Nowe zgłoszenie: ${tk.subject.pl}`, en: `New ticket: ${tk.subject.en}` }, id: q.uid };
      }
      nextArrival += rand(ARRIVAL.min, ARRIVAL.max);
    }
    let { interrupt, nextInterrupt } = s;
    if (!interrupt && s.currentUid !== null && minutes >= nextInterrupt) {
      const pool = QUICK_CALLS.filter((c) => c.id !== s.lastCall);
      interrupt = pool[Math.floor(Math.random() * pool.length)].id;
      nextInterrupt = minutes + rand(INTERRUPT.min, INTERRUPT.max);
    }
    set({ minutes, queue, nextArrival, toast, lastReal: now, interrupt, nextInterrupt, lastCall: interrupt ?? s.lastCall });
  },

  resolveInterrupt: (choice) => {
    const s = get();
    const call = QUICK_CALLS.find((c) => c.id === s.interrupt);
    if (!call) return false;
    const ok = choice === 'answer-ok' || (choice === 'defer' && !call.urgent);
    const cost = choice === 'answer-ok' || choice === 'answer-wrong' ? INTERRUPT_COST : 1;
    set({ interrupt: null, minutes: s.minutes + cost, calls: { ok: s.calls.ok + (ok ? 1 : 0), total: s.calls.total + 1 } });
    return ok;
  },

  togglePause: () => set((s) => ({ paused: !s.paused, lastReal: Date.now() })),

  setCurrent: (uid) =>
    set((s) => ({
      currentUid: uid,
      queue: s.queue.map((q) => (q.uid === uid && q.status === 'new' ? { ...q, status: 'open' } : q)),
    })),

  complete: (score, satisfaction, solved) => {
    const s = get();
    if (!s.mode || s.currentUid === null) return null;
    const cur = s.queue.find((q) => q.uid === s.currentUid);
    if (!cur) return null;
    const slaMet = cur.deadline === null ? undefined : s.minutes <= cur.deadline;
    let queue = s.queue.map((q) => (q.uid === cur.uid ? { ...q, status: 'done' as const, score, satisfaction, slaMet, doneAt: s.minutes } : q));
    // Nauka: kolejka zawsze ma czekające zgłoszenia
    if (s.mode === 'learn' && queue.filter((q) => q.status !== 'done').length < 2) {
      const q = draw(queue, solved, s.minutes, 'learn');
      if (q) queue = [...queue, q];
    }
    set({ queue, currentUid: null });
    return { slaMet };
  },

  endDay: () => {
    const s = get();
    if (!s.mode) return;
    const done = s.queue.filter((q) => q.status === 'done');
    const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
    if (done.length) {
      useHistory.getState().addShift({
        at: Date.now(),
        mode: s.mode,
        solved: done.length,
        received: s.queue.length,
        slaMet: done.filter((q) => q.slaMet).length,
        avgScore: Math.round(avg(done.map((q) => q.score ?? 0))),
        avgSatisfaction: Math.round(avg(done.map((q) => q.satisfaction ?? 0)) * 10) / 10,
      });
    }
    set({ summaryOpen: true, paused: true });
  },

  close: () => set({ mode: null, queue: [], currentUid: null, summaryOpen: false, toast: null, interrupt: null }),
  dismissToast: () => set({ toast: null }),
}));

/** Ile minut zostało do terminu (ujemne = po terminie). */
export const minutesLeft = (q: ShiftTicket, now: number) => (q.deadline === null ? null : q.deadline - now);
