/**
 * Prowadzenie krok po kroku (tryb „Przewodnik”): do każdego kroku planu dobiera prawdziwe polecenia,
 * które da się wpisać w terminalu, albo drogę w okienkach. Do tego objaśnia każdą część polecenia
 * i mówi, na co patrzeć w wyniku. Wszystko za darmo – najpierw uczymy komendy, potem prosimy, żeby ją przypomnieć.
 */
import { helpFor } from '../data/cmdHelp';
import { ESCALATION_TARGETS } from '../data/workflow';
import type { LocalizedText, Ticket, TicketVariant } from '../types';
import type { Plan, PlanCard } from './plan';
import type { TermSession } from './terminal/types';

const t = (pl: string, en: string): LocalizedText => ({ pl, en });
const DOMAIN = 'DC=firma,DC=local';

export interface CoachStep {
  /** Polecenia do wpisania, po kolei. */
  lines: string[];
  /** Przełącznik, na którym je wpisujesz (polecenia Cisco IOS). */
  ssh?: string;
  /** Droga w okienkach (konsola AD, pulpit, portal) albo przycisk w panelu po lewej. */
  clicks?: LocalizedText;
}

// ───────────────────────── sprawdzanie: krok ze ścieżki → polecenie ─────────────────────────

/** Skrótowe zapisy ze ścieżek wzorcowych zamienione na polecenia, które można wpisać. */
function checkLines(step: string, ticket: Ticket): string[] {
  const s = step.replace(/\s*\([^)]*\)\s*$/, '').trim();
  if (/^gpresult/i.test(s)) return ['gpresult /r'];
  if (/^ipconfig na /i.test(s)) return ['ipconfig'];
  // Cel testu portu bywa pominięty – dotyczy komputera, o którym mówi poprzedni krok (ping)
  const port = /^test-netconnection -port (\d+)/i.exec(s);
  if (port) return [`Test-NetConnection ${ticket.reporter.device} -Port ${port[1]}`];
  return s.split(/\s*→\s*/);
}

const PORTAL: [RegExp, LocalizedText][] = [
  [/logowania/i, t('Portal Microsoft 365 → Użytkownicy → kliknij osobę → „Ostatnie logowania”.', 'Microsoft 365 portal → Users → click the person → "Recent sign-ins".')],
  [/licencje/i, t('Portal Microsoft 365 → Użytkownicy → kliknij osobę → „Licencje”.', 'Microsoft 365 portal → Users → click the person → "Licences".')],
  [/mfa/i, t('Portal Microsoft 365 → Użytkownicy → kliknij osobę → „Metody uwierzytelniania (MFA)”.', 'Microsoft 365 portal → Users → click the person → "Authentication methods (MFA)".')],
  [/skrzynki współdzielone/i, t('Portal Microsoft 365 → ikona koperty „Skrzynki współdzielone” → kliknij skrzynkę → „Mają dostęp”.', 'Microsoft 365 portal → the envelope icon "Shared mailboxes" → click the mailbox → the list of people with access.')],
  [/urządzenie/i, t('Portal Microsoft 365 → ikona laptopa „Urządzenia (Intune)” → kliknij urządzenie → „Pokaż klucz odzyskiwania”. Porównaj identyfikator z tym z ekranu.', 'Microsoft 365 portal → the laptop icon "Devices (Intune)" → click the device → show the recovery key. Compare the ID with the one on the screen.')],
];

const LOOK_AT: [RegExp, LocalizedText][] = [
  [/okno onedrive/i, t('Pulpit użytkownika → ikona „OneDrive”.', 'User desktop → the "OneDrive" icon.')],
  [/windows update/i, t('Pulpit użytkownika → „Ustawienia” → „Windows Update”.', 'User desktop → "Settings" → "Windows Update".')],
  [/ustawienia prywatności/i, t('Pulpit użytkownika → „Ustawienia” → „Prywatność”.', 'User desktop → "Settings" → "Privacy".')],
  [/urządzenia w teams/i, t('Pulpit użytkownika → „Microsoft Teams” → „Urządzenia”.', 'User desktop → "Microsoft Teams" → "Devices".')],
  [/zgoda właściciela/i, t('Przeczytaj jeszcze raz treść zgłoszenia i zapytaj w panelu „Rozmowa”. Jeśli nikt nie wspomina o zgodzie, to znaczy, że jej nie ma.', 'Read the ticket again and ask in the "Conversation" panel. If nobody mentions an approval, there is none.')],
];

// ───────────────────────── naprawa: akcja → polecenia i droga w okienkach ─────────────────────────

const SERVICE: Record<string, string> = { DHCP: 'DHCPServer' };
const WARN_RESET = t('Konsola AD → OU działu → prawy przycisk na osobie → „Resetuj hasło…”. Zostaw zaznaczone, że użytkownik musi zmienić hasło przy logowaniu.', 'AD console → the department OU → right-click the person → "Reset Password…". Leave "must change password at next logon" ticked.');

