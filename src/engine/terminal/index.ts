/**
 * Interpreter symulowanego terminala: parsuje linię, wybiera polecenie (Windows albo IOS po ssh)
 * i zwraca linie wyniku + efekty (zmiana sesji, zmapowany dysk, odnowienie adresu).
 */
import { getDevice } from '../network';
import { iosCommands, SSH_TARGETS } from './ios';
import type { Command, Line, TermCtx, TermResult } from './types';
import { windowsCommands } from './windows';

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
  if (ctx.session.ssh) return `${getDevice(ctx.topo, ctx.session.ssh).hostname}#`;
  return `PS C:\\Users\\${ctx.user}>`;
}

export const allCommands: Command[] = [...windowsCommands, ...iosCommands];

/** Nazwy poleceń do podpowiedzi (Tab). */
export function completions(ctx: TermCtx): string[] {
  if (ctx.session.ssh) return ['show interfaces status', 'show vlan brief', 'show running-config interface ', 'show logging', 'show ip interface brief', 'show interfaces trunk', 'show access-lists', 'exit'];
  return ['ipconfig', 'ipconfig /all', 'ipconfig /renew', 'ping ', 'nslookup ', 'tracert ', 'gpresult /r', 'whoami /groups', 'net use', 'klist', 'Get-ADUser ', 'Get-ADPrincipalGroupMembership ', 'Get-ADGroupMember ', 'Search-ADAccount -LockedOut', 'Search-ADAccount -AccountDisabled', 'Search-ADAccount -PasswordExpired', 'Get-ADComputer ', 'Test-ComputerSecureChannel', 'gpupdate /force', 'Get-Volume', 'Get-Printer', 'Get-Service Spooler', 'Get-Service -ComputerName DC01', 'ssh ', 'cls', 'help'];
}

export function execute(line: string, ctx: TermCtx): TermResult {
  const args = tokenize(line.trim());
  if (args.length === 0) return { lines: [] };
  const name = args[0].toLowerCase();

  if (name === 'cls' || name === 'clear') return { lines: [], effects: { clear: true } };

  if (ctx.session.ssh) {
    if (name === 'exit' || name === 'logout' || name === 'end') return { lines: [L(`Connection to ${getDevice(ctx.topo, ctx.session.ssh).hostname} closed.`, 'muted')], effects: { ssh: null } };
    if (name === 'enable' || name === 'en' || name === 'terminal') return { lines: [] };
    if (name === 'conf' || name === 'configure')
      return { lines: [L(ctx.lang === 'en' ? '% Configuration mode is disabled in the simulator – apply changes in the "Fix" panel.' : '% Tryb konfiguracji jest wyłączony w symulatorze – zmiany wprowadzasz w panelu „Naprawa”.', 'warn')] };
    const cmd = iosCommands.find((c) => c.names.includes(name));
    if (!cmd) return { lines: [L(`% Invalid input detected at '^' marker.`, 'err')] };
    return cmd.run(args.slice(1), ctx);
  }

  if (name === 'help' || name === '?') {
    return {
      lines: [
        L(ctx.lang === 'en' ? 'Available commands:' : 'Dostępne polecenia:', 'muted'),
        ...windowsCommands.map((c) => L(`  ${c.usage}`)),
        L(`  ssh <SW-BIURO | SW-KSIEG | SW-IT | SW-SPRZED | SW-CORE | R1>   → ${ctx.lang === 'en' ? 'then' : 'potem'}: show …, exit`),
        L('  cls'),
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

  const cmd = windowsCommands.find((c) => c.names.includes(name));
  if (!cmd) {
    return { lines: [L(`${args[0]} : The term '${args[0]}' is not recognized as the name of a cmdlet, function, script file, or operable program.`, 'err'), L(ctx.lang === 'en' ? "Type 'help' to list commands." : "Wpisz 'help', aby zobaczyć listę poleceń.", 'muted')] };
  }
  return cmd.run(args.slice(1), ctx);
}
