/**
 * Eksport i import postępów (plik JSON) – żeby przenieść naukę na inny komputer albo przeglądarkę.
 * Postępy są tylko w localStorage, więc plik to jedyna „kopia zapasowa”.
 * Import ŁĄCZY dane z obecnymi (nic nie ginie): bierze lepszy wynik, większą liczbę rozwiązań i sumę historii.
 */
import { tickets } from '../data/tickets';
import type { TicketCategory } from '../types';
import { useHelpdesk, type BestResult } from './helpdeskStore';
import { useHistory, type HistoryEntry, type ShiftRecord } from './historyStore';
import { useLevels } from './levels';
import { saveJson } from './ticketPick';

export const PROGRESS_APP = 'network-visualizer';
export const PROGRESS_VERSION = 1;
const MAX_HISTORY = 300;
const MAX_SHIFTS = 50;

type Best = Record<string, BestResult>;

export interface ProgressFile {
  app: typeof PROGRESS_APP;
  version: number;
  exportedAt: string;
  solved: Record<string, number>;
  best: Best;
  history: HistoryEntry[];
  shifts: ShiftRecord[];
  settings: { explain: boolean; unlockAll: boolean };
}

export function exportProgress(now = new Date()): ProgressFile {
  const hd = useHelpdesk.getState();
  const h = useHistory.getState();
  return {
    app: PROGRESS_APP,
    version: PROGRESS_VERSION,
    exportedAt: now.toISOString(),
    solved: hd.solved,
    best: hd.best,
    history: h.entries,
    shifts: h.shifts,
    settings: { explain: hd.explain, unlockAll: useLevels.getState().unlockAll },
  };
}

export const progressFileName = (now = new Date()) => `helpdesk-postepy-${now.toISOString().slice(0, 10)}.json`;

// ───────────── walidacja (plik może pochodzić skądkolwiek) ─────────────
const known = new Set(tickets.map((t) => t.id));
const CATEGORIES = new Set<TicketCategory>(tickets.map((t) => t.category));
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, min = 0, max = Number.MAX_SAFE_INTEGER) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

function cleanEntry(v: unknown): HistoryEntry | null {
  if (!isObj(v)) return null;
  const { at, ticketId, variantId, category, score, timeMs, hints, wrongFixes, satisfaction, mode, slaMet } = v;
  if (!num(at) || typeof ticketId !== 'string' || !known.has(ticketId) || typeof variantId !== 'string') return null;
  if (!CATEGORIES.has(category as TicketCategory) || !num(score, 0, 100) || !num(timeMs) || !num(hints) || !num(wrongFixes) || !num(satisfaction, 0, 5)) return null;
  if (mode !== 'practice' && mode !== 'learn' && mode !== 'timed') return null;
  return { at, ticketId, variantId, category: category as TicketCategory, score, timeMs, hints, wrongFixes, satisfaction, mode, ...(typeof slaMet === 'boolean' ? { slaMet } : {}) } as HistoryEntry;
}

function cleanShift(v: unknown): ShiftRecord | null {
  if (!isObj(v)) return null;
  const { at, mode, solved, received, slaMet, avgScore, avgSatisfaction } = v;
  if (!num(at) || (mode !== 'learn' && mode !== 'timed') || !num(solved) || !num(received) || !num(slaMet) || !num(avgScore, 0, 100) || !num(avgSatisfaction, 0, 5)) return null;
  return { at, mode, solved, received, slaMet, avgScore, avgSatisfaction } as ShiftRecord;
}

export type ParseResult = { ok: true; data: ProgressFile; skipped: number } | { ok: false; error: 'json' | 'format' | 'version' };

export function parseProgress(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'json' };
  }
  if (!isObj(raw) || raw.app !== PROGRESS_APP) return { ok: false, error: 'format' };
  if (!num(raw.version) || (raw.version as number) > PROGRESS_VERSION) return { ok: false, error: 'version' };
  let skipped = 0;
  const solved: Record<string, number> = {};
  if (isObj(raw.solved))
    for (const [id, n] of Object.entries(raw.solved)) {
      if (known.has(id) && num(n, 1)) solved[id] = Math.floor(n as number);
      else skipped++;
    }
  const best: Best = {};
  if (isObj(raw.best))
    for (const [id, b] of Object.entries(raw.best)) {
      if (known.has(id) && isObj(b) && num(b.score, 0, 100) && num(b.timeMs)) best[id] = { score: b.score as number, timeMs: b.timeMs as number, commands: num(b.commands) ? (b.commands as number) : 0 };
      else skipped++;
    }
  const history = (Array.isArray(raw.history) ? raw.history : []).map(cleanEntry);
  const shifts = (Array.isArray(raw.shifts) ? raw.shifts : []).map(cleanShift);
  skipped += history.filter((x) => !x).length + shifts.filter((x) => !x).length;
  const settings = isObj(raw.settings) ? raw.settings : {};
  return {
    ok: true,
    skipped,
    data: {
      app: PROGRESS_APP,
      version: PROGRESS_VERSION,
      exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : '',
      solved,
      best,
      history: history.filter((x): x is HistoryEntry => !!x),
      shifts: shifts.filter((x): x is ShiftRecord => !!x),
      settings: { explain: settings.explain !== false, unlockAll: settings.unlockAll === true },
    },
  };
}

/** Łączenie dwóch zestawów postępów – czysta funkcja (testowana). */
export function mergeProgress(cur: Pick<ProgressFile, 'solved' | 'best' | 'history' | 'shifts'>, inc: Pick<ProgressFile, 'solved' | 'best' | 'history' | 'shifts'>) {
  const solved = { ...cur.solved };
  for (const [id, n] of Object.entries(inc.solved)) solved[id] = Math.max(solved[id] ?? 0, n);
  const best = { ...cur.best };
  for (const [id, b] of Object.entries(inc.best)) {
    const c = best[id];
    if (!c || b.score > c.score || (b.score === c.score && b.timeMs < c.timeMs)) best[id] = b;
  }
  const key = (e: HistoryEntry) => `${e.at}|${e.ticketId}`;
  const seen = new Set(cur.history.map(key));
  const history = [...cur.history, ...inc.history.filter((e) => !seen.has(key(e)))].sort((a, b) => b.at - a.at).slice(0, MAX_HISTORY);
  const seenShift = new Set(cur.shifts.map((s) => s.at));
  const shifts = [...cur.shifts, ...inc.shifts.filter((s) => !seenShift.has(s.at))].sort((a, b) => b.at - a.at).slice(0, MAX_SHIFTS);
  return { solved, best, history, shifts };
}

/** Wczytanie pliku do aplikacji (łączy z obecnymi postępami i zapisuje w przeglądarce). */
export function importProgress(data: ProgressFile) {
  const hd = useHelpdesk.getState();
  const h = useHistory.getState();
  const m = mergeProgress({ solved: hd.solved, best: hd.best, history: h.entries, shifts: h.shifts }, data);
  saveJson('helpdesk-solved', m.solved);
  saveJson('helpdesk-best', m.best);
  saveJson('helpdesk-history', m.history);
  saveJson('helpdesk-shifts', m.shifts);
  useHelpdesk.setState({ solved: m.solved, best: m.best });
  useHistory.setState({ entries: m.history, shifts: m.shifts });
  if (data.settings.unlockAll) useLevels.getState().setUnlockAll(true);
  return { tickets: Object.keys(m.solved).length, entries: m.history.length };
}
