/**
 * Stan pulpitu Windows komputera zgłaszającego – liczony z tej samej topologii i AD co terminal.
 * Dzięki temu pulpit, terminal i mapa zawsze pokazują to samo: odłączony kabel, wygasłe hasło, pełny dysk…
 * UPROSZCZENIE: zmiany na pulpicie (IP, DNS, usługi…) są akcjami sprawdzanymi przez tryb Help Desk – stan zmienia się dopiero, gdy naprawią zgłoszenie.
 */
import { findUser, gposFor, officePrinterInstalled, policyApplies } from './ad';
import { flagOf } from './m365';
import { queueFor, type PrintJob } from './printQueue';
import { canLocateDc, hostL2, reachIp, resolve, shareAccess } from './diagnostics';
import { prefixToMask } from './ip';
import { getDevice, primaryIface } from './network';
import type { ActiveDirectory, DeviceId, Fault, LocalizedText, Topology } from '../types';

export interface Mail {
  from: string;
  subject: LocalizedText;
  body: LocalizedText;
  time: string;
  suspicious?: boolean;
}

/** Dodatki zależne od zgłoszenia – rzeczy, których nie widać w sieci (ekran, poczta, komunikaty). */
export interface DeskOverride {
  display?: 'extend' | 'duplicate';
  /** Komunikat logowania zamiast pulpitu. */
  logon?: LocalizedText;
  popups?: LocalizedText[];
  mails?: Mail[];
  printer?: 'jam';
  folders?: [string, number][];
  /** Na monitorze użytkownika nie ma obrazu (zdalnie pulpit działa normalnie). */
  localScreenDark?: boolean;
  /** Użytkownik pracuje z domu – pulpitu zdalnego nie ma. */
  offsite?: boolean;
  camera?: 'ok' | 'shutter' | 'privacy' | 'virtual';
  onedrive?: 'ok' | 'signedout' | 'longpath';
  updatePendingReboot?: boolean;
  /** W komputerze jest pendrive (blokadę nośników liczymy z GPO). */
  usb?: boolean;
}

/** Awarie typu 'flag' dotyczące komputera → dodatki pulpitu (kamera, OneDrive, aktualizacje, praca z domu). */
export function flagOverrides(faults: Fault[], host: DeviceId): DeskOverride {
  const has = (key: string) => faults.some((f) => f.type === 'flag' && f.key === key && f.target === host);
  const ov: DeskOverride = {};
  if (has('offsite')) ov.offsite = true;
  if (has('camShutter')) ov.camera = 'shutter';
  if (has('camPrivacy')) ov.camera = 'privacy';
  if (has('teamsWrongCam')) ov.camera = 'virtual';
  if (has('odSignedOut')) ov.onedrive = 'signedout';
  if (has('odPathTooLong')) ov.onedrive = 'longpath';
  if (has('updatePendingReboot')) ov.updatePendingReboot = true;
  return ov;
}

export interface DesktopState {
  host: DeviceId;
  hostname: string;
  user: string;
  displayName: string;
  laptop: boolean;
  power: 'on' | 'off';
  /** Zdalnie (RDP ze stacji technika) czy trzeba podejść do biurka. */
  access: 'remote' | 'desk';
  logon: LocalizedText | null;
  net: {
    /** Nazwa karty i model (Połączenia sieciowe, Menedżer urządzeń). */
    adapter: { name: string; model: string; mac: string };
    connected: boolean;
    mode: 'dhcp' | 'static' | 'apipa' | 'none';
    ip?: string;
    mask?: string;
    gateway?: string;
    dns: string[];
    internet: boolean;
    domain: boolean;
  };
  drives: { letter: string; label: string; unc?: string; freeGb: number; sizeGb: number; available: boolean }[];
  services: { name: string; display: string; running: boolean }[];
  printer: {
    status: 'ready' | 'offline' | 'jam' | 'spooler';
    /** Drukarka Biura jest dodana na tym komputerze (GPO + sterownik). */
    installed: boolean;
    /** Kolejka widziana z komputera (lokalna w trybie offline albo wspólna na FS01). */
    queue: { queue: string; offline: boolean; jobs: PrintJob[] };
  };
  /** Pendrive: brak, otwiera się, albo blokuje go zasada GPO_Blokada_USB. */
  usb: 'none' | 'open' | 'blocked';
  display: 'extend' | 'duplicate';
  folders: [string, number][];
  mails: Mail[];
  popups: LocalizedText[];
  perf: { cpu: number; ram: number; disk: number };
  localScreenDark: boolean;
  offsite: boolean;
  camera: 'ok' | 'shutter' | 'privacy' | 'virtual';
  onedrive: 'ok' | 'signedout' | 'longpath';
  update: 'ok' | 'reboot' | 'error';
}

