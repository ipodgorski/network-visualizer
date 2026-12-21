/**
 * Kroki zgłoszenia w trybie „Przewodnik”.
 *
 * Z wzorcowej ścieżki zgłoszenia (idealPath) robimy karty opisujące CEL kroku („Sprawdź konto pnowak w AD”).
 * Do tego karty stałe: diagnoza, sprawdzenie z użytkownikiem i notatka. Przewodnik pokazuje je po jednej,
 * a jak wykonać krok (polecenie, objaśnienie, na co patrzeć) mówi engine/coach.ts.
 */
import type { FixOption, LocalizedText, Ticket, TicketVariant } from '../types';
import { helpFor } from '../data/cmdHelp';

export type PlanKind = 'ask' | 'check' | 'identity' | 'diagnose' | 'act' | 'verify' | 'note';
export type PlanTool = 'chat' | 'onsite' | 'terminal' | 'ssh' | 'aduc' | 'desktop' | 'portal' | 'diagnosis' | 'fix' | 'note' | 'any';

export interface PlanCard {
  id: string;
  kind: PlanKind;
  text: LocalizedText;
  /** Surowy krok ze ścieżki wzorcowej (do wykrywania, że zrobiony). */
  step?: string;
  /** Po co ten krok. */
  why: LocalizedText;
  tool: PlanTool;
  exact?: string;
  /** Pytanie (indeks) albo sprawdzenie na miejscu (id), którym wykonuje się ten krok. */
  ref?: { q?: number; c?: string };
  /** To samo polecenie jest w kilku krokach – do odhaczenia muszą zgadzać się też jego argumenty. */
  strict?: boolean;
}

const t = (pl: string, en: string): LocalizedText => ({ pl, en });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const MARKS: [string, PlanKind][] = [
  ['💬', 'ask'],
  ['🔎', 'check'],
  ['🔐', 'identity'],
  ['⚙', 'act'],
];

/** Polecenia, które tylko coś pokazują (bezpieczne do sprawdzania). */
const READ_ONLY = /^(ipconfig|nslookup|ping|get-|search-|ssh|show|whoami|gpresult|tracert|arp|klist|nltest|dsregcmd|tasklist|test-netconnection|w32tm \/query|net use$|net user|net accounts|test-computersecurechannel$)/i;
const COMMAND = /^(ipconfig|nslookup|ping|get-|search-|set-|enable-|disable-|start-|restart-|stop-|new-|move-|unlock-|add-|remove-|ssh|show|whoami|gpresult|tracert|arp|klist|nltest|dsregcmd|tasklist|taskkill|test-|w32tm|net |gpupdate|netsh)/i;

