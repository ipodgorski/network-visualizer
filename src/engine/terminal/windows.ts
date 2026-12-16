/**
 * Polecenia Windows / PowerShell / RSAT. Wyniki generowane z bieżącego stanu topologii i AD,
 * w formacie zbliżonym do prawdziwego (po angielsku – tak wyglądają w większości firm).
 * UPROSZCZENIE: terminal działa w kontekście zgłaszającego, z doinstalowanym RSAT.
 */
import { BUILTIN_GROUPS, domainPolicy, findUser, gposFor, officePrinterInstalled, userDn } from '../ad';
import { POLICY_FOLDERS, policyByKey } from '../../data/gpoCatalog';
import { flagOf } from '../m365';
import { offlineMode, serverJobs } from '../printQueue';
import {
  DC_IP,
  canLocateDc,
  deviceByIp,
  dhcpRequest,
  hostL2,
  reachIp,
  resolve,
  shareAccess,
} from '../diagnostics';
import { prefixToMask } from '../ip';
import { getDevice, primaryIface } from '../network';
import type { Command, Line, TermCtx, TermResult } from './types';
import { netUser } from './extra';

const L = (text: string, tone?: Line['tone']): Line => ({ text, tone });
const lines = (txt: string, tone?: Line['tone']) => txt.split('\n').map((t) => L(t, tone));
/** Etykieta w stylu ipconfig: „   IPv4 Address. . . . . . . . . . . : ” (stała szerokość 41 znaków). */
const dots = (label: string) => {
  let s = label;
  let dot = true;
  while (s.length < 35) {
    s += dot ? '.' : ' ';
    dot = !dot;
  }
  return `   ${s} : `;
};
/** Część zasady: konfiguracja komputera czy użytkownika. */
const scopeOf = (key: string) => POLICY_FOLDERS.find((f) => f.id === policyByKey(key)?.folder)?.scope;
const winMac = (mac: string) => mac.toUpperCase().replace(/:/g, '-');

/** Czy użytkownik ma aktywną sesję w domenie (zalogował się)? */
export function userLoggedOn(ctx: TermCtx): boolean {
  const u = findUser(ctx.ad, ctx.user);
  const dev = getDevice(ctx.topo, ctx.host);
  return !!u && u.enabled && !u.lockedOut && !u.passwordExpired && !dev.trustBroken && canLocateDc(ctx.topo, ctx.host);
}

/** OU, w którym leży grupa (do DN w MemberOf). */
const GROUP_OU: Record<string, string> = { GG_Biuro: 'Biuro', GG_Ksiegowosc: 'Ksiegowosc', GG_IT: 'IT', GG_Sprzedaz: 'Sprzedaz', GG_HelpDesk: 'IT' };

