/**
 * Stan trybu Help Desk: aktywne zgłoszenie, wylosowany wariant awarii, terminal, liczniki i wyniki.
 * Najlepsze wyniki zapisywane są w localStorage.
 */
import { create } from 'zustand';
import { activeDirectory } from '../data/activeDirectory';
import { tickets } from '../data/tickets';
import { buildPlan, evaluatePlan, modelOrder, type PlanIssue } from '../engine/plan';
import { topology } from '../data/topology';
import { deriveAd } from '../engine/ad';
import { deriveTopology } from '../engine/network';
import { execute, prompt, type Line, type TermSession } from '../engine/terminal';
import type { Fault, Scenario, Ticket, TicketCategory, TicketVariant } from '../types';
import { useScenario } from './scenarioStore';
import { ASK_TEST, CLOSINGS, GENERIC_QUESTIONS, GREETINGS, IT_WORKS, NUDGES, NUDGE_REPLIES, PATIENCE, STILL_BROKEN, personaOf, politeForm, satisfactionStars, startPatience } from '../data/callers';
import type { LocalizedText } from '../types';
import { useHistory } from './historyStore';
import { useShift } from './shiftStore';
import { loadJson, pickWeighted, saveJson } from './ticketPick';
import { describeAction, isPartOfFix, matchFixes, sameAction } from '../engine/actions';
import { applySideEffect, blocksReporter, isIntended, markIntended, userReaction } from '../engine/sideEffects';
import { notePenalty, noteScore } from '../engine/notes';
import { castTicket, pickCast } from '../engine/cast';
import { helpFor } from '../data/cmdHelp';
import { availableTickets } from './levels';
import { GENERIC_CAUSES } from '../data/ticketMeta';
import { useUi } from './uiStore';

export type ConsoleTab = 'terminal' | 'desktop' | 'aduc' | 'portal' | 'kb';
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

export interface PlanState {
  /** building – układanie, accepted – plan gotowy (wykonywanie), skipped – pominięty. */
  status: 'building' | 'accepted' | 'skipped';
  order: string[];
  attempts: number;
  revealed: boolean;
  issues: PlanIssue[] | null;
  /** Kroki odhaczone ręcznie. */
  ticks: string[];
  /** Poziom podpowiedzi dla kroku (1 – po co, 2 – gdzie, 3 – jak dokładnie). */
  hints: Record<string, number>;
}

