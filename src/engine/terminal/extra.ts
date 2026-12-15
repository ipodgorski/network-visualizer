/**
 * Dodatkowe polecenia diagnostyczne: Test-NetConnection, net user, arp -a, netstat, Get-EventLog / Get-WinEvent.
 * Wyniki w formacie zbliżonym do prawdziwego Windows, liczone z bieżącego stanu sieci i AD.
 */
import { findUser } from '../ad';
import { DC_IP, deviceByIp, hostL2, reachIp, resolve, shareAccess } from '../diagnostics';
import { EVENT_DAY, eventLogReachable, eventsFor, type EventLogName, type WinEvent } from '../events';
import { getDevice, primaryIface } from '../network';
import type { Command, Line, TermCtx, TermResult } from './types';
import { userLoggedOn } from './windows';

const L = (text: string, tone?: Line['tone']): Line => ({ text, tone });
const sim = (ctx: TermCtx, pl: string, en: string) => (ctx.lang === 'en' ? en : pl);
const paramOf = (args: string[], name: string) => {
  const i = args.findIndex((a) => a.toLowerCase() === `-${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const isIp = (s: string) => /^\d+\.\d+\.\d+\.\d+$/.test(s);

// ───────────────────────── Test-NetConnection ─────────────────────────
const COMMON_PORTS: Record<string, number> = { smb: 445, http: 80, rdp: 3389, winrm: 5985 };
/** Porty otwarte w internecie (strony WWW). */
const INTERNET_PORTS = [80, 443];

function testNetConnection(args: string[], ctx: TermCtx): TermResult {
  const valued = new Set(['-port', '-commontcpport', '-computername', '-informationlevel']);
  const target = paramOf(args, 'computername') ?? args.find((a, i) => !a.startsWith('-') && !valued.has(args[i - 1]?.toLowerCase() ?? '')) ?? 'internetbeacon.msedge.net';
  const common = paramOf(args, 'commontcpport')?.toLowerCase();
  const portRaw = paramOf(args, 'port');
  const port = portRaw ? Number(portRaw) : common ? COMMON_PORTS[common] : undefined;
  if (portRaw && !Number.isInteger(port)) return { lines: [L(`Test-NetConnection : Cannot process argument transformation on parameter 'Port'. Cannot convert value "${portRaw}" to type "System.Int32".`, 'err')] };

  const nic = primaryIface(getDevice(ctx.topo, ctx.host));
  const src = nic.ip?.address ?? '';
  const iface = getDevice(ctx.topo, ctx.host).kind === 'laptop' ? 'Wi-Fi' : 'Ethernet';
  let ip = target;
  if (!isIp(target)) {
    const r = resolve(ctx.topo, ctx.host, target);
    if (!r.ok) {
      return {
        lines: [
          L(`WARNING: Name resolution of ${target} failed`, 'warn'),
          L(''),
          L(`ComputerName   : ${target}`),
          L('RemoteAddress  :'),
          L('InterfaceAlias :'),
          L('SourceAddress  :'),
          L('PingSucceeded  : False', 'err'),
          L(''),
        ],
      };
    }
    ip = r.address;
  }
  const reach = reachIp(ctx.topo, ctx.host, ip);
  const out: Line[] = [];
  const pad = (k: string) => k.padEnd(port !== undefined ? 22 : 22);
  const dest = deviceByIp(ctx.topo, ip);
  const tcpOk =
    port !== undefined &&
    reach.ok &&
    !!dest &&
    (dest.kind === 'internet' ? INTERNET_PORTS.includes(port) : !!dest.services?.some((s) => s.port === port && s.running && s.transport.includes('TCP')));

  if (port !== undefined && tcpOk) {
    out.push(L(''), L(`${pad('ComputerName')} : ${target}`), L(`${pad('RemoteAddress')} : ${ip}`), L(`${pad('RemotePort')} : ${port}`), L(`${pad('InterfaceAlias')} : ${iface}`), L(`${pad('SourceAddress')} : ${src}`), L(`${pad('TcpTestSucceeded')} : True`, 'ok'), L(''));
    return { lines: out };
  }
  if (port !== undefined) out.push(L(`WARNING: TCP connect to (${ip} : ${port}) failed`, 'warn'));
  if (!reach.ok) out.push(L(`WARNING: Ping to ${ip} failed with status: ${reach.reason === 'general-failure' ? 'DestinationHostUnreachable' : 'TimedOut'}`, 'warn'));
  out.push(L(''), L(`${pad('ComputerName')} : ${target}`), L(`${pad('RemoteAddress')} : ${ip}`));
  if (port !== undefined) out.push(L(`${pad('RemotePort')} : ${port}`));
  out.push(L(`${pad('InterfaceAlias')} : ${iface}`), L(`${pad('SourceAddress')} : ${src}`), L(`${pad('PingSucceeded')} : ${reach.ok ? 'True' : 'False'}`, reach.ok ? 'ok' : 'err'), L(`${pad('PingReplyDetails (RTT)')} : ${reach.ok ? reach.rttMs : 0} ms`));
  if (port !== undefined) out.push(L(`${pad('TcpTestSucceeded')} : False`, 'err'));
  out.push(L(''));
  return { lines: out };
}

// ───────────────────────── net user ─────────────────────────
const columns = (items: string[], width = 25) => {
  const rows: Line[] = [];
  for (let i = 0; i < items.length; i += 3) rows.push(L(items.slice(i, i + 3).map((x) => x.padEnd(width)).join('').trimEnd()));
  return rows;
};

export function netUser(args: string[], ctx: TermCtx): TermResult {
  const domain = args.some((a) => a.toLowerCase() === '/domain');
  const name = args.find((a) => !a.startsWith('/'));
  const host = getDevice(ctx.topo, ctx.host).hostname;
  const dcUp = getDevice(ctx.topo, 'DC01').interfaces.some((i) => i.status === 'up');
  const domainHeader = L('The request will be processed at a domain controller for domain firma.local.');

  if (!domain) {
    if (!name) return { lines: [L(''), L(`User accounts for \\\\${host}`), L(''), L('-'.repeat(79)), ...columns(['Administrator', 'DefaultAccount', 'Guest', 'WDAGUtilityAccount']), L('The command completed successfully.')] };
    if (['administrator', 'guest'].includes(name.toLowerCase())) return { lines: [L(`User name                    ${name}`), L(`Account active               ${name.toLowerCase() === 'guest' ? 'No' : 'Yes'}`), L('The command completed successfully.')] };
    return { lines: [L('The user name could not be found.', 'err'), L(''), L('More help is available by typing NET HELPMSG 2221.'), L(sim(ctx, `(${name} to konto domenowe, nie lokalne – dopisz /domain: net user ${name} /domain)`, `(${name} is a domain account, not a local one – add /domain: net user ${name} /domain)`), 'muted')] };
  }
  if (!dcUp) return { lines: [domainHeader, L(''), L('System error 1355 has occurred.', 'err'), L(''), L('The specified domain either does not exist or could not be contacted.', 'err')] };
  if (!name) {
    const sams = ['Administrator', 'Guest', 'krbtgt', ...ctx.ad.users.map((u) => u.sam)];
    return { lines: [domainHeader, L(''), L(''), L('User accounts for \\\\DC01.firma.local'), L(''), L('-'.repeat(79)), ...columns(sams), L('The command completed successfully.')] };
  }
  const u = findUser(ctx.ad, name);
  if (!u) return { lines: [domainHeader, L(''), L('The user name could not be found.', 'err'), L(''), L('More help is available by typing NET HELPMSG 2221.')] };
  const active = !u.enabled ? 'No' : u.lockedOut ? 'Locked' : 'Yes';
  const row = (k: string, v: string, tone?: Line['tone']) => L(`${k.padEnd(29)}${v}`, tone);
  const groups = u.groups.map((g) => `*${g}`);
  const groupRows = groups.length ? groups.reduce<string[]>((acc, g, i) => (i % 2 === 0 ? [...acc, g.padEnd(22)] : [...acc.slice(0, -1), acc[acc.length - 1] + g]), []) : ['*None'];
  return {
    lines: [
      domainHeader,
      L(''),
      row('User name', u.sam),
      row('Full Name', u.displayName),
      row('Comment', ''),
      row("User's comment", ''),
      row('Country/region code', '000 (System Default)'),
      row('Account active', active, active === 'Yes' ? undefined : 'err'),
      row('Account expires', 'Never'),
      L(''),
      row('Password last set', u.passwordExpired ? '14.09.2026 07:12:44' : '02.12.2026 08:03:19'),
      row('Password expires', u.passwordExpired ? '13.12.2026 07:12:44' : '02.03.2027 08:03:19', u.passwordExpired ? 'err' : undefined),
      row('Password changeable', u.passwordExpired ? '15.09.2026 07:12:44' : '03.12.2026 08:03:19'),
      row('Password required', 'Yes'),
      row('User may change password', 'Yes'),
      L(''),
      row('Workstations allowed', 'All'),
      row('Logon script', ''),
      row('User profile', ''),
      row('Home directory', ''),
      row('Last logon', u.lockedOut || !u.enabled || u.passwordExpired ? '12.12.2026 16:58:02' : `${EVENT_DAY} 07:55:41`),
      L(''),
      row('Logon hours allowed', 'All'),
      L(''),
      row('Local Group Memberships', ''),
      ...groupRows.map((g, i) => row(i === 0 ? 'Global Group memberships' : '', g)),
      L('The command completed successfully.'),
    ],
  };
}

// ───────────────────────── arp -a ─────────────────────────
const winMac = (mac: string) => mac.toLowerCase().replace(/:/g, '-');
const STATIC_ARP: [string, string][] = [
  ['224.0.0.22', '01-00-5e-00-00-16'],
  ['224.0.0.251', '01-00-5e-00-00-fb'],
  ['224.0.0.252', '01-00-5e-00-00-fc'],
  ['239.255.255.250', '01-00-5e-7f-ff-fa'],
  ['255.255.255.255', 'ff-ff-ff-ff-ff-ff'],
];

function arp(args: string[], ctx: TermCtx): TermResult {
  const flag = (args[0] ?? '').toLowerCase();
  if (flag === '-d') return { lines: [L('The ARP entry deletion failed: The requested operation requires elevation.', 'err')] };
  if (flag !== '-a' && flag !== '-g') return { lines: [L(''), L('Displays and modifies the IP-to-Physical address translation tables used by'), L('address resolution protocol (ARP).'), L(''), L('ARP -a [inet_addr] [-N if_addr] [-v]', 'muted')] };
  const dev = getDevice(ctx.topo, ctx.host);
  const nic = primaryIface(dev);
  const l2 = hostL2(ctx.topo, ctx.host);
  if (!nic.ip || !l2.media) return { lines: [L('No ARP Entries Found.')] };
  const [a, b, c] = nic.ip.address.split('.');
  const bcast = nic.ip.prefix === 24 ? `${a}.${b}.${c}.255` : `${a}.${b}.255.255`;
  const rows: [string, string, string][] = [];
  // Brama – tylko jeśli odpowiada na ARP w tym samym VLAN-ie
  const gw = nic.ip.gateway;
  if (gw && l2.gatewayInL2 && reachIp(ctx.topo, ctx.host, gw).ok) {
    const gwDev = deviceByIp(ctx.topo, gw);
    const gwMac = gwDev?.interfaces.find((i) => i.ip?.address === gw)?.mac;
    if (gwMac) rows.push([gw, winMac(gwMac), 'dynamic']);
  }
  // Inne urządzenia tej samej podsieci, z którymi komputer rozmawiał (np. drukarka działu)
  ctx.topo.devices
    .filter((d) => d.id !== ctx.host && d.kind === 'printer')
    .forEach((d) => {
      const i = d.interfaces.find((x) => x.ip && x.ip.address.split('.').slice(0, 3).join('.') === `${a}.${b}.${c}` && x.status === 'up');
      if (i?.ip && l2.gatewayInL2) rows.push([i.ip.address, winMac(i.mac), 'dynamic']);
    });
  rows.push([bcast, 'ff-ff-ff-ff-ff-ff', 'static'], ...STATIC_ARP.map(([ip, mac]) => [ip, mac, 'static'] as [string, string, string]));
  return {
    lines: [
      L(''),
      L(`Interface: ${nic.ip.address} --- 0x5`),
      L('  Internet Address      Physical Address      Type'),
      ...rows.map(([ip, mac, type]) => L(`  ${ip.padEnd(22)}${mac.padEnd(22)}${type}`, type === 'dynamic' ? 'ok' : undefined)),
      L(''),
    ],
  };
}

// ───────────────────────── netstat ─────────────────────────
const PORT_NAMES: Record<number, string> = { 88: 'kerberos', 135: 'epmap', 389: 'ldap', 445: 'microsoft-ds', 443: 'https', 3268: 'msft-gc' };

function netstat(args: string[], ctx: TermCtx): TermResult {
  const flags = args.filter((a) => a.startsWith('-')).join('').toLowerCase();
  const all = flags.includes('a');
  const numeric = flags.includes('n');
  const pid = flags.includes('o');
  const dev = getDevice(ctx.topo, ctx.host);
  const nic = primaryIface(dev);
  const host = dev.hostname;
  const rows: { proto: string; local: string; foreign: string; state: string; pid: number }[] = [];
  if (all) {
    rows.push({ proto: 'TCP', local: '0.0.0.0:135', foreign: '0.0.0.0:0', state: 'LISTENING', pid: 1104 });
    rows.push({ proto: 'TCP', local: '0.0.0.0:445', foreign: '0.0.0.0:0', state: 'LISTENING', pid: 4 });
    rows.push({ proto: 'TCP', local: '0.0.0.0:5040', foreign: '0.0.0.0:0', state: 'LISTENING', pid: 6260 });
  }
  const ip = nic.ip?.address;
  const nameOf = (addr: string, port: number) => {
    if (numeric) return `${addr}:${port}`;
    const d = deviceByIp(ctx.topo, addr);
    const n = d && d.kind !== 'internet' ? d.hostname.toLowerCase() : addr;
    return `${n}:${PORT_NAMES[port] ?? port}`;
  };
  const local = (port: number) => (numeric ? `${ip}:${port}` : `${host}:${port}`);
  if (ip && nic.ip?.source !== 'apipa') {
    const dcOk = reachIp(ctx.topo, ctx.host, DC_IP).ok;
    if (dcOk && userLoggedOn(ctx)) {
      rows.push({ proto: 'TCP', local: local(49668), foreign: nameOf(DC_IP, 389), state: 'ESTABLISHED', pid: 1012 });
      rows.push({ proto: 'TCP', local: local(49702), foreign: nameOf(DC_IP, 445), state: 'ESTABLISHED', pid: 4 });
      // Dysk działu z GPO albo zmapowany ręcznie → połączenie SMB do FS01
      const u = findUser(ctx.ad, ctx.user);
      const fsOk = reachIp(ctx.topo, ctx.host, '10.10.10.20').ok;
      const hasShare = !!u && ctx.ad.shares.some((s) => s.driveLetter && shareAccess(ctx.ad, u.sam, s.unc) === 'ok');
      if (fsOk && (hasShare || Object.keys(ctx.session.mapped).length)) rows.push({ proto: 'TCP', local: local(49715), foreign: nameOf('10.10.10.20', 445), state: 'ESTABLISHED', pid: 4 });
    } else if (dcOk) {
      rows.push({ proto: 'TCP', local: local(49731), foreign: nameOf(DC_IP, 389), state: 'TIME_WAIT', pid: 0 });
    } else {
      rows.push({ proto: 'TCP', local: local(49733), foreign: nameOf(DC_IP, 389), state: 'SYN_SENT', pid: 1012 });
    }
    if (reachIp(ctx.topo, ctx.host, '198.51.100.24').ok) rows.push({ proto: 'TCP', local: local(49810), foreign: numeric ? '198.51.100.24:443' : 'portal.example.com:https', state: 'ESTABLISHED', pid: 8840 });
  }
  if (all) rows.push({ proto: 'UDP', local: '0.0.0.0:5353', foreign: '*:*', state: '', pid: 2284 });
  return {
    lines: [
      L(''),
      L('Active Connections'),
      L(''),
      L(`  Proto  Local Address          Foreign Address        State${pid ? '           PID' : ''}`),
      ...rows.map((r) => L(`  ${r.proto.padEnd(7)}${r.local.padEnd(22)} ${r.foreign.padEnd(22)} ${r.state.padEnd(pid ? 16 : 0)}${pid ? r.pid : ''}`.trimEnd(), r.state === 'SYN_SENT' ? 'err' : undefined)),
    ],
  };
}

// ───────────────────────── Get-EventLog / Get-WinEvent ─────────────────────────
const LOGS: EventLogName[] = ['System', 'Application', 'Security'];
const toneOf = (e: WinEvent): Line['tone'] => (e.level === 'Error' || e.level === 'Audit Failure' ? 'err' : e.level === 'Warning' ? 'warn' : undefined);
const trunc = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 3)}...` : s);
const MONTH = 'Dec 15';

function eventLog(winEvent: boolean) {
  return (args: string[], ctx: TermCtx): TermResult => {
    const cmd = winEvent ? 'Get-WinEvent' : 'Get-EventLog';
    const fl = args.includes('-__fl');
    const a = args.filter((x) => x !== '-__fl');
    const filter = a.join(' ');
    const fromHash = /logname\s*=\s*'?(\w+)/i.exec(filter)?.[1];
    const logRaw = paramOf(a, 'logname') ?? fromHash ?? a.find((x, i) => !x.startsWith('-') && !x.startsWith('@') && !/^-(computername|newest|maxevents|entrytype|instanceid)$/i.test(a[i - 1] ?? ''));
    const log = LOGS.find((l) => l.toLowerCase() === logRaw?.toLowerCase());
    if (!logRaw) return { lines: [L(`${cmd} : ${winEvent ? "Missing an argument for parameter 'LogName'" : "Cannot process command because of one or more missing mandatory parameters: LogName."}`, 'err'), L(sim(ctx, `Przykład: ${cmd} -LogName System ${winEvent ? '-MaxEvents' : '-Newest'} 10 [-ComputerName DC01]`, `Example: ${cmd} -LogName System ${winEvent ? '-MaxEvents' : '-Newest'} 10 [-ComputerName DC01]`), 'muted')] };
    if (!log) return { lines: [L(winEvent ? `${cmd} : There is not an event log on the localhost computer that matches "${logRaw}".` : `${cmd} : The event log '${logRaw}' on computer '.' does not exist.`, 'err')] };
    const computer = paramOf(a, 'computername');
    const dev = computer ? ctx.topo.devices.find((d) => d.hostname.toLowerCase() === computer.toLowerCase()) : getDevice(ctx.topo, ctx.host);
    if (!dev || !eventLogReachable(ctx.topo, dev.id)) return { lines: [L(`${cmd} : The RPC server is unavailable.`, 'err')] };
    if (!['pc', 'laptop', 'server'].includes(dev.kind)) return { lines: [L(`${cmd} : The RPC server is unavailable.`, 'err'), L(sim(ctx, '(To urządzenie sieciowe, nie Windows – jego dziennik zobaczysz po ssh: show logging)', '(This is a network device, not Windows – see its log over ssh: show logging)'), 'muted')] };
    const n = Number(paramOf(a, 'newest') ?? paramOf(a, 'maxevents') ?? 20);
    const type = paramOf(a, 'entrytype')?.toLowerCase();
    const idRaw = paramOf(a, 'instanceid') ?? /\bid\s*=\s*(\d+)/i.exec(filter)?.[1];
    let evs = eventsFor({ topo: ctx.topo, ad: ctx.ad, faults: ctx.faults ?? [] }, dev.id, log);
    if (type) evs = evs.filter((e) => e.level.toLowerCase().replace(' ', '') === type.replace(/^failureaudit$/, 'auditfailure').replace(/^successaudit$/, 'auditsuccess'));
    if (idRaw) evs = evs.filter((e) => e.id === Number(idRaw));
    evs = evs.slice(0, Number.isFinite(n) && n > 0 ? n : 20);
    if (!evs.length) return { lines: [L(winEvent ? `${cmd} : No events were found that match the specified selection criteria.` : `${cmd} : No matches found`, 'err')] };
    if (fl) {
      return {
        lines: evs.flatMap((e, i) => [
          L(''),
          L(`TimeCreated  : ${EVENT_DAY} ${e.time}`),
          L(`ProviderName : ${e.source}`),
          L(`Id           : ${e.id}`),
          L(`Level        : ${e.level}`, toneOf(e)),
          L(`Message      : ${e.message}`, toneOf(e)),
          ...(i === evs.length - 1 ? [L('')] : []),
        ]),
      };
    }
    const hint = L(sim(ctx, `Pełna treść: dopisz „| Format-List”, np. ${cmd} -LogName ${log} ${winEvent ? '-MaxEvents' : '-Newest'} 5 | fl`, `Full text: add "| Format-List", e.g. ${cmd} -LogName ${log} ${winEvent ? '-MaxEvents' : '-Newest'} 5 | fl`), 'muted');
    if (winEvent) {
      return {
        lines: [
          L(''),
          L('TimeCreated                     Id LevelDisplayName Message'),
          L('-----------                     -- ---------------- -------'),
          ...evs.map((e) => L(`${`${EVENT_DAY} ${e.time}`.padEnd(26)}${String(e.id).padStart(7)} ${e.level.padEnd(17)}${trunc(e.message, 60)}`, toneOf(e))),
          L(''),
          hint,
        ],
      };
    }
    return {
      lines: [
        L(''),
        L('   Index Time          EntryType   Source                 InstanceID Message'),
        L('   ----- ----          ---------   ------                 ---------- -------'),
        ...evs.map((e, i) => {
          const et = e.level === 'Audit Failure' ? 'FailureAudit' : e.level === 'Audit Success' ? 'SuccessAudit' : e.level;
          return L(`${String(24810 - i).padStart(8)} ${`${MONTH} ${e.time.slice(0, 5)}`.padEnd(14)}${trunc(et, 11).padEnd(12)}${trunc(e.source.replace('Microsoft-Windows-', ''), 22).padEnd(23)}${String(e.id).padStart(10)} ${trunc(e.message, 50)}`, toneOf(e));
        }),
        L(''),
        hint,
      ],
    };
  };
}

export const extraCommands: Command[] = [
  { names: ['test-netconnection', 'tnc'], usage: 'Test-NetConnection <nazwa | IP> [-Port <nr> | -CommonTCPPort SMB]', scope: 'windows', run: testNetConnection },
  { names: ['arp'], usage: 'arp -a', scope: 'windows', run: arp },
  { names: ['netstat'], usage: 'netstat [-a] [-n] [-o]', scope: 'windows', run: netstat },
  { names: ['get-eventlog'], usage: 'Get-EventLog -LogName System|Security|Application -Newest 10 [-ComputerName DC01] [-EntryType Error]', scope: 'windows', run: eventLog(false) },
  { names: ['get-winevent'], usage: 'Get-WinEvent -LogName System -MaxEvents 10 [-ComputerName FS01]', scope: 'windows', run: eventLog(true) },
];
