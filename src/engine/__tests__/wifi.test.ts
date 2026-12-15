import { describe, expect, it } from 'vitest';
import { topology } from '../../data/topology';
import { configSnippets } from '../../data/configs';
import { buildStepPackets } from '../packetBuilder';

const ip = (id: string) => topology.devices.find((d) => d.id === id)!.interfaces[0].ip!.address;

describe('Wi-Fi: jeden punkt dostępowy, dwie sieci', () => {
  it('laptop z Wi-Fi firmowego (VLAN 70) dochodzi do DC01 i FS01 – AP i SW-CORE łączy trunk z tagiem 70', () => {
    for (const [to, dst, port] of [['DC01', '10.10.10.10', 88], ['FS01', '10.10.10.20', 445]] as const) {
      const [p] = buildStepPackets(topology, { from: 'LT-BIURO-01', to, protocol: 'SMB', transport: 'TCP', src: { ip: ip('LT-BIURO-01'), port: 50100 }, dst: { ip: dst, port } });
      expect(p.blockedAt).toBeUndefined();
      expect(p.hops.map((h) => h.link)).toEqual(['AP-LT-BIURO', 'CORE-AP', to === 'DC01' ? 'CORE-DC01' : 'CORE-FS01']);
      // Radio → AP: bez tagu, AP → SW-CORE: trunk 802.1Q z VLAN 70, za routerem L3 już VLAN serwerów bez tagu
      expect(p.hops[0].layers.dot1q).toBeUndefined();
      expect(p.hops[1].layers.dot1q?.vlan).toBe(70);
      expect(p.hops[2].layers.dot1q).toBeUndefined();
    }
  });

  it('gość z tego samego AP jedzie trunkiem w VLAN 40 i nadal zatrzymuje go ACL', () => {
    const [p] = buildStepPackets(topology, { from: 'GOSC-LAPTOP', to: 'FS01', protocol: 'SMB', transport: 'TCP', src: { ip: ip('GOSC-LAPTOP'), port: 50101 }, dst: { ip: '10.10.10.20', port: 445 } });
    expect(p.hops[1].layers.dot1q?.vlan).toBe(40);
    expect(p.blockedAt?.acl).toBe('GOSCIE-IN');
  });

  it('VLAN 70 ma bramę (SVI z helper-address do DC01), zakres DHCP i jest w konfiguracjach', () => {
    const core = topology.devices.find((d) => d.id === 'SW-CORE')!;
    const svi = core.interfaces.find((i) => i.name === 'Vlan70')!;
    expect(svi.ip?.address).toBe('10.10.70.1');
    expect(svi.helperAddress).toBe('10.10.10.10');
    expect(topology.vlans.find((v) => v.id === 70)?.dhcpScope?.dns).toEqual(['10.10.10.10']);
    expect(configSnippets['core-vlans'].code).toContain('vlan 70');
    expect(configSnippets['core-svi-helper'].code).toContain('interface Vlan70');
    expect(configSnippets['core-trunk'].code).toContain('switchport trunk allowed vlan 40,70,99');
  });

  it('każdy fragment konfiguracji wskazany przez urządzenie istnieje', () => {
    for (const d of topology.devices) for (const id of d.configRefs ?? []) expect(configSnippets[id], `${d.id} → ${id}`).toBeDefined();
  });
});