function forAction(action: string, fixCommand: string | undefined): CoachStep {
  const [kind, a = '', b = ''] = action.split(':');
  const own = fixCommand ? fixCommand.split(/;\s*/) : [];
  switch (kind) {
    case 'svc.start': {
      const name = SERVICE[b] ?? b;
      // Start-Service nie ma parametru -ComputerName: usługę z innego serwera podaje się potokiem
      const lines = a === 'DC01' ? [`Get-Service ${name} -ComputerName DC01 | Start-Service`] : [`Start-Service ${name}`];
      return { lines, clicks: a === 'DC01' ? undefined : t(`Pulpit użytkownika → „Usługi” → ${name} → „Uruchom usługę”.`, `User desktop → "Services" → ${name} → start the service.`) };
    }
    case 'net.dnsauto':
      return { lines: ['Set-DnsClientServerAddress -InterfaceAlias Ethernet -ResetServerAddresses'], clicks: t('Pulpit użytkownika → „Połączenia sieciowe” → Ethernet → ustawienia IPv4 → adres serwera DNS automatycznie.', 'User desktop → "Network Connections" → Ethernet → IPv4 settings → obtain the DNS address automatically.') };
    case 'net.dhcp':
      return { lines: ['Set-NetIPInterface -InterfaceAlias Ethernet -Dhcp Enabled'], clicks: t('Pulpit użytkownika → „Połączenia sieciowe” → Ethernet → ustawienia IPv4 → adres IP automatycznie.', 'User desktop → "Network Connections" → Ethernet → IPv4 settings → obtain an IP address automatically.') };
    case 'sw.helper':
      return { ssh: a, lines: ['configure terminal', `interface ${b}`, `ip helper-address ${action.split(':')[3]}`] };
    case 'sw.vlan':
      return { ssh: a, lines: ['configure terminal', `interface ${b}`, `switchport access vlan ${action.split(':')[3]}`] };
    case 'sw.noshut':
      return { ssh: a, lines: ['configure terminal', `interface ${b}`, 'shutdown', 'no shutdown'] };
    case 'ad.unlock':
      return { lines: [`Unlock-ADAccount ${a}`], clicks: t('Konsola AD → OU działu → dwuklik na osobie → zakładka „Konto” → zaznacz „Odblokuj konto” → OK.', 'AD console → the department OU → double-click the person → "Account" tab → tick "Unlock account" → OK.') };
    case 'ad.reset':
      return { lines: [`Set-ADAccountPassword ${a} -Reset`, `Set-ADUser ${a} -ChangePasswordAtLogon $true`], clicks: WARN_RESET };
    case 'ad.enable':
      return { lines: [`Enable-ADAccount ${a}`], clicks: t('Konsola AD → OU działu → prawy przycisk na osobie → „Włącz konto”.', 'AD console → the department OU → right-click the person → "Enable Account".') };
    case 'ad.disable':
      return { lines: [`Disable-ADAccount ${a}`], clicks: t('Konsola AD → OU działu → prawy przycisk na osobie → „Wyłącz konto”.', 'AD console → the department OU → right-click the person → "Disable Account".') };
    case 'ad.addgroup':
      if (b === '*') return { lines: own.slice(1) };
      return { lines: [`Add-ADGroupMember ${a} -Members ${b}`], clicks: t(`Konsola AD → OU działu → prawy przycisk na osobie → „Dodaj do grupy…” → ${a}.`, `AD console → the department OU → right-click the person → "Add to a group…" → ${a}.`) };
    case 'ad.removegroup':
      return { lines: [`Remove-ADGroupMember "${a}" -Members ${b}`], clicks: t(`Konsola AD → OU działu → dwuklik na osobie → „Członek grupy” → ${a} → „Usuń” → OK.`, `AD console → the department OU → double-click the person → "Member Of" → ${a} → "Remove" → OK.`) };
    case 'ad.move':
      return { lines: [`Get-ADUser ${a} | Move-ADObject -TargetPath "${b},${DOMAIN}"`, 'gpupdate /force'], clicks: t(`Konsola AD → znajdź osobę → prawy przycisk → „Przenieś…” → ${b}.`, `AD console → find the person → right-click → "Move…" → ${b}.`) };
    case 'ad.new':
      return { lines: own.slice(0, 1), clicks: t(`Konsola AD → prawy przycisk na ${b} → „Nowy ▸ Użytkownik”, a potem „Dodaj do grupy…”.`, `AD console → right-click ${b} → "New ▸ User", then "Add to a group…".`) };
    case 'gpo.link':
      return { lines: [`New-GPLink -Name ${a} -Target "${b},${DOMAIN}"`], clicks: t(`Konsola AD → „Zasady grupy (GPO)” → prawy przycisk na ${b} → „Połącz istniejący obiekt GPO…” → ${a}.`, `AD console → "Group Policy (GPO)" → right-click ${b} → "Link an Existing GPO…" → ${a}.`) };
    case 'gpo.set':
      return {
        lines: b === 'lockoutThreshold' && fixCommand ? [fixCommand] : [],
        clicks: t(`Konsola AD → „Zasady grupy (GPO)” → prawy przycisk na ${a} → „Edytuj…” → ${GPO_PATH[b]?.pl ?? ''}.`, `AD console → "Group Policy (GPO)" → right-click ${a} → "Edit…" → ${GPO_PATH[b]?.en ?? ''}.`),
      };
    case 'pc.repairtrust':
      return { lines: ['Test-ComputerSecureChannel -Repair'] };
    case 'pc.kill':
      return { lines: [`taskkill /im ${b} /f`], clicks: t('Pulpit użytkownika → „Menedżer zadań” → zaznacz program i zakończ zadanie.', 'User desktop → "Task Manager" → select the program and end the task.') };
    case 'pc.movevideos':
      return { lines: own.length ? ['robocopy C:\\Users\\%USER%\\Videos \\\\FS01\\Biuro\\Nagrania /E /MOVE', 'cleanmgr'] : [], clicks: t('Pulpit użytkownika → „Ten komputer” → „Przenieś na dysk działu” i „Oczyszczanie dysku”.', 'User desktop → "This PC" → "Move to department drive" and "Disk Cleanup".') };
    case 'pc.restart':
      return { lines: ['Restart-Computer'], clicks: t('Pulpit użytkownika → menu Start → „Uruchom ponownie”.', 'User desktop → Start menu → "Restart".') };
    case 'pc.ntpdomain':
      return { lines: ['w32tm /config /syncfromflags:domhier /update'] };
    case 'pc.timesync':
      return { lines: ['w32tm /resync'] };
    case 'prn.cancel':
      return { lines: fixCommand ? [`Get-PrintJob -PrinterName PRN-BIURO -ComputerName FS01`, fixCommand] : [], clicks: t('Pulpit użytkownika → „Drukarki i skanery” → „Otwórz kolejkę” → zaznacz dokument z błędem → „Anuluj”.', 'User desktop → "Printers & scanners" → open the queue → select the failed document → "Cancel".') };
    case 'prn.online':
      return { lines: [], clicks: t('Pulpit użytkownika → „Drukarki i skanery” → „Otwórz kolejkę” → odznacz „Użyj drukarki w trybie offline”.', 'User desktop → "Printers & scanners" → open the queue → untick "Use Printer Offline".') };
    case 'pc.display':
      return { lines: [], clicks: t('Pulpit użytkownika → „Ustawienia” → „Ekran” → „Wiele ekranów” → „Rozszerz te ekrany”. Na prawdziwym komputerze najszybciej: Win+P.', 'User desktop → "Settings" → "Display" → "Multiple displays" → "Extend these displays". On a real PC the quickest way is Win+P.') };
    case 'pc.camera':
      return { lines: [], clicks: t('Pulpit użytkownika → „Ustawienia” → „Prywatność” → włącz dostęp aplikacji do kamery.', 'User desktop → "Settings" → "Privacy" → allow apps to use the camera.') };
    case 'teams.cam':
      return { lines: [], clicks: t('Pulpit użytkownika → „Microsoft Teams” → „Urządzenia” → Kamera → „Kamera USB HD”.', 'User desktop → "Microsoft Teams" → "Devices" → Camera → the USB camera.') };
    case 'od.signin':
      return { lines: [], clicks: t('Pulpit użytkownika → „OneDrive” → „Zaloguj się”.', 'User desktop → "OneDrive" → "Sign in".') };
    case 'od.shortpath':
      return { lines: [], clicks: t('Pulpit użytkownika → „OneDrive” → „Skróć nazwy folderów”.', 'User desktop → "OneDrive" → shorten the folder names.') };
    case 'm365.revoke':
      return { lines: [], clicks: t('Portal Microsoft 365 → Użytkownicy → kliknij osobę → „Wyloguj wszystkie sesje”.', 'Microsoft 365 portal → Users → click the person → sign out of all sessions.') };
    case 'm365.delrule':
      return { lines: [], clicks: t('Portal Microsoft 365 → Użytkownicy → kliknij osobę → „Reguły skrzynki” → „Usuń” przy podejrzanej regule.', 'Microsoft 365 portal → Users → click the person → mailbox rules → delete the suspicious one.') };
    case 'm365.mfareset':
      return { lines: [], clicks: t('Portal Microsoft 365 → Użytkownicy → kliknij osobę → „Wymagaj ponownej rejestracji MFA”.', 'Microsoft 365 portal → Users → click the person → require MFA re-registration.') };
    case 'm365.license':
      return { lines: [], clicks: t('Portal Microsoft 365 → Użytkownicy → kliknij osobę → „Licencje” → zaznacz licencję.', 'Microsoft 365 portal → Users → click the person → "Licences" → tick a licence.') };
    case 'm365.unblock':
      return { lines: [], clicks: t('Portal Microsoft 365 → Użytkownicy → kliknij osobę → „Odblokuj logowanie”.', 'Microsoft 365 portal → Users → click the person → unblock sign-in.') };
    case 'mbx.convert':
      return { lines: [], clicks: t('Portal Microsoft 365 → Użytkownicy → kliknij osobę → „Zamień na skrzynkę współdzieloną”.', 'Microsoft 365 portal → Users → click the person → convert to a shared mailbox.') };
    case 'mbx.grant':
      return {
        lines: [],
        clicks:
          a === 'faktury'
            ? t('Portal Microsoft 365 → ikona koperty „Skrzynki współdzielone” → kliknij skrzynkę → „Dodaj osobę…”.', 'Microsoft 365 portal → the envelope icon "Shared mailboxes" → click the mailbox → add a person.')
            : t('Portal Microsoft 365 → Użytkownicy → kliknij osobę → „Nadaj dostęp do skrzynki…” → wybierz przełożoną.', 'Microsoft 365 portal → Users → click the person → grant mailbox access → pick the manager.'),
      };
    case 'dev.givekey':
      return { lines: [], clicks: t('Portal Microsoft 365 → ikona laptopa „Urządzenia (Intune)” → kliknij urządzenie → „Pokaż klucz odzyskiwania” → „Podyktuj klucz użytkownikowi”.', 'Microsoft 365 portal → the laptop icon "Devices (Intune)" → click the device → show the recovery key → read it to the user.') };
    case 'dev.wipe':
      return { lines: [], clicks: t('Portal Microsoft 365 → ikona laptopa „Urządzenia (Intune)” → kliknij urządzenie → „Wyczyść urządzenie (wipe)”.', 'Microsoft 365 portal → the laptop icon "Devices (Intune)" → click the device → wipe.') };
    default:
      return { lines: [] };
  }
}

