/**
 * Narzędzia administracyjne na pulpicie zgłaszającego: Połączenia sieciowe (ncpa.cpl) z klasycznym oknem IPv4,
 * Usługi (services.msc), Menedżer urządzeń (devmgmt.msc) oraz Drukarki z kolejką wydruku.
 * Stan liczony z tej samej sieci i AD co terminal; każda zmiana to akcja sprawdzana przez tryb Help Desk.
 */
import { Cable, ChevronDown, ChevronRight, Cpu, HardDrive, Keyboard, Monitor, Mouse, Network, Printer, Usb, Video, Wifi } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { DesktopState } from '../../../engine/desktop';
import type { JobStatus } from '../../../engine/printQueue';
import type { Lang } from '../../../types';
import type { DesktopAdminTx } from '../../../i18n/ui/desktopAdmin';
import { initialForm, netActions, type NetForm } from './netForm';

type Act = (...actions: string[]) => void;
interface P {
  d: DesktopState;
  a: DesktopAdminTx;
  act: Act;
  lang: Lang;
}

const btn = 'rounded border border-slate-400 bg-white px-2 py-0.5 text-[11px] hover:border-sky-500 hover:bg-sky-50 disabled:opacity-40 disabled:hover:border-slate-400 disabled:hover:bg-white';
const panel = 'rounded border border-slate-300 bg-white p-2';
const Row = ({ k, v, tone }: { k: string; v: ReactNode; tone?: 'bad' }) => (
  <div className="grid grid-cols-[11rem_1fr] gap-2 border-b border-slate-100 py-0.5">
    <span className="text-slate-500">{k}</span>
    <span className={`break-all font-mono text-[11px] ${tone === 'bad' ? 'text-red-700' : ''}`}>{v}</span>
  </div>
);