// ───────────────────────── ipconfig ─────────────────────────
function ipconfig(args: string[], ctx: TermCtx): TermResult {
  const dev = getDevice(ctx.topo, ctx.host);
  const nic = primaryIface(dev);
  const l2 = hostL2(ctx.topo, ctx.host);
  const flag = (args[0] ?? '').toLowerCase();
  const all = flag === '/all';
  const adapter = dev.kind === 'laptop' ? 'Wireless LAN adapter Wi-Fi' : 'Ethernet adapter Ethernet';

  if (flag === '/flushdns') return { lines: [L('Windows IP Configuration'), L(''), L('Successfully flushed the DNS Resolver Cache.', 'ok')], effects: { action: `pc.flushdns:${ctx.host}` } };
  if (flag === '/release') {
    if (!nic.ip) return { lines: [L('An error occurred while releasing interface Ethernet : The operation failed as no adapter is in the state permissible for this operation.', 'err')] };
    return { lines: [L('Windows IP Configuration'), L(''), L(`${adapter}:`), L(''), L(dots('Connection-specific DNS Suffix') + '')], effects: { release: true } };
  }
  if (flag === '/renew') {
    if (nic.ip?.source === 'static') return { lines: [L('Windows IP Configuration'), L(''), L('The operation failed as no adapter is in the state permissible for this operation.', 'err')], effects: { action: `pc.renew:${ctx.host}` } };
    const r = dhcpRequest(ctx.topo, ctx.host);
    // Pełna pula: serwer dostaje DHCPDISCOVER, ale nie ma czego zaoferować – klient czeka do przekroczenia czasu
    const poolFull = r.ok && (ctx.faults ?? []).some((f) => f.type === 'flag' && f.key === 'dhcpScopeFull' && f.target === String(r.scopeVlan));
    if (!r.ok || poolFull) {
      const msg =
        !r.ok && r.reason === 'media'
          ? 'An error occurred while renewing interface Ethernet : The media is disconnected.'
          : 'An error occurred while renewing interface Ethernet : unable to contact your DHCP server. Request has timed out.';
      return { lines: [L('Windows IP Configuration'), L(''), L(msg, 'err')], effects: { action: `pc.renew:${ctx.host}` } };
    }
    const vlan = ctx.topo.vlans.find((v) => v.id === r.scopeVlan)!;
    return {
      lines: [
        L('Windows IP Configuration'),
        L(''),
        L(`${adapter}:`),
        L(''),
        L(dots('Connection-specific DNS Suffix') + (vlan.id === 40 ? '' : 'firma.local')),
        L(dots('IPv4 Address') + r.address, 'ok'),
        L(dots('Subnet Mask') + '255.255.255.0'),
        L(dots('Default Gateway') + vlan.gateway),
      ],
      effects: { renewed: true },
    };
  }
  if (flag && !all) return { lines: [L(`Error: unrecognized or incomplete command line.`, 'err'), L(''), L('USAGE: ipconfig [/all | /renew | /release | /flushdns]')] };

  const out: Line[] = [L('Windows IP Configuration'), L('')];
  if (all) {
    out.push(L(dots('Host Name') + dev.hostname), L(dots('Primary Dns Suffix') + 'firma.local'), L(dots('Node Type') + 'Hybrid'), L(dots('IP Routing Enabled') + 'No'), L(''));
  }
  out.push(L(`${adapter}:`), L(''));
  if (!l2.media) {
    out.push(L(dots('Media State') + 'Media disconnected', 'err'), L(dots('Connection-specific DNS Suffix') + ''));
    if (all) out.push(L(dots('Physical Address') + winMac(nic.mac)), L(dots('DHCP Enabled') + 'Yes'));
    return { lines: out };
  }
  const ip = nic.ip;
  const suffix = ip && ip.source === 'dhcp' && !ip.address.startsWith('10.10.40.') ? 'firma.local' : '';
  out.push(L(dots('Connection-specific DNS Suffix') + suffix));
  if (all) {
    out.push(L(dots('Description') + (dev.kind === 'laptop' ? 'Intel(R) Wi-Fi 6 AX201 160MHz' : 'Intel(R) Ethernet Connection I219-LM')), L(dots('Physical Address') + winMac(nic.mac)), L(dots('DHCP Enabled') + (ip?.source === 'static' ? 'No' : 'Yes')), L(dots('Autoconfiguration Enabled') + 'Yes'));
  }
  if (!ip) {
    out.push(L(dots('IPv4 Address') + '(none)', 'err'));
    return { lines: out };
  }
  if (ip.source === 'apipa') {
    out.push(L(dots('Autoconfiguration IPv4 Address') + `${ip.address}(Preferred)`, 'warn'), L(dots('Subnet Mask') + prefixToMask(ip.prefix)), L(dots('Default Gateway') + ''));
    if (all) out.push(L(dots('DNS Servers') + 'fec0:0:0:ffff::1%1'), L(dots('NetBIOS over Tcpip') + 'Enabled'));
    return { lines: out };
  }
  out.push(L(dots('IPv4 Address') + `${ip.address}${all ? '(Preferred)' : ''}`), L(dots('Subnet Mask') + prefixToMask(ip.prefix)));
  if (all && ip.source === 'dhcp') out.push(L(dots('Lease Obtained') + 'Monday, December 14, 2026 7:58:12 AM'), L(dots('Lease Expires') + 'Tuesday, December 22, 2026 7:58:12 AM'));
  out.push(L(dots('Default Gateway') + (ip.gateway ?? '')));
  if (all) {
    if (ip.source === 'dhcp') out.push(L(dots('DHCP Server') + DC_IP));
    const dns = ip.dns ?? [];
    dns.forEach((d, i) => out.push(L(i === 0 ? dots('DNS Servers') + d : ' '.repeat(41) + d)));
    out.push(L(dots('NetBIOS over Tcpip') + 'Enabled'));
  }
  return { lines: out };
}

// ───────────────────────── ping ─────────────────────────
function ping(args: string[], ctx: TermCtx): TermResult {
  // Wartości opcji (-n 4, -w 1000, -l 32) to nie adres celu
  const target = args.find((a, i) => !a.startsWith('-') && !/^-[nwli]$/i.test(args[i - 1] ?? ''));
  if (!target) return { lines: [L('Usage: ping [-n count] target_name', 'err')] };
  let ip = target;
  let display = target;
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(target)) {
    const r = resolve(ctx.topo, ctx.host, target);
    if (!r.ok) return { lines: [L(`Ping request could not find host ${target}. Please check the name and try again.`, 'err')] };
    ip = r.address;
    display = `${r.name} [${ip}]`;
  }
  const out: Line[] = [L(''), L(`Pinging ${display} with 32 bytes of data:`)];
  const r = reachIp(ctx.topo, ctx.host, ip);
  let received = 0;
  for (let i = 0; i < 4; i++) {
    if (r.ok) {
      received++;
      out.push(L(`Reply from ${ip}: bytes=32 time${r.rttMs ? '=' + (r.rttMs + i) + 'ms' : '<1ms'} TTL=${r.ttl}`, 'ok'));
    } else if (r.reason === 'general-failure') out.push(L('PING: transmit failed. General failure.', 'err'));
    else if (r.reason === 'unreachable-net') out.push(L(`Reply from ${r.from ?? '10.10.40.1'}: Destination net unreachable.`, 'err'));
    else out.push(L('Request timed out.', 'err'));
  }
  out.push(L(''), L(`Ping statistics for ${ip}:`), L(`    Packets: Sent = 4, Received = ${received}, Lost = ${4 - received} (${(4 - received) * 25}% loss),`));
  if (r.ok) out.push(L('Approximate round trip times in milli-seconds:'), L(`    Minimum = ${r.rttMs}ms, Maximum = ${r.rttMs + 3}ms, Average = ${r.rttMs + 1}ms`));
  return { lines: out };
}

