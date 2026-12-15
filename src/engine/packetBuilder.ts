/**
 * Budowanie pakietu skok po skoku.
 *
 * Najważniejsza zasada, którą pokazuje inspektor pakietu:
 *   • adresy MAC obowiązują tylko w obrębie jednego segmentu L2 – każdy router/przełącznik L3
 *     wpisuje SWÓJ MAC jako źródłowy i MAC następnego skoku jako docelowy,
 *   • adresy IP zostają te same od nadawcy do odbiorcy (wyjątek: NAT/PAT na R1),
 *   • TTL maleje o 1 na każdym routerze,
 *   • tag 802.1Q pojawia się tylko na łączach trunk,
 *   • ACL na interfejsie wejściowym routera/SVI może pakiet zatrzymać.
 */
import type { Device, DeviceId, Link, NatEntry, Packet, PacketHop, PacketLayers, ScenarioStep, Topology } from '../types';
import { evaluateAcl, formatAclRule } from './acl';
import { getDevice, getIface, isL3, linkEnds, primaryIface, sviFor } from './network';
import { broadcastDomain, findPath, linkKind, vlansAlongPath, type Path } from './routing';

export const BROADCAST_MAC = 'ff:ff:ff:ff:ff:ff';

let seq = 0;
const nextId = () => `pkt-${++seq}`;

/** Domyślny TTL zależny od systemu nadawcy. */
function initialTtl(d: Device): number {
  if (d.kind === 'router' || d.kind === 'l3switch' || d.kind === 'switch' || d.kind === 'ap') return 255; // Cisco IOS
  if (d.kind === 'internet') return 64; // typowy serwer linuksowy
  return 128; // Windows
}

/** MAC interfejsu, którym urządzenie wysyła/odbiera ramkę na danym łączu (dla L3 – SVI VLAN-u). */
function macOn(topo: Topology, deviceId: DeviceId, ifaceName: string, vlan: number | undefined): string {
  const dev = getDevice(topo, deviceId);
  const iface = getIface(dev, ifaceName);
  if (dev.kind === 'l3switch' && (iface.mode === 'access' || iface.mode === 'trunk') && vlan !== undefined) {
    return sviFor(dev, vlan)?.mac ?? iface.mac;
  }
  return iface.mac;
}

/**
 * Indeksy urządzeń na ścieżce, które wykonują routing (granice segmentów L2).
 * Przełącznik L3 routuje tylko, gdy VLAN na wejściu różni się od VLAN-u na wyjściu.
 */
function l3Points(topo: Topology, path: Path, vlans: (number | undefined)[]): number[] {
  const pts = [0];
  for (let i = 1; i < path.devices.length - 1; i++) {
    const d = getDevice(topo, path.devices[i]);
    if (!isL3(d)) continue;
    if (d.kind === 'l3switch' && vlans[i - 1] !== undefined && vlans[i - 1] === vlans[i]) continue;
    pts.push(i);
  }
  pts.push(path.devices.length - 1);
  return pts;
}

/** Czy łącze leży po stronie „nat outside” routera (czyli w internecie). */
/** Natywny VLAN trunka (ramki w nim nie mają tagu). */
function nativeVlanOf(topo: Topology, link: Link): number | undefined {
  return getIface(getDevice(topo, link.a.device), link.a.iface).nativeVlan;
}

function isOutsideLink(topo: Topology, link: Link): boolean {
  return [link.a, link.b].some((e) => getIface(getDevice(topo, e.device), e.iface).nat === 'outside');
}

/** Czy adres podlega translacji (pasuje do ACL NAT-INSIDE). */
function isInsideLocal(topo: Topology, ip: string): boolean {
  const acl = topo.acls.find((a) => a.name === 'NAT-INSIDE');
  return !!acl && evaluateAcl(acl, { protocol: 'TCP', src: ip, dst: '0.0.0.0' }).action === 'permit';
}

/** ACL wejściowa na urządzeniu L3 dla ramki przychodzącej danym łączem. */
function ingressAcl(topo: Topology, deviceId: DeviceId, link: Link, vlan: number | undefined) {
  const dev = getDevice(topo, deviceId);
  const iface = getIface(dev, linkEnds(link, deviceId).self.iface);
  const name = dev.kind === 'l3switch' && iface.mode !== 'routed' && vlan !== undefined ? sviFor(dev, vlan)?.aclIn : iface.aclIn;
  return name ? topo.acls.find((a) => a.name === name) : undefined;
}

const ep = (ip: string, port?: number) => (port ? `${ip}:${port}` : ip);

export interface PacketSpec {
  from: DeviceId;
  to: DeviceId;
  protocol: ScenarioStep['protocol'];
  src: ScenarioStep['src'];
  dst: ScenarioStep['dst'];
  transport: ScenarioStep['transport'];
  app?: ScenarioStep['app'];
  broadcast?: boolean;
  dstMacOverride?: string;
  tcpFlags?: string;
}

