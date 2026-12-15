/**
 * Pulpit Windows komputera zgłaszającego (zdalnie albo „przy biurku”).
 * Okna: Ten komputer, Menedżer zadań, Ustawienia (sieć, ekran), Drukarki, Poczta.
 * Wszystko liczone z bieżącego stanu sieci i AD (engine/desktop.ts) – pulpit pokazuje te same awarie co terminal.
 * Zmiany (adres IP, DNS, tryb ekranu, usługi, sprzątanie dysku) to akcje sprawdzane przez tryb Help Desk,
 * tak samo jak polecenia w terminalu.
 * UPROSZCZENIE: zmiana, która nie naprawia zgłoszenia, nie zmienia wyglądu pulpitu (symulator tylko ją zapisuje).
 */
import { AnimatePresence, motion } from 'framer-motion';
import { Cable, Cloud, CloudOff, Folder, Footprints, House, MonitorSmartphone, TriangleAlert, User, VideoOff, Wifi, WifiOff, X as XIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { activeDirectory } from '../../data/activeDirectory';
import { DESK_SCENES } from '../../data/desktopScenes';
import { topology } from '../../data/topology';
import { deriveAd } from '../../engine/ad';
import { desktopState, flagOverrides, type DesktopState } from '../../engine/desktop';
import { deriveTopology } from '../../engine/network';
import type { Line } from '../../engine/terminal';
import { useT } from '../../i18n/useT';
import { activeFaults, getTicket, useHelpdesk } from '../../state/helpdeskStore';
import { fmtClock, useShift } from '../../state/shiftStore';
import { EventViewer } from './EventViewer';

type App = 'explorer' | 'taskmgr' | 'settings' | 'printers' | 'mail' | 'recycle' | 'teams' | 'onedrive' | 'events';

const TXT = {
  pl: {
    remote: 'Pulpit zdalny',
    desk: 'Przy biurku',
    deskWhy: 'nie da się połączyć zdalnie – podchodzisz do stanowiska',
    readOnly: 'Działasz jak na prawdziwym komputerze – symulator sprawdza każdą zmianę.',
    edit: 'Edytuj',
    save: 'Zapisz',
    cancel: 'Anuluj',
    dnsAssign: 'Przypisanie serwera DNS',
    preferred: 'Preferowany DNS',
    alternate: 'Alternatywny DNS',
    badIp: 'Sprawdź adresy – każdy ma mieć postać 4 liczb 0–255, np. 10.10.20.50.',
    staticDns: 'Przy ręcznym adresie IP serwery DNS też wpisujesz ręcznie.',
    second: 'Pokaż tylko na 2',
    first: 'Pokaż tylko na 1',
    start2: 'Uruchom',
    restart: 'Uruchom ponownie',
    cleanup: 'Oczyszczanie dysku',
    moveSrv: 'Przenieś na dysk działu (\\\\FS01)',
    off: 'Ekran jest czarny, diody komputera nie świecą. Komputer nie reaguje.',
    darkLocal: 'Zdalnie obraz działa, ale u użytkownika monitor jest czarny. Problem jest między komputerem a monitorem.',
    apps: { explorer: 'Ten komputer', taskmgr: 'Menedżer zadań', settings: 'Ustawienia', printers: 'Drukarki i skanery', mail: 'Poczta', recycle: 'Kosz', teams: 'Microsoft Teams', onedrive: 'OneDrive', events: 'Podgląd zdarzeń' } as Record<App, string>,
    offsite: 'Użytkownik pracuje z domu na laptopie – poza siecią firmy. Pulpitu zdalnego nie ma: pomagasz przez telefon, a konto i logowania sprawdzasz w portalu Microsoft 365.',
    privacy: 'Prywatność',
    update: 'Windows Update',
    camAccess: 'Zezwalaj aplikacjom na dostęp do kamery',
    swOn: 'Włączone',
    swOff: 'Wyłączone',
    upToDate: 'Masz aktualne oprogramowanie',
    needReboot: 'Wymagane ponowne uruchomienie',
    needRebootTxt: 'Aktualizacje zabezpieczeń są pobrane. Uruchom ponownie, aby dokończyć instalację.',
    rebootNow: 'Uruchom ponownie teraz',
    updErr: 'Wystąpiły problemy z instalowaniem aktualizacji (0x80070422)',
    retry: 'Ponów próbę',
    lastCheck: 'Ostatnie sprawdzenie: dzisiaj, 07:30',
    camera: 'Kamera',
    preview: 'Podgląd',
    camUsb: 'Kamera USB HD',
    camVirtual: 'Wirtualna kamera (rejestrator ekranu)',
    teamsDevices: 'Urządzenia',
    odOk: 'Pliki są aktualne',
    odSignedOut: 'Zaloguj się, aby synchronizować pliki',
    odSignIn: 'Zaloguj się',
    odLong: 'Nie można przekazać 1 pliku – ścieżka jest za długa',
    odShorten: 'Skróć nazwy folderów',
    free: 'wolne z',
    netDrives: 'Lokalizacje sieciowe',
    devices: 'Urządzenia i dyski',
    unavailable: 'niedostępny',
    noNetDrives: 'Brak zmapowanych dysków sieciowych.',
    userFolders: 'Co zajmuje miejsce na C:',
    processes: 'Procesy',
    performance: 'Wydajność',
    services: 'Usługi',
    running: 'Uruchomiona',
    stopped: 'Zatrzymana',
    cpu: 'Procesor',
    ram: 'Pamięć',
    disk: 'Dysk 0 (C:)',
    ethernet: 'Ethernet',
    wifi: 'Wi-Fi',
    disconnected: 'Rozłączono',
    network: 'Sieć i Internet',
    display: 'Ekran',
    connected: 'Połączono, dostęp do internetu',
    noInternet: 'Połączono, brak internetu',
    notConnected: 'Brak połączenia',
    domainOk: 'Sieć domenowa firma.local',
    domainNo: 'Sieć niezidentyfikowana',
    ipAssign: 'Przypisanie adresu IP',
    auto: 'Automatyczne (DHCP)',
    manual: 'Ręczne',
    apipa: 'Automatyczne – brak odpowiedzi DHCP (169.254.x.x)',
    ipv4: 'Adres IPv4',
    mask: 'Maska podsieci',
    gw: 'Brama domyślna',
    dns: 'Serwery DNS',
    multi: 'Wiele ekranów',
    extend: 'Rozszerz te ekrany',
    duplicate: 'Duplikuj te ekrany',
    prnReady: 'Gotowa',
    prnOffline: 'Offline – drukarka nie odpowiada',
    prnJam: 'Błąd – zacięcie papieru',
    prnSpooler: 'Usługa bufora wydruku nie jest uruchomiona',
    queue: 'Kolejka wydruku',
    printing: 'Błąd – drukowanie',
    inbox: 'Skrzynka odbiorcza',
    from: 'Od',
    empty: 'Kosz jest pusty.',
    locked: 'Zaloguj się',
    ok: 'OK',
    start: 'Start',
  },
  en: {
    remote: 'Remote desktop',
    desk: 'At the desk',
    deskWhy: 'cannot connect remotely – you walk to the desk',
    readOnly: 'Work as on a real PC – the simulator checks every change.',
    edit: 'Edit',
    save: 'Save',
    cancel: 'Cancel',
    dnsAssign: 'DNS server assignment',
    preferred: 'Preferred DNS',
    alternate: 'Alternate DNS',
    badIp: 'Check the addresses – each must be 4 numbers 0–255, e.g. 10.10.20.50.',
    staticDns: 'With a manual IP address you also enter DNS servers manually.',
    second: 'Show only on 2',
    first: 'Show only on 1',
    start2: 'Start',
    restart: 'Restart',
    cleanup: 'Disk Cleanup',
    moveSrv: 'Move to department drive (\\\\FS01)',
    off: 'The screen is black, PC lights are off. The computer does not respond.',
    darkLocal: "Remotely the picture is fine, but the user's monitor is black. The problem is between the PC and the monitor.",
    apps: { explorer: 'This PC', taskmgr: 'Task Manager', settings: 'Settings', printers: 'Printers & scanners', mail: 'Mail', recycle: 'Recycle Bin', teams: 'Microsoft Teams', onedrive: 'OneDrive', events: 'Event Viewer' } as Record<App, string>,
    offsite: 'The user works from home on a laptop – outside the company network. There is no remote desktop: help over the phone and check the account and sign-ins in the Microsoft 365 portal.',
    privacy: 'Privacy',
    update: 'Windows Update',
    camAccess: 'Let apps access your camera',
    swOn: 'On',
    swOff: 'Off',
    upToDate: "You're up to date",
    needReboot: 'Restart required',
    needRebootTxt: 'Security updates are downloaded. Restart to finish installing.',
    rebootNow: 'Restart now',
    updErr: 'There were problems installing updates (0x80070422)',
    retry: 'Retry',
    lastCheck: 'Last checked: today, 07:30',
    camera: 'Camera',
    preview: 'Preview',
    camUsb: 'USB HD Camera',
    camVirtual: 'Virtual camera (screen recorder)',
    teamsDevices: 'Devices',
    odOk: 'Your files are up to date',
    odSignedOut: 'Sign in to sync your files',
    odSignIn: 'Sign in',
    odLong: "Can't upload 1 file – the path is too long",
    odShorten: 'Shorten folder names',
    free: 'free of',
    netDrives: 'Network locations',
    devices: 'Devices and drives',
    unavailable: 'unavailable',
    noNetDrives: 'No mapped network drives.',
    userFolders: 'What uses space on C:',
    processes: 'Processes',
    performance: 'Performance',
    services: 'Services',
    running: 'Running',
    stopped: 'Stopped',
    cpu: 'CPU',
    ram: 'Memory',
    disk: 'Disk 0 (C:)',
    ethernet: 'Ethernet',
    wifi: 'Wi-Fi',
    disconnected: 'Not connected',
    network: 'Network & internet',
    display: 'Display',
    connected: 'Connected, internet access',
    noInternet: 'Connected, no internet',
    notConnected: 'Not connected',
    domainOk: 'Domain network firma.local',
    domainNo: 'Unidentified network',
    ipAssign: 'IP assignment',
    auto: 'Automatic (DHCP)',
    manual: 'Manual',
    apipa: 'Automatic – no DHCP reply (169.254.x.x)',
    ipv4: 'IPv4 address',
    mask: 'Subnet mask',
    gw: 'Default gateway',
    dns: 'DNS servers',
    multi: 'Multiple displays',
    extend: 'Extend these displays',
    duplicate: 'Duplicate these displays',
    prnReady: 'Ready',
    prnOffline: 'Offline – the printer does not respond',
    prnJam: 'Error – paper jam',
    prnSpooler: 'The print spooler service is not running',
    queue: 'Print queue',
    printing: 'Error – printing',
    inbox: 'Inbox',
    from: 'From',
    empty: 'The Recycle Bin is empty.',
    locked: 'Sign in',
    ok: 'OK',
    start: 'Start',
  },
};
type Tx = (typeof TXT)['pl'];
type Act = (...actions: string[]) => void;
const isIp = (v: string) => /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(v) && v.split('.').every((n) => +n <= 255);
const btnCls = 'rounded border border-slate-400 bg-white px-2 py-0.5 text-[11px] hover:border-sky-500 hover:bg-sky-50';

const ICONS: Record<App, ReactNode> = {
  explorer: <svg viewBox="0 0 24 24" className="h-full w-full"><rect x="2" y="4" width="20" height="13" rx="1.5" fill="#60a5fa" /><rect x="4" y="6" width="16" height="9" fill="#1e3a8a" /><rect x="8" y="18" width="8" height="2" fill="#93c5fd" /></svg>,
  taskmgr: <svg viewBox="0 0 24 24" className="h-full w-full"><rect x="2" y="3" width="20" height="18" rx="2" fill="#0f766e" /><path d="M4 15 L8 11 L11 14 L15 7 L20 12" stroke="#5eead4" strokeWidth="2" fill="none" /></svg>,
  settings: <svg viewBox="0 0 24 24" className="h-full w-full"><circle cx="12" cy="12" r="9" fill="#64748b" /><circle cx="12" cy="12" r="3.5" fill="#e2e8f0" /></svg>,
  printers: <svg viewBox="0 0 24 24" className="h-full w-full"><rect x="6" y="3" width="12" height="6" fill="#e2e8f0" /><rect x="3" y="9" width="18" height="8" rx="1.5" fill="#475569" /><rect x="6" y="14" width="12" height="7" fill="#f8fafc" /></svg>,
  mail: <svg viewBox="0 0 24 24" className="h-full w-full"><rect x="2" y="5" width="20" height="14" rx="2" fill="#2563eb" /><path d="M3 7 L12 13 L21 7" stroke="#bfdbfe" strokeWidth="1.6" fill="none" /></svg>,
  recycle: <svg viewBox="0 0 24 24" className="h-full w-full"><path d="M6 7 H18 L17 21 H7 Z" fill="#cbd5e1" /><rect x="5" y="4" width="14" height="2.5" rx="1" fill="#94a3b8" /></svg>,
  teams: <svg viewBox="0 0 24 24" className="h-full w-full"><rect x="3" y="5" width="13" height="14" rx="2" fill="#5b5fc7" /><path d="M6.5 9 H12.5 M9.5 9 V16" stroke="#fff" strokeWidth="1.8" /><circle cx="19" cy="8" r="2.4" fill="#7b83eb" /><rect x="16.5" y="11" width="5" height="7" rx="2" fill="#7b83eb" /></svg>,
  onedrive: <svg viewBox="0 0 24 24" className="h-full w-full"><path d="M6 18 H19 A3.5 3.5 0 0 0 19 11 A5.5 5.5 0 0 0 8.5 9.5 A4.3 4.3 0 0 0 6 18 Z" fill="#0f78d4" /></svg>,
  events: <svg viewBox="0 0 24 24" className="h-full w-full"><rect x="4" y="2.5" width="16" height="19" rx="1.5" fill="#e2e8f0" /><rect x="4" y="2.5" width="16" height="4" rx="1.5" fill="#64748b" /><circle cx="8" cy="11" r="1.6" fill="#dc2626" /><path d="M11 11 H17" stroke="#94a3b8" strokeWidth="1.4" /><path d="M8 14.2 L9.6 17 H6.4 Z" fill="#f59e0b" /><path d="M11 15.5 H17" stroke="#94a3b8" strokeWidth="1.4" /></svg>,
};

const Bar = ({ pct, danger }: { pct: number; danger?: boolean }) => (
  <div className="h-2 w-full overflow-hidden rounded-sm bg-slate-300">
    <div className={`h-full ${danger ? 'bg-red-600' : 'bg-sky-600'}`} style={{ width: `${Math.min(100, Math.max(2, pct))}%` }} />
  </div>
);

function Explorer({ d, x, act }: { d: DesktopState; x: Tx; act: Act }) {
  const [open, setOpen] = useState(false);
  const local = d.drives.filter((v) => !v.unc);
  const net = d.drives.filter((v) => v.unc);
  const total = d.folders.reduce((a, [, gb]) => a + gb, 0);
  return (
    <div className="space-y-3 p-3 text-[12px]">
      <h4 className="font-semibold text-slate-700">{x.devices}</h4>
      {local.map((v) => {
        const low = v.freeGb < 2;
        return (
          <button key={v.letter} onClick={() => setOpen(!open)} className="block w-64 rounded border border-transparent p-1.5 text-left hover:border-sky-300 hover:bg-sky-50">
            <div className="font-medium">{v.label} ({v.letter})</div>
            <Bar pct={((v.sizeGb - v.freeGb) / v.sizeGb) * 100} danger={low} />
            <div className={low ? 'text-red-700' : 'text-slate-500'}>
              {v.freeGb.toFixed(1)} GB {x.free} {v.sizeGb} GB
            </div>
          </button>
        );
      })}
      <button onClick={() => act(`pc.cleanmgr:${d.host}`)} className={btnCls}>
        {x.cleanup}
      </button>
      {open && (
        <div className="rounded border border-slate-300 bg-white p-2">
          <div className="mb-1 font-semibold text-slate-700">{x.userFolders} (C:\Users\{d.user})</div>
          {d.folders.map(([name, gb]) => (
            <div key={name} className="flex flex-wrap items-center gap-2 py-0.5">
              <span className="flex w-44 items-center gap-1 truncate">
                <Folder size={13} className="shrink-0 fill-amber-300 text-amber-500" /> {name}
              </span>
              <div className="min-w-16 flex-1">
                <Bar pct={(gb / total) * 100} danger={gb > 100} />
              </div>
              <span className="w-16 text-right font-mono">{gb.toFixed(1)} GB</span>
              {/^(Wideo|Videos)/.test(name) && (
                <button onClick={() => act(`pc.movevideos:${d.host}`)} className={btnCls}>
                  {x.moveSrv}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      <h4 className="font-semibold text-slate-700">{x.netDrives}</h4>
      {net.length === 0 ? (
        <p className="text-slate-500">{x.noNetDrives}</p>
      ) : (
        net.map((v) => (
          <div key={v.letter} className={`w-64 p-1.5 ${v.available ? '' : 'opacity-60'}`}>
            <div className="font-medium">
              {v.label} ({v.unc}) ({v.letter}) {!v.available && <span className="text-red-700">– {x.unavailable}</span>}
            </div>
            {v.available && <Bar pct={20} />}
          </div>
        ))
      )}
    </div>
  );
}

const PROCS: [string, number, number][] = [
  ['Microsoft Outlook', 1.2, 212],
  ['Microsoft Teams', 2.4, 388],
  ['Microsoft Edge', 0.8, 301],
  ['Eksplorator Windows', 0.3, 64],
  ['Antivirus Service', 0.5, 142],
];

function TaskMgr({ d, x, act }: { d: DesktopState; x: Tx; act: Act }) {
  const [tab, setTab] = useState<'proc' | 'perf' | 'svc'>('perf');
  return (
    <div className="text-[12px]">
      <div className="flex gap-1 border-b border-slate-300 px-2 pt-1">
        {(['proc', 'perf', 'svc'] as const).map((k) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded-t px-2 py-1 ${tab === k ? 'bg-white font-semibold' : 'text-slate-600'}`}>
            {k === 'proc' ? x.processes : k === 'perf' ? x.performance : x.services}
          </button>
        ))}
      </div>
      <div className="bg-white p-2">
        {tab === 'proc' && (
          <table className="w-full">
            <tbody>
              {PROCS.map(([n, cpu, mb]) => (
                <tr key={n} className="border-b border-slate-100">
                  <td className="py-0.5">{n}</td>
                  <td className="text-right font-mono">{cpu}%</td>
                  <td className="text-right font-mono">{mb} MB</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {tab === 'perf' && (
          <div className="space-y-2">
            {[
              [x.cpu, d.perf.cpu],
              [x.ram, d.perf.ram],
              [x.disk, d.perf.disk],
            ].map(([k, v]) => (
              <div key={k as string}>
                <div className="flex justify-between"><span>{k}</span><span className="font-mono">{v}%</span></div>
                <Bar pct={v as number} danger={(v as number) >= 95} />
              </div>
            ))}
            <div className="flex justify-between">
              <span>{d.laptop ? x.wifi : x.ethernet}</span>
              <span className={`font-mono ${d.net.connected ? '' : 'text-red-700'}`}>{d.net.connected ? `${d.laptop ? '300' : '1000'} Mb/s` : x.disconnected}</span>
            </div>
          </div>
        )}
        {tab === 'svc' && (
          <table className="w-full">
            <tbody>
              {d.services.map((s) => (
                <tr key={s.name} className="border-b border-slate-100">
                  <td className="py-0.5 font-mono">{s.name}</td>
                  <td>{s.display}</td>
                  <td className={`text-right ${s.running ? 'text-slate-600' : 'font-semibold text-red-700'}`}>{s.running ? x.running : x.stopped}</td>
                  <td className="pl-2 text-right">
                    <button onClick={() => act(`svc.start:${d.host}:${s.name}`)} className={btnCls}>
                      {s.running ? x.restart : x.start2}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function NetEdit({ d, x, act, dnsManual, onClose }: { d: DesktopState; x: Tx; act: Act; dnsManual: boolean; onClose: () => void }) {
  const n = d.net;
  const [mode, setMode] = useState<'dhcp' | 'static'>(n.mode === 'static' ? 'static' : 'dhcp');
  const [ip, setIp] = useState(n.mode === 'static' ? (n.ip ?? '') : '');
  const [mask, setMask] = useState(n.mask && n.mode !== 'apipa' ? n.mask : '255.255.255.0');
  const [gw, setGw] = useState(n.mode === 'static' ? (n.gateway ?? '') : '');
  const [dnsMode, setDnsMode] = useState<'auto' | 'manual'>(dnsManual ? 'manual' : 'auto');
  const [dns1, setDns1] = useState(dnsManual ? (n.dns[0] ?? '') : '');
  const [dns2, setDns2] = useState(dnsManual ? (n.dns[1] ?? '') : '');
  const [err, setErr] = useState('');
  const dnsM = mode === 'static' ? 'manual' : dnsMode;
  const save = () => {
    const dnsList = [dns1, dns2].map((v) => v.trim()).filter(Boolean);
    const toCheck = [...(mode === 'static' ? [ip, mask, ...(gw ? [gw] : [])] : []), ...(dnsM === 'manual' ? dnsList : [])];
    if (toCheck.some((v) => !isIp(v.trim())) || (dnsM === 'manual' && !dnsList.length) || (mode === 'static' && !ip)) return setErr(x.badIp);
    const acts: string[] = [];
    if (mode === 'dhcp' && n.mode === 'static') acts.push(`net.dhcp:${d.host}`);
    if (mode === 'static' && (n.mode !== 'static' || ip !== n.ip || gw !== (n.gateway ?? ''))) acts.push(`net.static:${d.host}:${ip.trim()}`);
    if (dnsM === 'auto' && dnsManual) acts.push(`net.dnsauto:${d.host}`);
    if (dnsM === 'manual' && dnsList.join(',') !== n.dns.join(',')) acts.push(`net.dns:${d.host}:${dnsList.join(',')}`);
    if (acts.length) act(...acts);
    onClose();
  };
  const inp = (v: string, set: (s: string) => void, label: string, disabled = false) => (
    <label className="grid grid-cols-[8.5rem_1fr] items-center gap-2">
      <span className="text-slate-500">{label}</span>
      <input value={v} disabled={disabled} onChange={(e) => set(e.target.value)} className="w-36 rounded border border-slate-400 bg-white px-1.5 py-0.5 font-mono disabled:bg-slate-100" />
    </label>
  );
  return (
    <div className="space-y-1.5 rounded border border-sky-300 bg-sky-50/60 p-2">
      <label className="grid grid-cols-[8.5rem_1fr] items-center gap-2">
        <span className="text-slate-500">{x.ipAssign}</span>
        <select value={mode} onChange={(e) => setMode(e.target.value as 'dhcp' | 'static')} className="w-44 rounded border border-slate-400 bg-white px-1 py-0.5">
          <option value="dhcp">{x.auto}</option>
          <option value="static">{x.manual}</option>
        </select>
      </label>
      {mode === 'static' && (
        <>
          {inp(ip, setIp, x.ipv4)}
          {inp(mask, setMask, x.mask)}
          {inp(gw, setGw, x.gw)}
        </>
      )}
      <label className="grid grid-cols-[8.5rem_1fr] items-center gap-2">
        <span className="text-slate-500">{x.dnsAssign}</span>
        <select value={dnsM} disabled={mode === 'static'} onChange={(e) => setDnsMode(e.target.value as 'auto' | 'manual')} className="w-44 rounded border border-slate-400 bg-white px-1 py-0.5 disabled:bg-slate-100">
          <option value="auto">{x.auto}</option>
          <option value="manual">{x.manual}</option>
        </select>
      </label>
      {mode === 'static' && <p className="text-[11px] text-slate-500">{x.staticDns}</p>}
      {dnsM === 'manual' && (
        <>
          {inp(dns1, setDns1, x.preferred)}
          {inp(dns2, setDns2, x.alternate)}
        </>
      )}
      {err && <p className="text-[11px] text-red-700">{err}</p>}
      <div className="flex gap-1.5 pt-1">
        <button onClick={save} className="rounded bg-sky-600 px-3 py-0.5 text-white hover:bg-sky-700">
          {x.save}
        </button>
        <button onClick={onClose} className={btnCls}>
          {x.cancel}
        </button>
      </div>
    </div>
  );
}

function Settings({ d, x, act, dnsManual }: { d: DesktopState; x: Tx; act: Act; dnsManual: boolean }) {
  const [page, setPage] = useState<'net' | 'display' | 'privacy' | 'update'>(d.update !== 'ok' ? 'update' : 'net');
  const [editing, setEditing] = useState(false);
  const [disp, setDisp] = useState<string>(d.display);
  const [camOn, setCamOn] = useState(d.camera !== 'privacy');
  const pages = { net: x.network, display: x.display, privacy: x.privacy, update: x.update };
  const n = d.net;
  const status = !n.connected ? x.notConnected : n.internet ? x.connected : x.noInternet;
  return (
    <div className="flex text-[12px]">
      <nav className="w-32 shrink-0 space-y-0.5 border-r border-slate-300 p-2">
        {(['net', 'display', 'privacy', 'update'] as const).map((k) => (
          <button key={k} onClick={() => setPage(k)} className={`block w-full rounded px-2 py-1 text-left ${page === k ? 'bg-sky-100 font-semibold' : 'hover:bg-slate-200'}`}>
            {pages[k]}
          </button>
        ))}
      </nav>
      <div className="min-w-0 flex-1 space-y-2 bg-white p-3">
        {page === 'net' ? (
          <>
            <div className={`rounded border p-2 ${n.connected && n.internet ? 'border-slate-300' : 'border-amber-400 bg-amber-50'}`}>
              <div className="font-semibold">{d.laptop ? x.wifi : x.ethernet}</div>
              <div>{status}</div>
              {n.connected && <div className="text-slate-500">{n.domain ? x.domainOk : x.domainNo}</div>}
            </div>
            {n.connected &&
              (editing ? (
                <NetEdit d={d} x={x} act={act} dnsManual={dnsManual} onClose={() => setEditing(false)} />
              ) : (
                <>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
                    <dt className="text-slate-500">{x.ipAssign}</dt>
                    <dd className={n.mode === 'static' ? 'font-semibold text-amber-700' : n.mode === 'apipa' ? 'font-semibold text-red-700' : ''}>{n.mode === 'static' ? x.manual : n.mode === 'apipa' ? x.apipa : x.auto}</dd>
                    <dt className="text-slate-500">{x.ipv4}</dt>
                    <dd className="font-mono">{n.ip ?? '—'}</dd>
                    <dt className="text-slate-500">{x.mask}</dt>
                    <dd className="font-mono">{n.mask ?? '—'}</dd>
                    <dt className="text-slate-500">{x.gw}</dt>
                    <dd className="font-mono">{n.gateway ?? '—'}</dd>
                    <dt className="text-slate-500">{x.dnsAssign}</dt>
                    <dd className={dnsManual && n.mode !== 'static' ? 'font-semibold text-amber-700' : ''}>{dnsManual ? x.manual : x.auto}</dd>
                    <dt className="text-slate-500">{x.dns}</dt>
                    <dd className="font-mono">{n.dns.join(', ') || '—'}</dd>
                  </dl>
                  <button onClick={() => setEditing(true)} className={btnCls}>
                    {x.edit}
                  </button>
                </>
              ))}
          </>
        ) : page === 'privacy' ? (
          <>
            <div className="font-semibold">{x.camera}</div>
            <label className="flex items-center justify-between gap-3 rounded border border-slate-300 p-2">
              <span>{x.camAccess}</span>
              <button
                role="switch"
                aria-checked={camOn}
                onClick={() => {
                  if (!camOn) act(`pc.camera:${d.host}`);
                  setCamOn(!camOn);
                }}
                className={`relative h-5 w-9 rounded-full transition-colors ${camOn ? 'bg-sky-600' : 'bg-slate-400'}`}
              >
                <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${camOn ? 'left-4' : 'left-0.5'}`} />
              </button>
            </label>
            <p className="text-slate-500">{camOn ? x.swOn : x.swOff}</p>
          </>
        ) : page === 'update' ? (
          <div className="space-y-2">
            {d.update === 'ok' && <p className="font-semibold text-emerald-700">✓ {x.upToDate}</p>}
            {d.update === 'reboot' && (
              <>
                <p className="font-semibold text-amber-700">{x.needReboot}</p>
                <p className="text-slate-600">{x.needRebootTxt}</p>
                <button onClick={() => act(`pc.restart:${d.host}`)} className="rounded bg-sky-600 px-3 py-1 text-white hover:bg-sky-700">
                  {x.rebootNow}
                </button>
              </>
            )}
            {d.update === 'error' && (
              <>
                <p className="font-semibold text-red-700">{x.updErr}</p>
                <button onClick={() => act(`pc.update:${d.host}`)} className={btnCls}>
                  {x.retry}
                </button>
              </>
            )}
            <p className="text-[11px] text-slate-500">{x.lastCheck}</p>
          </div>
        ) : (
          <>
            <div className="flex items-end justify-center gap-2 py-2">
              {[1, 2].map((i) => (
                <div key={i} className={`grid h-14 w-20 place-items-center rounded border-2 text-lg font-semibold ${(disp === 'second' && i === 1) || (disp === 'first' && i === 2) ? 'border-slate-300 bg-slate-100 text-slate-300' : 'border-sky-600 bg-sky-100 text-sky-800'}`}>
                  {disp === 'duplicate' ? '1|2' : i}
                </div>
              ))}
            </div>
            <label className="block">
              <div className="text-slate-500">{x.multi}</div>
              <select
                value={disp}
                onChange={(e) => {
                  setDisp(e.target.value);
                  act(`pc.display:${e.target.value}`);
                }}
                className="mt-0.5 rounded border border-slate-400 bg-white px-1.5 py-1"
              >
                <option value="duplicate">{x.duplicate}</option>
                <option value="extend">{x.extend}</option>
                <option value="first">{x.first}</option>
                <option value="second">{x.second}</option>
              </select>
            </label>
          </>
        )}
      </div>
    </div>
  );
}

function Teams({ d, x, act }: { d: DesktopState; x: Tx; act: Act }) {
  const [dev, setDev] = useState(d.camera === 'virtual' ? 'VIRTUAL' : 'USB');
  const black = d.camera === 'shutter' || d.camera === 'privacy' || dev === 'VIRTUAL';
  return (
    <div className="space-y-2 bg-white p-3 text-[12px]">
      <div className="font-semibold">{x.teamsDevices}</div>
      <label className="block">
        <span className="text-slate-500">{x.camera}</span>
        <select
          value={dev}
          onChange={(e) => {
            setDev(e.target.value);
            act(`teams.cam:${e.target.value}`);
          }}
          className="mt-0.5 block w-full rounded border border-slate-400 bg-white px-1.5 py-1"
        >
          <option value="USB">{x.camUsb}</option>
          <option value="VIRTUAL">{x.camVirtual}</option>
        </select>
      </label>
      <div className="text-slate-500">{x.preview}</div>
      <div className="grid h-28 place-items-center overflow-hidden rounded bg-slate-900">
        {black ? (
          <VideoOff size={26} className="text-slate-500" />
        ) : (
          <svg viewBox="0 0 120 80" className="h-full w-full">
            <rect width="120" height="80" fill="#334155" />
            <circle cx="60" cy="34" r="13" fill="#cbd5e1" />
            <path d="M34 80 C36 58 84 58 86 80 Z" fill="#cbd5e1" />
          </svg>
        )}
      </div>
    </div>
  );
}

function OneDrive({ d, x, act }: { d: DesktopState; x: Tx; act: Act }) {
  return (
    <div className="space-y-2 bg-white p-3 text-[12px]">
      {d.onedrive === 'ok' && (
        <p className="flex items-center gap-1.5 font-semibold text-emerald-700">
          <Cloud size={15} /> {x.odOk}
        </p>
      )}
      {d.onedrive === 'signedout' && (
        <>
          <p className="flex items-center gap-1.5 font-semibold text-red-700">
            <CloudOff size={15} /> {x.odSignedOut}
          </p>
          <button onClick={() => act(`od.signin:${d.host}`)} className="rounded bg-sky-600 px-3 py-1 text-white hover:bg-sky-700">
            {x.odSignIn}
          </button>
        </>
      )}
      {d.onedrive === 'longpath' && (
        <>
          <p className="flex items-center gap-1.5 font-semibold text-red-700">
            <CloudOff size={15} /> {x.odLong}
          </p>
          <p className="break-all rounded bg-slate-100 p-1.5 font-mono text-[10.5px] text-slate-600">
            C:\Users\{d.user}\OneDrive - Firma\Księgowość\2026\Klienci\Rozliczenia roczne\Korekty i uzgodnienia z kontrahentami\Archiwum korespondencji\Faktura korygująca nr 145_2026 do faktury 98_2026 – wersja ostateczna po uwagach.xlsx
          </p>
          <button onClick={() => act(`od.shortpath:${d.host}`)} className={btnCls}>
            {x.odShorten}
          </button>
        </>
      )}
    </div>
  );
}

function Printers({ d, x }: { d: DesktopState; x: Tx }) {
  const st = d.printer.status;
  const label = { ready: x.prnReady, offline: x.prnOffline, jam: x.prnJam, spooler: x.prnSpooler }[st];
  return (
    <div className="space-y-2 bg-white p-3 text-[12px]">
      <div className="flex items-center gap-2 rounded border border-slate-300 p-2">
        <div className="h-8 w-8">{ICONS.printers}</div>
        <div>
          <div className="font-semibold">Drukarka Biuro (PRN-BIURO)</div>
          <div className={st === 'ready' ? 'text-slate-600' : 'text-red-700'}>{label}</div>
        </div>
      </div>
      {st !== 'spooler' && (
        <div>
          <div className="font-semibold text-slate-700">{x.queue}</div>
          <div className="flex justify-between border-b border-slate-200 py-1">
            <span>Umowa_klient.docx</span>
            <span className={st === 'ready' ? '' : 'text-red-700'}>{st === 'ready' ? '—' : x.printing}</span>
          </div>
        </div>
      )}
    </div>
  );
}

function Mail({ d, x, lt }: { d: DesktopState; x: Tx; lt: (t: { pl: string; en: string }) => string }) {
  const [sel, setSel] = useState(0);
  const m = d.mails[sel];
  return (
    <div className="flex text-[12px]">
      <ul className="w-48 shrink-0 border-r border-slate-300 bg-slate-50">
        <li className="px-2 py-1 font-semibold text-slate-700">{x.inbox}</li>
        {d.mails.map((mm, i) => (
          <li key={i}>
            <button onClick={() => setSel(i)} className={`block w-full border-b border-slate-200 px-2 py-1.5 text-left ${sel === i ? 'bg-sky-100' : 'hover:bg-slate-100'}`}>
              <div className="truncate font-semibold">{lt(mm.subject)}</div>
              <div className="truncate text-slate-500">{mm.from}</div>
            </button>
          </li>
        ))}
      </ul>
      {m && (
        <div className="min-w-0 flex-1 bg-white p-3">
          <div className="font-semibold">{lt(m.subject)}</div>
          <div className="mt-0.5 text-slate-500">
            {x.from}: <span className="font-mono text-slate-800">{m.from}</span> · {m.time}
          </div>
          <p className="mt-2 leading-relaxed">{lt(m.body)}</p>
        </div>
      )}
    </div>
  );
}

interface Win {
  app: App;
  x: number;
  y: number;
  z: number;
  min: boolean;
}

export function WindowsDesktop() {
  const { lt, lang } = useT();
  const x = TXT[lang];
  const hd = useHelpdesk();
  const shift = useShift();
  const ticket = getTicket(hd.ticketId);
  const { phase, ticketId, variantId, sessionFaults } = hd;
  const faults = useMemo(() => activeFaults({ phase, ticketId, variantId, sessionFaults }), [phase, ticketId, variantId, sessionFaults]);
  const d = useMemo(() => {
    if (!ticket) return null;
    const topo = deriveTopology(topology, faults);
    const ad = deriveAd(activeDirectory, faults);
    const ov = { ...DESK_SCENES[ticket.id]?.(variantId ?? ''), ...flagOverrides(faults, ticket.reporter.device) };
    return desktopState(topo, ad, ticket.reporter.device, ticket.reporter.user, ov);
  }, [ticket, variantId, faults]);
  // Zegar na pasku zadań (w trybie nauki – prawdziwa godzina)
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  const [wins, setWins] = useState<Win[]>([]);
  const [startOpen, setStartOpen] = useState(false);
  const [dismissed, setDismissed] = useState<number[]>([]);
  const [logonDismissed, setLogonDismissed] = useState(false);
  const [toast, setToast] = useState<Line[] | null>(null);
  const [narrow, setNarrow] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<{ app: App; dx: number; dy: number } | null>(null);
  useEffect(() => {
    const el = area.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setNarrow(e.contentRect.width < 560));
    ro.observe(el);
    return () => ro.disconnect();
  }, [d?.power]);
  if (!d || !ticket) return null;

  const dnsManual = d.net.mode === 'static' || faults.some((f) => f.type === 'setDns' && f.device === d.host);
  const act: Act = (...actions) => {
    let out: Line[] = [];
    for (const a of actions) out = [...out, ...hd.doAction(a)];
    setToast(out.length ? out : null);
  };

  const topZ = Math.max(0, ...wins.map((w) => w.z));
  const open = (app: App) => {
    setStartOpen(false);
    setWins((ws) => {
      const ex = ws.find((w) => w.app === app);
      if (ex) return ws.map((w) => (w.app === app ? { ...w, min: false, z: topZ + 1 } : w));
      const n = ws.length;
      return [...ws, { app, x: 160 + n * 28, y: 10 + n * 22, z: topZ + 1, min: false }];
    });
  };
  const focus = (app: App) => setWins((ws) => ws.map((w) => (w.app === app ? { ...w, z: topZ + 1 } : w)));
  const onDown = (e: RPointerEvent, w: Win) => {
    focus(w.app);
    drag.current = { app: w.app, dx: e.clientX - w.x, dy: e.clientY - w.y };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: RPointerEvent) => {
    const g = drag.current;
    if (!g) return;
    const r = area.current?.getBoundingClientRect();
    const nx = Math.max(-200, Math.min((r?.width ?? 800) - 80, e.clientX - g.dx));
    const ny = Math.max(0, Math.min((r?.height ?? 400) - 60, e.clientY - g.dy));
    setWins((ws) => ws.map((w) => (w.app === g.app ? { ...w, x: nx, y: ny } : w)));
  };
  const clock = shift.mode === 'timed' ? fmtClock(shift.minutes) : now.toLocaleTimeString(lang === 'pl' ? 'pl-PL' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
  const apps: App[] = ['explorer', 'recycle', 'mail', 'teams', 'onedrive', 'settings', 'taskmgr', 'printers', 'events'];

  const header = (
    <div className="absolute inset-x-0 top-0 z-[60] flex items-center justify-between gap-2 bg-black/55 px-2.5 py-1 text-[11px] text-slate-200 backdrop-blur">
      <span className="truncate">
        {d.access === 'remote' ? <MonitorSmartphone size={12} className="mr-1 inline" /> : <Footprints size={12} className="mr-1 inline" />}
        {d.access === 'remote' ? x.remote : x.desk}: <b>{d.hostname}</b> ({d.user === 'gosc' ? d.displayName : `FIRMA\\${d.user}`}){d.access === 'desk' && <span className="text-amber-300"> – {x.deskWhy}</span>}
      </span>
      <span className="hidden shrink-0 text-slate-400 sm:inline">{x.readOnly}</span>
    </div>
  );

  if (d.offsite) {
    return (
      <div className="relative h-full overflow-hidden rounded-xl border border-ink-600 bg-ink-950">
        <div className="grid h-full place-items-center px-6 text-center">
          <div className="max-w-md space-y-2">
            <House size={30} className="mx-auto text-sky-300" />
            <p className="text-sm leading-relaxed text-slate-300">{x.offsite}</p>
          </div>
        </div>
      </div>
    );
  }

  if (d.power === 'off') {
    return (
      <div className="relative h-full overflow-hidden rounded-xl border border-ink-600 bg-black">
        {header}
        <p className="grid h-full place-items-center px-6 text-center text-sm text-slate-500">{x.off}</p>
      </div>
    );
  }

  return (
    <div
      ref={area}
      onPointerMove={onMove}
      onPointerUp={() => (drag.current = null)}
      className="relative h-full select-none overflow-hidden rounded-xl border border-ink-600"
      style={{ background: 'radial-gradient(ellipse at 70% 120%, #3b82f6 0%, #1e3a8a 45%, #0b1533 100%)' }}
    >
      {header}

      {d.logon && !logonDismissed ? (
        <div className="absolute inset-0 grid place-items-center bg-[#0b1533]/80 pt-6 backdrop-blur-sm">
          <div className="w-72 text-center text-white">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-slate-300 text-slate-600">
              <User size={34} />
            </div>
            <div className="mt-2 text-lg">{d.displayName}</div>
            <p className="mt-3 text-[13px] leading-relaxed">{lt(d.logon)}</p>
            <button onClick={() => setLogonDismissed(true)} className="mt-3 rounded bg-white/20 px-6 py-1 text-sm hover:bg-white/30">
              {x.ok}
            </button>
          </div>
        </div>
      ) : d.logon ? (
        <div className="absolute inset-0 grid place-items-center pt-6">
          <div className="text-center text-white">
            <div className="font-light" style={{ fontSize: 54 }}>{clock}</div>
            <button onClick={() => setLogonDismissed(false)} className="mt-2 rounded bg-white/15 px-4 py-1 text-sm">{x.locked}</button>
          </div>
        </div>
      ) : (
        <>
          {/* Ikony pulpitu */}
          <div className="absolute bottom-10 left-2 top-8 flex flex-col flex-wrap content-start gap-0.5">
            {apps.map((a) => (
              <button key={a} onDoubleClick={() => open(a)} onClick={() => open(a)} className="flex w-[70px] flex-col items-center gap-0.5 rounded p-0.5 text-[10px] text-white hover:bg-white/15">
                <span className="h-6 w-6">{ICONS[a]}</span>
                <span className="text-center leading-tight drop-shadow">{x.apps[a]}</span>
              </button>
            ))}
          </div>
          {d.localScreenDark && <p className="absolute right-3 top-9 max-w-xs rounded-lg bg-amber-400/90 px-3 py-2 text-[11.5px] leading-snug text-ink-950 shadow">{x.darkLocal}</p>}

          {/* Okna */}
          {wins
            .filter((w) => !w.min)
            .map((w) => (
              <div
                key={w.app}
                onPointerDown={() => focus(w.app)}
                className="absolute flex max-h-[calc(100%-3.5rem)] w-[min(540px,calc(100%-1rem))] flex-col overflow-hidden rounded-lg border border-slate-400 bg-slate-100 text-slate-800 shadow-2xl"
                style={narrow ? { left: 4, right: 4, width: 'auto', top: 28, bottom: 40, maxHeight: 'none', zIndex: 10 + w.z } : { left: w.x, top: w.y + 24, zIndex: 10 + w.z }}
              >
                <div onPointerDown={(e) => onDown(e, w)} className="flex cursor-move items-center gap-2 bg-slate-200 px-2 py-1 text-[12px]">
                  <span className="h-4 w-4">{ICONS[w.app]}</span>
                  <span className="flex-1 truncate">{x.apps[w.app]}</span>
                  <button aria-label="min" onPointerDown={(e) => e.stopPropagation()} onClick={() => setWins((ws) => ws.map((v) => (v.app === w.app ? { ...v, min: true } : v)))} className="px-1.5 hover:bg-slate-300">
                    —
                  </button>
                  <button aria-label="close" onPointerDown={(e) => e.stopPropagation()} onClick={() => setWins((ws) => ws.filter((v) => v.app !== w.app))} className="px-1.5 hover:bg-red-500 hover:text-white">
                    <XIcon size={13} />
                  </button>
                </div>
                <div className="scrollbar-thin min-h-0 overflow-auto">
                  {w.app === 'explorer' && <Explorer d={d} x={x} act={act} />}
                  {w.app === 'taskmgr' && <TaskMgr d={d} x={x} act={act} />}
                  {w.app === 'settings' && <Settings d={d} x={x} act={act} dnsManual={dnsManual} />}
                  {w.app === 'printers' && <Printers d={d} x={x} />}
                  {w.app === 'mail' && <Mail d={d} x={x} lt={lt} />}
                  {w.app === 'recycle' && <p className="bg-white p-4 text-[12px] text-slate-500">{x.empty}</p>}
                  {w.app === 'teams' && <Teams d={d} x={x} act={act} />}
                  {w.app === 'onedrive' && <OneDrive d={d} x={x} act={act} />}
                  {w.app === 'events' && <EventViewer host={d.host} faults={faults} lang={lang} />}
                </div>
              </div>
            ))}

          {/* Powiadomienia */}
          <div className="absolute bottom-11 right-2 z-[55] w-[min(18rem,calc(100%-1rem))] space-y-1.5">
            <AnimatePresence>
              {toast && (
                <motion.div key="toast" role="status" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-lg border border-sky-500/60 bg-slate-900/95 p-2.5 text-[11.5px] leading-snug text-slate-100 shadow-xl">
                  <div className="flex justify-between gap-2">
                    <div className="space-y-0.5">
                      {toast.map((l, i) => (
                        <p key={i} className={l.tone === 'err' ? 'text-red-300' : l.tone === 'warn' ? 'text-amber-300' : l.tone === 'ok' ? 'text-emerald-300' : 'text-slate-300'}>
                          {l.text}
                        </p>
                      ))}
                    </div>
                    <button aria-label="close" onClick={() => setToast(null)} className="text-slate-400 hover:text-white">
                      <XIcon size={13} />
                    </button>
                  </div>
                </motion.div>
              )}
              {d.popups.map((p, i) =>
                dismissed.includes(i) ? null : (
                  <motion.div key={i} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="rounded-lg border border-slate-500 bg-slate-800/95 p-2.5 text-[11.5px] leading-snug text-slate-100 shadow-xl">
                    <div className="flex justify-between gap-2">
                      <span className="flex gap-1.5">
                        <TriangleAlert size={14} className="mt-px shrink-0 text-amber-400" /> {lt(p)}
                      </span>
                      <button aria-label="close" onClick={() => setDismissed((ds) => [...ds, i])} className="text-slate-400 hover:text-white">
                        <XIcon size={13} />
                      </button>
                    </div>
                  </motion.div>
                ),
              )}
            </AnimatePresence>
          </div>

          {/* Menu Start */}
          {startOpen && (
            <div className="absolute bottom-10 left-1/2 z-[58] w-64 -translate-x-1/2 rounded-lg border border-slate-600 bg-slate-800/95 p-2 text-[12px] text-slate-100 shadow-2xl">
              <div className="grid grid-cols-3 gap-1">
                {apps.map((a) => (
                  <button key={a} onClick={() => open(a)} className="flex flex-col items-center gap-1 rounded p-1.5 hover:bg-white/10">
                    <span className="h-6 w-6">{ICONS[a]}</span>
                    <span className="text-center text-[10.5px] leading-tight">{x.apps[a]}</span>
                  </button>
                ))}
              </div>
              <div className="mt-2 flex items-center gap-1.5 border-t border-slate-600 pt-1.5 text-slate-300">
                <User size={13} /> {d.displayName}
              </div>
            </div>
          )}
        </>
      )}

      {/* Pasek zadań */}
      <div className="absolute inset-x-0 bottom-0 z-[59] flex h-9 items-center gap-1 bg-slate-900/85 px-2 backdrop-blur">
        <div className="flex flex-1 justify-center gap-1">
          <button aria-label={x.start} disabled={!!d.logon} onClick={() => setStartOpen(!startOpen)} className="grid h-7 w-7 place-items-center rounded hover:bg-white/10 disabled:opacity-40">
            <svg viewBox="0 0 16 16" className="h-4 w-4"><rect x="1" y="1" width="6.5" height="6.5" fill="#38bdf8" /><rect x="8.5" y="1" width="6.5" height="6.5" fill="#38bdf8" /><rect x="1" y="8.5" width="6.5" height="6.5" fill="#38bdf8" /><rect x="8.5" y="8.5" width="6.5" height="6.5" fill="#38bdf8" /></svg>
          </button>
          {wins.map((w) => (
            <button key={w.app} onClick={() => (w.min ? open(w.app) : setWins((ws) => ws.map((v) => (v.app === w.app ? { ...v, min: true } : v))))} title={x.apps[w.app]} className={`h-7 w-7 rounded p-1 hover:bg-white/10 ${w.min ? '' : 'border-b-2 border-sky-400'}`}>
              {ICONS[w.app]}
            </button>
          ))}
        </div>
        <button onClick={() => open('onedrive')} title="OneDrive" className={d.onedrive === 'ok' ? 'text-slate-300' : 'text-red-400'}>
          {d.onedrive === 'ok' ? <Cloud size={14} /> : <CloudOff size={14} />}
        </button>
        <span title={d.net.connected ? (d.net.internet ? x.connected : x.noInternet) : x.notConnected} className={!d.net.connected ? 'text-red-400' : d.net.internet ? 'text-slate-200' : 'text-amber-400'}>
          {!d.net.connected ? <WifiOff size={14} /> : d.laptop ? <Wifi size={14} /> : <Cable size={14} />}
        </span>
        <span className="font-mono text-[11px] text-slate-200">{clock}</span>
      </div>
    </div>
  );
}
