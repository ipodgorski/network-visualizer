import { describe, expect, it } from 'vitest';
import { topology } from '../../data/topology';
import { buildStepPackets, BROADCAST_MAC } from '../packetBuilder';
import { findPath } from '../routing';

describe('ścieżki i warstwy pakietu', () => {
  it('PC-BIURO-01 → DC01 idzie przez SW-BIURO i SW-CORE', () => {
    expect(findPath(topology, 'PC-BIURO-01', 'DC01')?.devices).toEqual(['PC-BIURO-01', 'SW-BIURO', 'SW-CORE', 'DC01']);
  });

  it('MAC zmienia się na SW-CORE, IP zostaje, TTL maleje, tag 802.1Q tylko na trunku', () => {
    const [p] = buildStepPackets(topology, {
      from: 'PC-BIURO-01', to: 'DC01', protocol: 'DNS', transport: 'UDP',
      src: { ip: '10.10.20.101', port: 51034 }, dst: { ip: '10.10.10.10', port: 53 },
    });
    const [h1, h2, h3] = p.hops;
    expect(h1.layers.ethernet.srcMac).toBe('3c:52:82:1a:20:65');
    expect(h1.layers.ethernet.dstMac).toBe('00:d0:58:aa:01:00'); // SVI Vlan20 = brama
    expect(h1.layers.dot1q).toBeUndefined();
    expect(h2.layers.dot1q).toEqual({ vlan: 20 });
    expect(h3.layers.ethernet.srcMac).toBe('00:d0:58:aa:01:00');
    expect(h3.layers.ethernet.dstMac).toBe('00:15:5d:0a:10:10');
    expect(h3.layers.ip?.src).toBe('10.10.20.101');
    expect(h1.layers.ip?.ttl).toBe(128);
    expect(h3.layers.ip?.ttl).toBe(127);
  });

  it('DC01 → FS01 w tym samym VLAN-ie jest przełączany, nie routowany', () => {
    const [p] = buildStepPackets(topology, {
      from: 'DC01', to: 'FS01', protocol: 'SMB', transport: 'TCP',
      src: { ip: '10.10.10.10', port: 50000 }, dst: { ip: '10.10.10.20', port: 445 },
    });
    expect(p.hops.every((h) => h.layers.ethernet.dstMac === '00:15:5d:0a:10:20')).toBe(true);
    expect(p.hops[1].layers.ip?.ttl).toBe(128);
  });

  it('broadcast DHCP Discover zalewa VLAN 20 i nie przechodzi przez SW-CORE', () => {
    const pkts = buildStepPackets(topology, {
      from: 'PC-BIURO-01', to: 'SW-CORE', protocol: 'DHCP', transport: 'UDP', broadcast: true,
      src: { ip: '0.0.0.0', port: 68 }, dst: { ip: '255.255.255.255', port: 67 },
    });
    const targets = pkts.map((p) => p.hops.at(-1)!.to).sort();
    expect(targets).toEqual(['PC-BIURO-02', 'PC-BIURO-03', 'PRN-BIURO', 'SW-CORE']);
    expect(pkts[0].hops[0].layers.ethernet.dstMac).toBe(BROADCAST_MAC);
  });
});

describe('NAT i ACL', () => {
  it('PAT na R1 podmienia adres źródłowy tylko po stronie internetu', () => {
    const [p] = buildStepPackets(topology, {
      from: 'PC-BIURO-02', to: 'INTERNET', protocol: 'HTTPS', transport: 'TCP',
      src: { ip: '10.10.20.102', port: 51034 }, dst: { ip: '198.51.100.24', port: 443 },
    });
    const wan = p.hops.at(-1)!;
    expect(wan.link).toBe('WAN');
    expect(wan.layers.ip?.src).toBe('203.0.113.10');
    expect(p.hops.at(-2)!.layers.ip?.src).toBe('10.10.20.102');
    expect(p.nat?.insideGlobal).toBe('203.0.113.10:51034');
    // Na WAN: MAC R1 → MAC bramy ISP, TTL po dwóch routerach (SW-CORE, R1)
    expect(wan.layers.ip?.ttl).toBe(126);
  });

  it('odpowiedź z internetu ma na WAN cel 203.0.113.10, a w LAN adres prywatny', () => {
    const [p] = buildStepPackets(topology, {
      from: 'INTERNET', to: 'PC-BIURO-02', protocol: 'HTTPS', transport: 'TCP',
      src: { ip: '198.51.100.24', port: 443 }, dst: { ip: '10.10.20.102', port: 51034 },
    });
    expect(p.hops[0].layers.ip?.dst).toBe('203.0.113.10');
    expect(p.hops[1].layers.ip?.dst).toBe('10.10.20.102');
    expect(p.hops[1].layers.natNote).toBeDefined();
  });

  it('ACL GOSCIE-IN blokuje gościa na SW-CORE, ale wpuszcza do internetu', () => {
    const [blocked] = buildStepPackets(topology, {
      from: 'GOSC-LAPTOP', to: 'FS01', protocol: 'SMB', transport: 'TCP',
      src: { ip: '10.10.40.117', port: 52211 }, dst: { ip: '10.10.10.20', port: 445 },
    });
    expect(blocked.blockedAt?.device).toBe('SW-CORE');
    expect(blocked.blockedAt?.rule).toBe('20 deny ip 10.10.40.0 0.0.0.255 10.10.0.0 0.0.255.255');
    expect(blocked.hops.at(-1)!.to).toBe('SW-CORE');

    const [ok] = buildStepPackets(topology, {
      from: 'GOSC-LAPTOP', to: 'INTERNET', protocol: 'HTTPS', transport: 'TCP',
      src: { ip: '10.10.40.117', port: 52212 }, dst: { ip: '198.51.100.24', port: 443 },
    });
    expect(ok.blockedAt).toBeUndefined();
  });
});