/** Buduje jeden pakiet wzdłuż ścieżki `from → to`. Zwraca null, gdy brak ścieżki. */
export function buildPacketAlong(topo: Topology, spec: PacketSpec, path: Path): Packet {
  const vlans = vlansAlongPath(topo, path);
  const points = l3Points(topo, path, vlans);
  const origin = getDevice(topo, spec.from);
  let ttl = initialTtl(origin);
  const hops: PacketHop[] = [];
  let blockedAt: Packet['blockedAt'];
  let nat: NatEntry | undefined;
  let wasOutside = false;
  const ipProto = spec.transport === 'ICMP' ? 'ICMP' : spec.transport === 'TCP' ? 'TCP' : 'UDP';
  const l2Only = spec.transport === 'ARP' || spec.transport === 'EAPOL';

  for (let s = 0; s < points.length - 1; s++) {
    const start = points[s];
    const end = points[s + 1];
    if (s > 0) {
      // Pakiet dotarł do routera / SVI: najpierw ACL na interfejsie wejściowym, potem routing
      const acl = l2Only ? undefined : ingressAcl(topo, path.devices[start], path.links[start - 1], vlans[start - 1]);
      if (acl) {
        const verdict = evaluateAcl(acl, { protocol: ipProto, src: spec.src.ip, dst: spec.dst.ip, dstPort: spec.dst.port });
        if (verdict.action === 'deny') {
          blockedAt = { device: path.devices[start], acl: acl.name, rule: verdict.rule ? formatAclRule(verdict.rule) : 'implicit deny any' };
          break;
        }
      }
      ttl -= 1; // router przekazał pakiet dalej
    }

    const firstLink = path.links[start];
    const lastLink = path.links[end - 1];
    const srcEnd = linkEnds(firstLink, path.devices[start]).self;
    const dstEnd = linkEnds(lastLink, path.devices[end]).self;
    const segVlan = vlans[start];
    const isLastSegment = s === points.length - 2;

    const srcMac = macOn(topo, srcEnd.device, srcEnd.iface, segVlan);
    let dstMac = macOn(topo, dstEnd.device, dstEnd.iface, vlans[end - 1]);
    if (spec.broadcast) dstMac = BROADCAST_MAC;
    if (isLastSegment && spec.dstMacOverride) dstMac = spec.dstMacOverride;

    for (let i = start; i < end; i++) {
      const link = path.links[i];
      const kind = linkKind(topo, link);
      const layers: PacketLayers = {
        ethernet: { srcMac, dstMac, etherType: spec.transport === 'ARP' ? 'ARP' : spec.transport === 'EAPOL' ? 'EAPOL' : 'IPv4' },
      };
      // Ramki z natywnego VLAN-u trunka idą bez tagu 802.1Q
      if (kind.kind === 'trunk' && vlans[i] !== undefined && vlans[i] !== nativeVlanOf(topo, link)) layers.dot1q = { vlan: vlans[i]! };
      if (!l2Only) {
        // NAT/PAT: po stronie internetu adres wewnętrzny zastępuje publiczny adres R1.
        // UPROSZCZENIE: IOS zachowuje port źródłowy, jeśli jest wolny – zakładamy, że zawsze jest.
        const outside = isOutsideLink(topo, link);
        let src = spec.src.ip;
        let dst = spec.dst.ip;
        if (outside && isInsideLocal(topo, src)) {
          src = topo.publicIp;
          if (!wasOutside) {
            layers.natNote = {
              pl: `R1 PAT (inside → outside): źródło ${ep(spec.src.ip, spec.src.port)} → ${ep(src, spec.src.port)}`,
              en: `R1 PAT (inside → outside): source ${ep(spec.src.ip, spec.src.port)} → ${ep(src, spec.src.port)}`,
            };
            nat = {
              proto: ipProto.toLowerCase() as NatEntry['proto'],
              insideGlobal: ep(src, spec.src.port),
              insideLocal: ep(spec.src.ip, spec.src.port),
              outsideLocal: ep(dst, spec.dst.port),
              outsideGlobal: ep(dst, spec.dst.port),
            };
          }
        }
        if (outside && isInsideLocal(topo, dst)) dst = topo.publicIp;
        if (!outside && wasOutside && isInsideLocal(topo, dst)) {
          // Odpowiedź z internetu: R1 odnajduje wpis w tabeli i przywraca adres wewnętrzny
          layers.natNote = {
            pl: `R1 PAT (outside → inside): cel ${ep(topo.publicIp, spec.dst.port)} → ${ep(dst, spec.dst.port)}`,
            en: `R1 PAT (outside → inside): destination ${ep(topo.publicIp, spec.dst.port)} → ${ep(dst, spec.dst.port)}`,
          };
        }
        wasOutside = outside;
        layers.ip = { src, dst, ttl, protocol: ipProto };
        if (spec.transport === 'TCP' || spec.transport === 'UDP') {
          layers.transport = { kind: spec.transport, srcPort: spec.src.port ?? 0, dstPort: spec.dst.port ?? 0, flags: spec.tcpFlags };
        }
      }
      if (spec.app) layers.app = spec.app;
      hops.push({ link: link.id, from: path.devices[i], to: path.devices[i + 1], layers });
    }
  }

  return { id: nextId(), protocol: spec.protocol, hops, broadcast: spec.broadcast, blockedAt, nat };
}

/**
 * Pakiety dla kroku scenariusza: główny + (dla broadcastu) kopie do pozostałych
 * urządzeń w VLAN-ie – tak działa zalewanie ramką ff:ff:ff:ff:ff:ff.
 */
export function buildStepPackets(topo: Topology, spec: PacketSpec): Packet[] {
  const path = findPath(topo, spec.from, spec.to);
  if (!path) return [];
  const main = { ...buildPacketAlong(topo, spec, path), primary: true };
  if (!spec.broadcast) return [main];

  const origin = getDevice(topo, spec.from);
  // Przełącznik L3 nie ma „swojego” VLAN-u – rozgłasza w VLAN-ie pierwszego łącza ścieżki (np. ARP z SVI Vlan10).
  const vlan = origin.vlan ?? primaryIface(origin).accessVlan ?? vlansAlongPath(topo, path)[0];
  if (vlan === undefined) return [main];
  const copies = broadcastDomain(topo, spec.from, vlan)
    .filter((id) => id !== spec.to)
    .map((id) => {
      const p = findPath(topo, spec.from, id);
      return p ? buildPacketAlong(topo, spec, p) : null;
    })
    .filter((p): p is Packet => p !== null);
  return [main, ...copies];
}
