/**
 * Microsoft 365 / Entra ID / Intune – chmurowa część kont firmy.
 * Stan liczony z danych bazowych i awarii typu 'flag' (np. brak licencji, stary telefon w MFA, reguła przekazywania).
 * UPROSZCZENIE: konta chmurowe mają te same loginy co AD (synchronizacja Entra Connect), domena poczty to firma.pl.
 */
import { activeDirectory } from '../data/activeDirectory';
import type { Fault, LocalizedText } from '../types';

const T = (pl: string, en: string): LocalizedText => ({ pl, en });
export const MAIL_DOMAIN = 'firma.pl';
export const LICENSES = ['Microsoft 365 Business Standard', 'Microsoft 365 Business Premium'] as const;

export interface SignIn {
  time: string;
  app: string;
  where: string;
  ip: string;
  ok: boolean;
  detail?: LocalizedText;
  risky?: boolean;
}

export interface CloudUser {
  sam: string;
  upn: string;
  displayName: string;
  licenses: string[];
  blocked: boolean;
  mfa: { method: string; device: string; stale?: boolean }[];
  signIns: SignIn[];
  sessions: number;
  rules: { name: string; action: LocalizedText; suspicious?: boolean }[];
  mailboxType: 'user' | 'shared';
}

export interface SharedMailbox {
  id: string;
  address: string;
  name: string;
  owner: string;
  members: string[];
}

export interface CloudDevice {
  id: string;
  user: string;
  model: string;
  os: string;
  compliant: boolean;
  complianceNote?: LocalizedText;
  encrypted: boolean;
  recoveryKeyId: string;
  /** Laptop czeka na ekranie odzyskiwania BitLocker. */
  recoveryPending?: boolean;
  lastSync: string;
}

export interface CloudState {
  users: CloudUser[];
  mailboxes: SharedMailbox[];
  devices: CloudDevice[];
}

const PHONES = ['iPhone 13', 'Samsung Galaxy S22', 'iPhone 14', 'Xiaomi Redmi Note 12', 'Samsung Galaxy A54', 'iPhone 12'];
const DEPT_MAILBOX: Record<string, string> = { 'OU=Biuro': 'biuro', 'OU=Ksiegowosc': 'faktury', 'OU=Sprzedaz': 'sprzedaz', 'OU=IT': 'it' };

export const SHARED_MAILBOXES: SharedMailbox[] = [
  { id: 'biuro', address: `biuro@${MAIL_DOMAIN}`, name: 'Biuro', owner: 'mzielinski', members: [] },
  { id: 'faktury', address: `faktury@${MAIL_DOMAIN}`, name: 'Faktury', owner: 'awisniewska', members: [] },
  { id: 'sprzedaz', address: `sprzedaz@${MAIL_DOMAIN}`, name: 'Sprzedaż', owner: 'awozniak', members: [] },
  { id: 'it', address: `it@${MAIL_DOMAIN}`, name: 'IT', owner: 'tlewandowski', members: [] },
];

/** Laptopy zarządzane w Intune (praca zdalna) – nie ma ich na mapie biura. */
export const LAPTOPS: CloudDevice[] = [
  { id: 'LT-BIURO-01', user: 'pnowak', model: 'Dell Latitude 5440', os: 'Windows 11 Pro', compliant: true, encrypted: true, recoveryKeyId: '6A2F1C0B', lastSync: '08:12' },
  { id: 'LT-SPRZED-01', user: 'awozniak', model: 'Dell Latitude 5440', os: 'Windows 11 Pro', compliant: true, encrypted: true, recoveryKeyId: '91D4E7A3', lastSync: '07:58' },
  { id: 'LT-SPRZED-02', user: 'jkozlowski', model: 'Lenovo ThinkPad T14', os: 'Windows 11 Pro', compliant: true, encrypted: true, recoveryKeyId: '3C8B52F0', lastSync: '08:31' },
  { id: 'LT-IT-01', user: 'tlewandowski', model: 'Lenovo ThinkPad T14', os: 'Windows 11 Pro', compliant: true, encrypted: true, recoveryKeyId: 'E05A9D14', lastSync: '08:40' },
];

