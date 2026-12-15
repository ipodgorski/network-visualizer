/**
 * Interpreter symulowanego terminala: parsuje linię, wybiera polecenie (Windows albo IOS po ssh)
 * i zwraca linie wyniku + efekty (zmiana sesji, zmapowany dysk, odnowienie adresu).
 */
import { getDevice } from '../network';
import { adminCommands, param } from './admin';
import { configLine, iosCommands, SSH_TARGETS } from './ios';
import { helpFor } from '../../data/cmdHelp';
import type { Command, Line, TermCtx, TermResult } from './types';
import { windowsCommands } from './windows';
import { extraCommands } from './extra';
import { systemCommands } from './system';
import { policyCommands } from './policy';

export * from './types';

const L = (text: string, tone?: Line['tone']): Line => ({ text, tone });

/** Podział linii na argumenty z obsługą cudzysłowów i pomijaniem „| select …”. */
export function tokenize(line: string): string[] {
  const out: string[] = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) out.push(m[1] ?? m[2] ?? m[3]);
  const pipe = out.indexOf('|');
  return pipe >= 0 ? out.slice(0, pipe) : out;
}

export function prompt(ctx: TermCtx): string {
  if (ctx.session.ssh) {
    const mode = ctx.session.cfg === 'if' ? '(config-if)' : ctx.session.cfg === 'global' ? '(config)' : '';
    return `${getDevice(ctx.topo, ctx.session.ssh).hostname}${mode}#`;
  }
  return `PS C:\\Users\\${ctx.user}>`;
}

export const allCommands: Command[] = [...windowsCommands, ...extraCommands, ...systemCommands, ...policyCommands, ...adminCommands, ...iosCommands];
const winCmds = [...windowsCommands, ...extraCommands, ...systemCommands, ...policyCommands, ...adminCommands];

/** Nazwy poleceń do podpowiedzi (Tab). */
export function completions(ctx: TermCtx): string[] {
  if (ctx.session.ssh && ctx.session.cfg) return ['interface ', 'switchport access vlan ', 'shutdown', 'no shutdown', 'ip helper-address 10.10.10.10', 'switchport trunk allowed vlan add ', 'exit', 'end'];
  if (ctx.session.ssh) return ['configure terminal', 'show interfaces status', 'show vlan brief', 'show running-config interface ', 'show logging', 'show ip interface brief', 'show interfaces trunk', 'show access-lists', 'exit'];
  return ['Unlock-ADAccount ', 'Enable-ADAccount ', 'Set-ADAccountPassword ', 'Add-ADGroupMember ', 'Move-ADObject ', 'New-ADUser ', 'Start-Service ', 'Restart-Service ', 'Set-DnsClientServerAddress -ResetServerAddresses', 'Set-NetIPInterface -Dhcp Enabled', 'netsh interface ip show config', 'netsh interface ip set dns name="Ethernet" static 10.10.10.10', 'netsh interface ip set dns name="Ethernet" dhcp', 'Restart-Computer', 'Test-ComputerSecureChannel -Repair', 'ipconfig', 'ipconfig /all', 'ipconfig /renew', 'ping ', 'nslookup ', 'tracert ', 'gpresult /r', 'Get-GPO -All', 'Get-GPOReport -Name ', 'Get-ADDefaultDomainPasswordPolicy', 'Set-ADDefaultDomainPasswordPolicy -Identity firma.local -LockoutThreshold ', 'net accounts', 'Get-PrintJob -PrinterName PRN-BIURO -ComputerName FS01', 'Remove-PrintJob -PrinterName PRN-BIURO -ComputerName FS01 -ID ', 'Get-ADGroupMember "Domain Admins"', 'Get-GPInheritance -Target "OU=Biuro,DC=firma,DC=local"', 'New-GPLink -Name ', 'Remove-GPLink -Name ', 'whoami /groups', 'net use', 'net user ', 'klist', 'Test-NetConnection ', 'Test-NetConnection fs01 -Port 445', 'arp -a', 'netstat -an', 'Get-EventLog -LogName System -Newest 10', 'Get-EventLog -LogName Security -Newest 10 -ComputerName DC01', 'Get-WinEvent -LogName System -MaxEvents 10', 'Get-ADUser ', 'Get-ADPrincipalGroupMembership ', 'Get-ADGroupMember ', 'Search-ADAccount -LockedOut', 'Search-ADAccount -AccountDisabled', 'Search-ADAccount -PasswordExpired', 'Get-ADComputer ', 'Test-ComputerSecureChannel', 'gpupdate /force', 'Get-Volume', 'Get-Printer', 'Get-Service Spooler', 'Get-Service -ComputerName DC01', 'dsregcmd /status', 'manage-bde -status C:', 'manage-bde -protectors -get C:', 'nltest /sc_verify:firma.local', 'nltest /dsgetdc:firma.local', 'w32tm /query /status', 'w32tm /query /configuration', 'w32tm /stripchart /computer:dc01 /samples:3', 'w32tm /resync', 'w32tm /config /syncfromflags:domhier /update', 'tasklist', 'tasklist /v', 'taskkill /im ', 'ssh ', 'cls', 'help', 'wyjaśnij '];
}