/** Cel polecenia prostym językiem (bez zdradzania samego polecenia). */
const GOALS: [RegExp, (m: RegExpMatchArray) => LocalizedText][] = [
  [/^ipconfig \/renew/i, () => t('Spróbuj pobrać adres z DHCP od nowa', 'Try to get a fresh address from DHCP')],
  [/^ipconfig/i, () => t('Sprawdź ustawienia sieci komputera (adres IP, brama, DNS)', 'Check the PC network settings (IP address, gateway, DNS)')],
  [/^ping (\S+)/i, (m) => t(`Sprawdź, czy ${m[1]} odpowiada`, `Check whether ${m[1]} responds`)],
  [/^nslookup -type=srv/i, () => t('Sprawdź, czy DNS wskazuje kontroler domeny', 'Check that DNS points to the domain controller')],
  [/^nslookup (\S+)/i, (m) => t(`Sprawdź, czy DNS znajduje nazwę ${m[1]}`, `Check whether DNS finds the name ${m[1]}`)],
  [/^get-service (\S+) -computername (\S+)/i, (m) => t(`Sprawdź, czy na ${m[2]} działa usługa ${m[1]}`, `Check whether service ${m[1]} runs on ${m[2]}`)],
  [/^get-service (\S+)/i, (m) => t(`Sprawdź, czy działa usługa ${m[1]}`, `Check whether service ${m[1]} is running`)],
  [/^start-service (\S+)/i, (m) => t(`Uruchom usługę ${m[1]}`, `Start the ${m[1]} service`)],
  [/^ssh (\S+) → (.+)/i, (m) => t(`Na przełączniku ${m[1]} sprawdź stan portów`, `On switch ${m[1]} check the port status`)],
  [/^ssh (\S+)/i, (m) => t(`Połącz się z przełącznikiem ${m[1]}`, `Connect to switch ${m[1]}`)],
  [/^show running-config interface (\S+)/i, (m) => t(`Sprawdź konfigurację interfejsu ${m[1]} na przełączniku`, `Check the ${m[1]} interface configuration on the switch`)],
  [/^show interfaces status/i, () => t('Sprawdź stan portów na przełączniku', 'Check the port status on the switch')],
  [/^show vlan/i, () => t('Sprawdź, który port jest w którym VLAN-ie', 'Check which port is in which VLAN')],
  [/^show logging/i, () => t('Przejrzyj dziennik zdarzeń przełącznika', 'Read the switch event log')],
  [/^net use (\S+:)/i, (m) => t(`Spróbuj podłączyć dysk ${m[1]} i przeczytaj komunikat`, `Try to map drive ${m[1]} and read the message`)],
  [/^net use$/i, () => t('Sprawdź podłączone dyski sieciowe', 'Check the mapped network drives')],
  [/^whoami \/groups/i, () => t('Sprawdź na komputerze, w jakich grupach jest użytkownik', 'Check on the PC which groups the user is in')],
  [/^get-adprincipalgroupmembership (\S+)/i, (m) => t(`Sprawdź grupy użytkownika ${m[1]} w AD`, `Check the AD groups of ${m[1]}`)],
  [/^search-adaccount -lockedout/i, () => t('Wyszukaj zablokowane konta w AD', 'Search AD for locked accounts')],
  [/^get-aduser (\S+)/i, (m) => t(`Sprawdź konto ${m[1]} w AD (stan, blokada, hasło)`, `Check the ${m[1]} account in AD (status, lockout, password)`)],
  [/^set-adaccountpassword/i, () => t('Zresetuj hasło i wymuś jego zmianę przy logowaniu', 'Reset the password and force a change at logon')],
  [/^enable-adaccount (\S+)/i, (m) => t(`Włącz konto ${m[1]}`, `Enable the ${m[1]} account`)],
  [/^test-computersecurechannel -repair/i, () => t('Napraw relację zaufania komputera z domeną', 'Repair the computer trust with the domain')],
  [/^test-computersecurechannel/i, () => t('Sprawdź relację zaufania komputera z domeną', 'Check the computer trust with the domain')],
  [/^get-adgroupmember "?domain admins"?/i, () => t('Sprawdź, kto ma uprawnienia administratora domeny', 'Check who has domain admin rights')],
  [/^remove-adgroupmember "?([^"]+?)"? -members/i, (m) => t(`Odbierz zbędne uprawnienie: usuń konto z grupy ${m[1]}`, `Remove the unneeded right: take the account out of ${m[1]}`)],
  [/^add-adgroupmember (\S+)/i, (m) => t(`Dodaj konto do grupy ${m[1]}`, `Add the account to group ${m[1]}`)],
  [/^get-gpinheritance -target "?ou=([^,"]+)/i, (m) => t(`Sprawdź, które zasady GPO są podpięte do OU ${m[1]}`, `Check which GPOs are linked to OU ${m[1]}`)],
  [/^new-gplink -name (\S+)/i, (m) => t(`Podepnij zasadę ${m[1]} tam, gdzie ma działać`, `Link policy ${m[1]} where it should apply`)],
  [/^get-gporeport/i, () => t('Sprawdź, co dokładnie ustawia ta zasada GPO', 'Check what exactly this GPO sets')],
  [/^get-addefaultdomainpasswordpolicy/i, () => t('Sprawdź zasady haseł i blokady kont w domenie', 'Check the domain password and lockout policy')],
  [/^set-addefaultdomainpasswordpolicy/i, () => t('Przywróć firmowy próg blokady kont', 'Restore the company lockout threshold')],
  [/^net accounts/i, () => t('Sprawdź zasady haseł i blokady kont', 'Check the password and lockout policy')],
  [/^get-printjob/i, () => t('Sprawdź zadania w kolejce wydruku', 'Check the jobs in the print queue')],
  [/^remove-printjob/i, () => t('Usuń zadanie, które blokuje kolejkę', 'Delete the job that blocks the queue')],
  [/^gpmc: (.+)/i, (m) => t(`W konsoli zasad grupy (GPMC): ${m[1]}`, `In Group Policy Management (GPMC): ${m[1]}`)],
  [/^get-adgroupmember (\S+)/i, (m) => t(`Sprawdź członków grupy ${m[1]}`, `Check the members of ${m[1]}`)],
  [/^new-aduser/i, () => t('Utwórz konto we właściwej OU i dodaj je do grupy działu', 'Create the account in the right OU and add it to the department group')],
  [/^gpresult/i, () => t('Sprawdź, które zasady GPO działają na komputerze', 'Check which GPOs apply to the PC')],
  [/^move-adobject/i, () => t('Przenieś konto do właściwej OU i odśwież zasady', 'Move the account to the right OU and refresh policies')],
  [/^get-printer/i, () => t('Sprawdź drukarki zainstalowane na komputerze', 'Check the printers installed on the PC')],
  [/^get-volume/i, () => t('Sprawdź wolne miejsce na dysku', 'Check the free disk space')],
  [/^tasklist/i, () => t('Sprawdź, jakie programy działają i który z nich trzyma plik', 'Check which programs are running and which one holds the file')],
  [/^taskkill/i, () => t('Zakończ zawieszony proces', 'End the hung process')],
  [/^w32tm \/query/i, () => t('Sprawdź, skąd i czy komputer synchronizuje czas', 'Check whether and where the PC syncs time from')],
  [/^w32tm \/config/i, () => t('Ustaw synchronizację czasu z domeną', 'Set time sync from the domain')],
  [/^test-netconnection .*-port (\d+)/i, (m) => t(`Sprawdź, czy port ${m[1]} odpowiada`, `Check whether port ${m[1]} answers`)],
  [/^portal: (.+)/i, (m) => t(`Sprawdź w portalu Microsoft 365: ${m[1]}`, `Check in the Microsoft 365 portal: ${m[1]}`)],
];