// ───────────────────────── nslookup ─────────────────────────
function nslookup(args: string[], ctx: TermCtx): TermResult {
  const typeArg = args.find((a) => a.toLowerCase().startsWith('-type=') || a.toLowerCase().startsWith('-q='));
  const type = typeArg?.split('=')[1]?.toUpperCase() === 'SRV' ? 'SRV' : 'A';
  const rest = args.filter((a) => !a.startsWith('-'));
  const name = rest[0];
  if (!name) return { lines: [L('Usage: nslookup [-type=SRV] name [server]', 'err')] };
  const r = resolve(ctx.topo, ctx.host, name, { server: rest[1], type });
  const out: Line[] = [];
  if (!r.ok && r.error === 'timeout') {
    out.push(L('DNS request timed out.', 'err'), L('    timeout was 2 seconds.', 'err'), L('Server:  UnKnown'), L(`Address:  ${r.server}`), L(''), L(`*** Request to UnKnown timed-out`, 'err'));
    return { lines: out };
  }
  if (!r.ok && r.error === 'no-server') return { lines: [L('*** Default servers are not available', 'err')] };
  out.push(L(`Server:  ${r.serverName}`), L(`Address:  ${r.server}`), L(''));
  if (!r.ok) {
    out.push(L(`*** ${r.serverName} can't find ${r.name}: Non-existent domain`, 'err'));
    return { lines: out };
  }
  if (r.srv) {
    out.push(L(`${r.name}\tSRV service location:`), L('\t  priority       = 0'), L('\t  weight         = 100'), L(`\t  port           = ${r.srv.port}`), L(`\t  svr hostname   = ${r.srv.target}`), L(`${r.srv.target}\tinternet address = ${r.address}`));
    return { lines: out };
  }
  if (!r.authoritative) out.push(L('Non-authoritative answer:'));
  out.push(L(`Name:    ${r.name}`), L(`Address:  ${r.address}`, 'ok'));
  return { lines: out };
}

// ───────────────────────── tracert ─────────────────────────
function tracert(args: string[], ctx: TermCtx): TermResult {
  const target = args.find((a) => !a.startsWith('-'));
  if (!target) return { lines: [L('Usage: tracert target_name', 'err')] };
  let ip = target;
  let display = target;
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(target)) {
    const r = resolve(ctx.topo, ctx.host, target);
    if (!r.ok) return { lines: [L(`Unable to resolve target system name ${target}.`, 'err')] };
    ip = r.address;
    display = `${r.name} [${ip}]`;
  }
  const out: Line[] = [L(''), L(`Tracing route to ${display}`), L('over a maximum of 30 hops:'), L('')];
  const r = reachIp(ctx.topo, ctx.host, ip);
  const row = (n: number, ms: string, host: string, tone?: Line['tone']) => L(`  ${String(n).padStart(2)}    ${ms.padStart(5)}    ${ms.padStart(5)}    ${ms.padStart(5)}  ${host}`, tone);
  if (!r.ok) {
    if (r.reason === 'general-failure') return { lines: [...out, L('Unable to contact IP driver. General failure.', 'err')] };
    for (let i = 1; i <= 3; i++) out.push(L(`  ${String(i).padStart(2)}     *        *        *     Request timed out.`, 'err'));
    out.push(L('  …', 'muted'), L(''), L('Trace complete.'));
    return { lines: out };
  }
  r.hops.forEach((h, i) => out.push(row(i + 1, h === '203.0.113.9' ? '4 ms' : '<1 ms', h)));
  const dest = deviceByIp(ctx.topo, ip);
  const destName = dest && dest.kind !== 'internet' ? `${dest.hostname.toLowerCase()}.firma.local [${ip}]` : ip;
  out.push(row(r.hops.length + 1, r.rttMs ? `${r.rttMs} ms` : '<1 ms', destName, 'ok'), L(''), L('Trace complete.'));
  return { lines: out };
}

// ───────────────────────── whoami / hostname ─────────────────────────
function whoami(args: string[], ctx: TermCtx): TermResult {
  const u = findUser(ctx.ad, ctx.user);
  if (!args.length) return { lines: [L(`firma\\${ctx.user}`)] };
  if (args[0].toLowerCase() === '/groups') {
    if (!userLoggedOn(ctx) || !u) return { lines: [L('ERROR: Unable to get group membership information.', 'err')] };
    const out = [L(''), L('GROUP INFORMATION'), L('-----------------'), L(''), L('Group Name                             Type             Attributes'), L('====================================== ================ =========================')];
    ['Everyone', 'BUILTIN\\Users', 'NT AUTHORITY\\INTERACTIVE', 'NT AUTHORITY\\Authenticated Users', ...u.groups.map((g) => `FIRMA\\${g}`)].forEach((g) =>
      out.push(L(`${g.padEnd(38)} ${(g.startsWith('FIRMA') ? 'Group' : 'Well-known group').padEnd(16)} Mandatory group, Enabled by default`)),
    );
    return { lines: out };
  }
  return { lines: [L('ERROR: Invalid argument/option.', 'err')] };
}

// ───────────────────────── gpresult ─────────────────────────
/**
 * Zasady obejmujące kontener: z ustawieniami dla tej części (komputer / użytkownik) są „Applied”,
 * bez nich – odfiltrowane jako „Not Applied (Empty)”, jak w prawdziwym gpresult.
 */