const GPO_PATH: Record<string, LocalizedText> = {
  printerBiuro: t('Konfiguracja użytkownika → Preferencje → Ustawienia Panelu sterowania → Drukarki → włącz \\\\FS01\\PRN-BIURO', 'User Configuration → Preferences → Control Panel Settings → Printers → enable \\\\FS01\\PRN-BIURO'),
  usbDeny: t('Konfiguracja komputera → Zasady → Szablony administracyjne → System → Dostęp do magazynu wymiennego → „Odmowa dostępu wszystkim” → Włączone', 'Computer Configuration → Policies → Administrative Templates → System → Removable Storage Access → "Deny all access" → Enabled'),
  lockoutThreshold: t('Konfiguracja komputera → Zasady → Ustawienia systemu Windows → Ustawienia zabezpieczeń → Zasady konta → Zasady blokady konta → „Próg blokady konta” → 5', 'Computer Configuration → Policies → Windows Settings → Security Settings → Account Policies → Account Lockout Policy → "Account lockout threshold" → 5'),
};

function fixStep(ticket: Ticket, variant: TicketVariant, user: string): CoachStep {
  const fix = ticket.fixes.find((f) => f.id === variant.correctFix);
  if (!fix) return { lines: [] };
  if (fix.id === 'escalate') {
    const to = fix.escalateTo && ESCALATION_TARGETS[fix.escalateTo].label;
    return { lines: [], clicks: t(`Panel „Naprawa” po lewej → „Eskaluj” → ${to?.pl ?? ''}.`, `"Fix" panel on the left → "Escalate" → ${to?.en ?? ''}.`) };
  }
  if (!fix.actions?.length || fix.via === 'desk' || fix.via === 'rack') {
    const site = fix.via === 'desk' || fix.via === 'rack';
    return { lines: [], clicks: site ? t(`Panel „Na miejscu” po lewej → „${fix.label.pl}”.`, `"On site" panel on the left → "${fix.label.en}".`) : t(`Panel „Naprawa” po lewej → „${fix.label.pl}”.`, `"Fix" panel on the left → "${fix.label.en}".`) };
  }
  const parts = fix.actions[0].map((a) => forAction(a, fix.command));
  const clicks = parts.map((p) => p.clicks).filter((c): c is LocalizedText => !!c);
  return {
    ssh: parts.find((p) => p.ssh)?.ssh,
    lines: parts.flatMap((p) => p.lines).map((l) => l.replace('%USER%', user)),
    clicks: clicks.length ? t(clicks.map((c) => c.pl).join('\n'), clicks.map((c) => c.en).join('\n')) : undefined,
  };
}

