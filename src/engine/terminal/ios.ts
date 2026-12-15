/**
 * Polecenia Cisco IOS dostępne po „ssh <urządzenie>”. Obsługuje skróty (sh run int gi1/0/2).
 * Wynik budowany z bieżącej konfiguracji interfejsów w topologii (łącznie z awariami).
 */
import { getDevice } from '../network';
import { prefixToMask } from '../ip';
import type { Device, NetInterface } from '../../types';
import type { Command, Line, TermCtx, TermResult } from './types';

const L = (text: string, tone?: Line['tone']): Line => ({ text, tone });

const VLAN_NAMES: Record<number, string> = { 1: 'default', 10: 'SERWERY', 20: 'BIURO', 30: 'KSIEGOWOSC', 40: 'GOSCIE', 99: 'ZARZADZANIE', 999: 'NATIVE-NIEUZYWANY' };

/** Pełna nazwa interfejsu z dowolnego skrótu: gi1/0/2 → Gi1/0/2, vlan20 → Vlan20. */
function findIface(dev: Device, raw: string): NetInterface | undefined {
  const r = raw.toLowerCase().replace(/^gigabitethernet|^gig|^gi/, 'gi').replace(/^tengigabitethernet|^te/, 'te').replace(/^interface\s*/, '').replace(/\s+/g, '');
  return dev.interfaces.find((i) => i.name.toLowerCase() === r);
}

const longName = (n: string) => n.replace(/^Gi/, 'GigabitEthernet').replace(/^Te/, 'TenGigabitEthernet');

function runningConfigFor(i: NetInterface): string[] {
  const out = [`interface ${longName(i.name)}`];
  if (i.description) out.push(` description ${i.description}`);
  if (i.mode === 'access') out.push(` switchport access vlan ${i.accessVlan}`, ' switchport mode access', ' spanning-tree portfast', ' spanning-tree bpduguard enable');
  if (i.mode === 'trunk') out.push(' switchport trunk encapsulation dot1q', ` switchport trunk native vlan ${i.nativeVlan}`, ` switchport trunk allowed vlan ${i.allowedVlans?.join(',')}`, ' switchport mode trunk');
  if (i.mode === 'routed') out.push(' no switchport');
  if (i.ip) out.push(` ip address ${i.ip.address} ${prefixToMask(i.ip.prefix)}`);
  if (i.helperAddress) out.push(` ip helper-address ${i.helperAddress}`);
  if (i.aclIn) out.push(` ip access-group ${i.aclIn} in`);
  if (i.nat) out.push(` ip nat ${i.nat}`);
  if (i.status === 'admin-down') out.push(' shutdown');
  out.push('end');
  return out;
}