export const upnOf = (sam: string) => `${sam}@${MAIL_DOMAIN}`;

/** Klucz odzyskiwania BitLocker (48 cyfr) – deterministyczny dla urządzenia. */
export function recoveryKey(id: string): string {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return Array.from({ length: 8 }, (_, i) => String((h >> (i * 3)) % 1000000).padStart(6, '0').slice(0, 6)).join('-');
}

function baseState(): CloudState {
  const users: CloudUser[] = activeDirectory.users.map((u, i) => ({
    sam: u.sam,
    upn: upnOf(u.sam),
    displayName: u.displayName,
    licenses: [u.ou === 'OU=IT' ? LICENSES[1] : LICENSES[0]],
    blocked: false,
    mfa: [{ method: 'Microsoft Authenticator', device: PHONES[i % PHONES.length] }],
    signIns: [
      { time: '08:0' + (i % 10), app: 'Outlook', where: 'Biuro, Polska', ip: '203.0.113.10', ok: true },
      { time: '07:5' + (i % 10), app: 'Windows Sign-in', where: 'Biuro, Polska', ip: '203.0.113.10', ok: true },
    ],
    sessions: 2,
    rules: [],
    mailboxType: 'user',
  }));
  const mailboxes = SHARED_MAILBOXES.map((m) => ({ ...m, members: activeDirectory.users.filter((u) => DEPT_MAILBOX[u.ou] === m.id).map((u) => u.sam) }));
  const pcs: CloudDevice[] = activeDirectory.users
    .filter((u) => u.sam !== 'gosc')
    .map((u, i) => ({ id: pcOf(u.sam), user: u.sam, model: 'Dell OptiPlex 7010', os: 'Windows 11 Pro', compliant: true, encrypted: true, recoveryKeyId: (0x1a2b3c4d + i * 7919).toString(16).toUpperCase().slice(0, 8), lastSync: '07:4' + (i % 10) }));
  return { users, mailboxes, devices: [...pcs, ...LAPTOPS.map((l) => ({ ...l }))] };
}

const PC_OF: Record<string, string> = {
  jkowalska: 'PC-BIURO-01', pnowak: 'PC-BIURO-02', mzielinski: 'PC-BIURO-03',
  awisniewska: 'PC-KSIEG-01', kwojcik: 'PC-KSIEG-02', tkaminska: 'PC-KSIEG-03',
  tlewandowski: 'PC-IT-01', kdabrowski: 'PC-IT-02', mszymanski: 'PC-IT-03',
  awozniak: 'PC-SPRZED-01', jkozlowski: 'PC-SPRZED-02', ejankowska: 'PC-SPRZED-03',
};
const pcOf = (sam: string) => PC_OF[sam] ?? 'PC-?';