/** Jak wykonać krok: polecenia i/albo droga w okienkach. */
export function coachStep(card: PlanCard, plan: Plan, ticket: Ticket, variant: TicketVariant, user = ticket.reporter.user): CoachStep {
  const body = (card.step ?? '').replace(/^[💬🔎🔐⚙]\s*/u, '');
  switch (card.kind) {
    case 'act':
      return fixStep(ticket, variant, user);
    case 'identity':
      return { lines: [], clicks: t('Panel „Rozmowa” po lewej → „Zweryfikuj tożsamość”.', '"Conversation" panel on the left → "Verify identity".') };
    case 'diagnose':
      return { lines: [], clicks: t('Panel „Diagnoza” po lewej → zaznacz przyczynę → „Zapisz diagnozę”.', '"Diagnosis" panel on the left → pick the cause → save the diagnosis.') };
    case 'verify':
      return { lines: [], clicks: t('Panel „Rozmowa” po lewej → „Poproś, żeby spróbował(a) teraz”.', '"Conversation" panel on the left → "Ask them to try now".') };
    case 'note':
      return { lines: [], clicks: t('Panel „Notatka w zgłoszeniu” na dole po lewej → „Wstaw szablon” i uzupełnij cztery części.', '"Ticket note" panel at the bottom left → insert the template and fill in the four parts.') };
    case 'ask':
      return { lines: [], clicks: card.exact ? t(`Panel „Rozmowa” po lewej → zapytaj: ${card.exact}`, `"Conversation" panel on the left → ask the matching question.`) : t('Panel „Rozmowa” po lewej → wybierz pytanie, które pasuje najbardziej.', '"Conversation" panel on the left → pick the question that fits best.') };
    default:
  }
  if (card.tool === 'terminal' || card.tool === 'ssh') {
    const lines = checkLines(body, ticket);
    const host = /^ssh (\S+)/i.exec(lines[0])?.[1];
    if (host) return lines.length > 1 ? { ssh: host, lines: lines.slice(1) } : { lines };
    if (/^show/i.test(lines[0])) {
      // „show …” działa po zalogowaniu na przełącznik z wcześniejszego kroku
      const before = plan.expected.slice(0, plan.expected.indexOf(card)).reverse();
      const prev = before.map((c) => /^ssh (\S+)/i.exec(c.step ?? '')?.[1]).find(Boolean);
      return { ssh: prev, lines };
    }
    return { lines };
  }
  if (card.tool === 'portal') return { lines: [], clicks: PORTAL.find(([re]) => re.test(body))?.[1] };
  if (card.tool === 'onsite' && card.exact) return { lines: [], clicks: t(`Panel „Na miejscu” po lewej → „${card.exact}”.`, `"On site" panel on the left → "${ticket.checks?.find((c) => c.id === card.ref?.c)?.label.en ?? card.exact}".`) };
  if (card.tool === 'chat' && card.exact) return { lines: [], clicks: t(`Panel „Rozmowa” po lewej → zapytaj: ${card.exact}`, '"Conversation" panel on the left → ask the matching question.') };
  return { lines: [], clicks: LOOK_AT.find(([re]) => re.test(body))?.[1] };
}