function goalOf(step: string): LocalizedText {
  for (const [re, f] of GOALS) {
    const m = step.match(re);
    if (m) return f(m);
  }
  return t(cap(step), cap(step));
}

/** Rodzaj kroku ze ścieżki wzorcowej. */
export function kindOf(step: string): PlanKind {
  if (/weryfikacja tożsamości/i.test(step)) return 'identity';
  for (const [mark, kind] of MARKS) if (step.startsWith(mark)) return kind;
  if (/^portal:/i.test(step)) return 'check';
  // „ipconfig /renew” w ścieżkach służy do sprawdzenia, czy DHCP odpowiada
  if (/^ipconfig \/renew/i.test(step)) return 'check';
  // Próba podłączenia dysku pokazuje komunikat błędu (np. brak uprawnień) – to test, nie naprawa
  if (/^net use \S+:/i.test(step)) return 'check';
  if (COMMAND.test(step)) return READ_ONLY.test(step) && !/→|;|\+/.test(step) ? 'check' : /^ssh \S+ → show/i.test(step) ? 'check' : 'act';
  return 'act';
}

const stems = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4)
    .map((w) => w.slice(0, 5));
const overlap = (a: string, b: string) => {
  const sb = new Set(stems(b));
  return new Set(stems(a).filter((x) => sb.has(x))).size;
};
/** Czy dwa opisy mówią o tym samym (wspólny rdzeń słowa ≥ 4 liter). */
export const similar = (a: string, b: string) => overlap(a, b) > 0;
/** Indeks najlepiej pasującego opisu (najwięcej wspólnych rdzeni) albo -1. */
function bestMatch(text: string, list: string[]): number {
  let best = -1;
  let score = 0;
  list.forEach((x, i) => {
    const o = overlap(text, x);
    if (o > score) [best, score] = [i, o];
  });
  return best;
}

const VIA_TOOL: Record<NonNullable<FixOption['via']>, PlanTool> = { terminal: 'terminal', ssh: 'ssh', aduc: 'aduc', desktop: 'desktop', portal: 'portal', desk: 'onsite', rack: 'onsite', decision: 'fix' };

const identityCard = (id: string): PlanCard => ({
  id,
  kind: 'identity',
  text: t('Zweryfikuj tożsamość dzwoniącego', 'Verify the caller identity'),
  why: t('Zanim zresetujesz hasło, odblokujesz konto albo podasz klucz – upewnij się, kto dzwoni.', 'Before resetting a password, unlocking or giving out a key – make sure who is calling.'),
  tool: 'chat',
  exact: 'Rozmowa → „Zweryfikuj tożsamość”',
});

