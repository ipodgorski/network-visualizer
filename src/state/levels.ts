/**
 * Poziomy trudności zgłoszeń: 1 – podstawy, 2 – średni, 3 – trudny.
 * Poziom 2 odblokowuje się po rozwiązaniu 5 różnych zgłoszeń z poziomu 1, poziom 3 – po 5 różnych z poziomu 2.
 * Można to pominąć przełącznikiem „Wszystkie poziomy” (np. żeby obejrzeć całość).
 */
import { create } from 'zustand';
import { tickets } from '../data/tickets';
import type { Ticket } from '../types';
import { loadJson, saveJson } from './ticketPick';

export const UNLOCK_AT = 5;
const KEY = 'helpdesk-unlock-all';

export const levelOf = (t: Ticket) => t.level ?? 1;

/** Ile różnych zgłoszeń z danego poziomu rozwiązano. */
export const solvedAt = (solved: Record<string, number>, lvl: number) => tickets.filter((t) => levelOf(t) === lvl && (solved[t.id] ?? 0) > 0).length;

export function unlockedLevel(solved: Record<string, number>): 1 | 2 | 3 {
  if (solvedAt(solved, 1) < UNLOCK_AT) return 1;
  if (solvedAt(solved, 2) < UNLOCK_AT) return 2;
  return 3;
}

export const isUnlocked = (t: Ticket, solved: Record<string, number>, all: boolean) => all || levelOf(t) <= unlockedLevel(solved);

/** Zgłoszenia, które można wylosować. */
export const availableTickets = (solved: Record<string, number>, all = useLevels.getState().unlockAll) => tickets.filter((t) => isUnlocked(t, solved, all));

interface LevelState {
  unlockAll: boolean;
  setUnlockAll: (v: boolean) => void;
}

export const useLevels = create<LevelState>((set) => ({
  unlockAll: loadJson(KEY, false),
  setUnlockAll: (unlockAll) => {
    saveJson(KEY, unlockAll);
    set({ unlockAll });
  },
}));
