/**
 * Polecenia Windows / PowerShell / RSAT. Wyniki generowane z bieżącego stanu topologii i AD,
 * w formacie zbliżonym do prawdziwego (po angielsku – tak wyglądają w większości firm).
 * UPROSZCZENIE: terminal działa w kontekście zgłaszającego, z doinstalowanym RSAT.
 */
import { findUser, gposFor, userDn } from '../ad';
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
const winMac = (mac: string) => mac.toUpperCase().replace(/:/g, '-');

/** Czy użytkownik ma aktywną sesję w domenie (zalogował się)? */
function userLoggedOn(ctx: TermCtx): boolean {
  const u = findUser(ctx.ad, ctx.user);
  return !!u && !u.lockedOut && canLocateDc(ctx.topo, ctx.host);
}

// ───────────────────────── ipconfig ─────────────────────────
function ipconfig(args: string[], ctx: TermCtx): TermResult {
  const dev = getDevice(ctx.topo, ctx.host);
  const nic = primaryIface(dev);
  const l2 = hostL2(ctx.topo, ctx.host);
  const flag = (args[0] ?? '').toLowerCase();
  const all = flag === '/all';
  const adapter = dev.kind === 'laptop' ? 'Wireless LAN adapter Wi-Fi' : 'Ethernet adapter Ethernet';

  if (flag === '/flushdns') return { lines: [L('Windows IP Configuration'), L(''), L('Successfully flushed the DNS Resolver Cache.', 'ok')] };
  if (flag === '/release') {
    if (!nic.ip) return { lines: [L('An error occurred while releasing interface Ethernet : The operation failed as no adapter is in the state permissible for this operation.', 'err')] };
    return { lines: [L('Windows IP Configuration'), L(''), L(`${adapter}:`), L(''), L(dots('Connection-specific DNS Suffix') + '')], effects: { release: true } };
  }
  if (flag === '/renew') {
    const r = dhcpRequest(ctx.topo, ctx.host);
    if (!r.ok) {
      const msg =
        r.reason === 'media'
          ? 'An error occurred while renewing interface Ethernet : The media is disconnected.'
          : 'An error occurred while renewing interface Ethernet : unable to contact your DHCP server. Request has timed out.';
      return { lines: [L('Windows IP Configuration'), L(''), L(msg, 'err')] };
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
  const target = args.find((a) => !a.startsWith('-'));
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
    L('    Applied Group Policy Objects'),
    L('    -----------------------------'),
    ...gposFor(ctx.ad, 'OU=Komputery').map((g) => L(`        ${g}`)),
    L(''),
    L('USER SETTINGS'),
    L('--------------'),
    L(`    ${userDn(u)}`),
    L('    Group Policy was applied from:      dc01.firma.local'),
    L(''),
    L('    Applied Group Policy Objects'),
    L('    -----------------------------'),
    ...gposFor(ctx.ad, u.ou).map((g) => L(`        ${g}`)),
    L(''),
    L('    The user is a part of the following security groups'),
    L('    ---------------------------------------------------'),
    ...['Domain Users', 'Everyone', 'BUILTIN\\Users', 'Authenticated Users', ...u.groups.filter((g) => g !== 'Domain Users')].map((g) => L(`        ${g}`)),
  ];
  return { lines: out };
}

// ───────────────────────── net use ─────────────────────────
function netUse(args: string[], ctx: TermCtx): TermResult {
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
  if (access === 'denied') return { lines: [L('System error 5 has occurred.', 'err'), L(''), L('Access is denied.', 'err')] };
  const letter = drive === '*' ? 'Z:' : drive;
  return { lines: [L(drive === '*' ? `Drive ${letter} is now connected to ${unc}.` : ''), L('The command completed successfully.', 'ok')], effects: { map: { drive: letter, unc } } };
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
    L(`Enabled           : ${u.enabled ? 'True' : 'False'}`),
    L(`GivenName         : ${given}`),
  ];
  if (withProps) {
    out.push(
      L(`LockedOut         : ${u.lockedOut ? 'True' : 'False'}`, u.lockedOut ? 'err' : undefined),
      L(`BadLogonCount     : ${u.badPwdCount}`, u.badPwdCount ? 'warn' : undefined),
      L(`LastBadPasswordAttempt : ${u.badPwdCount ? '14.12.2026 08:41:07' : ''}`),
      L(`MemberOf          : {${u.groups.filter((g) => g !== 'Domain Users').map((g) => `CN=${g},OU=${g === 'GG_Biuro' ? 'Biuro' : 'Ksiegowosc'},DC=firma,DC=local`).join(', ')}}`),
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
  const grp = ctx.ad.groups.find((x) => x.name.toLowerCase() === g?.toLowerCase());
  if (!grp) return { lines: [L(`Get-ADGroupMember : Cannot find an object with identity: '${g ?? ''}'.`, 'err')] };
  const members = ctx.ad.users.filter((u) => u.groups.includes(grp.name));
  return { lines: [L(''), L('name                SamAccountName'), L('----                --------------'), ...members.map((m) => L(`${m.displayName.padEnd(20)}${m.sam}`)), L('')] };
}

function searchAdAccount(args: string[], ctx: TermCtx): TermResult {
  const fail = needDc(ctx);
  if (fail) return fail;
  if (!args.some((a) => a.toLowerCase() === '-lockedout')) return { lines: [L('Search-ADAccount: use -LockedOut', 'err')] };
  const locked = ctx.ad.users.filter((u) => u.lockedOut);
  if (!locked.length) return { lines: [L('')] };
  return { lines: [L(''), L('Name              SamAccountName  LockedOut  Enabled'), L('----              --------------  ---------  -------'), ...locked.map((u) => L(`${u.displayName.padEnd(18)}${u.sam.padEnd(16)}True       True`, 'err')), L('')] };
}

const SERVICE_MAP: Record<string, { svc: string; display: string }> = {
  dhcpserver: { svc: 'DHCP', display: 'DHCP Server' },
  dns: { svc: 'DNS', display: 'DNS Server' },
  kdc: { svc: 'Kerberos', display: 'Kerberos Key Distribution Center' },
  ntds: { svc: 'LDAP', display: 'Active Directory Domain Services' },
  netlogon: { svc: 'LDAP', display: 'Netlogon' },
  lanmanserver: { svc: 'SMB', display: 'Server' },
};

function getService(args: string[], ctx: TermCtx): TermResult {
  const ci = args.findIndex((a) => a.toLowerCase() === '-computername');
  const computer = ci >= 0 ? args[ci + 1] : getDevice(ctx.topo, ctx.host).hostname;
  const names = args.filter((a, i) => !a.startsWith('-') && (ci < 0 || i !== ci + 1)).map((a) => a.toLowerCase());
  const dev = ctx.topo.devices.find((d) => d.hostname.toLowerCase() === computer?.toLowerCase());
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

export const windowsCommands: Command[] = [
  { names: ['ipconfig'], usage: 'ipconfig [/all | /renew | /release | /flushdns]', scope: 'windows', run: ipconfig },
  { names: ['ping'], usage: 'ping <nazwa | IP>', scope: 'windows', run: ping },
  { names: ['nslookup'], usage: 'nslookup [-type=SRV] <nazwa> [serwer]', scope: 'windows', run: nslookup },
  { names: ['tracert'], usage: 'tracert <nazwa | IP>', scope: 'windows', run: tracert },
  { names: ['whoami'], usage: 'whoami [/groups]', scope: 'windows', run: whoami },
  { names: ['hostname'], usage: 'hostname', scope: 'windows', run: (_a, ctx) => ({ lines: [L(getDevice(ctx.topo, ctx.host).hostname)] }) },
  { names: ['gpresult'], usage: 'gpresult /r', scope: 'windows', run: gpresult },
  { names: ['net'], usage: 'net use [K: \\\\FS01\\Ksiegowosc]', scope: 'windows', run: netUse },
  { names: ['klist'], usage: 'klist [purge]', scope: 'windows', run: klist },
  { names: ['get-aduser'], usage: 'Get-ADUser <login> -Properties *', scope: 'windows', run: getAdUser },
  { names: ['get-adprincipalgroupmembership'], usage: 'Get-ADPrincipalGroupMembership <login>', scope: 'windows', run: getGroupMembership },
  { names: ['get-adgroupmember'], usage: 'Get-ADGroupMember <grupa>', scope: 'windows', run: getGroupMember },
  { names: ['search-adaccount'], usage: 'Search-ADAccount -LockedOut', scope: 'windows', run: searchAdAccount },
  { names: ['get-service'], usage: 'Get-Service [nazwa] -ComputerName DC01', scope: 'windows', run: getService },
];