function appliedSection(ctx: TermCtx, ou: string, scope: 'computer' | 'user'): Line[] {
  const inScope = gposFor(ctx.ad, ou).map((n) => ctx.ad.gpos.find((g) => g.name === n)!);
  const hasSettings = (g: (typeof inScope)[number]) => Object.keys(g.policies ?? {}).some((k) => scopeOf(k) === scope);
  const applied = inScope.filter(hasSettings);
  const empty = inScope.filter((g) => !hasSettings(g));
  return [
    L('    Applied Group Policy Objects'),
    L('    -----------------------------'),
    ...(applied.length ? applied.map((g) => L(`        ${g.name}`)) : [L('        N/A')]),
    L(''),
    ...(empty.length ? [L('    The following GPOs were not applied because they were filtered out'), L('    -------------------------------------------------------------------'), ...empty.flatMap((g) => [L(`        ${g.name}`), L('            Filtering:  Not Applied (Empty)')]), L('')] : []),
  ];
}
function gpresult(args: string[], ctx: TermCtx): TermResult {
  if (!args.some((a) => a.toLowerCase() === '/r')) return { lines: [L('Usage: gpresult /r', 'err')] };
  const dev = getDevice(ctx.topo, ctx.host);
  const u = findUser(ctx.ad, ctx.user);
  if (!canLocateDc(ctx.topo, ctx.host)) {
    return { lines: [L(''), L('ERROR: The specified domain either does not exist or could not be contacted.', 'err')] };
  }
  if (!u || !userLoggedOn(ctx)) return { lines: [L(''), L(`ERROR: The user "${ctx.user}" does not have RSoP data.`, 'err')] };
  const out: Line[] = [
    L(''),
    L('Microsoft (R) Windows (R) Operating System Group Policy Result tool v2.0'),
    L(''),
    L(`RSOP data for FIRMA\\${u.sam} on ${dev.hostname} : Logging Mode`),
    L('-'.repeat(60)),
    L(''),
    L('COMPUTER SETTINGS'),
    L('------------------'),
    L(`    CN=${dev.hostname},OU=Komputery,DC=firma,DC=local`),
    L('    Group Policy was applied from:      dc01.firma.local'),
    L('    Domain Name:                        FIRMA'),
    L(''),
    ...appliedSection(ctx, 'OU=Komputery', 'computer'),
    L('USER SETTINGS'),
    L('--------------'),
    L(`    ${userDn(u)}`),
    L('    Group Policy was applied from:      dc01.firma.local'),
    L(''),
    ...appliedSection(ctx, u.ou, 'user'),
    L('    The user is a part of the following security groups'),
    L('    ---------------------------------------------------'),
    ...['Domain Users', 'Everyone', 'BUILTIN\\Users', 'Authenticated Users', ...u.groups.filter((g) => g !== 'Domain Users')].map((g) => L(`        ${g}`)),
  ];
  return { lines: out };
}

// ───────────────────────── net accounts ─────────────────────────
/** Zasady haseł i blokady kont domeny (net accounts /domain). */
function netAccounts(ctx: TermCtx): TermResult {
  const p = domainPolicy(ctx.ad);
  const row = (k: string, v: string, tone?: Line['tone']) => L(`${k.padEnd(54)}${v}`, tone);
  return {
    lines: [
      L(''),
      L('The request will be processed at a domain controller for domain firma.local.'),
      L(''),
      row('Force user logoff how long after time expires?:', 'Never'),
      row('Minimum password age (days):', '1'),
      row('Maximum password age (days):', '90'),
      row('Minimum password length:', String(p.minLength)),
      row('Length of password history maintained:', '24'),
      row('Lockout threshold:', p.lockoutThreshold ? String(p.lockoutThreshold) : 'Never', p.lockoutThreshold ? undefined : 'warn'),
      row('Lockout duration (minutes):', String(p.lockoutMinutes || 30)),
      row('Lockout observation window (minutes):', String(p.lockoutMinutes || 30)),
      row('Computer role:', 'WORKSTATION'),
      L('The command completed successfully.', 'ok'),
    ],
  };
}

