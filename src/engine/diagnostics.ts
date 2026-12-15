/**
 * Silnik diagnostyki – „co by się stało naprawdę”, liczone z bieżącego stanu sieci.
 * Z tych funkcji korzysta symulowany terminal (ipconfig, ping, nslookup, tracert, net use...).
 */
import type { ActiveDirectory, Device, DeviceId, Topology } from '../types';
import { inSubnet } from './ip';
import { getDevice, getIface, linkEnds, linksOf, primaryIface, sviFor } from './network';
import { buildStepPackets } from './packetBuilder';
import { broadcastDomain, findPath } from './routing';

export const DC_IP = '10.10.10.10';

/** Tablica nazw internetowych. UPROSZCZENIE: adresy z puli dokumentacyjnej RFC 5737. */
const PUBLIC_DNS: Record<string, string> = {
  'internetbeacon.msedge.net': '13.107.4.52',
  // Microsoft 365 (adres przykładowy z puli Microsoftu – w praktyce DNS zwraca różne adresy)
  'outlook.office365.com': '52.97.146.162',
  'portal.example.com': '198.51.100.24',
  'www.example.com': '198.51.100.80',
  'example.com': '198.51.100.80',
  'dns.google': '8.8.8.8',
  'dns.quad9.net': '9.9.9.9',
};
export const PUBLIC_DNS_NAMES: Record<string, string> = { '8.8.8.8': 'dns.google', '9.9.9.9': 'dns.quad9.net' };

/** Port przełącznika, do którego podłączony jest host. */
export function accessPortOf(topo: Topology, hostId: DeviceId) {
  const l = linksOf(topo, hostId)[0];
  if (!l) return undefined;
  const peer = linkEnds(l, hostId).peer;
  return { link: l, switchId: peer.device, iface: getIface(getDevice(topo, peer.device), peer.iface) };
}

export interface HostL2 {
  /** Kabel/port działa (nie „Media disconnected”). */
  media: boolean;
  /** VLAN, w którym faktycznie pracuje port hosta. */
  vlan?: number;
  /** Czy w tej domenie rozgłoszeniowej jest brama (SVI) – inaczej host jest odcięty. */
  gatewayInL2: boolean;
}

export function hostL2(topo: Topology, hostId: DeviceId): HostL2 {
  const port = accessPortOf(topo, hostId);
  if (!port || port.link.status !== 'up' || port.iface.status !== 'up') return { media: false, gatewayInL2: false };
  const vlan = port.iface.accessVlan;
  if (vlan === undefined) return { media: true, gatewayInL2: false };
  const domain = broadcastDomain(topo, hostId, vlan);
  const gatewayInL2 = domain.some((id) => {
    const d = getDevice(topo, id);
    return d.kind === 'l3switch' && !!sviFor(d, vlan);
  });
  return { media: true, vlan, gatewayInL2 };
}

/** Urządzenie, do którego należy adres IP (adresy spoza 10.0.0.0/8 to „internet”). */
export function deviceByIp(topo: Topology, ip: string): Device | undefined {
  if (!inSubnet(ip, '10.0.0.0/8') && !inSubnet(ip, '169.254.0.0/16')) return getDevice(topo, 'INTERNET');
  return topo.devices.find((d) => d.interfaces.some((i) => i.ip?.address === ip && i.status === 'up'));
}

export type ReachResult =
  | { ok: true; ttl: number; hops: string[]; rttMs: number }
  | { ok: false; reason: 'general-failure' | 'timeout' | 'unreachable-net'; from?: string };

/**
 * Czy host dosięga adresu IP (ICMP echo + odpowiedź)?
 * Sprawdza: kabel, adres (APIPA = brak bramy), izolację VLAN, ścieżkę, ACL.
 */