const T = (pl: string, en: string): LocalizedText => ({ pl, en });
export const TECH_PC = 'PC-IT-01';
const INTERNET_IP = '198.51.100.24';

const BASE_MAILS: Mail[] = [
  { from: 'kadry@firma.local', subject: T('Wigilia firmowa – zapisy do piątku', 'Company Christmas party – sign up by Friday'), body: T('Zapraszamy na wigilię firmową 22.12 o 15:00. Zapisy w kadrach.', 'Join us for the Christmas party on 22 Dec at 3 pm. Sign up with HR.'), time: '07:52' },
  { from: 'helpdesk@firma.local', subject: T('Przypomnienie: hasło zmieniamy co 90 dni', 'Reminder: passwords change every 90 days'), body: T('Nigdy nie podawaj hasła przez telefon ani mail. IT nigdy o nie nie prosi.', 'Never give your password by phone or email. IT never asks for it.'), time: 'pon.' },
];

const LOCAL_SERVICES: [string, string][] = [
  ['Spooler', 'Bufor wydruku / Print Spooler'],
  ['Dnscache', 'Klient DNS / DNS Client'],
  ['LanmanWorkstation', 'Stacja robocza / Workstation'],
  ['Netlogon', 'Netlogon'],
  ['wuauserv', 'Windows Update'],
  ['WSearch', 'Wyszukiwanie / Windows Search'],
  ['W32Time', 'Czas systemu Windows / Windows Time'],
];

