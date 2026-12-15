/**
 * Wyznaczanie ścieżki pakietu przez sieć.
 * Topologia firmy jest drzewem (brak pętli L2, więc STP nic nie blokuje),
 * dlatego wystarcza BFS po działających łączach.
 * UPROSZCZENIE: nie modelujemy tablic routingu hop-by-hop ani STP – ścieżka w drzewie jest jedyna.
 */
import type { Device, DeviceId, Link, Topology } from '../types';
import { getDevice, getIface, isL3, linkEnds, linksOf } from './network';

export interface Path {
  devices: DeviceId[];
  links: Link[];
}

function ifaceUp(topo: Topology, deviceId: DeviceId, ifaceName: string): boolean {
  return getIface(getDevice(topo, deviceId), ifaceName).status === 'up';
}

function linkUsable(topo: Topology, link: Link): boolean {
  return link.status === 'up' && ifaceUp(topo, link.a.device, link.a.iface) && ifaceUp(topo, link.b.device, link.b.iface);
}

export function findPath(topo: Topology, from: DeviceId, to: DeviceId): Path | null {
  if (from === to) return { devices: [from], links: [] };
  const prev = new Map<DeviceId, { device: DeviceId; link: Link }>();
  const queue: DeviceId[] = [from];
  const seen = new Set([from]);
  while (queue.length) {
    const cur = queue.shift()!;
    for (const link of linksOf(topo, cur)) {
      if (!linkUsable(topo, link)) continue;
      const next = linkEnds(link, cur).peer.device;
      if (seen.has(next)) continue;
      seen.add(next);
      prev.set(next, { device: cur, link });
      if (next === to) {
        const devices: DeviceId[] = [to];
        const links: Link[] = [];
        let n = to;
        while (n !== from) {
          const p = prev.get(n)!;
          links.unshift(p.link);
          devices.unshift(p.device);
          n = p.device;
        }
        return { devices, links };
      }
      // Hosty nie przekazują ruchu dalej
      const kind = getDevice(topo, next).kind;
      if (kind !== 'pc' && kind !== 'laptop' && kind !== 'printer' && kind !== 'server') queue.push(next);
    }
  }
  return null;
}

/**
 * VLAN, w którym pracuje dany koniec łącza:
 * port access/SVI → jego VLAN, host → VLAN hosta, trunk → null (zależy od ramki), routed/WAN → undefined.
 */
function endVlan(topo: Topology, deviceId: DeviceId, ifaceName: string): number | null | undefined {
  const dev = getDevice(topo, deviceId);
  const i = getIface(dev, ifaceName);
  if (i.mode === 'access' || i.mode === 'svi') return i.accessVlan;
  if (i.mode === 'host') return dev.vlan;
  if (i.mode === 'trunk') return null;
  return undefined;
}

/** Klasyfikacja łącza: access (z VLAN-em), trunk albo routed (L3, bez VLAN-u). */
export function linkKind(topo: Topology, link: Link): { kind: 'access'; vlan: number } | { kind: 'trunk'; allowed: number[] } | { kind: 'routed' } {
  const va = endVlan(topo, link.a.device, link.a.iface);
  const vb = endVlan(topo, link.b.device, link.b.iface);
  if (va === undefined || vb === undefined) return { kind: 'routed' };
  // Port access po stronie przełącznika decyduje o VLAN-ie (host „nie wie” o VLAN-ach)
  const sw = [link.a, link.b].map((e) => getIface(getDevice(topo, e.device), e.iface)).find((i) => i.mode === 'access');
  if (sw?.accessVlan !== undefined) return { kind: 'access', vlan: sw.accessVlan };
  if (va !== null) return { kind: 'access', vlan: va };
  if (vb !== null) return { kind: 'access', vlan: vb };
  const ia = getIface(getDevice(topo, link.a.device), link.a.iface);
  return { kind: 'trunk', allowed: ia.allowedVlans ?? [] };
}

/**
 * VLAN dla każdego łącza na ścieżce. Trunk „dziedziczy” VLAN od najbliższego portu access
 * w tym samym segmencie L2 (bez przechodzenia przez router).
 */
export function vlansAlongPath(topo: Topology, path: Path): (number | undefined)[] {
  const kinds = path.links.map((l) => linkKind(topo, l));
  const routes = (idx: number) => isL3(getDevice(topo, path.devices[idx]));
  // Urządzenie L2 z adresem zarządzającym (SVI, np. Vlan99 przełącznika albo AP) nadaje i odbiera w VLAN-ie tego SVI
  const mgmtVlan = (idx: number) => {
    const d = getDevice(topo, path.devices[idx]);
    return isL3(d) ? undefined : d.interfaces.find((x) => x.mode === 'svi' && x.ip)?.accessVlan;
  };
  const last = path.devices.length - 1;
  const sameSegment = (from: number, to: number) => {
    for (let j = from; j <= to; j++) if (routes(j)) return false;
    return true;
  };
  return kinds.map((k, i) => {
    if (k.kind === 'access') return k.vlan;
    if (k.kind === 'routed') return undefined;
    // Szukaj w lewo (przez urządzenia L2), potem w prawo
    for (let j = i - 1; j >= 0 && !routes(j + 1); j--) {
      const kj = kinds[j];
      if (kj.kind === 'access') return kj.vlan;
      if (kj.kind === 'routed') break;
    }
    for (let j = i + 1; j < kinds.length && !routes(j); j++) {
      const kj = kinds[j];
      if (kj.kind === 'access') return kj.vlan;
      if (kj.kind === 'routed') break;
    }
    if (sameSegment(1, i)) {
      const v = mgmtVlan(0);
      if (v !== undefined) return v;
    }
    if (sameSegment(i + 1, last - 1)) {
      const v = mgmtVlan(last);
      if (v !== undefined) return v;
    }
    return undefined;
  });
}

/**
 * Domena rozgłoszeniowa: urządzenia, do których dotrze ramka broadcast nadana przez `origin`.
 * Przełączniki L2 przepuszczają ją dalej, urządzenia L3 (SVI) ją odbierają, ale nie przekazują.
 */
export function broadcastDomain(topo: Topology, origin: DeviceId, vlan: number): DeviceId[] {
  const result: DeviceId[] = [];
  const seen = new Set([origin]);
  const queue = [origin];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const link of linksOf(topo, cur)) {
      if (!linkUsable(topo, link)) continue;
      const k = linkKind(topo, link);
      const carries = (k.kind === 'access' && k.vlan === vlan) || (k.kind === 'trunk' && k.allowed.includes(vlan));
      if (!carries) continue;
      const next = linkEnds(link, cur).peer.device;
      if (seen.has(next)) continue;
      seen.add(next);
      const d: Device = getDevice(topo, next);
      if (d.kind === 'switch' || d.kind === 'ap') queue.push(next);
      else result.push(next);
    }
  }
  return result;
}