export interface Plan {
  /** Karty w kolejności wykonywania. */
  expected: PlanCard[];
}

export function buildPlan(ticket: Ticket, variant: TicketVariant): Plan {
  const fix = ticket.fixes.find((f) => f.id === variant.correctFix);
  const fixTool: PlanTool = fix?.id === 'escalate' ? 'fix' : fix?.via ? VIA_TOOL[fix.via] : 'any';
  const questions = (ticket.questions ?? []).map((q) => q.q.pl);
  const checks = ticket.checks ?? [];
  const cards: PlanCard[] = variant.idealPath.map((step, i) => {
    const kind = kindOf(step);
    const body = step.replace(/^[💬🔎🔐⚙]\s*/u, '');
    if (kind === 'ask') {
      const qi = bestMatch(body, questions);
      return { id: `p${i}`, kind, step, text: t(`Zapytaj: ${body}`, `Ask: ${body}`), why: t('Najpierw ustal fakty od użytkownika: od kiedy, czy inni też, co się zmieniło.', 'First get the facts from the user: since when, does it affect others, what changed.'), tool: 'chat', exact: qi >= 0 ? `„${questions[qi]}”` : undefined, ref: qi >= 0 ? { q: qi } : undefined };
    }
    if (kind === 'identity') return { ...identityCard(`p${i}`), step };
    if (kind === 'check' && !COMMAND.test(body) && !/^portal:/i.test(body)) {
      const base = { id: `p${i}`, kind, step, text: t(`Sprawdź: ${body}`, `Check: ${body}`), why: t('Obejrzyj to sam – nie zgaduj. Wynik powie Ci, gdzie jest problem.', 'Look at it yourself – do not guess. The result tells you where the problem is.') };
      const ci = bestMatch(body, checks.map((c) => c.label.pl));
      if (ci >= 0) return { ...base, tool: 'onsite', exact: checks[ci].label.pl, ref: { c: checks[ci].id } };
      // Czasem to, co trzeba sprawdzić, mówi użytkownik (np. „czy dioda świeci”)
      const qi = bestMatch(body, questions);
      if (qi >= 0) return { ...base, tool: 'chat', exact: `„${questions[qi]}”`, ref: { q: qi } };
      if (/onedrive|windows update|prywatności|w teams/i.test(body)) return { ...base, tool: 'desktop' };
      return { ...base, tool: checks.length ? 'onsite' : 'any' };
    }
    const isCmd = COMMAND.test(body);
    const portal = /^portal:/i.test(body);
    const help = isCmd ? helpFor(body) : undefined;
    const tool: PlanTool = portal ? 'portal' : isCmd ? (/^(ssh|show)/i.test(body) ? 'ssh' : 'terminal') : kind === 'act' ? fixTool : 'any';
    const why =
      kind === 'act'
        ? t('Usuń znalezioną przyczynę. Zmieniaj dopiero po diagnozie.', 'Remove the cause you found. Change things only after the diagnosis.')
        : help ?? t('To pokaże Ci, czy ten element działa.', 'This shows whether this part works.');
    const exact = isCmd || portal ? body : kind === 'act' && fix?.command && fix.command !== '—' ? fix.command : undefined;
    return { id: `p${i}`, kind, step, text: goalOf(body), why, tool, exact };
  });

  // Naprawa spoza ścieżki (np. ścieżka kończy się na diagnozie)
  if (fix && !cards.some((c) => c.kind === 'act')) {
    cards.push({
      id: 'fix',
      kind: 'act',
      text: fix.label,
      why: t('Usuń znalezioną przyczynę. Zmieniaj dopiero po diagnozie.', 'Remove the cause you found. Change things only after the diagnosis.'),
      tool: fixTool,
      exact: fix.command && fix.command !== '—' ? fix.command : undefined,
    });
  }
  // Zmiana na koncie wymaga sprawdzenia, kto dzwoni – nawet jeśli ścieżka wzorcowa o tym nie mówi
  if (fix?.needsIdentity && !cards.some((c) => c.kind === 'identity')) {
    const at = cards.findIndex((c) => c.kind === 'act');
    cards.splice(at < 0 ? cards.length : at, 0, identityCard('id'));
  }
  const firstAct = cards.findIndex((c) => c.kind === 'act');
  const diag: PlanCard = { id: 'diag', kind: 'diagnose', text: t('Ustal przyczynę i zapisz diagnozę', 'Find the cause and save the diagnosis'), why: t('Dopiero gdy wiesz, CO jest zepsute, możesz to naprawić. Wybierz przyczynę w panelu „Diagnoza”.', 'Only when you know WHAT is broken can you fix it. Pick the cause in the "Diagnosis" panel.'), tool: 'diagnosis' };
  cards.splice(firstAct < 0 ? cards.length : firstAct, 0, diag);
  cards.push(
    { id: 'verify', kind: 'verify', text: t('Sprawdź z użytkownikiem, czy już działa', 'Check with the user that it works now'), why: t('Naprawa jest skończona dopiero, gdy użytkownik potwierdzi, że działa.', 'A fix is done only when the user confirms it works.'), tool: 'chat' },
    { id: 'note', kind: 'note', text: t('Uzupełnij notatkę i zamknij zgłoszenie', 'Write the ticket note and close the ticket'), why: t('Notatka: objaw, co sprawdzono, przyczyna, rozwiązanie. Przyda się, gdy problem wróci.', 'The note: symptom, what you checked, cause, solution. Useful if the problem comes back.'), tool: 'note' },
  );

  const names = cards.map((c) => (c.step && COMMAND.test(c.step) ? words(c.step)[0] : ''));
  cards.forEach((c, i) => {
    if (names[i] && names.filter((n) => n === names[i]).length > 1) c.strict = true;
  });
  return { expected: cards };
}