/** Stan chmury z awariami zgłoszenia (flagi). */
export function deriveCloud(faults: Fault[] = []): CloudState {
  const s = baseState();
  const user = (sam: string) => s.users.find((u) => u.sam === sam);
  for (const f of faults) {
    if (f.type !== 'flag') continue;
    const u = user(f.target);
    switch (f.key) {
      case 'mfaOldPhone':
        if (u) {
          u.mfa = [{ method: 'Microsoft Authenticator', device: f.value ?? 'iPhone 11', stale: true }];
          u.signIns.unshift({ time: '08:47', app: 'Outlook', where: 'Biuro, Polska', ip: '203.0.113.10', ok: false, detail: T('MFA: brak odpowiedzi z aplikacji (powiadomienie wysłane na stary telefon)', 'MFA: no response from the app (prompt sent to the old phone)') });
        }
        break;
      case 'noLicense':
        if (u) {
          u.licenses = [];
          u.signIns.unshift({ time: '08:15', app: 'Outlook', where: 'Biuro, Polska', ip: '203.0.113.10', ok: true, detail: T('Zalogowano, ale skrzynka nie istnieje (brak licencji z Exchange Online)', 'Signed in, but no mailbox exists (no Exchange Online licence)') });
        }
        break;
      case 'signInBlocked':
        if (u) {
          u.blocked = true;
          u.signIns.unshift({ time: '08:15', app: 'Outlook', where: 'Biuro, Polska', ip: '203.0.113.10', ok: false, detail: T('Błąd 53003/50057: konto zablokowane do logowania przez administratora', 'Error 50057: account sign-in blocked by an administrator') });
        }
        break;
      case 'inboxRule':
        if (u) u.rules.push({ name: '..', action: T('Przekaż wszystkie wiadomości do rachunki.firma@gmail-poczta.com i oznacz jako przeczytane', 'Forward all messages to rachunki.firma@gmail-poczta.com and mark as read'), suspicious: true });
        break;
      case 'riskySignIn':
        if (u) {
          u.signIns.unshift({ time: '10:44', app: 'Outlook Web', where: 'Lagos, Nigeria', ip: '102.89.34.17', ok: true, risky: true, detail: T('Ryzykowne logowanie: nietypowa lokalizacja', 'Risky sign-in: unfamiliar location') });
          u.sessions = 3;
        }
        break;
      case 'vpnMfaTimeout':
        if (u) u.signIns.unshift({ time: '08:52', app: 'VPN firmy (R1, IKEv2)', where: 'Dom, Polska', ip: '83.24.101.7', ok: false, detail: T('MFA: powiadomienie nie zostało zatwierdzone w czasie (timeout)', 'MFA: the prompt was not approved in time (timeout)') });
        break;
      case 'vpnPasswordExpired':
        if (u) u.signIns.unshift({ time: '08:52', app: 'VPN firmy (R1, IKEv2)', where: 'Dom, Polska', ip: '83.24.101.7', ok: false, detail: T('Hasło wygasło – logowanie odrzucone', 'Password expired – sign-in rejected') });
        break;
      case 'mfaFatigue':
        if (u) {
          // Atak „zmęczenia MFA”: hasło jest dobre, napastnik zasypuje użytkownika prośbami o zatwierdzenie
          if (f.value === 'approved') {
            u.signIns.unshift({ time: '10:31', app: 'Outlook Web', where: 'Frankfurt, Niemcy', ip: '45.137.21.9', ok: true, risky: true, detail: T('MFA zatwierdzone przez użytkownika po serii odrzuceń – logowanie udane', 'MFA approved by the user after a series of denials – sign-in succeeded') });
            u.sessions = 3;
          }
          ['10:29', '10:24', '10:18', '10:11', '10:05'].forEach((time) => u.signIns.unshift({ time, app: 'Outlook Web', where: 'Frankfurt, Niemcy', ip: '45.137.21.9', ok: false, risky: true, detail: T('Hasło poprawne. MFA: odrzucone przez użytkownika', 'Password correct. MFA: denied by the user') }));
          u.signIns.sort((a, b) => b.time.localeCompare(a.time));
        }
        break;
      case 'deviceLost': {
        const d = s.devices.find((x) => x.id === f.target);
        if (d) d.lastSync = `${T('wczoraj', 'yesterday').pl} ${f.value ?? ''}`.trim();
        break;
      }
      case 'mbxNoAccess': {
        const [mbx, sam] = f.target.split(':');
        const m = s.mailboxes.find((x) => x.id === mbx);
        if (m) m.members = m.members.filter((x) => x !== sam);
        break;
      }
      case 'bitlockerRecovery': {
        const d = s.devices.find((x) => x.id === f.target);
        if (d) {
          d.recoveryPending = true;
          d.lastSync = T('wczoraj', 'yesterday').pl;
        }
        break;
      }
      case 'nonCompliant': {
        const d = s.devices.find((x) => x.id === f.target);
        if (d) {
          d.compliant = false;
          d.complianceNote = T('Niezgodne: brak aktualizacji zabezpieczeń od 35 dni', 'Not compliant: no security updates for 35 days');
        }
        break;
      }
    }
  }
  return s;
}

/** Flaga z listy awarii (do pulpitu i portalu). */
export function flagOf(faults: Fault[], key: string, target?: string): (Fault & { type: 'flag' }) | undefined {
  return faults.find((f): f is Fault & { type: 'flag' } => f.type === 'flag' && f.key === key && (target === undefined || f.target === target));
}