/** Potok „Get-ADUser x | Unlock-ADAccount” / „Get-Service spooler | Restart-Service” → polecenie z argumentem. */
function rewritePipe(line: string): string {
  const parts = line.split('|').map((p) => p.trim());
  if (parts.length < 2) return line;
  const first = tokenize(parts[0]);
  const second = tokenize(parts[1]);
  const src = first[0]?.toLowerCase();
  const dst = second[0]?.toLowerCase();
  if (!dst || !adminCommands.some((c) => c.names.includes(dst))) return line;
  if ((src === 'get-aduser' || src === 'get-service') && first[1]) return [second[0], first.find((a, i) => i > 0 && !a.startsWith('-')) ?? '', ...second.slice(1), ...(src === 'get-service' && param(first, 'computername') ? ['-ComputerName', param(first, 'computername')!] : [])].map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' ');
  return line;
}

export function execute(rawLine: string, ctx: TermCtx): TermResult {
  const line = rewritePipe(rawLine);
  const args = tokenize(line.trim());
  if (args.length === 0) return { lines: [] };
  const name = args[0].toLowerCase();

  if (name === 'cls' || name === 'clear') return { lines: [], effects: { clear: true } };

  // Objaśnienie polecenia po polsku: explain ipconfig / wyjaśnij Get-ADUser (działa też po ssh)
  if (name === 'explain' || name === 'wyjaśnij' || name === 'wyjasnij') {
    const what = args.slice(1).join(' ');
    const h = what ? helpFor(what) : undefined;
    if (!h) return { lines: [L(ctx.lang === 'en' ? 'Usage: explain <command>, e.g. explain ipconfig, explain show vlan brief' : 'Użycie: wyjaśnij <polecenie>, np. wyjaśnij ipconfig, wyjaśnij show vlan brief', 'muted')] };
    return { lines: [L(`ℹ ${ctx.lang === 'en' ? h.en : h.pl}`, 'muted')] };
  }

  if (ctx.session.ssh) {
    const cfg = configLine(args, ctx);
    if (cfg) return cfg;
    if (args[0].toLowerCase() === 'do' && args[1]) args.shift();
    if (name === 'exit' || name === 'logout' || name === 'end') return { lines: [L(`Connection to ${getDevice(ctx.topo, ctx.session.ssh).hostname} closed.`, 'muted')], effects: { ssh: null } };
    if (name === 'enable' || name === 'en' || name === 'terminal') return { lines: [] };
    const cmd = iosCommands.find((c) => c.names.includes(args[0].toLowerCase()));
    if (!cmd) return { lines: [L(`% Invalid input detected at '^' marker.`, 'err')] };
    return cmd.run(args.slice(1), ctx);
  }

  if (name === 'help' || name === '?') {
    return {
      lines: [
        L(ctx.lang === 'en' ? 'Available commands:' : 'Dostępne polecenia:', 'muted'),
        ...[...windowsCommands, ...extraCommands, ...systemCommands, ...policyCommands].map((c) => L(`  ${c.usage}`)),
        L(ctx.lang === 'en' ? 'Repair commands (change the system):' : 'Polecenia naprawcze (zmieniają system):', 'muted'),
        ...adminCommands.map((c) => L(`  ${c.usage}`)),
        L(`  ssh <SW-BIURO | SW-KSIEG | SW-IT | SW-SPRZED | SW-CORE | R1>   → ${ctx.lang === 'en' ? 'then' : 'potem'}: show …, configure terminal, exit`),
        L('  cls'),
        L(ctx.lang === 'en' ? '  explain <command>   → what a command does, in plain words' : '  wyjaśnij <polecenie>   → co robi polecenie, prostymi słowami', 'muted'),
      ],
    };
  }

  if (name === 'ssh') {
    const target = args.find((a, i) => i > 0 && !a.startsWith('-'))?.replace(/^.*@/, '').toUpperCase();
    const dev = target ? ctx.topo.devices.find((d) => d.hostname.toUpperCase() === target) : undefined;
    if (!dev || !SSH_TARGETS.includes(dev.id)) return { lines: [L(`ssh: Could not resolve hostname ${target?.toLowerCase() ?? ''}: No such host is known.`, 'err')] };
    // SSH idzie ze stacji administracyjnej technika do adresu zarządzającego (VLAN 99)
    const mgmt = dev.interfaces.find((i) => i.name === 'Vlan99')?.ip?.address ?? dev.interfaces.find((i) => i.ip)?.ip?.address ?? '';
    if (dev.interfaces.every((i) => i.status !== 'up')) return { lines: [L(`ssh: connect to host ${dev.hostname.toLowerCase()} port 22: Connection timed out`, 'err')] };
    return { lines: [L(`Connected to ${dev.hostname} (${mgmt}) as admin.`, 'muted'), L('')], effects: { ssh: dev.id } };
  }

  // „| Format-List” / „| fl” po dzienniku zdarzeń → pełna treść wpisów
  if ((name === 'get-eventlog' || name === 'get-winevent') && /\|\s*(fl|format-list)\b/i.test(rawLine)) args.push('-__fl');
  const cmd = winCmds.find((c) => c.names.includes(name));
  if (!cmd) {
    return { lines: [L(`${args[0]} : The term '${args[0]}' is not recognized as the name of a cmdlet, function, script file, or operable program.`, 'err'), L(ctx.lang === 'en' ? "Type 'help' to list commands." : "Wpisz 'help', aby zobaczyć listę poleceń.", 'muted')] };
  }
  return cmd.run(args.slice(1), ctx);
}
