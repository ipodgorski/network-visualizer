/**
 * Model obciążenia łączy.
 * Każdy profil ruchu (suwak) generuje przepływy klient ↔ cel; przepływ dodaje swoje Mb/s
 * do każdego łącza na ścieżce, osobno dla obu kierunków. Wykorzystanie = ruch / przepustowość.
 * UPROSZCZENIE: brak TCP/kolejkowania – pokazujemy żądany ruch, nie to, co faktycznie się przeciśnie.
 */
import { clientGroups } from '../data/loadProfiles';
import type { DeviceId, Link, LinkId, LoadProfile, LocalizedText, Topology } from '../types';
import { getDevice } from './network';
import { findPath } from './routing';

export type Direction = 'ab' | 'ba';

export interface LinkLoad {
  link: Link;
  /** Mb/s w kierunku a → b i b → a. */
  mbps: Record<Direction, number>;
  capacity: Record<Direction, number>;
  /** Udział poszczególnych profili w ruchu (do wyjaśnienia przyczyny). */
  byProfile: Record<Direction, Partial<Record<LoadProfile['id'], number>>>;
  /** Wykorzystanie w bardziej obciążonym kierunku (0..∞). */
  utilization: number;
  worstDir: Direction;
}

export function linkCapacity(link: Link): Record<Direction, number> {
  const bw = link.bandwidthMbps;
  if (typeof bw === 'number') return { ab: bw, ba: bw };
  // Łącze WAN: strona `a` to ISP, więc a → b = pobieranie, b → a = wysyłanie
  return { ab: bw.down, ba: bw.up };
}

export function computeLoad(topo: Topology, profiles: LoadProfile[], levels: Record<string, number>): Map<LinkId, LinkLoad> {
  const out = new Map<LinkId, LinkLoad>();
  for (const link of topo.links) {
    out.set(link.id, {
      link,
      mbps: { ab: 0, ba: 0 },
      capacity: linkCapacity(link),
      byProfile: { ab: {}, ba: {} },
      utilization: 0,
      worstDir: 'ab',
    });
  }

  const add = (from: DeviceId, to: DeviceId, mbps: number, profile: LoadProfile['id']) => {
    if (mbps <= 0) return;
    const path = findPath(topo, from, to);
    if (!path) return; // awaria – ruch nie płynie
    path.links.forEach((l, i) => {
      const dir: Direction = l.a.device === path.devices[i] ? 'ab' : 'ba';
      const ll = out.get(l.id)!;
      ll.mbps[dir] += mbps;
      ll.byProfile[dir][profile] = (ll.byProfile[dir][profile] ?? 0) + mbps;
    });
  };

  for (const p of profiles) {
    const level = levels[p.id] ?? 0;
    if (!level) continue;
    for (const f of p.flows) {
      const sources = f.from === 'all' || f.from === 'domain' ? clientGroups[f.from] : [{ device: f.from, share: 1 }];
      for (const s of sources) {
        add(s.device, f.to, f.upMbps * level * s.share, p.id);
        add(f.to, s.device, f.downMbps * level * s.share, p.id);
      }
    }
  }

  for (const ll of out.values()) {
    const ua = ll.mbps.ab / ll.capacity.ab;
    const ub = ll.mbps.ba / ll.capacity.ba;
    ll.utilization = Math.max(ua, ub);
    ll.worstDir = ua >= ub ? 'ab' : 'ba';
  }
  return out;
}

export interface Bottleneck {
  load: LinkLoad;
  dir: Direction;
  cause: LoadProfile;
  causeMbps: number;
  /** Opis kierunku, np. „upload (R1 → ISP)”. */
  directionLabel: LocalizedText;
}

/** Łącza obciążone w ≥ 90% – posortowane od najgorszego, z główną przyczyną. */
export function findBottlenecks(topo: Topology, loads: Map<LinkId, LinkLoad>, profiles: LoadProfile[], threshold = 0.9): Bottleneck[] {
  return [...loads.values()]
    .filter((l) => l.utilization >= threshold)
    .sort((x, y) => y.utilization - x.utilization)
    .map((l) => {
      const dir = l.worstDir;
      const [causeId, causeMbps] = Object.entries(l.byProfile[dir]).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0] as [LoadProfile['id'], number];
      const from = getDevice(topo, dir === 'ab' ? l.link.a.device : l.link.b.device).hostname;
      const to = getDevice(topo, dir === 'ab' ? l.link.b.device : l.link.a.device).hostname;
      const wan = typeof l.link.bandwidthMbps === 'object';
      const directionLabel: LocalizedText = wan
        ? dir === 'ab'
          ? { pl: `pobieranie ${l.capacity.ab} Mb/s (${from} → ${to})`, en: `download ${l.capacity.ab} Mb/s (${from} → ${to})` }
          : { pl: `wysyłanie ${l.capacity.ba} Mb/s (${from} → ${to})`, en: `upload ${l.capacity.ba} Mb/s (${from} → ${to})` }
        : { pl: `${from} → ${to}`, en: `${from} → ${to}` };
      return { load: l, dir, cause: profiles.find((p) => p.id === causeId)!, causeMbps, directionLabel };
    });
}

/** Kolor łącza wg wykorzystania: zielony → żółty → czerwony. */
export function loadColor(u: number): string {
  if (u >= 0.9) return '#ef4444';
  if (u >= 0.75) return '#f97316';
  if (u >= 0.5) return '#facc15';
  return '#22c55e';
}
