/**
 * Stan trybu Help Desk: aktywne zgłoszenie, wylosowany wariant awarii, terminal, liczniki i wyniki.
 * Najlepsze wyniki zapisywane są w localStorage.
 */
import { create } from 'zustand';
import { activeDirectory } from '../data/activeDirectory';
import { tickets } from '../data/tickets';
import { topology } from '../data/topology';
import { deriveAd } from '../engine/ad';
import { deriveTopology } from '../engine/network';
import { execute, prompt, type Line, type TermSession } from '../engine/terminal';
import type { Fault, Scenario, Ticket, TicketCategory, TicketVariant } from '../types';
import { useScenario } from './scenarioStore';
import { CLOSINGS, GENERIC_QUESTIONS, GREETINGS, NUDGES, NUDGE_REPLIES, PATIENCE, STILL_BROKEN, personaOf, politeForm, satisfactionStars, startPatience } from '../data/callers';
import type { LocalizedText } from '../types';
import { useHistory } from './historyStore';
import { useShift } from './shiftStore';
import { loadJson, pickWeighted, saveJson } from './ticketPick';
import { useUi } from './uiStore';

export type Phase = 'inbox' | 'diagnosing' | 'verifying' | 'summary';

export interface TermEntry {
  prompt?: string;
  input?: string;
  lines: Line[];
}

export interface ChatMsg {
  from: 'tech' | 'user' | 'system';
  text: LocalizedText;
}

export interface BestResult {
  score: number;
  timeMs: number;
  commands: number;
}

interface HelpdeskState {
  active: boolean;
  phase: Phase;
  ticketId: string | null;
  variantId: string | null;
  startedAt: number;
  endedAt: number;
  commands: string[];
  hintsShown: number;
  wrongFixes: string[];
  lastFeedback: { fixId: string; ok: boolean } | null;
  /** Dodatkowe awarie z sesji (np. ipconfig /release). */
  sessionFaults: Fault[];
  term: TermEntry[];
  session: TermSession;
  best: Record<string, BestResult>;
  /** Ile razy rozwiązano każde zgłoszenie – rozwiązane losują się rzadziej. */
  solved: Record<string, number>;
  /** Zadane pytania (indeksy) i wykonane sprawdzenia na miejscu (id). */
  asked: number[];
  checked: string[];
  consoleTab: 'terminal' | 'aduc' | 'desktop';
  filter: TicketCategory | 'all';
  /** Rozmowa z użytkownikiem. */
  chat: ChatMsg[];
  patience: number;
  greeted: boolean;
  genericAsked: string[];
  nudgesShown: number;
  nudgePending: boolean;
  /** Wybrane zakończenie rozmowy (indeks CLOSINGS) – po nim liczymy zadowolenie. */
  closing: number | null;

  setConsoleTab: (t: 'terminal' | 'aduc' | 'desktop') => void;
  greet: (i: number) => void;
  askGeneric: (id: string) => void;
  answerNudge: (i: number) => void;
  /** Spadek cierpliwości z upływem czasu (tylko „Dzień pracy”). */
  decay: (points: number) => void;
  closeCall: (i: number) => void;
  setFilter: (f: TicketCategory | 'all') => void;
  /** Losuje zgłoszenie (z bieżącego filtra), z mniejszą szansą na już rozwiązane. */
  openRandom: () => void;
  ask: (i: number) => void;
  check: (id: string) => void;
  enter: () => void;
  exit: () => void;
  openTicket: (id: string, variantId?: string, patienceAdj?: number) => void;
  backToInbox: () => void;
  run: (line: string) => void;
  showHint: () => void;
  applyFix: (fixId: string) => void;
  finishVerification: () => void;
}

export { ticketWeight, pickWeighted } from './ticketPick';

export const getTicket = (id: string | null): Ticket | undefined => tickets.find((t) => t.id === id);
/** Na którym komputerze i jako kto działa terminal dla danego zgłoszenia. */
export const terminalOf = (t: Ticket) => t.terminalFrom ?? t.reporter;

