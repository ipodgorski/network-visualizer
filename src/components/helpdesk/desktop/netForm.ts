/**
 * Formularz ustawień IPv4 (Ustawienia → Sieć oraz klasyczne okno „Protokół internetowy w wersji 4”).
 * Wspólna walidacja i zamiana zmian na akcje sprawdzane przez tryb Help Desk.
 */
import type { DesktopState } from '../../../engine/desktop';

export const isIp = (v: string) => /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(v) && v.split('.').every((n) => +n <= 255);

export interface NetForm {
  mode: 'dhcp' | 'static';
  ip: string;
  mask: string;
  gw: string;
  dnsMode: 'auto' | 'manual';
  dns1: string;
  dns2: string;
}

/** Stan formularza z bieżących ustawień karty. */
export function initialForm(d: DesktopState, dnsManual: boolean): NetForm {
  const n = d.net;
  return {
    mode: n.mode === 'static' ? 'static' : 'dhcp',
    ip: n.mode === 'static' ? (n.ip ?? '') : '',
    mask: n.mask && n.mode !== 'apipa' ? n.mask : '255.255.255.0',
    gw: n.mode === 'static' ? (n.gateway ?? '') : '',
    dnsMode: dnsManual ? 'manual' : 'auto',
    dns1: dnsManual ? (n.dns[0] ?? '') : '',
    dns2: dnsManual ? (n.dns[1] ?? '') : '',
  };
}

/** Akcje wynikające z formularza albo null, gdy adresy są błędne. Przy ręcznym IP DNS też jest ręczny. */
export function netActions(d: DesktopState, f: NetForm, dnsManual: boolean): string[] | null {
  const n = d.net;
  const dnsM = f.mode === 'static' ? 'manual' : f.dnsMode;
  const dnsList = [f.dns1, f.dns2].map((v) => v.trim()).filter(Boolean);
  const toCheck = [...(f.mode === 'static' ? [f.ip, f.mask, ...(f.gw ? [f.gw] : [])] : []), ...(dnsM === 'manual' ? dnsList : [])];
  if (toCheck.some((v) => !isIp(v.trim())) || (dnsM === 'manual' && !dnsList.length) || (f.mode === 'static' && !f.ip)) return null;
  const acts: string[] = [];
  if (f.mode === 'dhcp' && n.mode === 'static') acts.push(`net.dhcp:${d.host}`);
  if (f.mode === 'static' && (n.mode !== 'static' || f.ip !== n.ip || f.gw !== (n.gateway ?? ''))) acts.push(`net.static:${d.host}:${f.ip.trim()}`);
  if (dnsM === 'auto' && dnsManual) acts.push(`net.dnsauto:${d.host}`);
  if (dnsM === 'manual' && dnsList.join(',') !== n.dns.join(',')) acts.push(`net.dns:${d.host}:${dnsList.join(',')}`);
  return acts;
}