/** Polecenia do wpisania TERAZ – z wejściem na przełącznik albo wyjściem z niego, jeśli trzeba. */
export function linesNow(step: CoachStep, session: TermSession): string[] {
  if (!step.lines.length) return [];
  if (step.ssh) {
    if (session.ssh?.toUpperCase() === step.ssh.toUpperCase()) return step.lines;
    return [...leave(session), `ssh ${step.ssh}`, ...step.lines];
  }
  return [...leave(session), ...step.lines];
}
const leave = (s: TermSession) => (!s.ssh ? [] : s.cfg ? ['end', 'exit'] : ['exit']);

// ───────────────────────── znane polecenia ─────────────────────────

/** Nazwa polecenia do liczenia, ile razy już go używano („show vlan”, „net use”, „get-aduser”). */
export function cmdKey(line: string): string {
  const w = line.trim().toLowerCase().split(/\s+/);
  return ['show', 'net', 'w32tm', 'ip', 'switchport', 'no'].includes(w[0]) ? w.slice(0, 2).join(' ') : w[0];
}
/** Po tylu zgłoszeniach z danym poleceniem przewodnik prosi, żeby spróbować z pamięci. */
export const KNOWN_AFTER = 2;

// ───────────────────────── objaśnienie części polecenia ─────────────────────────

export interface CmdPart {
  text: string;
  what: LocalizedText;
}