export const getVariant = (t: Ticket | undefined, id: string | null): TicketVariant | undefined => t?.variants.find((v) => v.id === id);

/** Awarie aktywne teraz (do topologii): wariant zgłoszenia + skutki poleceń w sesji. */
export function activeFaults(s: Pick<HelpdeskState, 'phase' | 'ticketId' | 'variantId' | 'sessionFaults'>): Fault[] {
  if (s.phase !== 'diagnosing') return [];
  return [...(getVariant(getTicket(s.ticketId), s.variantId)?.faults ?? []), ...s.sessionFaults];
}

/** Wynik: kary za podpowiedzi, błędne naprawy i „błądzenie” w terminalu. */
export function computeScore(s: Pick<HelpdeskState, 'hintsShown' | 'wrongFixes' | 'commands'> & { checked?: string[] }, ideal: number): number {
  const extra = Math.max(0, s.commands.length + (s.checked?.length ?? 0) - ideal - 4);
  return Math.max(10, 100 - s.hintsShown * 10 - s.wrongFixes.length * 15 - extra * 2);
}

const banner = (t: Ticket): TermEntry => {
  const en = useUi.getState().lang === 'en';
  return {
  lines: [
    { text: 'Windows PowerShell', tone: 'muted' },
    { text: 'Copyright (C) Microsoft Corporation. All rights reserved.', tone: 'muted' },
    { text: '' },
    {
      text: en
        ? t.terminalFrom
          ? `Cannot connect to ${t.reporter.device} remotely – you are working from the technician's workstation ${t.terminalFrom.device}.`
          : `Remote session: ${t.reporter.device} (FIRMA\\${t.reporter.user}). RSAT (Get-AD…, Get-Service) and ssh run from the technician's workstation.`
        : t.terminalFrom
          ? `Nie da się połączyć zdalnie z ${t.reporter.device} – pracujesz ze stacji technika ${t.terminalFrom.device}.`
          : `Zdalna sesja: ${t.reporter.device} (FIRMA\\${t.reporter.user}). RSAT (Get-AD…, Get-Service) i ssh działają ze stacji technika.`,
      tone: 'muted',
    },
    { text: en ? "Type 'help' for commands. Tab completes, ↑↓ browse history." : "Wpisz 'help', aby zobaczyć polecenia. Tab uzupełnia, strzałki ↑↓ przewijają historię.", tone: 'muted' },
  ],
  };
};