// ───────────────────────── net use ─────────────────────────
function netUse(args: string[], ctx: TermCtx): TermResult {
  if (args[0]?.toLowerCase() === 'user') return netUser(args.slice(1), ctx);
  if (args[0]?.toLowerCase() === 'accounts') return netAccounts(ctx);
  if (args[0]?.toLowerCase() !== 'use') return { lines: [L('The syntax of this command is:'), L(''), L('NET USE [devicename] [\\\\computername\\sharename]', 'muted')] };
  const rest = args.slice(1);
  const u = findUser(ctx.ad, ctx.user);
  const logged = userLoggedOn(ctx);

  if (rest.length === 0) {
    // Dyski z GPO (mapowanie z item-level targeting na grupę) + zmapowane ręcznie
    const drives: [string, string][] = [];
    if (u && logged) {
      ctx.ad.shares.forEach((s) => {
        const gpoMaps = s.driveLetter === 'K:' && gposFor(ctx.ad, u.ou).includes('GPO_Mapowanie_Dyskow');
        if (gpoMaps && shareAccess(ctx.ad, u.sam, s.unc) === 'ok') drives.push([s.driveLetter!, s.unc]);
      });
    }
    Object.entries(ctx.session.mapped).forEach(([d, unc]) => drives.push([d, unc]));
    if (drives.length === 0) return { lines: [L('New connections will be remembered.'), L(''), L('There are no entries in the list.')] };
    return {
      lines: [
        L('New connections will be remembered.'),
        L(''),
        L('Status       Local     Remote                    Network'),
        L('-'.repeat(79)),
        ...drives.map(([d, unc]) => L(`OK           ${d.padEnd(10)}${unc.padEnd(26)}Microsoft Windows Network`)),
        L('The command completed successfully.'),
      ],
    };
  }

  const [drive, unc] = rest[0].includes('\\') ? ['*', rest[0]] : [rest[0].toUpperCase(), rest[1]];
  if (!unc) return { lines: [L('The syntax of this command is incorrect.', 'err')] };
  if (!logged) return { lines: [L('System error 1311 has occurred.', 'err'), L(''), L('There are currently no logon servers available to service the logon request.', 'err')] };
  const server = unc.replace(/^\\\\/, '').split('\\')[0];
  const r = resolve(ctx.topo, ctx.host, server);
  if (!r.ok || !reachIp(ctx.topo, ctx.host, r.address).ok) return { lines: [L('System error 53 has occurred.', 'err'), L(''), L('The network path was not found.', 'err')] };
  const access = shareAccess(ctx.ad, ctx.user, unc.replace(/^\\\\[^\\]+/, (m) => m.toUpperCase()));
  if (access === 'not-found') return { lines: [L('System error 67 has occurred.', 'err'), L(''), L('The network name cannot be found.', 'err')] };
  const letter = drive === '*' ? 'Z:' : drive;
  if (access === 'denied') return { lines: [L('System error 5 has occurred.', 'err'), L(''), L('Access is denied.', 'err')], effects: { action: `pc.map:${ctx.host}:${letter}` } };
  return { lines: [L(drive === '*' ? `Drive ${letter} is now connected to ${unc}.` : ''), L('The command completed successfully.', 'ok')], effects: { map: { drive: letter, unc }, action: `pc.map:${ctx.host}:${letter}` } };
}

// ───────────────────────── PowerShell AD / usługi ─────────────────────────
/**
 * Narzędzia administracyjne (RSAT, ssh) uruchamiasz ze swojej stacji administracyjnej, nie z komputera
 * zgłaszającego – działają, dopóki działa sam serwer.
 * UPROSZCZENIE: nie modelujemy osobno AD Web Services (TCP 9389).
 */
function needDc(ctx: TermCtx): TermResult | null {
  const dc = getDevice(ctx.topo, 'DC01');
  if (dc.interfaces.every((i) => i.status !== 'up')) {
    return { lines: [L('Unable to contact the server. This may be because this server does not exist, it is currently down, or it does not have the Active Directory Web Services running.', 'err')] };
  }
  return null;
}

function getAdUser(args: string[], ctx: TermCtx): TermResult {
  const fail = needDc(ctx);
  if (fail) return fail;
  const id = args.find((a, i) => !a.startsWith('-') && args[i - 1]?.toLowerCase() !== '-properties') ?? args[args.findIndex((a) => a.toLowerCase() === '-identity') + 1];
  if (!id) return { lines: [L('Get-ADUser: Missing an argument for parameter \'Identity\'.', 'err')] };
  const u = findUser(ctx.ad, id);
  if (!u) return { lines: [L(`Get-ADUser : Cannot find an object with identity: '${id}' under: 'DC=firma,DC=local'.`, 'err')] };
  const withProps = args.some((a) => a.toLowerCase() === '-properties');
  const [given, ...sur] = u.displayName.split(' ');
  const out = [
    L(''),
    L(`DistinguishedName : ${userDn(u)}`),
    L(`Enabled           : ${u.enabled ? 'True' : 'False'}`, u.enabled ? undefined : 'err'),
    L(`GivenName         : ${given}`),
  ];
  if (withProps) {
    out.push(
      L(`LockedOut         : ${u.lockedOut ? 'True' : 'False'}`, u.lockedOut ? 'err' : undefined),
      L(`BadLogonCount     : ${u.badPwdCount}`, u.badPwdCount ? 'warn' : undefined),
      L(`LastBadPasswordAttempt : ${u.badPwdCount ? '15.12.2026 08:41:07' : ''}`),
      L(`MemberOf          : {${u.groups.filter((g) => g !== 'Domain Users').map((g) => `CN=${g},OU=${GROUP_OU[g] ?? 'Users'},DC=firma,DC=local`).join(', ')}}`),
      L(`PasswordExpired   : ${u.passwordExpired ? 'True' : 'False'}`, u.passwordExpired ? 'err' : undefined),
      L(`PasswordLastSet   : ${u.passwordExpired ? '14.09.2026 07:12:44' : '02.12.2026 08:03:19'}`),
    );
  }
  out.push(L(`Name              : ${u.displayName}`), L('ObjectClass       : user'), L(`SamAccountName    : ${u.sam}`), L(`Surname           : ${sur.join(' ')}`), L(`UserPrincipalName : ${u.sam}@firma.local`), L(''));
  return { lines: out };
}

