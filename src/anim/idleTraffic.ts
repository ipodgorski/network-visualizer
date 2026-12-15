/**
 * Ruch „idle” – losowe, ale realistyczne przepływy, żeby mapa żyła od pierwszej sekundy:
 * zapytania DNS, odnowienia Kerberos/LDAP, SMB do serwera plików, HTTPS do internetu.
 * Każde żądanie dostaje odpowiedź w drugą stronę (porty zamienione).
 */
import { buildStepPackets, type PacketSpec } from '../engine/packetBuilder';
import { getDevice, primaryIface } from '../engine/network';
import type { DeviceId, Protocol, Topology } from '../types';
import type { PacketAnimator } from './packetAnimator';

interface FlowTemplate {
  protocol: Protocol;
  to: DeviceId;
  dstIp?: string;
  port: number;
  transport: 'TCP' | 'UDP' | 'ICMP';
  weight: number;
  /** Czy gość z Wi-Fi może tak rozmawiać (ACL wpuszcza go tylko do internetu). */
  guestAllowed?: boolean;
  clientPort?: number;
}

const FLOWS: FlowTemplate[] = [
  { protocol: 'DNS', to: 'DC01', port: 53, transport: 'UDP', weight: 4 },
  { protocol: 'KERBEROS', to: 'DC01', port: 88, transport: 'TCP', weight: 1.5 },
  { protocol: 'LDAP', to: 'DC01', port: 389, transport: 'TCP', weight: 1.5 },
  { protocol: 'SMB', to: 'FS01', port: 445, transport: 'TCP', weight: 3 },
  // Odnowienie dzierżawy (T1) idzie unicastem prosto do serwera – bez relay
  { protocol: 'DHCP', to: 'DC01', port: 67, clientPort: 68, transport: 'UDP', weight: 0.4 },
  { protocol: 'HTTPS', to: 'INTERNET', dstIp: '198.51.100.24', port: 443, transport: 'TCP', weight: 4, guestAllowed: true },
  { protocol: 'DNS', to: 'INTERNET', dstIp: '9.9.9.9', port: 53, transport: 'UDP', weight: 1, guestAllowed: true },
  { protocol: 'ICMP', to: 'PRN-BIURO', port: 0, transport: 'ICMP', weight: 0.5 },
];

/** Klienci ruchu tła: wszystkie komputery i laptopy na mapie (każdy dział, także IT i Sprzedaż, oraz gość z Wi-Fi). */
export const idleClients = (topo: Topology): DeviceId[] => topo.devices.filter((d) => d.kind === 'pc' || d.kind === 'laptop').map((d) => d.id);

function pick<T extends { weight: number }>(items: T[]): T {
  const total = items.reduce((s, i) => s + i.weight, 0);
  let r = Math.random() * total;
  for (const i of items) if ((r -= i.weight) <= 0) return i;
  return items[items.length - 1];
}

const ephemeral = () => 49152 + Math.floor(Math.random() * 16383);

export function startIdleTraffic(animator: PacketAnimator, getTopo: () => Topology, intervalMs = 520, getExcluded: () => string[] = () => []): () => void {
  const spawnOne = () => {
    const topo = getTopo();
    const pool = idleClients(topo).filter((c) => !getExcluded().includes(c));
    if (pool.length === 0) return;
    const clientId = pool[Math.floor(Math.random() * pool.length)];
    const client = getDevice(topo, clientId);
    const clientIp = primaryIface(client).ip;
    if (!clientIp || clientIp.source === 'apipa') return;
    const guest = client.vlan === 40;
    const flow = pick(FLOWS.filter((f) => (guest ? f.guestAllowed : true)));
    const server = getDevice(topo, flow.to);
    const serverIp = flow.dstIp ?? primaryIface(server).ip?.address ?? '0.0.0.0';
    const cport = flow.clientPort ?? ephemeral();

    const req: PacketSpec = {
      from: clientId,
      to: flow.to,
      protocol: flow.protocol,
      transport: flow.transport,
      src: { ip: clientIp.address, port: flow.transport === 'ICMP' ? undefined : cport },
      dst: { ip: serverIp, port: flow.transport === 'ICMP' ? undefined : flow.port },
    };
    const resp: PacketSpec = { ...req, from: req.to, to: req.from, src: req.dst, dst: req.src };

    const [p] = buildStepPackets(topo, req);
    if (!p) return;
    animator.spawn(p, {
      variant: 'idle',
      onArrive: () => {
        const [r] = buildStepPackets(getTopo(), resp);
        if (r) setTimeout(() => animator.spawn(r, { variant: 'idle' }), 60 + Math.random() * 120);
      },
    });
  };

  // Kilka pakietów od razu – żeby na starcie coś się działo
  for (let i = 0; i < 3; i++) setTimeout(spawnOne, i * 150);
  const timer = setInterval(() => {
    if (!animator.isPaused && document.visibilityState === 'visible') spawnOne();
  }, intervalMs);
  return () => clearInterval(timer);
}
