/**
 * Zapytania o topologię i budowanie „bieżącego stanu sieci”.
 * Stan = topologia bazowa + awarie (Fault) + skutki kroków scenariusza (SideEffect).
 * Dzięki temu panel urządzenia, terminal i pakiety zawsze pokazują to samo.
 */
import type { Device, DeviceId, Fault, Link, NetInterface, SideEffect, Topology } from '../types';

export const L3_KINDS = new Set(['router', 'l3switch', 'internet']);

export function isL3(device: Device): boolean {
  return L3_KINDS.has(device.kind);
}

export function getDevice(topo: Topology, id: DeviceId): Device {
  const d = topo.devices.find((x) => x.id === id);
  if (!d) throw new Error(`Nieznane urządzenie: ${id}`);
  return d;
}

export function getIface(device: Device, name: string): NetInterface {
  const i = device.interfaces.find((x) => x.name === name);
  if (!i) throw new Error(`Brak interfejsu ${name} na ${device.id}`);
  return i;
}

/** Główny interfejs hosta (pierwszy z adresem lub pierwszy w ogóle). */
export function primaryIface(device: Device): NetInterface {
  return device.interfaces.find((i) => i.mode === 'host') ?? device.interfaces[0];
}

export function linksOf(topo: Topology, id: DeviceId): Link[] {
  return topo.links.filter((l) => l.a.device === id || l.b.device === id);
}

/** Koniec łącza po stronie `id` i po stronie sąsiada. */
export function linkEnds(link: Link, id: DeviceId) {
  return link.a.device === id ? { self: link.a, peer: link.b } : { self: link.b, peer: link.a };
}

/** Interfejs SVI przełącznika L3 dla danego VLAN-u. */
export function sviFor(device: Device, vlan: number): NetInterface | undefined {
  return device.interfaces.find((i) => i.mode === 'svi' && i.accessVlan === vlan);
}

/** Czy urządzenie i jego łącza są „żywe”. */
export function isDeviceUp(topo: Topology, id: DeviceId, faults: Fault[] = []): boolean {
  void topo;
  return !faults.some((f) => f.type === 'deviceDown' && f.device === id);
}

/**
 * Zwraca nową topologię z nałożonymi awariami i skutkami kroków.
 * Oryginał z data/topology.ts nigdy nie jest modyfikowany.
 */
export function deriveTopology(base: Topology, faults: Fault[] = [], effects: SideEffect[] = []): Topology {
  const topo: Topology = structuredClone(base);
  const dev = (id: DeviceId) => topo.devices.find((d) => d.id === id);

  for (const f of faults) {
    switch (f.type) {
      case 'noIp': {
        const d = dev(f.device);
        if (d) primaryIface(d).ip = undefined;
        break;
      }
      case 'apipa': {
        const d = dev(f.device);
        if (d) {
          const mac = primaryIface(d).mac.split(':');
          // UPROSZCZENIE: Windows losuje adres APIPA; tu wyliczamy go deterministycznie z MAC.
          const ip = `169.254.${parseInt(mac[4], 16)}.${Math.max(1, parseInt(mac[5], 16))}`;
          primaryIface(d).ip = { address: ip, prefix: 16, source: 'apipa' };
        }
        break;
      }
      case 'setDns': {
        const d = dev(f.device);
        const ip = d && primaryIface(d).ip;
        if (ip) ip.dns = f.dns;
        break;
      }
      case 'serviceStopped': {
        const d = dev(f.device);
        const s = d?.services?.find((x) => x.name === f.service);
        if (s) s.running = false;
        // Usługa lokalna stacji (np. Spooler) – stacje nie mają listy usług w topologii
        else if (d) d.services = [...(d.services ?? []), { name: f.service, port: 0, transport: 'TCP', running: false }];
        break;
      }
      case 'removeHelper': {
        const i = dev(f.device)?.interfaces.find((x) => x.name === f.iface);
        if (i) i.helperAddress = undefined;
        break;
      }
      case 'wrongAccessVlan': {
        const i = dev(f.device)?.interfaces.find((x) => x.name === f.iface);
        if (i) i.accessVlan = f.vlan;
        break;
      }
      case 'errDisabled': {
        const i = dev(f.device)?.interfaces.find((x) => x.name === f.iface);
        if (i) i.status = 'err-disabled';
        break;
      }
      case 'linkDown': {
        const l = topo.links.find((x) => x.id === f.link);
        if (l) l.status = 'down';
        break;
      }
      case 'deviceDown': {
        const d = dev(f.device);
        if (d) d.interfaces.forEach((i) => (i.status = 'down'));
        topo.links.forEach((l) => {
          if (l.a.device === f.device || l.b.device === f.device) l.status = 'down';
        });
        break;
      }
      case 'setIp': {
        const d = dev(f.device);
        if (d) primaryIface(d).ip = { ...f.ip, source: 'static' };
        break;
      }
      case 'diskFull': {
        const d = dev(f.device);
        if (d) d.diskFreeGb = 0.3;
        break;
      }
      case 'trustBroken': {
        const d = dev(f.device);
        if (d) d.trustBroken = true;
        break;
      }
      // Awarie AD (grupy, blokada, hasło, OU) obsługuje engine/ad.ts – nie zmieniają topologii.
      default:
        break;
    }
  }

  for (const e of effects) {
    if (e.type === 'assignIp') {
      const d = dev(e.device);
      if (d) primaryIface(d).ip = { ...e.ip };
    }
  }
  return topo;
}