export function reachIp(topo: Topology, fromId: DeviceId, dstIp: string): ReachResult {
  const from = getDevice(topo, fromId);
  const nic = primaryIface(from);
  const l2 = hostL2(topo, fromId);
  if (!l2.media || !nic.ip) return { ok: false, reason: 'general-failure' };
  const own = `${nic.ip.address}/${nic.ip.prefix}`;
  // Adres spoza podsieci VLAN-u (np. ręcznie wpisany „domowy” 192.168.1.x): nikt w tym VLAN-ie nie odpowie
  const vlanNet = topo.vlans.find((v) => v.id === l2.vlan);
  if (vlanNet && nic.ip.source !== 'apipa' && !inSubnet(nic.ip.address, vlanNet.subnet)) {
    return dstIp === nic.ip.address ? { ok: true, ttl: 128, hops: [], rttMs: 0 } : inSubnet(dstIp, own) ? { ok: false, reason: 'timeout' } : nic.ip.gateway ? { ok: false, reason: 'timeout' } : { ok: false, reason: 'general-failure' };
  }
  const sameSubnet = inSubnet(dstIp, own);
  // APIPA bez bramy: poza własną podsiecią Windows nie ma dokąd wysłać pakietu
  if (!sameSubnet && !nic.ip.gateway) return { ok: false, reason: 'general-failure' };
  if (!l2.gatewayInL2 && !sameSubnet) return { ok: false, reason: 'timeout' };

  const target = deviceByIp(topo, dstIp);
  if (!target) return { ok: false, reason: 'timeout' };
  if (target.id === fromId) return { ok: true, ttl: 128, hops: [], rttMs: 0 };
  const targetUp = target.interfaces.some((i) => i.status === 'up');
  if (!targetUp || !findPath(topo, fromId, target.id)) return { ok: false, reason: 'timeout' };

  const pk = buildStepPackets(topo, {
    from: fromId,
    to: target.id,
    protocol: 'ICMP',
    transport: 'ICMP',
    src: { ip: nic.ip.address },
    dst: { ip: dstIp },
  })[0];
  if (!pk || pk.blockedAt) return { ok: false, reason: 'unreachable-net', from: pk?.blockedAt ? sviFor(getDevice(topo, pk.blockedAt.device), l2.vlan ?? 0)?.ip?.address : undefined };
  // Odpowiedź też musi wrócić – w tej topologii ścieżka jest symetryczna
  const routers = new Set<string>();
  pk.hops.forEach((h, i) => {
    if (i > 0 && h.layers.ip && pk.hops[i - 1].layers.ip && h.layers.ip.ttl < pk.hops[i - 1].layers.ip!.ttl) routers.add(h.from);
  });
  const hopIps = [...routers].map((r) => {
    const d = getDevice(topo, r);
    const idx = pk.hops.findIndex((h) => h.to === r);
    const inLink = pk.hops[idx].link;
    const link = topo.links.find((l) => l.id === inLink)!;
    const ifName = linkEnds(link, r).self.iface;
    const ifc = getIface(d, ifName);
    if (d.kind === 'l3switch' && ifc.mode !== 'routed') return sviFor(d, l2.vlan ?? 0)?.ip?.address ?? '?';
    return ifc.ip?.address ?? '?';
  });
  const isInternet = target.kind === 'internet';
  const initial = target.kind === 'router' || target.kind === 'l3switch' ? 255 : isInternet ? 64 : 128;
  // UPROSZCZENIE: w internecie zakładamy 8 dodatkowych routerów i ~12 ms
  const ttl = initial - routers.size - (isInternet ? 8 : 0);
  if (isInternet) hopIps.push('203.0.113.9');
  return { ok: true, ttl, hops: hopIps, rttMs: isInternet ? 12 : 0 };
}

export type DnsAnswer =
  | { ok: true; server: string; serverName: string; name: string; address: string; authoritative: boolean; srv?: { target: string; port: number } }
  | { ok: false; server: string; serverName: string; name: string; error: 'nxdomain' | 'timeout' | 'no-server' };

/** Nazwy w strefie firma.local – rekordy A z adresów urządzeń. */
function zoneLookup(topo: Topology, fqdn: string): string | undefined {
  if (fqdn === 'firma.local') return DC_IP;
  const host = fqdn.replace(/\.firma\.local$/, '');
  const d = topo.devices.find((x) => x.hostname.toLowerCase() === host && x.kind !== 'internet');
  return d ? primaryIface(d).ip?.address ?? d.interfaces.find((i) => i.ip)?.ip?.address : undefined;
}