/** Parametry; `v` = po parametrze stoi wartość, którą pokazujemy razem z nim. */
const PARAMS: Record<string, { v?: boolean; what: LocalizedText }> = {
  '/all': { what: t('pokaż wszystko, także serwer DNS i DHCP', 'show everything, DNS and DHCP servers too') },
  '/renew': { what: t('poproś serwer DHCP o nowy adres', 'ask the DHCP server for a new address') },
  '/r': { what: t('krótki raport: lista zasad, które zadziałały', 'short report: the list of policies that applied') },
  '/groups': { what: t('pokaż grupy, do których należy zalogowana osoba', 'show the groups the signed-in person belongs to') },
  '/force': { what: t('pobierz wszystkie zasady od nowa, nie tylko zmienione', 'fetch all policies again, not just changed ones') },
  '/im': { v: true, what: t('nazwa programu do zamknięcia (image name)', 'name of the program to close (image name)') },
  '/f': { what: t('na siłę (force), bo program się zawiesił', 'by force, because the program hangs') },
  '/query': { what: t('zapytaj, nic nie zmieniaj', 'just ask, change nothing') },
  '/status': { what: t('pokaż bieżący stan', 'show the current state') },
  '/config': { what: t('zmień ustawienia', 'change the settings') },
  '/syncfromflags:domhier': { what: t('bierz czas z domeny (od kontrolera domeny)', 'take the time from the domain (domain controller)') },
  '/update': { what: t('zastosuj zmianę od razu', 'apply the change right away') },
  '/resync': { what: t('zsynchronizuj zegar teraz', 'sync the clock now') },
  '/e': { what: t('razem z podfolderami', 'including subfolders') },
  '/move': { what: t('przenieś, czyli po skopiowaniu usuń ze starego miejsca', 'move: delete from the old place after copying') },
  '-type=srv': { what: t('szukaj rekordu SRV, czyli wpisu „gdzie jest ta usługa”', 'look for an SRV record: "where is this service"') },
  '-properties': { v: true, what: t('które dodatkowe informacje pokazać (* = wszystkie)', 'which extra details to show (* = all)') },
  '-lockedout': { what: t('tylko konta zablokowane', 'only locked accounts') },
  '-computername': { v: true, what: t('na którym komputerze sprawdzić (tu: na serwerze, nie u siebie)', 'which computer to check (here: the server, not this one)') },
  '-target': { v: true, what: t('miejsce w domenie: OU (dział) i na końcu domena firma.local', 'the place in the domain: the OU, then the domain firma.local') },
  '-targetpath': { v: true, what: t('dokąd przenieść: OU (dział) i na końcu domena firma.local', 'where to move it: the OU, then the domain firma.local') },
  '-path': { v: true, what: t('gdzie utworzyć konto: OU (dział) i domena firma.local', 'where to create the account: the OU and the domain firma.local') },
  '-name': { v: true, what: t('nazwa zasady GPO', 'name of the GPO') },
  '-reporttype': { v: true, what: t('format raportu', 'report format') },
  '-members': { v: true, what: t('login osoby', 'the login of the person') },
  '-identity': { v: true, what: t('czego dotyczy polecenie', 'what the command applies to') },
  '-reset': { what: t('ustaw nowe hasło bez podawania starego', 'set a new password without the old one') },
  '-changepasswordatlogon': { v: true, what: t('użytkownik musi zmienić hasło przy logowaniu ($true = tak)', 'the user must change the password at logon ($true = yes)') },
  '-interfacealias': { v: true, what: t('nazwa karty sieciowej', 'name of the network adapter') },
  '-resetserveraddresses': { what: t('usuń ręcznie wpisany DNS i bierz go z DHCP', 'remove the manual DNS and take it from DHCP') },
  '-dhcp': { v: true, what: t('włącz automatyczny adres z DHCP', 'turn on the automatic address from DHCP') },
  '-port': { v: true, what: t('numer portu, czyli konkretna usługa (445 = pliki, 3389 = pulpit zdalny)', 'port number, i.e. a specific service (445 = files, 3389 = remote desktop)') },
  '-lockoutthreshold': { v: true, what: t('po ilu złych hasłach konto się blokuje', 'after how many bad passwords the account locks') },
  '-repair': { what: t('nie tylko sprawdź, ale od razu napraw', 'not just check, repair it too') },
  '-printername': { v: true, what: t('nazwa drukarki', 'printer name') },
  '-id': { v: true, what: t('numer zadania w kolejce (z Get-PrintJob)', 'job number in the queue (from Get-PrintJob)') },
};

