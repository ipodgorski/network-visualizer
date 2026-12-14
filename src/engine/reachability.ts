/**
 * Tryb awarii: kto traci dostęp do czego i dlaczego.
 * Dla każdego klienta sprawdzamy kluczowe zależności: bramę, DNS/AD (DC01), pliki (FS01), internet.
 * Ważna lekcja help desku: gdy padnie DC01, „nie działa internet”, choć łącze jest – bo nie działa DNS.
 */
import type { DeviceId, LocalizedText, Topology } from '../types';
import { getDevice, primaryIface } from './network';
import { findPath } from './routing';

export type ServiceKey = 'gateway' | 'dns' | 'files' | 'internet';

export interface ServiceStatus {
  key: ServiceKey;
  ok: boolean;
  /** true = działa częściowo (np. internet po IP tak, po nazwie nie). */
  degraded?: boolean;
  reason?: LocalizedText;
}

export interface HostReachability {
  device: DeviceId;
  services: ServiceStatus[];
}

/** Pierwszy element (łącze/urządzenie), który przerywa ścieżkę w bazowej topologii. */
function breakPoint(base: Topology, cur: Topology, from: DeviceId, to: DeviceId): LocalizedText {
  const path = findPath(base, from, to);
  if (!path) return { pl: 'brak ścieżki', en: 'no path' };
  for (let i = 0; i < path.links.length; i++) {
    const next = path.devices[i + 1];
    const nextDev = getDevice(cur, next);
    if (nextDev.interfaces.every((x) => x.status === 'down')) {
      return { pl: `urządzenie ${nextDev.hostname} jest wyłączone`, en: `device ${nextDev.hostname} is powered off` };
    }
    const l = cur.links.find((x) => x.id === path.links[i].id)!;
    if (l.status === 'down') {
      const a = getDevice(cur, l.a.device).hostname;
      const b = getDevice(cur, l.b.device).hostname;
      return { pl: `przecięte łącze ${a} ↔ ${b}`, en: `cut link ${a} ↔ ${b}` };
    }
  }
  return { pl: 'brak ścieżki', en: 'no path' };
}

export function reachability(base: Topology, cur: Topology, clients: DeviceId[]): HostReachability[] {
  const isOff = (id: DeviceId) => getDevice(cur, id).interfaces.every((i) => i.status === 'down');

  return clients.map((id) => {
    const dev = getDevice(cur, id);
    const guest = dev.vlan === 40;
    const reach = (to: DeviceId) => !!findPath(cur, id, to);
    const why = (to: DeviceId) => breakPoint(base, cur, id, to);
    const services: ServiceStatus[] = [];

    if (isOff(id)) {
      return {
        device: id,
        services: (['gateway', 'dns', 'files', 'internet'] as ServiceKey[]).map((key) => ({ key, ok: false, reason: { pl: 'komputer jest wyłączony', en: 'the computer is off' } })),
      };
    }

    const gwOk = reach('SW-CORE');
    services.push({ key: 'gateway', ok: gwOk, reason: gwOk ? undefined : why('SW-CORE') });

    // DNS: gość używa publicznego 9.9.9.9 (przez internet), komputer domenowy – DC01
    const dnsIsDc = primaryIface(dev).ip?.dns?.includes('10.10.10.10') ?? !guest;
    const dnsTarget = dnsIsDc ? 'DC01' : 'INTERNET';
    const dnsOk = reach(dnsTarget);
    services.push({ key: 'dns', ok: dnsOk, reason: dnsOk ? undefined : why(dnsTarget) });

    if (!guest) {
      const filesOk = reach('FS01');
      const filesReason = !filesOk
        ? why('FS01')
        : !dnsOk
          ? { pl: 'po nazwie \\\\FS01 nie (DNS), po IP \\\\10.10.10.20 tak – i bez Kerberosa (NTLM lub odmowa)', en: 'not by name \\\\FS01 (DNS), by IP \\\\10.10.10.20 yes – without Kerberos (NTLM or denied)' }
          : undefined;
      services.push({ key: 'files', ok: filesOk && dnsOk, degraded: filesOk && !dnsOk, reason: filesReason });
    }

    const netOk = reach('INTERNET');
    services.push({
      key: 'internet',
      ok: netOk && dnsOk,
      degraded: netOk && !dnsOk,
      reason: !netOk ? why('INTERNET') : !dnsOk ? { pl: 'łącze działa, ale nazwy się nie rozwiązują – DNS (DC01) jest niedostępny', en: 'the link works but names do not resolve – DNS (DC01) is unreachable' } : undefined,
    });

    return { device: id, services };
  });
}