// ═══════════════════════════ POŁĄCZENIA SIECIOWE ═══════════════════════════
export function NetConnections({ d, a, act, dnsManual }: P & { dnsManual: boolean }) {
  const [view, setView] = useState<'none' | 'status' | 'details' | 'props' | 'ipv4'>('none');
  const n = d.net;
  const domainNet = n.connected && n.domain;
  const sub = !n.connected ? a.unplugged : domainNet ? 'firma.local' : a.unidentified;
  const conn = !n.connected ? a.connNoNet : n.internet ? a.connInternet : n.mode === 'apipa' || !n.domain ? a.connNoNet : a.connNoInternet;
  return (
    <div className="space-y-2 p-3 text-[12px]">
      <button onClick={() => setView(view === 'none' ? 'status' : view)} className={`flex w-72 items-center gap-2 rounded border p-2 text-left ${view !== 'none' ? 'border-sky-400 bg-sky-50' : 'border-transparent hover:border-sky-300 hover:bg-sky-50'}`}>
        <span className={`grid h-9 w-9 place-items-center rounded ${n.connected ? 'bg-sky-100 text-sky-700' : 'bg-slate-200 text-slate-500'}`}>{d.laptop ? <Wifi size={20} /> : <Cable size={20} />}</span>
        <span className="min-w-0">
          <span className="block font-semibold">{n.adapter.name}</span>
          <span className={`block truncate ${n.connected ? 'text-slate-600' : 'text-red-700'}`}>{sub}</span>
          <span className="block truncate text-[11px] text-slate-500">{n.adapter.model}</span>
        </span>
      </button>
      {view === 'none' && <p className="text-[11px] text-slate-500">{a.ncpaHint}</p>}
      {view !== 'none' && (
        <div className="flex gap-1.5">
          <button onClick={() => setView('status')} className={btn}>{a.status}</button>
          <button onClick={() => setView('props')} className={btn}>{a.properties}</button>
          <button onClick={() => setView('none')} className={btn}>{a.close}</button>
        </div>
      )}
      {view === 'status' && (
        <div className={panel}>
          <div className="mb-1 font-semibold">{a.status}: {n.adapter.name}</div>
          <Row k={a.ipv4Conn} v={conn} tone={n.internet ? undefined : 'bad'} />
          <Row k={a.media} v={n.connected ? a.mediaOn : a.mediaOff} tone={n.connected ? undefined : 'bad'} />
          <Row k={a.speed} v={n.connected ? (d.laptop ? '300,0 Mb/s' : '1,0 Gb/s') : '—'} />
          <button onClick={() => setView('details')} className={`${btn} mt-1.5`}>{a.details}</button>
        </div>
      )}
      {view === 'details' && (
        <div className={panel}>
          <div className="mb-1 font-semibold">{a.detailsTitle}</div>
          <Row k={a.dnsSuffix} v={n.mode === 'dhcp' && n.connected ? 'firma.local' : ''} />
          <Row k={a.description} v={n.adapter.model} />
          <Row k={a.mac} v={n.adapter.mac} />
          <Row k={a.dhcpOn} v={n.mode === 'static' ? a.no : a.yes} />
          <Row k={a.ipv4} v={n.ip ?? '—'} tone={n.mode === 'apipa' || !n.ip ? 'bad' : undefined} />
          <Row k={a.mask} v={n.mask ?? '—'} />
          <Row k={a.gw} v={n.gateway ?? ''} tone={n.connected && !n.gateway ? 'bad' : undefined} />
          <Row k={a.dhcpSrv} v={n.mode === 'dhcp' && n.connected ? '10.10.10.10' : ''} />
          <Row k={a.dnsSrv} v={n.dns.length ? n.dns.join(', ') : '—'} />
          <button onClick={() => setView('status')} className={`${btn} mt-1.5`}>{a.close}</button>
        </div>
      )}
      {view === 'props' && (
        <div className={panel}>
          <div className="mb-1 text-slate-600">{a.usesItems}</div>
          <ul className="mb-1.5 rounded border border-slate-200">
            {a.items.map((it, i) => (
              <li key={it}>
                <button onClick={() => i === 3 && setView('ipv4')} className={`flex w-full items-center gap-1.5 px-1.5 py-0.5 text-left ${i === 3 ? 'hover:bg-sky-50' : 'cursor-default'}`}>
                  <input type="checkbox" checked readOnly disabled className="accent-sky-600" /> {it}
                </button>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-slate-500">{a.itemsNote}</p>
          <button onClick={() => setView('ipv4')} className={`${btn} mt-1`}>{a.properties}</button>
        </div>
      )}
      {view === 'ipv4' && <Ipv4Dialog d={d} a={a} act={act} dnsManual={dnsManual} onClose={() => setView('props')} />}
    </div>
  );
}

/** Klasyczne okno „Protokół internetowy w wersji 4 (TCP/IPv4) – Właściwości”. */
function Ipv4Dialog({ d, a, act, dnsManual, onClose }: Omit<P, 'lang'> & { dnsManual: boolean; onClose: () => void }) {
  const [f, setF] = useState<NetForm>(() => initialForm(d, dnsManual));
  const [err, setErr] = useState(false);
  const set = (p: Partial<NetForm>) => setF((x) => ({ ...x, ...p }));
  const dnsM = f.mode === 'static' ? 'manual' : f.dnsMode;
  const field = (label: string, v: string, on: (s: string) => void, disabled: boolean) => (
    <label className={`grid grid-cols-[10rem_1fr] items-center gap-2 pl-5 ${disabled ? 'text-slate-400' : ''}`}>
      <span>{label}</span>
      <input value={disabled ? '' : v} disabled={disabled} onChange={(e) => on(e.target.value)} className="w-36 rounded-sm border border-slate-400 bg-white px-1.5 py-0.5 font-mono disabled:bg-slate-100" />
    </label>
  );
  const ok = () => {
    const acts = netActions(d, f, dnsManual);
    if (!acts) return setErr(true);
    if (acts.length) act(...acts);
    onClose();
  };
  return (
    <div className="space-y-1.5 rounded border border-slate-400 bg-slate-50 p-2.5 shadow-inner">
      <div className="font-semibold">{a.ipv4Title}</div>
      <fieldset className="space-y-1 rounded border border-slate-300 p-2">
        <label className="flex items-center gap-1.5">
          <input type="radio" name="ipmode" checked={f.mode === 'dhcp'} onChange={() => set({ mode: 'dhcp' })} /> {a.ipAuto}
        </label>
        <label className="flex items-center gap-1.5">
          <input type="radio" name="ipmode" checked={f.mode === 'static'} onChange={() => set({ mode: 'static' })} /> {a.ipManual}
        </label>
        {field(a.ipAddr, f.ip, (v) => set({ ip: v }), f.mode !== 'static')}
        {field(a.maskShort, f.mask, (v) => set({ mask: v }), f.mode !== 'static')}
        {field(a.gwShort, f.gw, (v) => set({ gw: v }), f.mode !== 'static')}
      </fieldset>
      <fieldset className="space-y-1 rounded border border-slate-300 p-2">
        <label className={`flex items-center gap-1.5 ${f.mode === 'static' ? 'text-slate-400' : ''}`}>
          <input type="radio" name="dnsmode" disabled={f.mode === 'static'} checked={dnsM === 'auto'} onChange={() => set({ dnsMode: 'auto' })} /> {a.dnsAuto}
        </label>
        <label className="flex items-center gap-1.5">
          <input type="radio" name="dnsmode" checked={dnsM === 'manual'} onChange={() => set({ dnsMode: 'manual' })} /> {a.dnsManual}
        </label>
        {field(a.dns1, f.dns1, (v) => set({ dns1: v }), dnsM !== 'manual')}
        {field(a.dns2, f.dns2, (v) => set({ dns2: v }), dnsM !== 'manual')}
      </fieldset>
      {err && <p className="text-[11px] text-red-700">{a.badIp}</p>}
      <div className="flex justify-end gap-1.5">
        <button onClick={ok} className="rounded bg-sky-600 px-4 py-0.5 text-white hover:bg-sky-700">{a.ok}</button>
        <button onClick={onClose} className={btn}>{a.cancel}</button>
      </div>
    </div>
  );
}

// ═══════════════════════════ USŁUGI ═══════════════════════════
type Startup = 'auto' | 'autoDelayed' | 'manual';
const T = (pl: string, en: string) => ({ pl, en });
const SVC: Record<string, { name: { pl: string; en: string }; desc: { pl: string; en: string }; startup: Startup; exe: string }> = {
  Spooler: { name: T('Bufor wydruku', 'Print Spooler'), desc: T('Kolejkuje zadania drukowania i rozmawia z drukarkami. Gdy jest zatrzymany, nie wydrukujesz nic i nie zobaczysz drukarek.', 'Spools print jobs and handles interaction with printers. If it is stopped, you cannot print or see your printers.'), startup: 'auto', exe: 'C:\\Windows\\System32\\spoolsv.exe' },
  Dnscache: { name: T('Klient DNS', 'DNS Client'), desc: T('Zapamiętuje odpowiedzi DNS (ipconfig /flushdns czyści tę pamięć) i rejestruje nazwę komputera w DNS.', 'Caches DNS answers (ipconfig /flushdns clears it) and registers the computer name in DNS.'), startup: 'auto', exe: 'C:\\Windows\\system32\\svchost.exe -k NetworkService -p' },
  LanmanWorkstation: { name: T('Stacja robocza', 'Workstation'), desc: T('Łączy się z udziałami na serwerach (SMB). Bez niej nie działają dyski sieciowe.', 'Connects to shares on servers (SMB). Without it network drives do not work.'), startup: 'auto', exe: 'C:\\Windows\\System32\\svchost.exe -k NetworkService -p' },
  Netlogon: { name: T('Logowanie sieciowe', 'Netlogon'), desc: T('Utrzymuje bezpieczny kanał między komputerem a kontrolerem domeny – potrzebny do logowania kontem domenowym.', 'Keeps the secure channel between the computer and the domain controller – needed for domain sign-in.'), startup: 'auto', exe: 'C:\\Windows\\system32\\lsass.exe' },
  wuauserv: { name: T('Windows Update', 'Windows Update'), desc: T('Wykrywa, pobiera i instaluje aktualizacje Windows i innych programów.', 'Detects, downloads and installs updates for Windows and other programs.'), startup: 'manual', exe: 'C:\\Windows\\system32\\svchost.exe -k netsvcs -p' },
  WSearch: { name: T('Wyszukiwanie systemu Windows', 'Windows Search'), desc: T('Indeksuje pliki i pocztę, żeby wyszukiwanie (także w Outlooku) działało szybko.', 'Indexes files and mail so that search (also in Outlook) is fast.'), startup: 'autoDelayed', exe: 'C:\\Windows\\system32\\SearchIndexer.exe /Embedding' },
  W32Time: { name: T('Czas systemu Windows', 'Windows Time'), desc: T('Synchronizuje zegar z kontrolerem domeny. Różnica powyżej 5 minut = problemy z logowaniem (Kerberos).', 'Syncs the clock with the domain controller. More than 5 minutes off = sign-in problems (Kerberos).'), startup: 'auto', exe: 'C:\\Windows\\system32\\svchost.exe -k LocalService' },
};

export function Services({ d, a, act, lang }: P) {
  const [sel, setSel] = useState<string | null>(null);
  const [props, setProps] = useState(false);
  const s = d.services.find((x) => x.name === sel);
  const info = sel ? SVC[sel] : undefined;
  const label = (n: string) => SVC[n]?.name[lang] ?? n;
  const startup = (st: Startup) => (st === 'auto' ? a.auto : st === 'autoDelayed' ? a.autoDelayed : a.manual);
  return (
    <div className="flex min-h-[16rem] text-[12px]">
      <div className="w-40 shrink-0 space-y-1.5 border-r border-slate-300 bg-slate-50 p-2">
        {s && info ? (
          <>
            <div className="font-semibold">{label(s.name)}</div>
            {s.running ? (
              <>
                <button onClick={() => act(`svc.stop:${d.host}:${s.name}`)} className="block text-left text-sky-700 underline hover:text-sky-900">{a.svcStop}</button>
                <button onClick={() => act(`svc.start:${d.host}:${s.name}`)} className="block text-left text-sky-700 underline hover:text-sky-900">{a.svcRestart}</button>
              </>
            ) : (
              <button onClick={() => act(`svc.start:${d.host}:${s.name}`)} className="block text-left text-sky-700 underline hover:text-sky-900">{a.svcStart}</button>
            )}
            <div className="pt-1 text-[11px] font-semibold text-slate-600">{a.svcDesc}:</div>
            <p className="text-[11px] leading-snug text-slate-600">{info.desc[lang]}</p>
          </>
        ) : (
          <p className="text-[11px] text-slate-500">{a.svcPick}</p>
        )}
      </div>
      <div className="min-w-0 flex-1 bg-white">
        <table className="w-full">
          <thead className="bg-slate-100 text-left text-[11px] text-slate-600">
            <tr>
              <th className="px-1.5 py-0.5 font-normal">{a.svcName}</th>
              <th className="px-1.5 font-normal">{a.svcState}</th>
              <th className="px-1.5 font-normal">{a.svcStartup}</th>
            </tr>
          </thead>
          <tbody>
            {[...d.services].sort((x, y) => label(x.name).localeCompare(label(y.name), lang)).map((x) => (
              <tr key={x.name} onClick={() => setSel(x.name)} onDoubleClick={() => (setSel(x.name), setProps(true))} className={`cursor-default border-b border-slate-100 ${sel === x.name ? 'bg-sky-100' : 'hover:bg-sky-50'}`}>
                <td className="px-1.5 py-0.5">{label(x.name)}</td>
                <td className={`px-1.5 ${x.running ? '' : 'font-semibold text-red-700'}`}>{x.running ? a.running : a.stoppedLabel}</td>
                <td className="px-1.5 text-slate-600">{SVC[x.name] ? startup(SVC[x.name].startup) : a.auto}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {s && info && props && (
          <div className={`${panel} m-2 space-y-0.5`}>
            <div className="mb-1 flex items-center justify-between font-semibold">
              {a.properties}: {label(s.name)}
              <button onClick={() => setProps(false)} className={btn}>{a.close}</button>
            </div>
            <Row k={a.svcName} v={s.name} />
            <Row k={a.svcExe} v={info.exe} />
            <Row k={a.svcStartup} v={startup(info.startup)} />
            <Row k={a.svcStatus} v={s.running ? a.running : a.stoppedLabel} tone={s.running ? undefined : 'bad'} />
            <div className="flex gap-1.5 pt-1">
              <button disabled={s.running} onClick={() => act(`svc.start:${d.host}:${s.name}`)} className={btn}>{a.btnStart}</button>
              <button disabled={!s.running} onClick={() => act(`svc.stop:${d.host}:${s.name}`)} className={btn}>{a.btnStop}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════ MENEDŻER URZĄDZEŃ ═══════════════════════════
interface Dev {
  name: string;
  maker: string;
  driver: [string, string, string];
  nic?: boolean;
}
type Cat = keyof DesktopAdminTx['cats'];
const CAT_ICON: Record<Cat, ReactNode> = {
  display: <Monitor size={13} />,
  net: <Network size={13} />,
  camera: <Video size={13} />,
  keyboard: <Keyboard size={13} />,
  monitor: <Monitor size={13} />,
  mouse: <Mouse size={13} />,
  printq: <Printer size={13} />,
  cpu: <Cpu size={13} />,
  disk: <HardDrive size={13} />,
  usb: <Usb size={13} />,
};

/** Urządzenia komputera – zależne od stanu (pendrive, druga kamera wirtualna, odłączony monitor, drukarka z GPO). */
function devicesOf(d: DesktopState): [Cat, Dev[]][] {
  const ms: [string, string, string] = ['Microsoft', '21.06.2006', '10.0.19041.1'];
  const monitors = d.laptop ? 1 : d.localScreenDark ? 1 : 2;
  return [
    ['cpu', [{ name: 'Intel(R) Core(TM) i5-10500 CPU @ 3.10GHz (×6)', maker: 'Intel', driver: ms }]],
    ['disk', [{ name: 'Samsung SSD 970 EVO Plus 250GB', maker: '(Standardowe stacje dysków)', driver: ms }, ...(d.usb !== 'none' ? [{ name: 'SanDisk Cruzer Blade USB Device', maker: '(Standardowe stacje dysków)', driver: ms }] : [])]],
    ['camera', [{ name: d.laptop ? 'Integrated Camera' : 'Logitech HD Webcam C270', maker: d.laptop ? 'Microsoft' : 'Logitech', driver: ['Microsoft', '21.06.2006', '10.0.19041.3636'] }, ...(d.camera === 'virtual' ? [{ name: 'OBS Virtual Camera', maker: 'OBS Project', driver: ['OBS Project', '05.03.2024', '30.1.2.0'] as [string, string, string] }] : [])]],
    ['net', [{ name: d.net.adapter.model, maker: 'Intel', driver: ['Intel', '12.10.2025', d.laptop ? '23.40.0.4' : '12.19.2.45'], nic: true }]],
    ['display', [{ name: 'Intel(R) UHD Graphics 630', maker: 'Intel Corporation', driver: ['Intel Corporation', '08.09.2025', '31.0.101.2130'] }]],
    ['printq', [...(d.printer.installed ? [{ name: '\\\\FS01\\PRN-BIURO', maker: 'HP', driver: ['HP', '14.02.2025', '7.3.0.25919'] as [string, string, string] }] : []), { name: 'Microsoft Print to PDF', maker: 'Microsoft', driver: ms }]],
    ['keyboard', [{ name: 'Urządzenie klawiatury HID', maker: '(Standardowe klawiatury)', driver: ms }]],
    ['monitor', Array.from({ length: monitors }, () => ({ name: 'Ogólny monitor PnP', maker: '(Standardowe typy monitorów)', driver: ms }))],
    ['mouse', [{ name: 'Mysz zgodna z HID', maker: 'Microsoft', driver: ms }]],
    ['usb', [{ name: 'Intel(R) USB 3.1 eXtensible Host Controller', maker: 'Generic USB xHCI Host Controller', driver: ms }, { name: 'Główny koncentrator USB (USB 3.0)', maker: '(Standardowe koncentratory USB)', driver: ms }, ...(d.usb !== 'none' ? [{ name: 'Urządzenie pamięci masowej USB', maker: 'Compatible USB storage device', driver: ms }] : [])]],
  ];
}

export function DeviceManager({ d, a, act }: P) {
  const [open, setOpen] = useState<Cat[]>(['net']);
  const [sel, setSel] = useState<Dev | null>(null);
  const [ask, setAsk] = useState<'none' | 'uninstall' | 'disable' | 'updated'>('none');
  const toggle = (c: Cat) => setOpen((o) => (o.includes(c) ? o.filter((x) => x !== c) : [...o, c]));
  const cats = devicesOf(d).sort(([x], [y]) => a.cats[x].localeCompare(a.cats[y]));
  return (
    <div className="space-y-2 bg-white p-2 text-[12px]">
      <div className="font-semibold">{d.hostname}</div>
      <ul className="space-y-px">
        {cats.map(([c, list]) => (
          <li key={c}>
            <button onClick={() => toggle(c)} className="flex items-center gap-1 rounded px-1 hover:bg-sky-50">
              {open.includes(c) ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              <span className="text-slate-500">{CAT_ICON[c]}</span> {a.cats[c]}
            </button>
            {open.includes(c) && (
              <ul className="ml-7">
                {list.map((dv, i) => (
                  <li key={`${dv.name}-${i}`}>
                    <button onClick={() => (setSel(dv), setAsk('none'))} className={`rounded px-1 text-left ${sel === dv ? 'bg-sky-100' : 'hover:bg-sky-50'}`}>
                      {dv.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      {!sel && <p className="text-[11px] text-slate-500">{a.devHint}</p>}
      {sel && (
        <div className={panel}>
          <div className="mb-1 flex items-center justify-between font-semibold">
            {sel.name}
            <button onClick={() => setSel(null)} className={btn}>{a.close}</button>
          </div>
          <Row k={a.devMaker} v={sel.maker} />
          <Row k={a.drvProvider} v={sel.driver[0]} />
          <Row k={a.drvDate} v={sel.driver[1]} />
          <Row k={a.drvVersion} v={sel.driver[2]} />
          <p className="mt-1 rounded bg-slate-50 px-1.5 py-1 text-slate-700">{a.devOk}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <button onClick={() => setAsk('updated')} className={btn}>{a.drvUpdate}</button>
            {sel.nic && (
              <>
                <button onClick={() => setAsk('disable')} className={btn}>{a.devDisable}</button>
                <button onClick={() => setAsk('uninstall')} className={btn}>{a.devUninstall}</button>
              </>
            )}
          </div>
          {ask === 'updated' && <p className="mt-1 text-[11px] text-slate-600">{a.drvUpdated}</p>}
          {ask === 'disable' && <p className="mt-1 rounded bg-amber-50 px-1.5 py-1 text-[11px] text-amber-800">{a.devDisableWarn}</p>}
          {ask === 'uninstall' && (
            <div className="mt-1 space-y-1 rounded bg-amber-50 px-1.5 py-1 text-[11px] text-amber-900">
              <p>{a.devUninstallAsk}</p>
              <div className="flex gap-1.5">
                <button onClick={() => (act(`pc.reinstallnic:${d.host}`), setAsk('none'))} className={btn}>{a.devUninstallYes}</button>
                <button onClick={() => setAsk('none')} className={btn}>{a.cancel}</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════ DRUKARKI I KOLEJKA WYDRUKU ═══════════════════════════
export function PrintersApp({ d, a, act, statusLabel, legacyJob }: P & { statusLabel: string; legacyJob: string }) {
  const [queueOpen, setQueueOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const p = d.printer;
  const q = p.queue;
  const err = q.jobs.some((j) => j.status === 'error');
  const bad = p.status !== 'ready' || err || q.offline;
  const label = q.offline ? a.titleOffline : err ? a.titleError : statusLabel;
  const jobStatus: Record<JobStatus, string> = { error: a.jobError, waiting: a.jobWaiting, offline: a.jobOffline };
  // Drukarka wyłączona albo zacięta: wydruk użytkownika czeka z błędem (jak dawniej)
  const jobs = q.jobs.length || p.status === 'ready' ? q.jobs : [{ id: 1, document: legacyJob, owner: d.user, pages: 2, size: '84 KB', submitted: '09:58', status: 'error' as const }];
  return (
    <div className="space-y-2 bg-white p-3 text-[12px]">
      {p.installed ? (
        <div className="flex items-center gap-2 rounded border border-slate-300 p-2">
          <Printer size={26} className="text-slate-600" />
          <div className="min-w-0 flex-1">
            <div className="font-semibold">\\FS01\PRN-BIURO</div>
            <div className={bad ? 'text-red-700' : 'text-slate-600'}>{label}</div>
          </div>
          {p.status !== 'spooler' && (
            <button onClick={() => setQueueOpen(!queueOpen)} className={btn}>{a.openQueue}</button>
          )}
        </div>
      ) : (
        <p className="rounded border border-dashed border-slate-300 p-2 text-slate-500">{a.noOfficePrinter}</p>
      )}
      <div className="flex items-center gap-2 rounded border border-slate-200 p-2 text-slate-600">
        <Printer size={20} className="text-slate-400" /> Microsoft Print to PDF
      </div>
      {queueOpen && p.installed && p.status !== 'spooler' && (
        <div className="rounded border border-slate-400">
          <div className="bg-slate-200 px-2 py-0.5 font-semibold">
            PRN-BIURO {q.offline ? `(${a.localQueue})` : a.queueOn}
            {(q.offline || err) && <span className="font-normal text-red-700"> – {label}</span>}
          </div>
          <div onMouseLeave={() => setMenu(false)} className="relative flex gap-2 border-b border-slate-300 bg-slate-50 px-2 py-0.5">
            <button onClick={() => setMenu(!menu)} className="hover:underline">{a.printerMenu}</button>
            <button disabled={sel === null} onClick={() => sel !== null && (act(`prn.cancel:${q.queue}:${sel}`), setSel(null))} className="hover:underline disabled:text-slate-400 disabled:no-underline">{a.cancelDoc}</button>
            {menu && (
              <div className="absolute left-1 top-full z-10 w-64 rounded border border-slate-400 bg-white py-1 shadow-lg">
                <button onClick={() => (act(q.offline ? `prn.online:${d.host}` : `prn.offline:${d.host}`), setMenu(false))} className="flex w-full items-center gap-1.5 px-2 py-0.5 text-left hover:bg-sky-50">
                  <span className="w-3">{q.offline ? '✓' : ''}</span> {a.useOffline}
                </button>
                <button onClick={() => (act(`prn.purge:${q.queue}`), setMenu(false))} className="flex w-full items-center gap-1.5 px-2 py-0.5 text-left hover:bg-sky-50">
                  <span className="w-3" /> {a.cancelAll}
                </button>
              </div>
            )}
          </div>
          {jobs.length === 0 ? (
            <p className="p-2 text-slate-500">{a.queueEmpty}</p>
          ) : (
            <table className="w-full">
              <thead className="bg-slate-100 text-left text-[11px] text-slate-600">
                <tr>
                  <th className="px-1.5 font-normal">{a.docName}</th>
                  <th className="px-1.5 font-normal">{a.svcState}</th>
                  <th className="px-1.5 font-normal">{a.owner}</th>
                  <th className="px-1.5 text-right font-normal">{a.pages}</th>
                  <th className="px-1.5 text-right font-normal">{a.size}</th>
                  <th className="px-1.5 font-normal">{a.submitted}</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((j) => (
                  <tr key={j.id} onClick={() => setSel(j.id)} className={`cursor-default border-b border-slate-100 ${sel === j.id ? 'bg-sky-100' : 'hover:bg-sky-50'}`}>
                    <td className="px-1.5 py-0.5">{j.document}</td>
                    <td className={`px-1.5 ${j.status === 'error' ? 'font-semibold text-red-700' : j.status === 'offline' ? 'text-amber-700' : ''}`}>{jobStatus[j.status]}</td>
                    <td className="px-1.5">{j.owner}</td>
                    <td className="px-1.5 text-right">{j.pages}</td>
                    <td className="px-1.5 text-right">{j.size}</td>
                    <td className="px-1.5">{j.submitted}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
