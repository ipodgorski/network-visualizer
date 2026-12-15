/** Geometria mapy: kształt łączy, granice stref VLAN, podpisy urządzeń. */
import type { Device, Link, Topology, Vlan } from '../../types';
import { getDevice, primaryIface, sviFor } from '../../engine/network';

export const VIEWBOX = { x: 0, y: 0, w: 1400, h: 820 };

/** Widok dopasowany do zawartości (z marginesem na strefy VLAN i podpisy). */
export function fitViewBox(topo: Topology) {
  const xs = topo.devices.map((d) => d.layout.x);
  const ys = topo.devices.map((d) => d.layout.y);
  const x = Math.min(...xs) - 110;
  const y = Math.min(...ys) - 50;
  return { x, y, w: Math.max(...xs) + 110 - x, h: Math.max(...ys) + 105 - y };
}
export const TILE = 52;

/**
 * Topologia do narysowania w układzie pionowym: pozycje z `layout.portrait` (jeśli są).
 * Zmienia tylko współrzędne – silnik sieciowy pracuje na identyfikatorach, więc logika się nie zmienia.
 */
export function orientTopology(topo: Topology, portrait: boolean): Topology {
  if (!portrait) return topo;
  return {
    ...topo,
    devices: topo.devices.map((d) => (d.layout.portrait ? { ...d, layout: { ...d.layout, ...d.layout.portrait } } : d)),
  };
}

/** Łącze jako krzywa Béziera „pionowa” – układ warstwowy czyta się z góry na dół. */
type Pt = { x: number; y: number };

/** Punkty kontrolne krzywej: łącza między warstwami wyginamy w pionie, „boczne” (np. do serwerów) w poziomie. */
function controls(a: Pt, b: Pt): [Pt, Pt] {
  // Bardzo długie łącze w pionie (układ na telefon, drugi rząd działów): schodzi prosto
  // korytarzem między strefami i skręca dopiero tuż nad celem
  if (Math.abs(b.y - a.y) > 400) {
    const by = b.y - Math.sign(b.y - a.y) * 80;
    return [{ x: a.x, y: by }, { x: b.x, y: by }];
  }
  if (Math.abs(b.y - a.y) < 120 && Math.abs(b.x - a.x) > Math.abs(b.y - a.y)) {
    const mx = (a.x + b.x) / 2;
    return [{ x: mx, y: a.y }, { x: mx, y: b.y }];
  }
  const my = (a.y + b.y) / 2;
  return [{ x: a.x, y: my }, { x: b.x, y: my }];
}

export function linkPathD(topo: Topology, link: Link): string {
  const a = getDevice(topo, link.a.device).layout;
  const b = getDevice(topo, link.b.device).layout;
  const [c1, c2] = controls(a, b);
  return `M ${a.x} ${a.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${b.x} ${b.y}`;
}

/**
 * Miejsce etykiety przepustowości: punkt krzywej przesunięty w stronę urządzenia niższej warstwy,
 * żeby nie nachodził na podpisy pod kafelkiem wyższego urządzenia.
 */
export function linkLabelPoint(topo: Topology, link: Link): Pt {
  const a = getDevice(topo, link.a.device).layout;
  const b = getDevice(topo, link.b.device).layout;
  const [c1, c2] = controls(a, b);
  const t = 0.6;
  const u = 1 - t;
  return {
    x: u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x,
    y: u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y,
  };
}

export function bandwidthLabel(link: Link): string {
  const bw = link.bandwidthMbps;
  if (typeof bw === 'object') return `${bw.down}/${bw.up} Mb/s`;
  return bw >= 1000 ? `${bw / 1000} Gb/s` : `${bw} Mb/s`;
}

/** Prostokąt strefy VLAN obejmujący urządzenia narysowane w tej strefie. */
/** `padTop` – miejsce na nazwę VLAN nad kafelkami (w układzie pionowym większe, bo strefy są wąskie). */
export function zoneBounds(topo: Topology, vlan: Vlan, padTop = 62) {
  const ds = topo.devices.filter((d) => d.layout.zone === vlan.id);
  if (ds.length === 0) return null;
  const xs = ds.map((d) => d.layout.x);
  const ys = ds.map((d) => d.layout.y);
  const padX = 70;
  const x = Math.min(...xs) - padX;
  const y = Math.min(...ys) - padTop;
  return { x, y, w: Math.max(...xs) + padX - x, h: Math.max(...ys) + 78 - y };
}

export type SublabelTone = 'normal' | 'warn' | 'error';

/** Druga linia podpisu pod urządzeniem – najważniejszy adres. */
export function deviceSublabel(topo: Topology, d: Device): { text: string; tone: SublabelTone } {
  switch (d.kind) {
    case 'internet':
      return { text: '', tone: 'normal' };
    case 'router':
      return { text: topo.publicIp, tone: 'normal' };
    case 'l3switch':
      return { text: 'SVI: ' + d.interfaces.filter((i) => i.mode === 'svi').map((i) => i.accessVlan).join('/'), tone: 'normal' };
    case 'switch':
      return { text: sviFor(d, 99)?.ip?.address ?? '', tone: 'normal' };
    case 'ap':
      return { text: 'SSID Firma-Goscie', tone: 'normal' };
    default: {
      const ip = primaryIface(d).ip;
      if (!ip) return { text: '0.0.0.0', tone: 'error' };
      if (ip.source === 'apipa') return { text: ip.address, tone: 'warn' };
      return { text: ip.address, tone: 'normal' };
    }
  }
}
