/**
 * Polecenia naprawcze PowerShell / Windows: zmieniają stan (konto, usługa, karta sieciowa…).
 * Każde zwraca akcję (effects.action), którą tryb Help Desk porównuje z naprawami zgłoszenia.
 * Wynik wygląda jak w prawdziwym PowerShellu: większość poleceń przy sukcesie nic nie wypisuje.
 * UPROSZCZENIE: nie ma pytań o hasło ani potwierdzeń (-Confirm); hasła tymczasowe są generowane.
 */
import { findUser } from '../ad';
import { offlineMode, queueFor, serverJobs, SHARED_QUEUE } from '../printQueue';
import { topology as baseTopology } from '../../data/topology';
import { getDevice, primaryIface } from '../network';
import type { Command, Line, TermCtx, TermResult } from './types';

const L = (text: string, tone?: Line['tone']): Line => ({ text, tone });
const sim = (ctx: TermCtx, pl: string, en: string) => (ctx.lang === 'en' ? en : pl);

/** Wartość parametru: -Name wartość (bez wielkości liter). */
export function param(args: string[], name: string): string | undefined {
  const i = args.findIndex((a) => a.toLowerCase() === `-${name.toLowerCase()}`);
  return i >= 0 ? args[i + 1] : undefined;
}
const flag = (args: string[], name: string) => args.some((a) => a.toLowerCase() === `-${name.toLowerCase()}`);
/** Pierwszy argument pozycyjny (pomija parametry i ich wartości). */
function positional(args: string[], valued: string[] = []): string | undefined {
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('-')) {
      if (valued.includes(a.slice(1).toLowerCase())) i++;
      continue;
    }
    return a;
  }
  return undefined;
}

const VALUED = ['guid', 'identity', 'members', 'member', 'computername', 'path', 'targetpath', 'name', 'samaccountname', 'newpassword', 'credential', 'interfacealias', 'serveraddresses', 'ipaddress', 'prefixlength', 'defaultgateway', 'dhcp', 'accountname', 'accessright', 'target', 'lockoutthreshold', 'changepasswordatlogon', 'passwordneverexpires', 'givenname', 'surname', 'userprincipalname', 'accountpassword', 'enabled', 'domainname', 'logname', 'newest', 'port', 'printername', 'id', 'minpasswordlength', 'complexityenabled', 'reporttype'];

// ───────────────────────── zasady grupy (moduł GroupPolicy) ─────────────────────────
const DOMAIN_DN = 'DC=firma,DC=local';
/** Cel linku: „OU=Biuro,DC=firma,DC=local” → „OU=Biuro”, sama domena → „DC=firma,DC=local”. */
function gpTarget(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const ou = /^(OU=[^,]+)/i.exec(raw)?.[1];
  if (ou) return ou;
  return /^DC=firma,DC=local$/i.test(raw.replace(/\s+/g, '')) ? DOMAIN_DN : undefined;
}
function gpoNotFound(name: string): TermResult {
  return { lines: [L(`Get-GPO : A GPO with the name "${name}" was not found in the firma.local domain.`, 'err')] };
}
const gpLink =
  (kind: 'link' | 'unlink'): Command['run'] =>
  (args, ctx) => {
    const name = param(args, 'name') ?? param(args, 'guid') ?? '';
    const target = gpTarget(param(args, 'target'));
    const gpo = ctx.ad.gpos.find((g) => g.name.toLowerCase() === name.toLowerCase());
    if (!gpo) return gpoNotFound(name);
    if (!target) return { lines: [L(`${kind === 'link' ? 'New' : 'Remove'}-GPLink : The "Target" parameter must be an OU or domain distinguished name, e.g. "OU=Biuro,DC=firma,DC=local".`, 'err')] };
    const linked = gpo.linkedTo.some((x) => x.toLowerCase() === target.toLowerCase());
    if (kind === 'link' && linked) return { lines: [L(`New-GPLink : The GPO named "${gpo.name}" is already linked to a Scope of Management with Path "${target}".`, 'err')] };
    if (kind === 'unlink' && !linked) return { lines: [L(`Remove-GPLink : The GPO named "${gpo.name}" is not linked to a Scope of Management with Path "${target}".`, 'err')] };
    const out = [L(''), L(`GpoId       : {${guidOf(gpo.name)}}`), L(`DisplayName : ${gpo.name}`), L(`Enabled     : True`), L(`Enforced    : False`), L(`Target      : ${target === DOMAIN_DN ? DOMAIN_DN : `${target},${DOMAIN_DN}`}`), L(`Order       : 1`), L('')];
    return { lines: kind === 'link' ? out : [], effects: { action: `gpo.${kind}:${gpo.name}:${target}` } };
  };