/** Co już zrobiono w zgłoszeniu – do automatycznego odhaczania kroków planu. */
export interface PlanProgress {
  commands: string[];
  /** Zadane pytania (indeksy) i zrobione sprawdzenia na miejscu (id). */
  asked: number[];
  /** Ile zadano pytań ogólnych („czy u innych też?”). */
  general?: number;
  checked: string[];
  toolsOpened: string[];
  identityDone: boolean;
  diagnosed: boolean;
  /** Właściwa naprawa jest zrobiona. */
  fixed: boolean;
  /** Użytkownik potwierdził, że działa. */
  verified: boolean;
  noteDone: boolean;
}

const words = (s: string) => s.trim().toLowerCase().split(/\s+/);
/** Polecenie pasuje do kroku, jeśli zgadza się nazwa (dla ssh/show/net… także drugie słowo, przy `strict` – wszystkie argumenty). */
function commandMatches(step: string, typed: string, strict = false): boolean {
  const a = words(step.replace(/\s*\([^)]*\)\s*$/, ''));
  const b = words(typed);
  const n = strict ? a.length : ['ssh', 'show', 'net', 'w32tm'].includes(a[0]) ? 2 : 1;
  return a[0] === b[0] && a.slice(1, n).every((w) => b.includes(w));
}
/** Krok „ssh SW-CORE → show …” jest zrobiony dopiero po wszystkich poleceniach. */
const stepTyped = (step: string, commands: string[], strict?: boolean) => step.split(/\s*(?:→|;|\+)\s*/).every((part) => commands.some((c) => commandMatches(part, c, strict)));

export function cardDone(card: PlanCard, p: PlanProgress): boolean {
  switch (card.kind) {
    case 'diagnose':
      return p.diagnosed;
    case 'verify':
      return p.verified;
    case 'act':
      return p.fixed;
    case 'note':
      return p.noteDone;
    case 'identity':
      return p.identityDone;
    case 'ask':
    case 'check': {
      if (card.ref?.q !== undefined) return p.asked.includes(card.ref.q);
      if (card.ref?.c !== undefined) return p.checked.includes(card.ref.c);
      const step = (card.step ?? '').replace(/^[💬🔎]\s*/u, '');
      if (/^portal:/i.test(step)) return p.toolsOpened.includes('portal');
      if (COMMAND.test(step)) return stepTyped(step, p.commands, card.strict);
      if (card.tool === 'desktop') return p.toolsOpened.includes('desktop');
      // UPROSZCZENIE: krok bez odpowiednika w pytaniach/sprawdzeniach liczymy po pierwszej rozmowie lub oględzinach
      const talked = p.asked.length + (p.general ?? 0);
      return card.kind === 'ask' ? talked > 0 : talked + p.checked.length > 0;
    }
    default:
      return false;
  }
}