function getGroupMembership(args: string[], ctx: TermCtx): TermResult {
  const fail = needDc(ctx);
  if (fail) return fail;
  const id = args.find((a) => !a.startsWith('-') && a !== '|' && !/^(select|name|select-object|ft)$/i.test(a));
  const u = id ? findUser(ctx.ad, id) : undefined;
  if (!u) return { lines: [L(`Get-ADPrincipalGroupMembership : Cannot find an object with identity: '${id ?? ''}'.`, 'err')] };
  return { lines: [L(''), L('name'), L('----'), ...u.groups.map((g) => L(g)), L('')] };
}

function getGroupMember(args: string[], ctx: TermCtx): TermResult {
  const fail = needDc(ctx);
  if (fail) return fail;
  const g = args.find((a) => !a.startsWith('-'));
  const builtin = Object.keys(BUILTIN_GROUPS).find((x) => x.toLowerCase() === g?.toLowerCase());
  const grp = builtin ?? ctx.ad.groups.find((x) => x.name.toLowerCase() === g?.toLowerCase())?.name;
  if (!grp) return { lines: [L(`Get-ADGroupMember : Cannot find an object with identity: '${g ?? ''}'.`, 'err')] };
  // Wszyscy użytkownicy domeny są w Domain Users; w grupach wbudowanych jest też konto Administrator
  const members = grp === 'Domain Users' ? ctx.ad.users : ctx.ad.users.filter((u) => u.groups.includes(grp));
  const fixed = builtin ? BUILTIN_GROUPS[builtin].map((n) => L(`${n.padEnd(20)}${n}`)) : [];
  return { lines: [L(''), L('name                SamAccountName'), L('----                --------------'), ...fixed, ...members.map((m) => L(`${m.displayName.padEnd(20)}${m.sam}`)), L('')] };
}

function searchAdAccount(args: string[], ctx: TermCtx): TermResult {
  const fail = needDc(ctx);
  if (fail) return fail;
  const flag = args.map((a) => a.toLowerCase()).find((a) => ['-lockedout', '-accountdisabled', '-passwordexpired'].includes(a));
  if (!flag) return { lines: [L('Search-ADAccount: use -LockedOut | -AccountDisabled | -PasswordExpired', 'err')] };
  const hit = ctx.ad.users.filter((u) => (flag === '-lockedout' ? u.lockedOut : flag === '-accountdisabled' ? !u.enabled : u.passwordExpired));
  if (!hit.length) return { lines: [L('')] };
  return {
    lines: [
      L(''),
      L('Name                SamAccountName  LockedOut  Enabled  PasswordExpired'),
      L('----                --------------  ---------  -------  ---------------'),
      ...hit.map((u) => L(`${u.displayName.padEnd(20)}${u.sam.padEnd(16)}${String(u.lockedOut).padEnd(11)}${String(u.enabled).padEnd(9)}${!!u.passwordExpired}`, 'err')),
      L(''),
    ],
  };
}

const SERVICE_MAP: Record<string, { svc: string; display: string }> = {
  dhcpserver: { svc: 'DHCP', display: 'DHCP Server' },
  dns: { svc: 'DNS', display: 'DNS Server' },
  kdc: { svc: 'Kerberos', display: 'Kerberos Key Distribution Center' },
  ntds: { svc: 'LDAP', display: 'Active Directory Domain Services' },
  netlogon: { svc: 'LDAP', display: 'Netlogon' },
  lanmanserver: { svc: 'SMB', display: 'Server' },
};

/** Usługi stacji roboczej pokazywane przez Get-Service bez -ComputerName. */
const LOCAL_SERVICES: [string, string][] = [
  ['Spooler', 'Print Spooler'],
  ['Dnscache', 'DNS Client'],
  ['LanmanWorkstation', 'Workstation'],
  ['Netlogon', 'Netlogon'],
  ['wuauserv', 'Windows Update'],
  ['WSearch', 'Windows Search'],
  ['W32Time', 'Windows Time'],
];

function getService(args: string[], ctx: TermCtx): TermResult {
  const ci = args.findIndex((a) => a.toLowerCase() === '-computername');
  const computer = ci >= 0 ? args[ci + 1] : getDevice(ctx.topo, ctx.host).hostname;
  const names = args.filter((a, i) => !a.startsWith('-') && (ci < 0 || i !== ci + 1)).map((a) => a.toLowerCase());
  const dev = ctx.topo.devices.find((d) => d.hostname.toLowerCase() === computer?.toLowerCase());
  if (dev && dev.kind !== 'server' && dev.id === ctx.host) {
    const rows = LOCAL_SERVICES.filter(([n]) => !names.length || names.includes(n.toLowerCase()));
    if (!rows.length) return { lines: [L(`Get-Service : Cannot find any service with service name '${names[0]}'.`, 'err')] };
    return {
      lines: [
        L(''),
        L('Status   Name               DisplayName'),
        L('------   ----               -----------'),
        ...rows.map(([n, disp]) => {
          const stopped = dev.services?.some((s) => s.name === n && !s.running);
          return L(`${(stopped ? 'Stopped' : 'Running').padEnd(9)}${n.padEnd(19)}${disp}`, stopped ? 'err' : undefined);
        }),
        L(''),
      ],
    };
  }
  if (!dev || dev.kind !== 'server') return { lines: [L(`Get-Service : Cannot open Service Control Manager on computer '${computer}'.`, 'err')] };
  if (dev.interfaces.every((i) => i.status !== 'up')) return { lines: [L(`Get-Service : Cannot open Service Control Manager on computer '${computer}'. This operation might require other privileges.`, 'err')] };
  const keys = names.length ? names : Object.keys(SERVICE_MAP);
  const rows = keys
    .map((k) => {
      const m = SERVICE_MAP[k];
      if (!m) return null;
      const s = dev.services?.find((x) => x.name === m.svc);
      if (!s) return null;
      return L(`${(s.running ? 'Running' : 'Stopped').padEnd(9)}${k === 'dhcpserver' ? 'DHCPServer' : k === 'ntds' ? 'NTDS' : k === 'kdc' ? 'Kdc' : k === 'dns' ? 'DNS' : k === 'netlogon' ? 'Netlogon' : 'LanmanServer'}${' '.repeat(6)}${m.display}`, s.running ? undefined : 'err');
    })
    .filter((x): x is Line => !!x);
  if (!rows.length) return { lines: [L(`Get-Service : Cannot find any service with service name '${names[0]}'.`, 'err')] };
  return { lines: [L(''), L('Status   Name            DisplayName'), L('------   ----            -----------'), ...rows, L('')] };
}