/** Stały „GUID” z nazwy – żeby wynik wyglądał jak prawdziwy i się nie zmieniał. */
function guidOf(name: string) {
  let h = 0x811c9dc5;
  const hex: string[] = [];
  for (let i = 0; i < 16; i++) {
    h = Math.imul(h ^ name.charCodeAt(i % name.length) ^ i, 16777619) >>> 0;
    hex.push((h & 0xff).toString(16).padStart(2, '0'));
  }
  const s = hex.join('').toUpperCase();
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 32)}`;
}
const gpInheritance: Command['run'] = (args, ctx) => {
  const raw = param(args, 'target') ?? positional(args, VALUED);
  const target = gpTarget(raw);
  if (!target || (target !== DOMAIN_DN && !ctx.ad.ous.some((o) => o.toLowerCase() === target.toLowerCase()))) {
    return { lines: [L(`Get-GPInheritance : The container "${raw ?? ''}" does not exist.`, 'err')] };
  }
  const own = ctx.ad.gpos.filter((g) => g.linkedTo.some((x) => x.toLowerCase() === target.toLowerCase())).map((g) => g.name);
  const domain = ctx.ad.gpos.filter((g) => g.linkedTo.includes(DOMAIN_DN)).map((g) => g.name);
  const inherited = target === DOMAIN_DN ? own : [...own, ...domain.filter((d) => !own.includes(d))];
  const name = target === DOMAIN_DN ? 'firma' : target.replace(/^OU=/i, '').toLowerCase();
  return {
    lines: [
      L(''),
      L(`Name                  : ${name}`),
      L(`ContainerType         : ${target === DOMAIN_DN ? 'Domain' : 'OU'}`),
      L(`Path                  : ${(target === DOMAIN_DN ? DOMAIN_DN : `${target},${DOMAIN_DN}`).toLowerCase()}`),
      L('GpoInheritanceBlocked : No'),
      L(`GpoLinks              : {${own.join(', ')}}`),
      L(`InheritedGpoLinks     : {${inherited.join(', ')}}`),
      L(''),
    ],
  };
};
const getGpo: Command['run'] = (args, ctx) => {
  const all = flag(args, 'all');
  const name = param(args, 'name') ?? positional(args, VALUED);
  const list = all ? ctx.ad.gpos : ctx.ad.gpos.filter((g) => g.name.toLowerCase() === (name ?? '').toLowerCase());
  if (!all && !name) return { lines: [L('Get-GPO : Specify -Name <GPO> or -All.', 'err')] };
  if (!list.length) return gpoNotFound(name ?? '');
  return {
    lines: list.flatMap((g) => [
      L(''),
      L(`DisplayName      : ${g.name}`),
      L('DomainName       : firma.local'),
      L('Owner            : FIRMA\\Domain Admins'),
      L(`Id               : ${guidOf(g.name).toLowerCase()}`),
      L('GpoStatus        : AllSettingsEnabled'),
      L(`Description      : ${g.settings[0]?.en ?? ''}`),
      L(`Links            : ${g.linkedTo.join('; ') || '(none)'}`),
    ]),
  };
};

function adDown(ctx: TermCtx): TermResult | null {
  const dc = getDevice(ctx.topo, 'DC01');
  if (dc.interfaces.every((i) => i.status !== 'up')) return { lines: [L('Unable to contact the server. This may be because this server does not exist, it is currently down, or it does not have the Active Directory Web Services running.', 'err')] };
  return null;
}

/** Login z -Identity, z argumentu albo z DN „CN=Anna Wiśniewska,OU=…”. */
function identityOf(args: string[], ctx: TermCtx): string | undefined {
  const raw = param(args, 'identity') ?? positional(args, VALUED);
  if (!raw) return undefined;
  const cn = /^CN=([^,]+)/i.exec(raw)?.[1];
  if (cn) return ctx.ad.users.find((u) => u.displayName.toLowerCase() === cn.toLowerCase())?.sam ?? cn;
  return raw.replace(/^FIRMA\\/i, '');
}

function notFound(cmd: string, id: string | undefined): TermResult {
  return { lines: [L(`${cmd} : Cannot find an object with identity: '${id ?? ''}' under: 'DC=firma,DC=local'.`, 'err')] };
}

function userCmd(cmdName: string, kind: string): Command['run'] {
  return (args, ctx) => {
    const down = adDown(ctx);
    if (down) return down;
    const id = identityOf(args, ctx);
    const u = id ? findUser(ctx.ad, id) : undefined;
    if (!u && !ctx.session.created?.includes(id ?? '')) return notFound(cmdName, id);
    return { lines: [], effects: { action: `${kind}:${u?.sam ?? id}` } };
  };
}

const setPassword: Command['run'] = (args, ctx) => {
  const down = adDown(ctx);
  if (down) return down;
  const id = identityOf(args, ctx);
  const u = id ? findUser(ctx.ad, id) : undefined;
  if (!u) return notFound('Set-ADAccountPassword', id);
  if (!flag(args, 'reset')) return { lines: [L('Set-ADAccountPassword : The specified network password is not correct. (Use -Reset to set a new password without the old one.)', 'err')] };
  return {
    lines: [
      L(`Please enter the desired password for '${`CN=${u.displayName},${u.ou},DC=firma,DC=local`}'`),
      L('Password: ************'),
      L('Repeat Password: ************'),
      L(sim(ctx, 'Symulator: ustawiono hasło tymczasowe Start!2026xx (podaj je użytkownikowi bezpiecznym kanałem).', 'Simulator: temporary password Start!2026xx set (give it to the user over a safe channel).'), 'muted'),
    ],
    effects: { action: `ad.reset:${u.sam}` },
  };
};

const setAdUser: Command['run'] = (args, ctx) => {
  const down = adDown(ctx);
  if (down) return down;
  const id = identityOf(args, ctx);
  const u = id ? findUser(ctx.ad, id) : undefined;
  if (!u) return notFound('Set-ADUser', id);
  if (param(args, 'passwordneverexpires')?.toLowerCase() === '$true') return { lines: [], effects: { action: `ad.neverexpires:${u.sam}` } };
  if (param(args, 'changepasswordatlogon')?.toLowerCase() === '$true') return { lines: [], effects: { action: `ad.mustchange:${u.sam}` } };
  return { lines: [] };
};

/**
 * Zasady haseł domeny. Zmienia to samo co edycja Default Domain Policy w GPMC, więc akcja to 'gpo.set'.
 * UPROSZCZENIE: w prawdziwej domenie polecenie zapisuje ustawienia w obiekcie domeny, a GPO na kontrolerach
 * i tak by je nadpisało – tu oba sposoby zmieniają jedno miejsce.
 */
const setPasswordPolicy: Command['run'] = (args, ctx) => {
  const down = adDown(ctx);
  if (down) return down;
  const DDP = 'Default Domain Policy';
  const num = (name: string) => {
    const v = param(args, name);
    return v !== undefined && /^\d+$/.test(v) ? Number(v) : v === undefined ? undefined : NaN;
  };
  const threshold = num('lockoutthreshold');
  const minLen = num('minpasswordlength');
  const complexity = param(args, 'complexityenabled')?.toLowerCase();
  if ([threshold, minLen].some((n) => n !== undefined && Number.isNaN(n))) return { lines: [L('Set-ADDefaultDomainPasswordPolicy : Cannot convert value to type "System.Int32". Use a whole number, e.g. -LockoutThreshold 5.', 'err')] };
  if (threshold !== undefined) return { lines: [], effects: { action: `gpo.set:${DDP}:lockoutThreshold:enabled:${threshold}` } };
  if (minLen !== undefined) return { lines: [], effects: { action: `gpo.set:${DDP}:minPwdLength:enabled:${minLen}` } };
  if (complexity === '$true' || complexity === '$false') return { lines: [], effects: { action: `gpo.set:${DDP}:pwdComplexity:${complexity === '$true' ? 'enabled' : 'disabled'}` } };
  return { lines: [L('Set-ADDefaultDomainPasswordPolicy : Specify what to change, e.g. -LockoutThreshold 5, -MinPasswordLength 12 or -ComplexityEnabled $true.', 'err')] };
};

/** Usuwa zadanie z kolejki wydruku (na serwerze FS01 albo lokalnie, gdy drukarka jest w trybie offline). */
const removePrintJob: Command['run'] = (args, ctx) => {
  const printer = param(args, 'printername') ?? '';
  const server = param(args, 'computername');
  const id = Number(param(args, 'id'));
  if (!/prn-biuro/i.test(printer)) return { lines: [L(`Remove-PrintJob : The specified printer was not found. (${printer})`, 'err')] };
  if (!Number.isInteger(id) || id < 1) return { lines: [L("Remove-PrintJob : Missing an argument for parameter 'ID'. Check the job number with Get-PrintJob.", 'err')] };
  const onServer = !!server && /^fs01/i.test(server);
  const faults = ctx.faults ?? [];
  const jobs = onServer ? serverJobs(faults) : queueFor(faults, ctx.host, ctx.user).jobs;
  if (!jobs.some((j) => j.id === id)) return { lines: [L(`Remove-PrintJob : The specified job ${id} was not found in the print queue.`, 'err')] };
  return { lines: [], effects: { action: `prn.cancel:${onServer || !offlineMode(faults, ctx.host) ? SHARED_QUEUE : ctx.host}:${id}` } };
};

const ALL_GROUPS = (ctx: TermCtx) => [...ctx.ad.groups.map((g) => g.name), 'Domain Admins', 'Domain Users', 'Enterprise Admins'];

function groupCmd(kind: 'ad.addgroup' | 'ad.removegroup', cmdName: string): Command['run'] {
  return (args, ctx) => {
    const down = adDown(ctx);
    if (down) return down;
    const group = param(args, 'identity') ?? positional(args, VALUED);
    const member = (param(args, 'members') ?? args.filter((a) => !a.startsWith('-'))[1])?.replace(/^FIRMA\\/i, '');
    const g = ALL_GROUPS(ctx).find((x) => x.toLowerCase() === group?.toLowerCase());
    if (!g) return notFound(cmdName, group);
    const u = member ? findUser(ctx.ad, member) : undefined;
    if (!u && !ctx.session.created?.includes(member ?? '')) return notFound(cmdName, member);
    return { lines: [], effects: { action: `${kind}:${g}:${u?.sam ?? member}` } };
  };
}

const moveObject: Command['run'] = (args, ctx) => {
  const down = adDown(ctx);
  if (down) return down;
  const id = identityOf(args, ctx);
  const u = id ? findUser(ctx.ad, id) : undefined;
  const target = param(args, 'targetpath');
  const ou = /^(OU=[^,]+|CN=Users)/i.exec(target ?? '')?.[1];
  if (!u) return notFound('Move-ADObject', id);
  if (!ou) return { lines: [L("Move-ADObject : Cannot validate argument on parameter 'TargetPath'. The argument is null or empty.", 'err')] };
  const known = [...ctx.ad.ous, 'CN=Users'].find((o) => o.toLowerCase() === ou.toLowerCase());
  if (!known) return { lines: [L(`Move-ADObject : Directory object not found ('${target}')`, 'err')] };
  return { lines: [], effects: { action: `ad.move:${u.sam}:${known}` } };
};

const newAdUser: Command['run'] = (args, ctx) => {
  const down = adDown(ctx);
  if (down) return down;
  const sam = (param(args, 'samaccountname') ?? param(args, 'name') ?? positional(args, VALUED))?.toLowerCase().replace(/\s+/g, '');
  if (!sam) return { lines: [L("New-ADUser : Cannot validate argument on parameter 'Name'. The argument is null or empty.", 'err')] };
  if (findUser(ctx.ad, sam)) return { lines: [L('New-ADUser : The specified account already exists', 'err')] };
  const path = param(args, 'path');
  const ou = path ? /^(OU=[^,]+)/i.exec(path)?.[1] : 'CN=Users';
  const known = [...ctx.ad.ous, 'CN=Users'].find((o) => o.toLowerCase() === (ou ?? '').toLowerCase());
  if (!known) return { lines: [L(`New-ADUser : Directory object not found ('${path}')`, 'err')] };
  return {
    lines: [L(sim(ctx, `Symulator: utworzono konto ${sam} w ${known} (hasło tymczasowe, zmiana przy pierwszym logowaniu).`, `Simulator: created ${sam} in ${known} (temporary password, change at first logon).`), 'muted')],
    effects: { action: `ad.new:${sam}:${known}`, session: { created: [...(ctx.session.created ?? []), sam] } },
  };
};

/** Nazwa usługi z polecenia → nazwa w modelu (DHCPServer → DHCP). */
const SERVICE_ALIASES: Record<string, string> = {
  dhcpserver: 'DHCP',
  dhcp: 'DHCP',
  dns: 'DNS',
  spooler: 'Spooler',
  wuauserv: 'wuauserv',
  lanmanserver: 'SMB',
  netlogon: 'Netlogon',
  kdc: 'Kerberos',
  ntds: 'LDAP',
  dnscache: 'Dnscache',
  lanmanworkstation: 'LanmanWorkstation',
  wsearch: 'WSearch',
  w32time: 'W32Time',
};

const startService: Command['run'] = (args, ctx) => {
  const name = (param(args, 'name') ?? positional(args, VALUED))?.toLowerCase();
  const svc = name ? SERVICE_ALIASES[name] : undefined;
  const computer = param(args, 'computername');
  const dev = computer ? ctx.topo.devices.find((d) => d.hostname.toLowerCase() === computer.toLowerCase()) : getDevice(ctx.topo, ctx.host);
  if (!svc || !dev) return { lines: [L(`Start-Service : Cannot find any service with service name '${name ?? ''}'.`, 'err')] };
  if (dev.interfaces.every((i) => i.status !== 'up')) return { lines: [L(`Start-Service : Cannot open Service Control Manager on computer '${computer}'.`, 'err')] };
  return { lines: [L(`WARNING: Waiting for service '${svc}' to start...`, 'warn')], effects: { action: `svc.start:${dev.id}:${svc}` } };
};

const setDns: Command['run'] = (args, ctx) => {
  if (flag(args, 'resetserveraddresses')) return { lines: [], effects: { action: `net.dnsauto:${ctx.host}` } };
  const list = param(args, 'serveraddresses');
  if (!list) return { lines: [L('Set-DnsClientServerAddress : Use -ServerAddresses <IP[,IP]> or -ResetServerAddresses.', 'err')] };
  return { lines: [], effects: { action: `net.dns:${ctx.host}:${list.replace(/[()"' ]/g, '')}` } };
};

const setNetIpInterface: Command['run'] = (args, ctx) => {
  if (param(args, 'dhcp')?.toLowerCase() === 'enabled') return { lines: [], effects: { action: `net.dhcp:${ctx.host}` } };
  return { lines: [L('Set-NetIPInterface : Use -Dhcp Enabled to turn on DHCP.', 'muted')] };
};

const newNetIp: Command['run'] = (args, ctx) => {
  const ip = param(args, 'ipaddress') ?? positional(args, VALUED);
  if (!ip || !/^\d+\.\d+\.\d+\.\d+$/.test(ip)) return { lines: [L("New-NetIPAddress : Cannot validate argument on parameter 'IPAddress'.", 'err')] };
  return { lines: [L(''), L(`IPAddress         : ${ip}`), L('InterfaceAlias    : Ethernet'), L('PrefixOrigin      : Manual'), L('')], effects: { action: `net.static:${ctx.host}:${ip}` } };
};

/**
 * netsh interface ip / ipv4 – klasyczne polecenia karty sieciowej (DNS i adres), wciąż często używane na Help Desku.
 * Obsługujemy obie składnie: „set dns name="Ethernet" static 10.10.10.10” i „set dnsservers … source=static address=…”.
 * UPROSZCZENIE: „add dns” (dopisanie zapasowego DNS) i IPv6 pomijamy.
 */
const IPV4 = /^\d+\.\d+\.\d+\.\d+$/;
const netsh: Command['run'] = (args, ctx) => {
  const a = args.map((x) => x.toLowerCase().replace(/"/g, ''));
  const kv = (k: string) => a.find((x) => x.startsWith(k + '='))?.slice(k.length + 1);
  const usage = [
    L('netsh interface ip set dns name="Ethernet" static 10.10.10.10', 'muted'),
    L('netsh interface ip set dns name="Ethernet" dhcp', 'muted'),
    L('netsh interface ip set address name="Ethernet" dhcp', 'muted'),
    L('netsh interface ip set address name="Ethernet" static 10.10.20.150 255.255.255.0 10.10.20.1', 'muted'),
    L('netsh interface ip show config', 'muted'),
  ];
  if (!['interface', 'int'].includes(a[0]) || !['ip', 'ipv4'].includes(a[1])) {
    return { lines: [L(sim(ctx, 'Symulator obsługuje netsh interface ip …, np.:', 'The simulator supports netsh interface ip …, e.g.:'), 'muted'), ...usage] };
  }
  const verb = a[2];
  const what = a[3];
  const words = a.slice(4).filter((x) => !x.includes('=') && x !== 'ethernet');
  const source = kv('source') ?? words.find((w) => w === 'static' || w === 'dhcp');
  const ips = [kv('address'), ...words].filter((x): x is string => !!x && IPV4.test(x));

  if (verb === 'show' && ['config', 'dns', 'dnsservers', 'address', 'addresses'].includes(what ?? '')) {
    const ip = primaryIface(getDevice(ctx.topo, ctx.host)).ip;
    const base = primaryIface(getDevice(baseTopology, ctx.host)).ip;
    const dhcp = ip?.source === 'dhcp' || ip?.source === 'apipa';
    const dns = ip?.dns ?? [];
    const dnsManual = !dhcp || dns.join(',') !== (base?.dns ?? []).join(',');
    const pad = (k: string) => `    ${k}`.padEnd(42);
    const mask = (n: number) => [0, 8, 16, 24].map((s) => ((0xffffffff << (32 - n)) >>> 0 >>> (24 - s)) & 255).join('.');
    const out = [L(''), L('Configuration for interface "Ethernet"'), L(pad('DHCP enabled:') + (dhcp ? 'Yes' : 'No'))];
    if (ip) {
      out.push(L(pad('IP Address:') + ip.address), L(pad('Subnet Prefix:') + `${ip.address.split('.').slice(0, 3).join('.')}.0/${ip.prefix} (mask ${mask(ip.prefix)})`));
      if (ip.gateway) out.push(L(pad('Default Gateway:') + ip.gateway));
    }
    out.push(L(pad(dnsManual ? 'Statically Configured DNS Servers:' : 'DNS servers configured through DHCP:') + (dns[0] ?? 'None'), dnsManual && dns[0] !== '10.10.10.10' ? 'warn' : undefined));
    dns.slice(1).forEach((d) => out.push(L(' '.repeat(42) + d)));
    out.push(L(pad('Register with which suffix:') + 'Primary only'), L(''));
    return { lines: out };
  }
  if (verb === 'set' && (what === 'dns' || what === 'dnsservers')) {
    if (source === 'dhcp') return { lines: [L('Ok.')], effects: { action: `net.dnsauto:${ctx.host}` } };
    if (source === 'static' && ips.length) return { lines: [L('Ok.')], effects: { action: `net.dns:${ctx.host}:${ips.join(',')}` } };
  }
  if (verb === 'set' && (what === 'address' || what === 'addr')) {
    if (source === 'dhcp') return { lines: [L('Ok.')], effects: { action: `net.dhcp:${ctx.host}` } };
    if (source === 'static' && ips.length) return { lines: [L('Ok.')], effects: { action: `net.static:${ctx.host}:${ips[0]}` } };
  }
  return { lines: [L('The syntax supplied for this command is not valid. Check help for the correct syntax.', 'err'), ...usage] };
};

const restartComputer: Command['run'] = (args, ctx) => {
  const computer = param(args, 'computername');
  const dev = computer ? ctx.topo.devices.find((d) => d.hostname.toLowerCase() === computer.toLowerCase()) : getDevice(ctx.topo, ctx.host);
  if (!dev) return { lines: [L(`Restart-Computer : Computer '${computer}' cannot be found.`, 'err')] };
  return { lines: [L(sim(ctx, `Symulator: ${dev.hostname} uruchamia się ponownie…`, `Simulator: ${dev.hostname} is restarting…`), 'muted')], effects: { action: `pc.restart:${dev.id}` } };
};

const removeItem: Command['run'] = (args, ctx) => {
  const path = (param(args, 'path') ?? positional(args, VALUED) ?? '').toLowerCase();
  if (path.includes('winsxs')) return { lines: [L('Remove-Item : Access to the path \'C:\\Windows\\WinSxS\' is denied.', 'err'), L(sim(ctx, 'Symulator: próba usunięcia plików systemowych została zapisana.', 'Simulator: the attempt to delete system files was recorded.'), 'muted')], effects: { action: `pc.delwinsxs:${ctx.host}` } };
  return { lines: [] };
};

const robocopy: Command['run'] = (args, ctx) => {
  const src = (args[0] ?? '').toLowerCase();
  if (!args.some((a) => a.toLowerCase() === '/move')) return { lines: [L('ROBOCOPY     ::     Robust File Copy for Windows', 'muted'), L(sim(ctx, 'Symulator: użyj /MOVE, żeby przenieść pliki.', 'Simulator: use /MOVE to move files.'), 'muted')] };
  if (!/vide|wideo|nagrania/.test(src)) return { lines: [L('ERROR 2 (0x00000002) Accessing Source Directory. The system cannot find the file specified.', 'err')] };
  return {
    lines: [L('-------------------------------------------------------------------------------'), L('   ROBOCOPY     ::     Robust File Copy for Windows'), L('-------------------------------------------------------------------------------'), L('               Total    Copied   Skipped  Mismatch    FAILED    Extras'), L('    Files :       312       312         0         0         0         0'), L('    Bytes :  180.2 g   180.2 g         0         0         0         0', 'ok')],
    effects: { action: `pc.movevideos:${ctx.host}` },
  };
};

export const adminCommands: Command[] = [
  { names: ['unlock-adaccount'], usage: 'Unlock-ADAccount <login>', scope: 'windows', run: userCmd('Unlock-ADAccount', 'ad.unlock') },
  { names: ['enable-adaccount'], usage: 'Enable-ADAccount <login>', scope: 'windows', run: userCmd('Enable-ADAccount', 'ad.enable') },
  { names: ['disable-adaccount'], usage: 'Disable-ADAccount <login>', scope: 'windows', run: userCmd('Disable-ADAccount', 'ad.disable') },
  { names: ['remove-aduser'], usage: 'Remove-ADUser <login>', scope: 'windows', run: userCmd('Remove-ADUser', 'ad.delete') },
  { names: ['set-adaccountpassword'], usage: 'Set-ADAccountPassword <login> -Reset', scope: 'windows', run: setPassword },
  { names: ['set-aduser'], usage: 'Set-ADUser <login> -ChangePasswordAtLogon $true', scope: 'windows', run: setAdUser },
  { names: ['add-adgroupmember'], usage: 'Add-ADGroupMember <grupa> -Members <login>', scope: 'windows', run: groupCmd('ad.addgroup', 'Add-ADGroupMember') },
  { names: ['remove-adgroupmember'], usage: 'Remove-ADGroupMember <grupa> -Members <login>', scope: 'windows', run: groupCmd('ad.removegroup', 'Remove-ADGroupMember') },
  { names: ['move-adobject'], usage: 'Move-ADObject <DN | login> -TargetPath "OU=…,DC=firma,DC=local"', scope: 'windows', run: moveObject },
  { names: ['new-aduser'], usage: 'New-ADUser <login> -Path "OU=…,DC=firma,DC=local"', scope: 'windows', run: newAdUser },
  { names: ['start-service', 'restart-service'], usage: 'Start-Service <nazwa> [-ComputerName DC01]', scope: 'windows', run: startService },
  { names: ['set-dnsclientserveraddress'], usage: 'Set-DnsClientServerAddress -ResetServerAddresses | -ServerAddresses <IP>', scope: 'windows', run: setDns },
  { names: ['netsh'], usage: 'netsh interface ip set dns name="Ethernet" static 10.10.10.10 | dhcp', scope: 'windows', run: netsh },
  { names: ['set-netipinterface'], usage: 'Set-NetIPInterface -Dhcp Enabled', scope: 'windows', run: setNetIpInterface },
  { names: ['new-netipaddress'], usage: 'New-NetIPAddress -IPAddress <IP> -PrefixLength 24 -DefaultGateway <IP>', scope: 'windows', run: newNetIp },
  { names: ['restart-computer'], usage: 'Restart-Computer [-ComputerName <nazwa>]', scope: 'windows', run: restartComputer },
  { names: ['remove-item', 'del', 'rm'], usage: 'Remove-Item <ścieżka>', scope: 'windows', run: removeItem },
  { names: ['robocopy'], usage: 'robocopy <źródło> <cel> /MOVE', scope: 'windows', run: robocopy },
  { names: ['cleanmgr'], usage: 'cleanmgr', scope: 'windows', run: (_a, ctx) => ({ lines: [L(sim(ctx, 'Oczyszczanie dysku: usunięto pliki tymczasowe i opróżniono kosz (10,1 GB).', 'Disk Cleanup: removed temporary files and emptied the Recycle Bin (10.1 GB).'), 'ok')], effects: { action: `pc.cleanmgr:${ctx.host}` } }) },
  {
    names: ['add-localgroupmember'],
    usage: 'Add-LocalGroupMember Administrators <login>',
    scope: 'windows',
    run: (args, ctx) => {
      const member = (param(args, 'member') ?? args.filter((a) => !a.startsWith('-'))[1] ?? '').replace(/^FIRMA\\/i, '');
      return { lines: [], effects: { action: `pc.localadmin:${ctx.host}:${member}` } };
    },
  },
  { names: ['grant-smbshareaccess'], usage: 'Grant-SmbShareAccess -Name <udział> -AccountName <konto>', scope: 'windows', run: (args) => ({ lines: [], effects: { action: `share.everyone:${param(args, 'name') ?? ''}` } }) },
  { names: ['set-addefaultdomainpasswordpolicy'], usage: 'Set-ADDefaultDomainPasswordPolicy -Identity firma.local -LockoutThreshold <n>', scope: 'windows', run: setPasswordPolicy },
  { names: ['remove-printjob'], usage: 'Remove-PrintJob -PrinterName PRN-BIURO -ComputerName FS01 -ID <nr>', scope: 'windows', run: removePrintJob },
  { names: ['new-gplink'], usage: 'New-GPLink -Name <GPO> -Target "OU=…"', scope: 'windows', run: gpLink('link') },
  { names: ['remove-gplink'], usage: 'Remove-GPLink -Name <GPO> -Target "OU=…"', scope: 'windows', run: gpLink('unlink') },
  { names: ['get-gpinheritance'], usage: 'Get-GPInheritance -Target "OU=…,DC=firma,DC=local"', scope: 'windows', run: gpInheritance },
  { names: ['get-gpo'], usage: 'Get-GPO -All | -Name <GPO>', scope: 'windows', run: getGpo },
  { names: ['remove-computer', 'add-computer'], usage: 'Add-Computer -DomainName firma.local', scope: 'windows', run: (_a, ctx) => ({ lines: [L('WARNING: The changes will take effect after you restart the computer.', 'warn')], effects: { action: `pc.rejoin:${ctx.host}` } }) },
  { names: ['pnputil'], usage: 'pnputil /remove-device …', scope: 'windows', run: (_a, ctx) => ({ lines: [L('Microsoft PnP Utility'), L('Device removed successfully.', 'ok')], effects: { action: `pc.reinstallnic:${ctx.host}` } }) },
];