const freshPlan = (): PlanState => ({ status: 'building', order: [], attempts: 0, revealed: false, issues: null, ticks: [], hints: {} });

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
  /** Ostatnia wprowadzona naprawa i czy była właściwa – tylko do oceny, użytkownik tego nie widzi od razu. */
  lastFeedback: { fixId: string; ok: boolean } | null;
  /** Dodatkowe awarie z sesji (np. ipconfig /release) i skutki Twoich zmian „obok” naprawy. */
  sessionFaults: Fault[];
  /** Naprawy już wykonane (dobre i złe) – przyciski czynności się wyszarzają, ale bez oceny. */
  tried: string[];
  /** Właściwa naprawa jest już wprowadzona – czeka na sprawdzenie z użytkownikiem. */
  fixedPending: boolean;
  /** Od ostatniej próby coś zmieniono – można poprosić użytkownika o sprawdzenie. */
  awaitingTest: boolean;
  /** Ile razy użytkownik sprawdzał i dalej nie działało. */
  failedTests: number;
  /** Zmiany zostawione w systemie w chwili rozwiązania (do podsumowania). */
  leftovers: Fault[];
  /** Poproś użytkownika, żeby sprawdził, czy już działa – dopiero to mówi, czy naprawa pomogła. */
  askToTest: () => void;
  term: TermEntry[];
  session: TermSession;
  best: Record<string, BestResult>;
  /** Ile razy rozwiązano każde zgłoszenie – rozwiązane losują się rzadziej. */
  solved: Record<string, number>;
  /** Zadane pytania (indeksy) i wykonane sprawdzenia na miejscu (id). */
  asked: number[];
  checked: string[];
  consoleTab: ConsoleTab;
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
  /** Akcje wykonane w narzędziach (terminal, konsola AD, pulpit, portal, przy biurku). */
  actionsDone: string[];
  /** Zmiany, które nie miały związku ze zgłoszeniem. */
  extraActions: string[];
  /** Diagnoza: id przyczyny ('v:<wariant>', 'w:<n>', 'g:<n>') i kolejność opcji. */
  diagnosis: string | null;
  diagOptions: string[];
  diagChanges: number;
  /** Czy rozmówca potwierdził tożsamość (wymagane przy resecie hasła, odblokowaniu…). */
  identityVerified: boolean;
  /** Weryfikacja się nie udała (dzwoni oszust). */
  identityFailed: boolean;
  /** Notatka technika w zgłoszeniu. */
  note: string;
  setNote: (note: string) => void;
  /** Objaśnienia poleceń po polsku pod wynikiem (tryb nauki). */
  explain: boolean;
  setExplain: (v: boolean) => void;
  /** Polecenia już objaśnione w tym zgłoszeniu (żeby się nie powtarzać). */
  explained: string[];
  /** Błędy bezpieczeństwa / procedury (np. reset bez weryfikacji tożsamości). */
  mistakes: string[];
  /** Pokazana lista gotowych napraw (łatwiejszy tryb, kosztuje punkty). */
  easyMode: boolean;
  /** Wynik ostatniej akcji / naprawy (pokazywany w panelu). */
  lastMessage: Line[] | null;
  /** Rośnie, gdy ktoś próbuje coś zmienić bez diagnozy – panel „Diagnoza” wtedy się podświetla. */
  diagNudge: number;
  /** Tryb z przewodnikiem: najpierw plan działania, stopniowane podpowiedzi, bez gotowych napraw do klikania. */
  guided: boolean;
  setGuided: (on: boolean) => void;
  plan: PlanState;
  /** Narzędzia otwarte w tym zgłoszeniu (konsola AD, pulpit, portal) – liczą się jako sprawdzanie. */
  toolsOpened: ConsoleTab[];
  planAdd: (id: string) => void;
  planRemove: (id: string) => void;
  planClear: () => void;
  planSubmit: () => void;
  planReveal: () => void;
  planSkip: () => void;
  /** Wróć do układania planu (po pominięciu). */
  planBuild: () => void;
  planTick: (id: string) => void;
  planHint: (id: string) => void;

  setConsoleTab: (t: ConsoleTab) => void;
  greet: (i: number) => void;
  askGeneric: (id: string) => void;
  answerNudge: (i: number) => void;
  /** Spadek cierpliwości z upływem czasu (tylko „Dzień pracy”). */
  decay: (points: number) => void;
  closeCall: (i: number) => void;
  /** Akcja z narzędzia – zwraca linie do pokazania w terminalu / komunikat. */
  doAction: (action: string) => Line[];
  /** Próba wykonania naprawy (z panelu albo przez akcję). */
  tryFix: (fixId: string) => Line[];
  setDiagnosis: (id: string) => void;
  verifyIdentity: () => void;
  setEasyMode: (on: boolean) => void;
  setFilter: (f: TicketCategory | 'all') => void;
  /** Losuje zgłoszenie (z bieżącego filtra), z mniejszą szansą na już rozwiązane. */
  openRandom: () => void;
  ask: (i: number) => void;
  check: (id: string) => void;
  enter: () => void;
  exit: () => void;
  openTicket: (id: string, variantId?: string, patienceAdj?: number, castTo?: string) => void;
  /** Wylosowana osoba zgłaszająca (sAMAccountName) – null = jak w treści zgłoszenia. */
  castTo: string | null;
  backToInbox: () => void;
  run: (line: string) => void;
  showHint: () => void;
  applyFix: (fixId: string) => void;
  finishVerification: () => void;
}

export { ticketWeight, pickWeighted } from './ticketPick';

/**
 * Zgłoszenie po id – z podmienioną osobą, jeśli to otwarte zgłoszenie ma wylosowaną obsadę.
 * (useHelpdesk jest tworzony niżej; funkcja wywoływana jest dopiero po inicjalizacji modułu.)
 */