function klist(args: string[], ctx: TermCtx): TermResult {
  if (args[0]?.toLowerCase() === 'purge') return { lines: [L(''), L('Current LogonId is 0:0x3e7a1'), L('\tDeleting all tickets:'), L('\tTicket(s) purged!', 'ok')] };
  if (!userLoggedOn(ctx)) return { lines: [L(''), L('Current LogonId is 0:0x3e7a1'), L(''), L('Cached Tickets: (0)')] };
  return {
    lines: lines(`
Current LogonId is 0:0x3e7a1

Cached Tickets: (2)

#0>     Client: ${ctx.user} @ FIRMA.LOCAL
        Server: krbtgt/FIRMA.LOCAL @ FIRMA.LOCAL
        KerbTicket Encryption Type: AES-256-CTS-HMAC-SHA1-96
        Start Time: 12/14/2026 7:58:20 (local)
        End Time:   12/14/2026 17:58:20 (local)

#1>     Client: ${ctx.user} @ FIRMA.LOCAL
        Server: ldap/dc01.firma.local @ FIRMA.LOCAL
        KerbTicket Encryption Type: AES-256-CTS-HMAC-SHA1-96`),
  };
}

// ───────────────────────── stacja: konto komputera, dysk, drukarki, GPO ─────────────────────────
function testSecureChannel(args: string[], ctx: TermCtx): TermResult {
  const dev = getDevice(ctx.topo, ctx.host);
  if (args.some((a) => a.toLowerCase() === '-repair')) {
    if (!canLocateDc(ctx.topo, ctx.host)) return { lines: [L('Test-ComputerSecureChannel : Cannot reset the secure channel password for the computer account in the domain. Operation failed with: The specified domain either does not exist or could not be contacted.', 'err')] };
    return { lines: [L('True', 'ok')], effects: { action: `pc.repairtrust:${ctx.host}` } };
  }
  if (!canLocateDc(ctx.topo, ctx.host)) return { lines: [L('Test-ComputerSecureChannel : Cannot verify the secure channel for the local computer. Operation failed with: The specified domain either does not exist or could not be contacted.', 'err')] };
  if (dev.trustBroken) return { lines: [L('WARNING: The secure channel between the local computer and the domain firma.local is broken.', 'warn'), L('False', 'err')] };
  return { lines: [L('True', 'ok')] };
}

function getAdComputer(args: string[], ctx: TermCtx): TermResult {
  const fail = needDc(ctx);
  if (fail) return fail;
  const id = args.find((a) => !a.startsWith('-'));
  const dev = ctx.topo.devices.find((d) => d.hostname.toLowerCase() === id?.toLowerCase() && d.adComputer);
  if (!dev) return { lines: [L(`Get-ADComputer : Cannot find an object with identity: '${id ?? ''}' under: 'DC=firma,DC=local'.`, 'err')] };
  return {
    lines: [
      L(''),
      L(`DistinguishedName : CN=${dev.hostname},${dev.adComputer!.ou}`),
      L(`DNSHostName       : ${dev.hostname.toLowerCase()}.firma.local`),
      L('Enabled           : True'),
      L(`Name              : ${dev.hostname}`),
      L('ObjectClass       : computer'),
      L(`SamAccountName    : ${dev.hostname}$`),
      ...(args.some((a) => a.toLowerCase() === '-properties')
        ? [L(`OperatingSystem   : ${dev.os ?? 'Windows'}`), L(`PasswordLastSet   : ${dev.trustBroken ? '28.11.2026 06:00:13' : '10.12.2026 09:41:02'}`)]
        : []),
      L(''),
    ],
  };
}

function getVolume(_args: string[], ctx: TermCtx): TermResult {
  const dev = getDevice(ctx.topo, ctx.host);
  const free = dev.diskFreeGb ?? 118.4;
  return {
    lines: [
      L(''),
      L('DriveLetter FriendlyName FileSystemType DriveType HealthStatus SizeRemaining      Size'),
      L('----------- ------------ -------------- --------- ------------ -------------      ----'),
      L(`C           Windows      NTFS           Fixed     Healthy      ${(free.toFixed(1) + ' GB').padStart(13)}  237.5 GB`, free < 2 ? 'err' : undefined),
      L(''),
    ],
  };
}