function show(args: string[], ctx: TermCtx): TermResult {
  const dev = getDevice(ctx.topo, ctx.session.ssh!);
  const a = args.map((x) => x.toLowerCase());
  const is = (i: number, full: string, min = 2) => !!a[i] && full.startsWith(a[i]) && a[i].length >= min;

  // show interfaces status
  if (is(0, 'interfaces') && is(1, 'status')) {
    const rows = dev.interfaces.filter((i) => i.mode === 'access' || i.mode === 'trunk' || i.mode === 'routed');
    return {
      lines: [
        L('Port      Name               Status       Vlan       Duplex  Speed Type'),
        ...rows.map((i) => {
          const status = i.status === 'up' ? 'connected' : i.status === 'err-disabled' ? 'err-disabled' : i.status === 'admin-down' ? 'disabled' : 'notconnect';
          const vlan = i.mode === 'trunk' ? 'trunk' : i.mode === 'routed' ? 'routed' : String(i.accessVlan);
          const up = i.status === 'up';
          return L(`${i.name.padEnd(10)}${(i.description ?? '').slice(0, 18).padEnd(19)}${status.padEnd(13)}${vlan.padEnd(11)}${(up ? 'a-full' : 'auto').padStart(6)} ${(up ? 'a-1000' : 'auto').padStart(6)} 10/100/1000BaseTX`, i.status === 'err-disabled' ? 'err' : undefined);
        }),
      ],
    };
  }
  // show interfaces trunk
  if (is(0, 'interfaces') && is(1, 'trunk')) {
    const tr = dev.interfaces.filter((i) => i.mode === 'trunk');
    return {
      lines: [
        L(''),
        L('Port        Mode         Encapsulation  Status        Native vlan'),
        ...tr.map((i) => L(`${i.name.padEnd(12)}on           802.1q         trunking      ${i.nativeVlan}`)),
        L(''),
        L('Port        Vlans allowed on trunk'),
        ...tr.map((i) => L(`${i.name.padEnd(12)}${i.allowedVlans?.join(',')}`)),
      ],
    };
  }
  // show vlan brief
  if (is(0, 'vlan') && is(1, 'brief', 2)) {
    const access = dev.interfaces.filter((i) => i.mode === 'access');
    const vlans = [...new Set([1, ...access.map((i) => i.accessVlan!), ...dev.interfaces.filter((i) => i.mode === 'svi').map((i) => i.accessVlan!)])].sort((x, y) => x - y);
    return {
      lines: [
        L(''),
        L('VLAN Name                             Status    Ports'),
        L('---- -------------------------------- --------- -------------------------------'),
        ...vlans.map((v) => L(`${String(v).padEnd(5)}${(VLAN_NAMES[v] ?? `VLAN${String(v).padStart(4, '0')}`).padEnd(33)}active    ${access.filter((i) => i.accessVlan === v).map((i) => i.name).join(', ')}`)),
      ],
    };
  }
  // show ip interface brief
  if (is(0, 'ip') && is(1, 'interface') && is(2, 'brief', 2)) {
    return {
      lines: [
        L('Interface              IP-Address      OK? Method Status                Protocol'),
        ...dev.interfaces.map((i) => {
          const st = i.status === 'up' ? 'up' : i.status === 'admin-down' ? 'administratively down' : 'down';
          return L(`${longName(i.name).padEnd(23)}${(i.ip?.address ?? 'unassigned').padEnd(16)}YES ${i.ip ? 'manual' : 'unset '} ${st.padEnd(22)}${i.status === 'up' ? 'up' : 'down'}`);
        }),
      ],
    };
  }
  // show running-config interface X
  if (is(0, 'running-config') && is(1, 'interface', 3)) {
    const i = findIface(dev, args.slice(2).join(''));
    if (!i) return { lines: [L('                                ^'), L("% Invalid input detected at '^' marker.", 'err')] };
    const cfg = runningConfigFor(i);
    return { lines: [L('Building configuration...'), L(''), L(`Current configuration : ${cfg.join('\n').length} bytes`), L('!'), ...cfg.map((c) => L(c))] };
  }
  // show logging
  if (is(0, 'logging', 3)) {
    const ed = dev.interfaces.filter((i) => i.status === 'err-disabled');
    const out = [L('Syslog logging: enabled (0 messages dropped)'), L(''), L('Log Buffer (8192 bytes):'), L('*Dec 14 07:02:11.402: %SYS-5-CONFIG_I: Configured from console by admin on vty0 (10.10.99.50)')];
    ed.forEach((i) => {
      out.push(L(`*Dec 14 08:14:37.915: %SPANTREE-2-BLOCK_BPDUGUARD: Received BPDU on port ${longName(i.name)} with BPDU Guard enabled. Disabling port.`, 'err'));
      out.push(L(`*Dec 14 08:14:37.918: %PM-4-ERR_DISABLE: bpduguard error detected on ${i.name}, putting ${i.name} in err-disable state`, 'err'));
    });
    return { lines: out };
  }
  // show access-lists
  if (is(0, 'access-lists', 3)) {
    return {
      lines: ctx.topo.acls.flatMap((acl) => [
        L(`${acl.name === 'NAT-INSIDE' ? 'Standard' : 'Extended'} IP access list ${acl.name}`),
        ...acl.rules.map((r) => L(`    ${r.seq} ${r.action} ${r.protocol} ${r.src === 'any' ? 'any' : r.src} ${r.dst === 'any' ? 'any' : r.dst}${r.dstPort ? ' eq ' + r.dstPort : ''}`)),
      ]),
    };
  }
  return { lines: [L('% Supported: show interfaces status | show interfaces trunk | show vlan brief | show ip interface brief | show running-config interface <if> | show logging | show access-lists', 'muted')] };
}