const value = (tok: string): LocalizedText => {
  const s = tok.replace(/^"|"$/g, '');
  if (/^\d+\.\d+\.\d+\.\d+$/.test(s)) return t('adres IP urządzenia', 'IP address of the device');
  if (/^_ldap/i.test(s)) return t('stała nazwa, pod którą domena ogłasza swój kontroler', 'the fixed name under which the domain announces its controller');
  if (/^(GG_|Domain )/i.test(s)) return t('nazwa grupy w AD', 'name of the group in AD');
  if (s.startsWith('\\\\')) return t('folder na serwerze: \\\\serwer\\udział', 'a folder on the server: \\\\server\\share');
  if (/^[A-Z]:$/i.test(s)) return t('litera dysku', 'drive letter');
  if (/^[A-Z]:\\/i.test(s)) return t('skąd: folder na komputerze', 'from: a folder on the PC');
  if (/^(PC|LT|SW|PRN|FS|DC)\d*-?/i.test(s)) return t('nazwa urządzenia', 'name of the device');
  return t('nazwa: login, usługa albo obiekt, którego szukasz', 'a name: the login, service or object you are after');
};

/** Rozkłada polecenie na części z objaśnieniem. */
export function explainParts(line: string): CmdPart[] {
  const whole = helpFor(line);
  // Cisco IOS: objaśniamy całą linię naraz
  if (/^(show|configure|interface|switchport|ip |no |shutdown|end|exit)/i.test(line)) return whole ? [{ text: line, what: whole }] : [];
  const toks = line.match(/"[^"]*"|\S+/g) ?? [];
  const out: CmdPart[] = [];
  let cmd = true;
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i];
    if (tok === '|') {
      out.push({ text: '|', what: t('przekaż wynik do następnego polecenia', 'pass the result to the next command') });
      cmd = true;
    } else if (cmd) {
      const two = tok.toLowerCase() === 'net' && toks[i + 1] ? `${tok} ${toks[++i]}` : tok;
      const h = helpFor(two);
      if (h) out.push({ text: two, what: h });
      cmd = false;
    } else {
      const p = PARAMS[tok.toLowerCase()];
      if (p?.v && toks[i + 1]) out.push({ text: `${tok} ${toks[++i]}`, what: p.what });
      else out.push({ text: tok, what: p?.what ?? value(tok) });
    }
  }
  return out;
}

// ───────────────────────── na co patrzeć w wyniku ─────────────────────────