function getPrinter(_args: string[], ctx: TermCtx): TermResult {
  const prn = getDevice(ctx.topo, 'PRN-BIURO');
  const ip = primaryIface(prn).ip?.address ?? '10.10.20.250';
  const online = reachIp(ctx.topo, ctx.host, ip).ok;
  const spoolerDown = getDevice(ctx.topo, ctx.host).services?.some((s) => s.name === 'Spooler' && !s.running);
  if (spoolerDown) return { lines: [L('Get-Printer : The spooler service is not reachable. Ensure the spooler service is running.', 'err')] };
  // Drukarka Biura to połączenie z kolejką \\FS01\PRN-BIURO (dodaje ją GPO); bez GPO albo sterownika jej nie ma
  const installed = officePrinterInstalled(ctx.ad, ctx.user) && !flagOf(ctx.faults ?? [], 'printerDriverMissing', ctx.host);
  const status = !online || offlineMode(ctx.faults ?? [], ctx.host) ? 'Offline' : serverJobs(ctx.faults ?? []).some((j) => j.status === 'error') ? 'Error' : 'Normal';
  // UPROSZCZENIE: kolumna PrinterStatus jest w domyślnym widoku (w PowerShell: Get-Printer | ft Name,PrinterStatus)
  return {
    lines: [
      L(''),
      L('Name                   ComputerName Type       DriverName                 PortName     PrinterStatus'),
      L('----                   ------------ ----       ----------                 --------     -------------'),
      ...(installed ? [L(`\\\\FS01\\PRN-BIURO       FS01         Connection HP Universal Printing PCL6 IP_${ip} ${status}`, status === 'Normal' ? undefined : 'err')] : []),
      L('Microsoft Print to PDF              Local      Microsoft Print To PDF     PORTPROMPT:  Normal'),
      L(''),
    ],
  };
}

function gpupdate(args: string[], ctx: TermCtx): TermResult {
  if (!args.some((a) => a.toLowerCase() === '/force')) return { lines: [L('Usage: gpupdate /force', 'err')] };
  if (!userLoggedOn(ctx)) {
    return { lines: [L('Updating policy...'), L(''), L('Computer policy could not be updated successfully. The following errors were encountered:', 'err'), L('The processing of Group Policy failed because of lack of network connectivity to a domain controller.', 'err')] };
  }
  return { lines: [L('Updating policy...'), L(''), L('Computer Policy update has completed successfully.', 'ok'), L('User Policy update has completed successfully.', 'ok')] };
}

export const windowsCommands: Command[] = [
  { names: ['ipconfig'], usage: 'ipconfig [/all | /renew | /release | /flushdns]', scope: 'windows', run: ipconfig },
  { names: ['ping'], usage: 'ping <nazwa | IP>', scope: 'windows', run: ping },
  { names: ['nslookup'], usage: 'nslookup [-type=SRV] <nazwa> [serwer]', scope: 'windows', run: nslookup },
  { names: ['tracert'], usage: 'tracert <nazwa | IP>', scope: 'windows', run: tracert },
  { names: ['whoami'], usage: 'whoami [/groups]', scope: 'windows', run: whoami },
  { names: ['hostname'], usage: 'hostname', scope: 'windows', run: (_a, ctx) => ({ lines: [L(getDevice(ctx.topo, ctx.host).hostname)] }) },
  { names: ['gpresult'], usage: 'gpresult /r', scope: 'windows', run: gpresult },
  { names: ['net'], usage: 'net use [K: \\\\FS01\\Ksiegowosc] | net user <login> /domain | net accounts', scope: 'windows', run: netUse },
  { names: ['klist'], usage: 'klist [purge]', scope: 'windows', run: klist },
  { names: ['get-aduser'], usage: 'Get-ADUser <login> -Properties *', scope: 'windows', run: getAdUser },
  { names: ['get-adprincipalgroupmembership'], usage: 'Get-ADPrincipalGroupMembership <login>', scope: 'windows', run: getGroupMembership },
  { names: ['get-adgroupmember'], usage: 'Get-ADGroupMember <grupa>', scope: 'windows', run: getGroupMember },
  { names: ['search-adaccount'], usage: 'Search-ADAccount -LockedOut | -AccountDisabled | -PasswordExpired', scope: 'windows', run: searchAdAccount },
  { names: ['get-service'], usage: 'Get-Service [nazwa] [-ComputerName DC01]', scope: 'windows', run: getService },
  { names: ['get-adcomputer'], usage: 'Get-ADComputer <nazwa> [-Properties *]', scope: 'windows', run: getAdComputer },
  { names: ['test-computersecurechannel'], usage: 'Test-ComputerSecureChannel', scope: 'windows', run: testSecureChannel },
  { names: ['get-volume', 'get-psdrive'], usage: 'Get-Volume', scope: 'windows', run: getVolume },
  { names: ['get-printer'], usage: 'Get-Printer', scope: 'windows', run: getPrinter },
  { names: ['gpupdate'], usage: 'gpupdate /force', scope: 'windows', run: gpupdate },
];