/** Zapytanie DNS tak, jak zrobiłby je host (albo do wskazanego serwera). */
export function resolve(topo: Topology, fromId: DeviceId, rawName: string, opts: { server?: string; type?: 'A' | 'SRV' } = {}): DnsAnswer {
  const from = getDevice(topo, fromId);
  const ip = primaryIface(from).ip;
  const server = opts.server ?? ip?.dns?.[0];
  const serverName = server === DC_IP ? 'dc01.firma.local' : server ? (PUBLIC_DNS_NAMES[server] ?? 'UnKnown') : 'UnKnown';
  let name = rawName.toLowerCase().replace(/\.$/, '');
  // Krótka nazwa → dopisz sufiks DNS (z DHCP: firma.local)
  if (!name.includes('.') && ip?.source !== 'apipa') name = `${name}.firma.local`;
  if (!server) return { ok: false, server: '', serverName, name, error: 'no-server' };

  const reach = reachIp(topo, fromId, server);
  if (!reach.ok) return { ok: false, server, serverName, name, error: 'timeout' };

  const isDc = server === DC_IP;
  if (isDc) {
    const dc = getDevice(topo, 'DC01');
    if (!dc.services?.find((s) => s.name === 'DNS')?.running) return { ok: false, server, serverName, name, error: 'timeout' };
    if (name.endsWith('firma.local')) {
      if (opts.type === 'SRV' || name.startsWith('_ldap._tcp')) {
        return name === '_ldap._tcp.dc._msdcs.firma.local'
          ? { ok: true, server, serverName, name, address: DC_IP, authoritative: true, srv: { target: 'dc01.firma.local', port: 389 } }
          : { ok: false, server, serverName, name, error: 'nxdomain' };
      }
      const a = zoneLookup(topo, name);
      return a ? { ok: true, server, serverName, name, address: a, authoritative: true } : { ok: false, server, serverName, name, error: 'nxdomain' };
    }
    // Nazwa zewnętrzna: DC01 pyta forwarder, więc sam musi mieć internet
    if (!reachIp(topo, 'DC01', '9.9.9.9').ok) return { ok: false, server, serverName, name, error: 'timeout' };
  }
  if (name.endsWith('firma.local')) return { ok: false, server, serverName, name, error: 'nxdomain' };
  const pub = PUBLIC_DNS[name];
  return pub ? { ok: true, server, serverName, name, address: pub, authoritative: false } : { ok: false, server, serverName, name, error: 'nxdomain' };
}

/** Czy host znajdzie kontroler domeny (DNS SRV + łączność z DC01)? */
export function canLocateDc(topo: Topology, fromId: DeviceId): boolean {
  const srv = resolve(topo, fromId, '_ldap._tcp.dc._msdcs.firma.local', { type: 'SRV' });
  return srv.ok && reachIp(topo, fromId, DC_IP).ok;
}

export type DhcpResult =
  | { ok: true; address: string; scopeVlan: number }
  | { ok: false; reason: 'media' | 'no-relay' | 'service-stopped' | 'no-scope' | 'unreachable' };

/** Próba uzyskania adresu z DHCP (ipconfig /renew). */
export function dhcpRequest(topo: Topology, hostId: DeviceId): DhcpResult {
  const l2 = hostL2(topo, hostId);
  if (!l2.media) return { ok: false, reason: 'media' };
  if (!l2.gatewayInL2 || l2.vlan === undefined) return { ok: false, reason: 'unreachable' };
  const core = getDevice(topo, 'SW-CORE');
  const svi = sviFor(core, l2.vlan);
  if (!svi?.helperAddress) return { ok: false, reason: 'no-relay' };
  if (!findPath(topo, 'SW-CORE', 'DC01')) return { ok: false, reason: 'unreachable' };
  const dc = getDevice(topo, 'DC01');
  if (dc.interfaces.every((i) => i.status !== 'up')) return { ok: false, reason: 'unreachable' };
  if (!dc.services?.find((s) => s.name === 'DHCP')?.running) return { ok: false, reason: 'service-stopped' };
  const vlan = topo.vlans.find((v) => v.id === l2.vlan);
  if (!vlan?.dhcpScope) return { ok: false, reason: 'no-scope' };
  // Rezerwacja „po MAC” – ten sam host dostaje ten sam adres
  const base = getDevice(topo, hostId);
  const known = primaryIface(base).ip;
  const prefix = vlan.subnet.split('.').slice(0, 3).join('.');
  const address = known && known.source === 'dhcp' && known.address.startsWith(prefix) ? known.address : `${prefix}.${100 + (parseInt(primaryIface(base).mac.slice(-2), 16) % 100)}`;
  return { ok: true, address, scopeVlan: vlan.id };
}

/** Czy użytkownik ma dostęp do udziału (uprawnienia udziału/NTFS przez grupy). */
export function shareAccess(ad: ActiveDirectory, sam: string, unc: string): 'ok' | 'denied' | 'not-found' {
  const share = ad.shares.find((s) => s.unc.toLowerCase() === unc.toLowerCase());
  if (!share) return 'not-found';
  const user = ad.users.find((u) => u.sam === sam);
  if (!user) return 'denied';
  return share.ntfs.some((p) => user.groups.includes(p.principal)) ? 'ok' : 'denied';
}