export function desktopState(topo: Topology, ad: ActiveDirectory, host: DeviceId, user: string, ov: DeskOverride = {}, faults: Fault[] = []): DesktopState {
  const dev = getDevice(topo, host);
  const u = findUser(ad, user);
  const nic = primaryIface(dev);
  const power = dev.interfaces.every((i) => i.status === 'down') && !!dev.interfaces.length && dev.kind !== 'laptop' ? 'off' : 'on';
  const l2 = hostL2(topo, host);
  const ip = nic.ip;
  const connected = l2.media && power === 'on';
  const domainOk = connected && canLocateDc(topo, host);
  const techIp = primaryIface(getDevice(topo, TECH_PC)).ip?.address ?? '';
  // Pulpit zdalny działa tylko, gdy ruch przechodzi w obie strony (np. adres z innej sieci = brak odpowiedzi)
  const fromTech = host === TECH_PC || (!!ip && connected && reachIp(topo, TECH_PC, ip.address).ok && reachIp(topo, host, techIp).ok);
  const laptop = dev.kind === 'laptop';

  let logon: LocalizedText | null = ov.logon ?? null;
  if (!logon && u) {
    if (!u.enabled) logon = T('Twoje konto zostało wyłączone. Skontaktuj się z administratorem systemu.', 'Your account has been disabled. Please see your system administrator.');
    else if (u.lockedOut) logon = T('Konto, do którego się odwołano, jest zablokowane i nie można się na nie zalogować.', 'The referenced account is currently locked out and may not be logged on to.');
    else if (u.passwordExpired) logon = T('Hasło użytkownika musi zostać zmienione przed zalogowaniem.', "The user's password must be changed before signing in.");
    else if (dev.trustBroken) logon = T('Relacja zaufania między tą stacją roboczą a domeną podstawową nie powiodła się.', 'The trust relationship between this workstation and the primary domain failed.');
  }

  const internet = connected && reachIp(topo, host, INTERNET_IP).ok && resolve(topo, host, 'portal.example.com').ok;

  // Dyski: C: + dyski sieciowe z GPO (jak w net use)
  const free = dev.diskFreeGb ?? 118.4;
  const drives: DesktopState['drives'] = [{ letter: 'C:', label: 'Windows', freeGb: free, sizeGb: 237.5, available: true }];
  if (u && domainOk && !logon) {
    ad.shares.forEach((s) => {
      const gpoMaps = s.driveLetter === 'K:' && gposFor(ad, u.ou).includes('GPO_Mapowanie_Dyskow');
      if (!gpoMaps || shareAccess(ad, u.sam, s.unc) !== 'ok') return;
      const r = resolve(topo, host, s.server);
      const available = r.ok && reachIp(topo, host, r.address).ok;
      drives.push({ letter: s.driveLetter!, label: s.unc.split('\\').pop()!, unc: s.unc, freeGb: 812, sizeGb: 1024, available });
    });
  }

  const services = LOCAL_SERVICES.map(([name, display]) => ({ name, display, running: !dev.services?.some((s) => s.name === name && !s.running) }));
  const spoolerDown = services.some((s) => s.name === 'Spooler' && !s.running);
  const prn = getDevice(topo, 'PRN-BIURO');
  const prnIp = primaryIface(prn).ip?.address ?? '10.10.20.250';
  const prnOnline = connected && reachIp(topo, host, prnIp).ok;
  const installed = officePrinterInstalled(ad, user) && !flagOf(faults, 'printerDriverMissing', host);
  const printer: DesktopState['printer'] = { status: spoolerDown ? 'spooler' : !prnOnline ? 'offline' : ov.printer === 'jam' ? 'jam' : 'ready', installed, queue: queueFor(faults, host, user) };
  // Blokada nośników to ustawienie komputera: działa z GPO podpiętej do OU=Komputery (albo do domeny)
  const usb: DesktopState['usb'] = !ov.usb ? 'none' : policyApplies(ad, 'OU=Komputery', 'usbDeny') ? 'blocked' : 'open';

  const popups = [...(ov.popups ?? [])];
  if (free < 2) popups.push(T('Za mało miejsca na dysku. Brakuje miejsca na dysku Windows (C:).', 'Low disk space. You are running out of disk space on Windows (C:).'));
  if (power === 'on' && !connected) popups.push(laptop ? T('Brak połączenia z Wi-Fi.', 'Not connected to Wi-Fi.') : T('Kabel sieciowy jest odłączony.', 'A network cable is unplugged.'));
  const update: DesktopState['update'] = services.some((s) => s.name === 'wuauserv' && !s.running) ? 'error' : ov.updatePendingReboot ? 'reboot' : 'ok';
  if (update === 'error') popups.push(T('Nie udało się zainstalować aktualizacji. Spróbujemy ponownie później.', 'Updates failed to install. We will try again later.'));
  if (update === 'reboot') popups.push(T('Twoje urządzenie wymaga ponownego uruchomienia, aby zainstalować aktualizacje.', 'Your device needs a restart to install updates.'));
  if (ov.onedrive && ov.onedrive !== 'ok') popups.push(ov.onedrive === 'signedout' ? T('OneDrive: zaloguj się, aby synchronizować pliki.', 'OneDrive: sign in to sync your files.') : T('OneDrive: nie można przekazać 1 pliku.', "OneDrive: can't upload 1 file."));

  return {
    host,
    hostname: dev.hostname,
    user,
    displayName: u?.displayName ?? (user === 'gosc' ? 'Gość' : user),
    laptop,
    power,
    access: fromTech ? 'remote' : 'desk',
    logon: power === 'on' ? logon : null,
    net: {
      adapter: { name: laptop ? 'Wi-Fi' : 'Ethernet', model: laptop ? 'Intel(R) Wi-Fi 6 AX201 160MHz' : 'Intel(R) Ethernet Connection (7) I219-LM', mac: (nic.mac ?? '').toUpperCase().replace(/:/g, '-') },
      connected,
      mode: !connected || !ip ? 'none' : ip.source,
      ip: connected ? ip?.address : undefined,
      mask: connected && ip ? prefixToMask(ip.prefix) : undefined,
      gateway: connected ? ip?.gateway : undefined,
      dns: connected ? (ip?.dns ?? []) : [],
      internet,
      domain: domainOk,
    },
    drives,
    services,
    printer,
    usb,
    display: ov.display ?? 'extend',
    folders: ov.folders ?? [
      ['Dokumenty', 4.2],
      ['Pulpit', 1.1],
      ['Pobrane', 2.8],
      ['Wideo', 0.4],
    ],
    mails: [...(ov.mails ?? []), ...BASE_MAILS],
    popups,
    perf: { cpu: 7, ram: 46, disk: free < 2 ? 100 : 3 },
    localScreenDark: !!ov.localScreenDark,
    offsite: !!ov.offsite,
    camera: ov.camera ?? 'ok',
    onedrive: ov.onedrive ?? 'ok',
    update,
  };
}