export const useHelpdesk = create<HelpdeskState>((set, get) => ({
  active: false,
  phase: 'inbox',
  ticketId: null,
  variantId: null,
  startedAt: 0,
  endedAt: 0,
  commands: [],
  hintsShown: 0,
  wrongFixes: [],
  lastFeedback: null,
  sessionFaults: [],
  term: [],
  session: { mapped: {} },
  best: loadJson('helpdesk-best', {}),
  solved: loadJson('helpdesk-solved', {}),
  chat: [],
  patience: 80,
  greeted: false,
  genericAsked: [],
  nudgesShown: 0,
  nudgePending: false,
  closing: null,
  asked: [],
  checked: [],
  consoleTab: 'terminal',
  filter: 'all',

  setConsoleTab: (consoleTab) => set({ consoleTab }),
  setFilter: (filter) => set({ filter }),
  openRandom: () => {
    const s = get();
    const list = tickets.filter((t) => s.filter === 'all' || t.category === s.filter);
    const t = pickWeighted(list, s.solved, s.ticketId);
    useShift.getState().setCurrent(null);
    if (t) get().openTicket(t.id);
  },
  ask: (i) => {
    const s = get();
    const t = getTicket(s.ticketId);
    const q = t?.questions?.[i];
    if (!q || s.asked.includes(i)) return;
    set({ asked: [...s.asked, i], chat: [...s.chat, { from: 'tech', text: q.q }, { from: 'user', text: q.aByVariant?.[s.variantId ?? ''] ?? q.a }] });
    get().decay(PATIENCE.ticketQuestion);
  },
  greet: (i) => {
    const s = get();
    const g = GREETINGS[i];
    if (!g || s.greeted) return;
    set({ greeted: true, chat: [...s.chat, { from: 'tech', text: g.label }, { from: 'user', text: g.reply }] });
    get().decay(-g.delta);
  },
  askGeneric: (id) => {
    const s = get();
    const t = getTicket(s.ticketId);
    const g = GENERIC_QUESTIONS.find((x) => x.id === id);
    if (!t || !g || s.genericAsked.includes(id)) return;
    const p = personaOf(t.reporter.user);
    const a = g.answer(p, t.category);
    const q = { pl: politeForm(g.q.pl, p), en: g.q.en };
    set({ genericAsked: [...s.genericAsked, id], chat: [...s.chat, { from: 'tech', text: q }, { from: 'user', text: { pl: politeForm(a.pl, p), en: a.en } }] });
    get().decay(PATIENCE.genericQuestion);
  },
  answerNudge: (i) => {
    const s = get();
    const r = NUDGE_REPLIES[i];
    if (!r || !s.nudgePending) return;
    set({ nudgePending: false, chat: [...s.chat, { from: 'tech', text: r.label }, { from: 'user', text: r.reply }] });
    get().decay(-r.delta);
  },
  decay: (points) => {
    const s = get();
    if (s.phase !== 'diagnosing') return;
    const patience = Math.max(0, Math.min(100, s.patience - points));
    const threshold = [50, 25][s.nudgesShown];
    if (points > 0 && threshold !== undefined && patience < threshold && !s.nudgePending) {
      set({ patience, nudgesShown: s.nudgesShown + 1, nudgePending: true, chat: [...s.chat, { from: 'user', text: NUDGES[s.nudgesShown] }] });
      return;
    }
    set({ patience });
  },
  closeCall: (i) => {
    const s = get();
    const t = getTicket(s.ticketId);
    const v = getVariant(t, s.variantId);
    const c = CLOSINGS[i];
    if (!t || !v || !c || s.closing !== null) return;
    const shift = useShift.getState();
    const score = computeScore(s, v.idealPath.length);
    let patience = Math.max(0, Math.min(100, s.patience + c.delta));
    const inShift = shift.mode !== null && shift.currentUid !== null;
    const cur = inShift ? shift.queue.find((q) => q.uid === shift.currentUid) : undefined;
    const late = !!cur && cur.deadline !== null && shift.minutes > cur.deadline;
    if (late) patience = Math.max(0, patience - 20);
    const satisfaction = satisfactionStars(patience);
    const res = inShift ? shift.complete(score, satisfaction, s.solved) : null;
    useHistory.getState().add({
      at: Date.now(),
      ticketId: t.id,
      variantId: v.id,
      category: t.category,
      score,
      timeMs: s.endedAt - s.startedAt,
      hints: s.hintsShown,
      wrongFixes: s.wrongFixes.length,
      satisfaction,
      mode: inShift ? shift.mode! : 'practice',
      slaMet: res?.slaMet,
    });
    set({ closing: i, patience, chat: [...s.chat, { from: 'tech', text: c.label }, { from: 'user', text: c.reply }] });
  },
  check: (id) => set((s) => (s.checked.includes(id) ? {} : { checked: [...s.checked, id] })),

  enter: () => {
    useScenario.getState().close();
    set({ active: true, phase: 'inbox', ticketId: null });
  },
  exit: () => {
    useScenario.getState().close();
    useShift.getState().close();
    set({ active: false, phase: 'inbox', ticketId: null, sessionFaults: [] });
  },
  openTicket: (id, variantId, patienceAdj = 0) => {
    const t = getTicket(id);
    if (!t) return;
    // Losowanie wariantu – to samo zgłoszenie może mieć różne przyczyny
    const v = t.variants.find((x) => x.id === variantId) ?? t.variants[Math.floor(Math.random() * t.variants.length)];
    useScenario.getState().close();
    set({
      phase: 'diagnosing',
      ticketId: id,
      variantId: v.id,
      startedAt: Date.now(),
      endedAt: 0,
      commands: [],
      hintsShown: 0,
      wrongFixes: [],
      lastFeedback: null,
      sessionFaults: [],
      term: [banner(t)],
      session: { mapped: {} },
      asked: [],
      checked: [],
      consoleTab: 'terminal',
      chat: [],
      patience: Math.max(20, startPatience(t.reporter.user, t.priority) - patienceAdj),
      greeted: false,
      genericAsked: [],
      nudgesShown: 0,
      nudgePending: false,
      closing: null,
    });
  },
  backToInbox: () => {
    useScenario.getState().close();
    set({ phase: 'inbox', ticketId: null, sessionFaults: [] });
  },
  run: (line) => {
    const s = get();
    const t = getTicket(s.ticketId);
    if (!t || s.phase !== 'diagnosing') return;
    const faults = activeFaults(s);
    const ctx = {
      topo: deriveTopology(topology, faults),
      ad: deriveAd(activeDirectory, faults),
      host: terminalOf(t).device,
      user: terminalOf(t).user,
      session: s.session,
      lang: useUi.getState().lang,
    };
    const p = prompt(ctx);
    const res = execute(line, ctx);
    const e = res.effects ?? {};
    let session = s.session;
    let sessionFaults = s.sessionFaults;
    if (e.ssh !== undefined) session = { ...session, ssh: e.ssh ?? undefined };
    if (e.map) session = { ...session, mapped: { ...session.mapped, [e.map.drive]: e.map.unc } };
    if (e.release) sessionFaults = [...sessionFaults, { type: 'noIp', device: t.reporter.device }];
    if (e.renewed) sessionFaults = sessionFaults.filter((f) => !(f.type === 'noIp' && f.device === t.reporter.device));
    set({
      term: e.clear ? [] : [...s.term, { prompt: p, input: line, lines: res.lines }],
      commands: line.trim() ? [...s.commands, line.trim()] : s.commands,
      session,
      sessionFaults,
    });
  },
  showHint: () => set((s) => ({ hintsShown: Math.min(s.hintsShown + 1, getTicket(s.ticketId)?.hints.length ?? 0) })),
  applyFix: (fixId) => {
    const s = get();
    const t = getTicket(s.ticketId);
    const v = getVariant(t, s.variantId);
    if (!t || !v || s.phase !== 'diagnosing') return;
    if (fixId !== v.correctFix) {
      set({ wrongFixes: [...s.wrongFixes, fixId], lastFeedback: { fixId, ok: false }, chat: [...s.chat, { from: 'user', text: STILL_BROKEN[Math.min(s.wrongFixes.length, STILL_BROKEN.length - 1)] }] });
      get().decay(PATIENCE.wrongFix);
      return;
    }
    // Naprawa poprawna: awaria znika, odtwarzamy scenariusz pokazujący, że wszystko działa
    set({ phase: 'verifying', endedAt: Date.now(), lastFeedback: { fixId, ok: true }, sessionFaults: [] });
    // Zgłoszenia „przy biurku” (monitor, mysz…) nie mają czego pokazywać na mapie – od razu podsumowanie
    if (!t.verify) {
      get().finishVerification();
      return;
    }
    const sc = useScenario.getState();
    sc.setInlineScenario(typeof t.verify === 'string' ? null : (t.verify as Scenario));
    sc.open(typeof t.verify === 'string' ? t.verify : t.verify.id);
  },
  finishVerification: () => {
    const s = get();
    const t = getTicket(s.ticketId);
    const v = getVariant(t, s.variantId);
    if (!t || !v) return;
    const score = computeScore(s, v.idealPath.length);
    const prev = s.best[t.id];
    const result = { score, timeMs: s.endedAt - s.startedAt, commands: s.commands.length };
    const best = !prev || score > prev.score || (score === prev.score && result.timeMs < prev.timeMs) ? { ...s.best, [t.id]: result } : s.best;
    saveJson('helpdesk-best', best);
    const solved = { ...s.solved, [t.id]: (s.solved[t.id] ?? 0) + 1 };
    saveJson('helpdesk-solved', solved);
    useScenario.getState().close();
    set({ phase: 'summary', best, solved });
  },
}));