const LOOK: [RegExp, LocalizedText][] = [
  [/^ipconfig \/renew/i, t('Nowy adres 10.10.x.x = DHCP działa. „unable to contact your DHCP server” = serwer DHCP nie odpowiada.', 'A new 10.10.x.x address = DHCP works. "unable to contact your DHCP server" = the DHCP server is silent.')],
  [/^ipconfig/i, t('IPv4: powinno być 10.10.x.x. 169.254.x.x = brak odpowiedzi z DHCP. „Media disconnected” = kabel albo port. DNS powinien być 10.10.10.10.', 'IPv4 should be 10.10.x.x. 169.254.x.x = no answer from DHCP. "Media disconnected" = cable or port. DNS should be 10.10.10.10.')],
  [/^ping/i, t('„Reply from…” = urządzenie działa i jest w sieci. „Request timed out” = wyłączone, odłączone albo coś blokuje drogę.', '"Reply from…" = the device is up and reachable. "Request timed out" = it is off, disconnected or the path is blocked.')],
  [/^nslookup/i, t('Adres 10.10.x.x w wyniku = DNS zna tę nazwę. „Non-existent domain” albo „timed out” = zły serwer DNS lub DNS nie działa.', 'A 10.10.x.x address = DNS knows the name. "Non-existent domain" or "timed out" = wrong DNS server or DNS is down.')],
  [/^get-service/i, t('Kolumna Status: Running = działa, Stopped = zatrzymana.', 'Status column: Running = works, Stopped = stopped.')],
  [/^get-aduser/i, t('Enabled: False = konto wyłączone. LockedOut: True = zablokowane. PasswordExpired: True = hasło wygasło. DistinguishedName mówi, w której OU jest konto. „Cannot find” = takiego konta nie ma.', 'Enabled: False = disabled. LockedOut: True = locked. PasswordExpired: True = password expired. DistinguishedName tells which OU it is in. "Cannot find" = no such account.')],
  [/^search-adaccount/i, t('Jeśli osoba jest na liście, jej konto jest zablokowane. Pusty wynik = nikt nie jest zablokowany.', 'If the person is listed, the account is locked. Empty result = nobody is locked.')],
  [/^get-adprincipalgroupmembership/i, t('Szukaj grupy działu, np. GG_Biuro. Jeśli jej brakuje, osoba nie ma dostępu do rzeczy tego działu.', 'Look for the department group, e.g. GG_Biuro. If it is missing, the person has no access to that department.')],
  [/^get-adgroupmember/i, t('Czy na liście są właściwe osoby? Ktoś zbędny albo czyjś brak to trop.', 'Are the right people listed? Someone extra or missing is a clue.')],
  [/^whoami/i, t('Czy jest tu grupa działu, np. GG_Ksiegowosc? Bez niej nie ma dostępu do folderu.', 'Is the department group here, e.g. GG_Ksiegowosc? Without it there is no folder access.')],
  [/^net use \S+:/i, t('„completed successfully” = dysk podłączony. „System error 5” = brak uprawnień, a nie awaria sieci.', '"completed successfully" = drive mapped. "System error 5" = no permission, not a network fault.')],
  [/^net use/i, t('Czy brakujący dysk jest na liście? Jeśli nie, komputer go w ogóle nie podłączył.', 'Is the missing drive listed? If not, the PC never mapped it.')],
  [/^gpresult/i, t('Czy na liście „Applied Group Policy Objects” jest zasada, której się spodziewasz? Jeśli nie, nie dotarła do komputera.', 'Is the policy you expect under "Applied Group Policy Objects"? If not, it never reached the PC.')],
  [/^get-gpinheritance/i, t('Wiersz GpoLinks: zasady podpięte do tej OU. Jeśli potrzebnej tu nie ma, nie działa.', 'GpoLinks line: policies linked to this OU. If the one you need is missing, it does not apply.')],
  [/^get-gporeport/i, t('Sprawdź, gdzie zasada jest podpięta i czy ustawienie w środku jest włączone. Pusty raport = ktoś usunął ustawienie.', 'See where the policy is linked and whether the setting inside is on. An empty report = someone removed the setting.')],
  [/^get-addefaultdomainpasswordpolicy/i, t('LockoutThreshold: 0 = konta nigdy się nie blokują, więc ktoś może zgadywać hasła bez końca.', 'LockoutThreshold: 0 = accounts never lock, so passwords can be guessed forever.')],
  [/^test-computersecurechannel/i, t('True = komputer i domena sobie ufają. False = zaufanie zerwane.', 'True = the PC and the domain trust each other. False = the trust is broken.')],
  [/^test-netconnection/i, t('TcpTestSucceeded: True = usługa odpowiada. False = usługa albo droga do niej nie działa.', 'TcpTestSucceeded: True = the service answers. False = the service or the path to it is down.')],
  [/^get-printer/i, t('Kolumna stanu: Normal = gotowa, Offline albo Error = problem. „spooler service is not reachable” = nie działa usługa bufora wydruku.', 'Status: Normal = ready, Offline or Error = a problem. "spooler service is not reachable" = the Print Spooler is stopped.')],
  [/^get-volume/i, t('SizeRemaining to wolne miejsce. Poniżej kilku GB Windows zaczyna mieć kłopoty.', 'SizeRemaining is the free space. Below a few GB Windows gets into trouble.')],
  [/^tasklist/i, t('Czy program, który użytkownik zamknął, nadal jest na liście? Wtedy wisi i trzyma plik.', 'Is a program the user closed still listed? Then it hangs and holds the file.')],
  [/^w32tm \/query/i, t('Source: powinien być DC01. „service has not been started” = usługa czasu nie działa. Inne źródło = zły zegar.', 'Source should be DC01. "service has not been started" = the time service is off. Another source = the wrong clock.')],
  [/^ssh/i, t('Znak zachęty zmieni się na nazwę przełącznika, np. SW-BIURO#. Od teraz wpisujesz polecenia Cisco. Wyjście: exit.', 'The prompt changes to the switch name, e.g. SW-BIURO#. From now on you type Cisco commands. Leave with: exit.')],
  [/^show interfaces status/i, t('connected = działa, notconnect = nic nie jest podłączone, err-disabled = przełącznik sam wyłączył port. Sprawdź też kolumnę Vlan.', 'connected = works, notconnect = nothing plugged in, err-disabled = the switch shut the port itself. Check the Vlan column too.')],
  [/^show vlan/i, t('Znajdź port komputera. Biuro = VLAN 20, Księgowość = 30, IT = 50, Sprzedaż = 60. Port w innym VLAN-ie = zła sieć.', 'Find the PC port. Office = VLAN 20, Accounting = 30, IT = 50, Sales = 60. A port in another VLAN = the wrong network.')],
  [/^show logging/i, t('Szukaj wpisu z nazwą portu, np. BPDUGUARD – mówi, dlaczego port się wyłączył.', 'Look for an entry with the port name, e.g. BPDUGUARD – it says why the port shut down.')],
  [/^show running-config/i, t('Na tym interfejsie powinna być linia „ip helper-address 10.10.10.10”. Bez niej prośby o adres nie docierają do DHCP.', 'This interface should have "ip helper-address 10.10.10.10". Without it address requests never reach DHCP.')],
];

/** Na co patrzeć w wyniku polecenia. */
export const lookFor = (line: string): LocalizedText | undefined => LOOK.find(([re]) => re.test(line.trim()))?.[1];