/**
 * Tryb konfiguracji: configure terminal → interface X → polecenia interfejsu.
 * Zmiany zwracają akcje naprawcze (sw.vlan, sw.noshut, sw.helper, sw.trunkadd), które sprawdza tryb Help Desk.
 * UPROSZCZENIE: konfiguracja nie jest zapisywana w topologii – o efekcie decyduje porównanie z naprawą zgłoszenia.
 */
export function configLine(args: string[], ctx: TermCtx): TermResult | null {
  const dev = getDevice(ctx.topo, ctx.session.ssh!);
  const a = args.map((x) => x.toLowerCase());
  const s = ctx.session;
  const pref = (w: string | undefined, full: string, min = 2) => !!w && full.startsWith(w) && w.length >= min;
  if (!s.cfg) {
    if (pref(a[0], 'configure', 4) && (!a[1] || pref(a[1], 'terminal', 1))) return { lines: [L('Enter configuration commands, one per line.  End with CNTL/Z.')], effects: { session: { cfg: 'global', cfgIface: undefined } } };
    if (a[0] === 'reload') return { lines: [L('Proceed with reload? [confirm]'), L(`%SYS-5-RELOAD: Reload requested by admin on vty0. Reload Reason: Reload Command.`, 'warn')], effects: { action: `sw.reload:${dev.id}` } };
    if (pref(a[0], 'write', 2) || (a[0] === 'copy' && a[1]?.startsWith('run'))) return { lines: [L('Building configuration...'), L('[OK]', 'ok')] };
    return null;
  }
  if (a[0] === 'end' || a[0] === '^z') return { lines: [L(`%SYS-5-CONFIG_I: Configured from console by admin on vty0`, 'muted')], effects: { session: { cfg: undefined, cfgIface: undefined } } };
  if (a[0] === 'exit') return { lines: [], effects: { session: s.cfg === 'if' ? { cfg: 'global', cfgIface: undefined } : { cfg: undefined } } };
  if (a[0] === 'do') return null;
  if (pref(a[0], 'interface', 3)) {
    const i = findIface(dev, args.slice(1).join(''));
    if (!i) return { lines: [L("% Invalid input detected at '^' marker.", 'err')] };
    return { lines: [], effects: { session: { cfg: 'if', cfgIface: i.name } } };
  }
  if (s.cfg !== 'if' || !s.cfgIface) return { lines: [L("% Invalid input detected at '^' marker.", 'err')] };
  const ifn = s.cfgIface;
  if (pref(a[0], 'switchport', 3) && a[1] === 'access' && a[2] === 'vlan' && a[3]) return { lines: [], effects: { action: `sw.vlan:${dev.id}:${ifn}:${a[3]}` } };
  if (pref(a[0], 'switchport', 3) && a[1] === 'trunk' && a[2] === 'allowed' && a[3] === 'vlan' && a[4] === 'add' && a[5]) return { lines: [], effects: { action: `sw.trunkadd:${dev.id}:${ifn}:${a[5]}` } };
  if (pref(a[0], 'shutdown', 4)) return { lines: [L(`%LINK-5-CHANGED: Interface ${longName(ifn)}, changed state to administratively down`, 'muted')] };
  if (a[0] === 'no' && pref(a[1], 'shutdown', 4)) return { lines: [L(`%LINK-3-UPDOWN: Interface ${longName(ifn)}, changed state to up`, 'ok')], effects: { action: `sw.noshut:${dev.id}:${ifn}` } };
  if (a[0] === 'ip' && pref(a[1], 'helper-address', 6) && a[2]) return { lines: [], effects: { action: `sw.helper:${dev.id}:${ifn}:${a[2]}` } };
  if (pref(a[0], 'description', 4)) return { lines: [] };
  return { lines: [L("% Invalid input detected at '^' marker.", 'err')] };
}

export const iosCommands: Command[] = [
  { names: ['show', 'sh', 'sho'], usage: 'show interfaces status | vlan brief | running-config interface <if> | logging | ip interface brief', scope: 'ios', run: show },
];

/** Urządzenia, na które można się zalogować przez SSH (adres zarządzający). */
export const SSH_TARGETS = ['SW-BIURO', 'SW-KSIEG', 'SW-IT', 'SW-SPRZED', 'SW-CORE', 'R1'];