export const getTicket = (id: string | null): Ticket | undefined => {
  const base = tickets.find((t) => t.id === id);
  if (!base) return undefined;
  const s = useHelpdesk.getState();
  return s.ticketId === id ? castTicket(base, s.castTo) : base;
};
/** Na którym komputerze i jako kto działa terminal dla danego zgłoszenia. */
export const terminalOf = (t: Ticket) => t.terminalFrom ?? t.reporter;

export const getVariant = (t: Ticket | undefined, id: string | null): TicketVariant | undefined => t?.variants.find((v) => v.id === id);

/** Awarie aktywne teraz (do topologii): wariant zgłoszenia + skutki poleceń w sesji. */
export function activeFaults(s: Pick<HelpdeskState, 'phase' | 'ticketId' | 'variantId' | 'sessionFaults'> & { fixedPending?: boolean }): Fault[] {
  if (s.phase !== 'diagnosing') return [];
  // Po właściwej naprawie awaria znika od razu – możesz to sam sprawdzić poleceniem, zanim zapytasz użytkownika
  if (s.fixedPending) return s.sessionFaults;
  return [...(getVariant(getTicket(s.ticketId), s.variantId)?.faults ?? []), ...s.sessionFaults];
}

/** Opcje diagnozy: przyczyny ze wszystkich wariantów + błędne przyczyny, w losowej kolejności. */
export function buildDiagOptions(t: Ticket, rnd: () => number = Math.random): string[] {
  const ids = [...t.variants.map((v) => `v:${v.id}`), ...(t.wrongCauses ?? []).map((_, i) => `w:${i}`)];
  GENERIC_CAUSES[t.category].forEach((_, i) => ids.length < 4 && ids.push(`g:${i}`));
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

export function diagText(t: Ticket, id: string): LocalizedText {
  const [k, rest] = [id.slice(0, 1), id.slice(2)];
  if (k === 'v') return t.variants.find((v) => v.id === rest)?.inShort ?? { pl: '', en: '' };
  if (k === 'w') return t.wrongCauses?.[Number(rest)] ?? { pl: '', en: '' };
  return GENERIC_CAUSES[t.category][Number(rest)] ?? { pl: '', en: '' };
}

type ScoreInput = Pick<HelpdeskState, 'hintsShown' | 'wrongFixes' | 'commands' | 'checked' | 'diagnosis' | 'diagChanges' | 'mistakes' | 'easyMode' | 'extraActions' | 'variantId'> & { note?: string; leftovers?: Fault[] };

export interface ScoreItem {
  key: string;
  label: LocalizedText;
  delta: number;
}

/** Wynik z rozbiciem: co obniżyło punkty. Start 100, minimum 10. */
export function scoreBreakdown(s: ScoreInput, ideal: number): { total: number; items: ScoreItem[] } {
  const T = (pl: string, en: string): LocalizedText => ({ pl, en });
  const items: ScoreItem[] = [];
  const add = (key: string, label: LocalizedText, delta: number) => delta && items.push({ key, label, delta });
  add('hints', T(`Podpowiedzi (${s.hintsShown})`, `Hints (${s.hintsShown})`), -10 * s.hintsShown);
  add('wrong', T(`Błędne naprawy (${s.wrongFixes.length})`, `Wrong fixes (${s.wrongFixes.length})`), -15 * s.wrongFixes.length);
  const extra = Math.max(0, s.commands.length + (s.checked?.length ?? 0) - ideal - 4);
  add('wander', T('Dużo zbędnych kroków', 'Many unnecessary steps'), -Math.min(20, extra * 2));
  if (s.diagnosis && s.diagnosis !== `v:${s.variantId}`) add('diag', T('Błędna diagnoza', 'Wrong diagnosis'), -20);
  add('diagChanges', T('Zmiany diagnozy', 'Diagnosis changes'), -5 * s.diagChanges);
  add('mistakes', T('Błąd bezpieczeństwa (bez weryfikacji tożsamości)', 'Security mistake (no identity check)'), -15 * s.mistakes.length);
  if (s.easyMode) add('easy', T('Gotowa lista napraw', 'Ready-made fix list'), -10);
  add('extra', T(`Niepotrzebne zmiany w systemie (${s.extraActions.length})`, `Unnecessary system changes (${s.extraActions.length})`), -Math.min(15, 3 * s.extraActions.length));
  if (s.leftovers?.length) add('leftovers', T(`Zostawione zmiany, które coś psują (${s.leftovers.length})`, `Harmful changes left behind (${s.leftovers.length})`), -Math.min(20, 10 * s.leftovers.length));
  if (s.note !== undefined) add('note', T(`Notatka w zgłoszeniu (${noteScore(s.note)}/4 części)`, `Ticket note (${noteScore(s.note)}/4 parts)`), notePenalty(s.note));
  const total = Math.max(10, 100 + items.reduce((a, i) => a + i.delta, 0));
  return { total, items };
}

export function computeScore(s: ScoreInput, ideal: number): number {
  return scoreBreakdown(s, ideal).total;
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

export const useHelpdesk = create<HelpdeskState>((set, get) => {
  const doActionInner = (action: string): Line[] => {
    const s = get();
    const t = getTicket(s.ticketId);
    const v = getVariant(t, s.variantId);
    if (!t || !v || s.phase !== 'diagnosing') return [];
    const en = useUi.getState().lang === 'en';
    const done = [...s.actionsDone, action];
    const fixes = matchFixes(t, done, action);
    // Dopasowana zła naprawa może być tylko częścią właściwej (np. hasło + sesje, a do zrobienia zostaje jeszcze reguła w skrzynce).
    // Wtedy to krok właściwej naprawy, a nie błąd.
    const correct = t.fixes.find((f) => f.id === v.correctFix);
    const within = (set: string[]) => fixes.every((w) => w.actions?.some((ws) => ws.every((x) => set.some((y) => sameAction(x, y)))));
    const stepOfCorrect = !!fixes.length && !fixes.some((f) => f.id === v.correctFix) && !!correct?.actions?.some((set) => set.some((a) => sameAction(a, action)) && within(set));
    // Bez oceny na gorąco: zmiana po prostu się dzieje. Czy pomogła – sprawdzasz sam albo pytasz użytkownika.
    const changed: Line[] = [{ text: en ? `✎ Changed: ${describeAction(action).en}. Did it help? Check it yourself or ask the user to try (Call panel).` : `✎ Zmiana: ${describeAction(action).pl}. Czy pomogła? Sprawdź sam albo poproś użytkownika, żeby spróbował (panel „Rozmowa”).`, tone: 'muted' }];
    // Zmiana, która nie jest częścią właściwej naprawy, naprawdę zostaje w systemie (zły DNS, wyłączone konto, inny VLAN…)
    const ofCorrect = !!correct?.actions?.some((set) => set.some((a) => sameAction(a, action)));
    const effect = applySideEffect(action, s.sessionFaults);
    // Krok właściwej naprawy też widać w narzędziach (np. nowe konto, dodana grupa), ale niczego nie psuje
    if (ofCorrect) for (const f of effect.faults) if (!s.sessionFaults.includes(f)) markIntended(f);
    if (!fixes.length || stepOfCorrect) {
      const partial = isPartOfFix(t, action);
      const dup = s.actionsDone.some((a) => sameAction(a, action));
      set({ actionsDone: dup ? s.actionsDone : done, extraActions: partial || dup || effect.reverted ? s.extraActions : [...s.extraActions, action], sessionFaults: effect.faults, awaitingTest: true });
      return changed;
    }
    if (!s.diagnosis) {
      set({ diagNudge: s.diagNudge + 1 });
      return [
        { text: en ? '⚠ Nothing was changed yet: first save your diagnosis. In the "Diagnosis" panel on the left pick the cause and click "Save diagnosis", then run the command again.' : '⚠ Jeszcze nic nie zmieniono: najpierw zapisz diagnozę. W panelu „Diagnoza” po lewej wybierz przyczynę i kliknij „Zapisz diagnozę”, potem wpisz polecenie jeszcze raz.', tone: 'warn' },
      ];
    }
    set({ actionsDone: done, sessionFaults: effect.faults, awaitingTest: true });
    // Cofnięcie własnej pomyłki (np. ponowne włączenie konta) to nie kolejna zła naprawa
    if (effect.reverted && !fixes.some((f) => f.id === v.correctFix)) return changed;
    const fix = fixes.find((f) => f.id === v.correctFix) ?? fixes[0];
    const res = get().tryFix(fix.id);
    // Ostrzeżenia (np. brak weryfikacji tożsamości) pokazujemy; zwykły wynik to ta sama neutralna informacja co zawsze
    if (res.some((l) => l.tone === 'err' || l.tone === 'warn')) {
      set({ awaitingTest: s.awaitingTest });
      return res;
    }
    return changed;
  };
  const tryFixInner = (fixId: string): Line[] => {
    const s = get();
    const t = getTicket(s.ticketId);
    const v = getVariant(t, s.variantId);
    if (!t || !v || s.phase !== 'diagnosing') return [];
    const en = useUi.getState().lang === 'en';
    if (!s.diagnosis) return [{ text: en ? 'Save your diagnosis first (what is the cause?).' : 'Najpierw zapisz diagnozę (co jest przyczyną?).', tone: 'warn' }];
    if (fixId.startsWith('escalate:')) {
      const target = fixId.slice('escalate:'.length);
      const esc = t.fixes.find((f) => f.id === 'escalate');
      if (esc && esc.escalateTo === target) {
        get().applyFix('escalate');
        if (get().lastFeedback?.ok) return [{ text: en ? '✓ Escalated to the right team with a complete description.' : '✓ Przekazano do właściwego zespołu z pełnym opisem.', tone: 'ok' }];
        const fb = esc.feedbackByVariant?.[v.id] ?? esc.feedback;
        return [{ text: `✗ ${en ? fb.en : fb.pl}`, tone: 'err' }];
      }
      set({ wrongFixes: [...s.wrongFixes, 'escalate'], lastFeedback: { fixId: 'escalate', ok: false } });
      get().decay(PATIENCE.wrongFix);
      return [
        {
          text: esc
            ? en
              ? '✗ Escalating is right, but not to this team – they will send it back.'
              : '✗ Eskalacja to dobry pomysł, ale nie do tego zespołu – odeślą zgłoszenie z powrotem.'
            : en
              ? '✗ Unnecessary escalation – first line can fix this. Second line will send it back and the user waits longer.'
              : '✗ Niepotrzebna eskalacja – I linia może to naprawić sama. II linia odeśle zgłoszenie, a użytkownik czeka dłużej.',
          tone: 'err',
        },
      ];
    }
    let fix = t.fixes.find((f) => f.id === fixId);
    if (!fix) return [];
    if (fix.needsIdentity && !s.identityVerified) {
      // Ta sama czynność bez weryfikacji to inna (błędna) naprawa, jeśli zgłoszenie ją opisuje
      const alt = t.fixes.find((f) => f.id !== fix!.id && !f.needsIdentity && f.actions?.some((set) => fix!.actions?.some((fs) => fs.join() === set.join())));
      if (alt) fix = alt;
      else {
        set({ mistakes: [...s.mistakes, fix.id], chat: [...s.chat, { from: 'system', text: { pl: '⚠ Nie potwierdzono tożsamości rozmówcy.', en: '⚠ Caller identity not verified.' } }] });
        return [{ text: en ? 'Simulator: STOP – you did not verify who is calling. Ask a verification question first (conversation panel), then repeat.' : 'Symulator: STOP – nie sprawdziłeś, kto dzwoni. Najpierw zweryfikuj tożsamość (panel rozmowy), potem powtórz.', tone: 'err' }];
      }
    }
    // Naprawa zostaje wprowadzona bez werdyktu. Czy była dobra, wyjdzie przy sprawdzeniu z użytkownikiem,
    // a wyjaśnienie, dlaczego zła – w podsumowaniu.
    const ok = fix.id === v.correctFix;
    set({
      tried: s.tried.includes(fix.id) ? s.tried : [...s.tried, fix.id],
      lastFeedback: { fixId: fix.id, ok },
      fixedPending: s.fixedPending || ok,
      awaitingTest: true,
      wrongFixes: ok || s.wrongFixes.includes(fix.id) ? s.wrongFixes : [...s.wrongFixes, fix.id],
    });
    return [{ text: en ? `✎ Done: ${fix.label.en}. Did it help? Check it yourself or ask the user to try (Call panel).` : `✎ Zrobione: ${fix.label.pl}. Czy pomogło? Sprawdź sam albo poproś użytkownika, żeby spróbował (panel „Rozmowa”).`, tone: 'muted' }];
  };

  return {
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
  tried: [],
  fixedPending: false,
  awaitingTest: false,
  failedTests: 0,
  leftovers: [],
  askToTest: () => {
    const s = get();
    const t = getTicket(s.ticketId);
    const v = getVariant(t, s.variantId);
    if (!t || !v || s.phase !== 'diagnosing' || !s.awaitingTest) return;
    const blocking = s.sessionFaults.filter((f) => blocksReporter(f, t.reporter));
    const chat = [...s.chat, { from: 'tech' as const, text: ASK_TEST }];
    if (s.fixedPending && !blocking.length) {
      set({ chat: [...chat, { from: 'user', text: IT_WORKS }], awaitingTest: false, leftovers: s.sessionFaults.filter((f) => f.type !== 'noIp' && !isIntended(f)) });
      get().applyFix(v.correctFix);
      return;
    }
    const reaction = blocking.map(userReaction).find(Boolean);
    set({ chat: [...chat, { from: 'user', text: reaction ?? STILL_BROKEN[Math.min(s.failedTests, STILL_BROKEN.length - 1)] }], awaitingTest: false, failedTests: s.failedTests + 1 });
    get().decay(PATIENCE.wrongFix);
  },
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
  actionsDone: [],
  extraActions: [],
  diagnosis: null,
  diagOptions: [],
  diagChanges: 0,
  identityVerified: false,
  identityFailed: false,
  castTo: null,
  note: '',
  setNote: (note) => set({ note }),
  explain: loadJson('helpdesk-explain', true),
  setExplain: (explain) => {
    saveJson('helpdesk-explain', explain);
    set({ explain });
  },
  explained: [],
  mistakes: [],
  easyMode: false,
  lastMessage: null,
  diagNudge: 0,
  guided: loadJson('helpdesk-guided', true),
  setGuided: (guided) => {
    saveJson('helpdesk-guided', guided);
    set({ guided });
  },
  plan: freshPlan(),
  toolsOpened: [],
  planAdd: (id) => set((s) => (s.plan.order.includes(id) ? {} : { plan: { ...s.plan, order: [...s.plan.order, id], issues: null } })),
  planRemove: (id) => set((s) => ({ plan: { ...s.plan, order: s.plan.order.filter((x) => x !== id), issues: null } })),
  planClear: () => set((s) => ({ plan: { ...s.plan, order: [], issues: null } })),
  planSubmit: () => {
    const s = get();
    const t = getTicket(s.ticketId);
    const v = getVariant(t, s.variantId);
    if (!t || !v) return;
    const res = evaluatePlan(buildPlan(t, v), s.plan.order);
    set({ plan: { ...s.plan, attempts: s.plan.attempts + 1, issues: res.issues, status: res.ok ? 'accepted' : 'building' } });
  },
  planReveal: () => {
    const s = get();
    const t = getTicket(s.ticketId);
    const v = getVariant(t, s.variantId);
    if (!t || !v) return;
    set({ plan: { ...s.plan, order: modelOrder(buildPlan(t, v)), revealed: true, issues: [] } });
  },
  planSkip: () => set((s) => ({ plan: { ...s.plan, status: 'skipped' } })),
  planBuild: () => set((s) => ({ plan: { ...s.plan, status: 'building' } })),
  planTick: (id) => set((s) => ({ plan: { ...s.plan, ticks: s.plan.ticks.includes(id) ? s.plan.ticks.filter((x) => x !== id) : [...s.plan.ticks, id] } })),
  planHint: (id) => set((s) => ({ plan: { ...s.plan, hints: { ...s.plan.hints, [id]: Math.min(3, (s.plan.hints[id] ?? 0) + 1) } } })),
  asked: [],
  checked: [],
  consoleTab: 'terminal',
  filter: 'all',

  setConsoleTab: (consoleTab) => set((s) => ({ consoleTab, toolsOpened: s.toolsOpened.includes(consoleTab) ? s.toolsOpened : [...s.toolsOpened, consoleTab] })),
  setFilter: (filter) => set({ filter }),
  openRandom: () => {
    const s = get();
    const byCat = (l: Ticket[]) => l.filter((t) => s.filter === 'all' || t.category === s.filter);
    const open = byCat(availableTickets(s.solved));
    const t = pickWeighted(open.length ? open : byCat(tickets), s.solved, s.ticketId);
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
  doAction: (action) => {
    const lines = doActionInner(action);
    if (lines.length) set({ lastMessage: lines });
    return lines;
  },
  tryFix: (fixId) => {
    const lines = tryFixInner(fixId);
    if (lines.length) set({ lastMessage: lines });
    return lines;
  },
  setDiagnosis: (id) => set((s) => ({ diagnosis: id, diagChanges: s.diagnosis && s.diagnosis !== id ? s.diagChanges + 1 : s.diagChanges })),
  verifyIdentity: () => {
    const s = get();
    const t = getTicket(s.ticketId);
    if (!t || s.identityVerified || s.identityFailed) return;
    const female = personaOf(t.reporter.user).female;
    if (getVariant(t, s.variantId)?.impostor) {
      set({
        identityFailed: true,
        chat: [
          ...s.chat,
          { from: 'tech', text: { pl: `Dla bezpieczeństwa: proszę podać numer pracownika. Oddzwonię też na ${female ? 'Pani' : 'Pana'} numer z książki adresowej.`, en: 'For security: please give me your employee number. I will also call you back on your directory number.' } },
          { from: 'user', text: { pl: 'Numer…? Nie pamiętam, jestem w podróży. Nie ma na to czasu, prezes czeka na dane z tego laptopa!', en: 'Number…? I do not remember, I am travelling. There is no time, the CEO is waiting for data from this laptop!' } },
          { from: 'system', text: { pl: '✗ Oddzwoniono na numer z książki adresowej: odebrała prawdziwa osoba i niczego nie zgłaszała. To próba wyłudzenia.', en: '✗ Called back on the directory number: the real person answered and reported nothing. This is a fraud attempt.' } },
        ],
      });
      return;
    }
    set({
      identityVerified: true,
      chat: [
        ...s.chat,
        { from: 'tech', text: { pl: `Dla bezpieczeństwa: proszę podać numer pracownika. Oddzwonię też na ${female ? 'Pani' : 'Pana'} numer z książki adresowej.`, en: 'For security: please give me your employee number. I will also call you back on your directory number.' } },
        { from: 'user', text: { pl: 'Jasne, numer 10' + (40 + (t.reporter.user.length % 50)) + '. Odbieram – tak, to ja.', en: 'Sure, number 10' + (40 + (t.reporter.user.length % 50)) + '. Picking up – yes, it is me.' } },
        { from: 'system', text: { pl: '✓ Tożsamość potwierdzona.', en: '✓ Identity verified.' } },
      ],
    });
    get().decay(PATIENCE.ticketQuestion);
  },
  setEasyMode: (easyMode) => set({ easyMode }),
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
    const prev = s.best[t.id];
    const result = { score, timeMs: s.endedAt - s.startedAt, commands: s.commands.length };
    const best = !prev || score > prev.score || (score === prev.score && result.timeMs < prev.timeMs) ? { ...s.best, [t.id]: result } : s.best;
    saveJson('helpdesk-best', best);
    set({ closing: i, patience, best, chat: [...s.chat, { from: 'tech', text: c.label }, { from: 'user', text: c.reply }] });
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
  openTicket: (id, variantId, patienceAdj = 0, castTo) => {
    const base = tickets.find((x) => x.id === id);
    if (!base) return;
    useUi.getState().setMobilePane('ticket');
    const who = castTo ?? pickCast(base);
    const t = castTicket(base, who);
    if (!t) return;
    // Losowanie wariantu – to samo zgłoszenie może mieć różne przyczyny
    const v = t.variants.find((x) => x.id === variantId) ?? t.variants[Math.floor(Math.random() * t.variants.length)];
    useScenario.getState().close();
    set({
      phase: 'diagnosing',
      ticketId: id,
      castTo: who === base.reporter.user ? null : who,
      variantId: v.id,
      startedAt: Date.now(),
      endedAt: 0,
      commands: [],
      hintsShown: 0,
      wrongFixes: [],
      lastFeedback: null,
      sessionFaults: [],
      tried: [],
      fixedPending: false,
      awaitingTest: false,
      failedTests: 0,
      leftovers: [],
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
      actionsDone: [],
      extraActions: [],
      diagnosis: null,
      diagOptions: buildDiagOptions(t),
      diagChanges: 0,
      identityVerified: false,
      identityFailed: false,
      note: '',
      explained: [],
      mistakes: [],
      easyMode: false,
      lastMessage: null,
      plan: freshPlan(),
      toolsOpened: [],
    });
  },
  backToInbox: () => {
    useScenario.getState().close();
    // Kroki zamkniętego zgłoszenia nie mogą „wisieć” w stanie, gdy żadne zgłoszenie nie jest otwarte
    set({ phase: 'inbox', ticketId: null, sessionFaults: [], commands: [], checked: [], actionsDone: [], lastMessage: null });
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
      faults,
    };
    const p = prompt(ctx);
    const res = execute(line, ctx);
    const e = res.effects ?? {};
    let session = s.session;
    let sessionFaults = s.sessionFaults;
    if (e.ssh !== undefined) session = { ...session, ssh: e.ssh ?? undefined, cfg: undefined, cfgIface: undefined };
    if (e.session) session = { ...session, ...e.session };
    if (e.map) session = { ...session, mapped: { ...session.mapped, [e.map.drive]: e.map.unc } };
    if (e.release) sessionFaults = [...sessionFaults, { type: 'noIp', device: t.reporter.device }];
    if (e.renewed) sessionFaults = sessionFaults.filter((f) => !(f.type === 'noIp' && f.device === t.reporter.device));
    // Objaśnienie polecenia po polsku – raz na zgłoszenie dla danego polecenia
    const help = s.explain && !/^(explain|wyjaśnij|wyjasnij|help|cls|clear)\b/i.test(line.trim()) ? helpFor(line) : undefined;
    const helpKey = help ? help.pl : '';
    const explainLines: Line[] = help && !s.explained.includes(helpKey) ? [{ text: `ℹ ${useUi.getState().lang === 'en' ? help.en : help.pl}`, tone: 'muted' }] : [];
    set({
      explained: explainLines.length ? [...s.explained, helpKey] : s.explained,
      term: e.clear ? [] : [...s.term, { prompt: p, input: line, lines: [...res.lines, ...explainLines] }],
      commands: line.trim() ? [...s.commands, line.trim()] : s.commands,
      session,
      sessionFaults,
    });
    if (e.action) {
      const nudgeBefore = get().diagNudge;
      const extra = get().doAction(e.action);
      // Zablokowane (brak diagnozy): „Ok.” polecenia byłoby mylące – zostaje tylko ostrzeżenie
      const gated = get().diagNudge > nudgeBefore;
      if (extra.length) {
        const term = get().term;
        const last = term.at(-1);
        const own = gated ? [] : last ? last.lines.slice(0, last.lines.length - explainLines.length) : [];
        // Wynik zmiany (np. „najpierw diagnoza”) ważniejszy niż objaśnienie polecenia – idzie przed nim
        if (last) set({ term: [...term.slice(0, -1), { ...last, lines: [...own, ...extra, ...explainLines] }] });
      }
    }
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
    const solved = { ...s.solved, [t.id]: (s.solved[t.id] ?? 0) + 1 };
    saveJson('helpdesk-solved', solved);
    useScenario.getState().close();
    set({ phase: 'summary', solved });
  },
};
});
