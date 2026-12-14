/**
 * Budowanie pakietu skok po skoku.
 *
 * Najważniejsza zasada, którą pokazuje inspektor pakietu:
 *   • adresy MAC obowiązują tylko w obrębie jednego segmentu L2 – każdy router/przełącznik L3
 *     wpisuje SWÓJ MAC jako źródłowy i MAC następnego skoku jako docelowy,
 *   • adresy IP zostają te same od nadawcy do odbiorcy (wyjątek: NAT na R1 – Etap 2),
 *   • TTL maleje o 1 na każdym routerze,
 *   • tag 802.1Q pojawia się tylko na łączach trunk.
 */
import type { Device, DeviceId, Packet, PacketHop, PacketLayers, ScenarioStep, Topology } from '../types';
import { getDevice, getIface, isL3, linkEnds, primaryIface, sviFor } from './network';
import { broadcastDomain, findPath, linkKind, vlansAlongPath, type Path } from './routing';

export const BROADCAST_MAC = 'ff:ff:ff:ff:ff:ff';

let seq = 0;
const nextId = () => `pkt-${++seq}`;

/** Domyślny TTL zależny od systemu nadawcy. */
function initialTtl(d: Device): number {
  if (d.kind === 'router' || d.kind === 'l3switch') return 255; // Cisco IOS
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
}

/** Buduje jeden pakiet wzdłuż ścieżki `from → to`. Zwraca null, gdy brak ścieżki. */
export function buildPacketAlong(topo: Topology, spec: PacketSpec, path: Path): Packet {
  const vlans = vlansAlongPath(topo, path);
  const points = l3Points(topo, path, vlans);
  const origin = getDevice(topo, spec.from);
  let ttl = initialTtl(origin);
  const hops: PacketHop[] = [];

  for (let s = 0; s < points.length - 1; s++) {
    const start = points[s];
    const end = points[s + 1];
    if (s > 0) ttl -= 1; // router przekazał pakiet dalej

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
        ethernet: { srcMac, dstMac, etherType: spec.transport === 'ARP' ? 'ARP' : 'IPv4' },
      };
      if (kind.kind === 'trunk' && vlans[i] !== undefined) layers.dot1q = { vlan: vlans[i]! };
      if (spec.transport !== 'ARP') {
        layers.ip = {
          src: spec.src.ip,
          dst: spec.dst.ip,
          ttl,
          protocol: spec.transport === 'ICMP' ? 'ICMP' : spec.transport,
        };
        if (spec.transport === 'TCP' || spec.transport === 'UDP') {
          layers.transport = { kind: spec.transport, srcPort: spec.src.port ?? 0, dstPort: spec.dst.port ?? 0 };
        }
      }
      if (spec.app) layers.app = spec.app;
      hops.push({ link: link.id, from: path.devices[i], to: path.devices[i + 1], layers });
    }
  }

  return { id: nextId(), protocol: spec.protocol, hops, broadcast: spec.broadcast };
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
  const vlan = origin.vlan ?? primaryIface(origin).accessVlan;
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
