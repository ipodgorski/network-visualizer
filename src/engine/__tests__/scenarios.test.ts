import { describe, expect, it } from 'vitest';
import { scenarios } from '../../data/scenarios';
import { topology } from '../../data/topology';
import { buildStepPackets } from '../packetBuilder';
import type { Packet } from '../../types';

const sc = (id: string) => scenarios.find((s) => s.id === id)!;
const packetsOf = (scId: string, stepId: string): Packet[] => {
  const step = sc(scId).steps.find((s) => s.id === stepId)!;
  return buildStepPackets(topology, step);
};
const main = (scId: string, stepId: string) => packetsOf(scId, stepId)[0];

describe('scenariusze – spójność', () => {
  it('unikalne id scenariuszy i kroków, każdy krok ma tytuł i opis w obu językach', () => {
    const ids = scenarios.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining(['print-job', 'account-lockout', 'wifi-8021x', 'arp-gateway']));
    for (const s of scenarios) {
      const stepIds = s.steps.map((st) => st.id);
      expect(new Set(stepIds).size, s.id).toBe(stepIds.length);
      for (const st of s.steps) {
        for (const txt of [st.title, st.explanation, st.app.summary, ...(st.simple ? [st.simple] : [])]) {
          expect(txt.pl.trim(), `${s.id}/${st.id}`).not.toBe('');
          expect(txt.en.trim(), `${s.id}/${st.id}`).not.toBe('');
        }
      }
    }
  });

  it('każdy krok każdego scenariusza da się „przejechać” po mapie (jest trasa i pakiet dochodzi do celu)', () => {
    for (const s of scenarios) {
      for (const st of s.steps) {
        const [p] = buildStepPackets(topology, st);
        expect(p, `${s.id}/${st.id}`).toBeDefined();
        expect(p.hops.length, `${s.id}/${st.id}`).toBeGreaterThan(0);
        // Jedyny zamierzony blok to próba gościa do serwera w scenariuszu z ACL
        if (!(s.id === 'guest-acl' && st.id === 'syn-blocked')) {
          expect(p.blockedAt, `${s.id}/${st.id}`).toBeUndefined();
          expect(p.hops[p.hops.length - 1].to, `${s.id}/${st.id}`).toBe(st.to);
        }
      }
    }
  });
});

describe('scenariusz: logowanie do Wi-Fi (802.1X)', () => {
  it('ramki EAPOL żyją tylko na łączu radiowym – bez IP i bez tagu', () => {
    for (const id of ['eap-id-req', 'eap-id', 'mschap', 'eap-success', 'key-1', 'key-2']) {
      const p = main('wifi-8021x', id);
      expect(p.hops.map((h) => h.link)).toEqual(['AP-LT-BIURO']);
      const L = p.hops[0].layers;
      expect(L.ethernet.etherType).toBe('EAPOL');
      expect(L.ip).toBeUndefined();
      expect(L.dot1q).toBeUndefined();
    }
    expect(main('wifi-8021x', 'eap-id-req').hops[0].layers.ethernet).toMatchObject({ srcMac: '00:3a:7d:40:00:03', dstMac: '8c:8d:28:4b:70:21' });
  });

  it('RADIUS idzie z adresu zarządzającego AP w natywnym VLAN 99 (bez tagu) i jest routowany do DC01', () => {
    const p = main('wifi-8021x', 'radius-req');
    expect(p.hops.map((h) => h.link)).toEqual(['CORE-AP', 'CORE-DC01']);
    expect(p.hops[0].layers.dot1q).toBeUndefined(); // natywny VLAN 99
    expect(p.hops[0].layers.ethernet).toMatchObject({ srcMac: '00:3a:7d:40:00:01', dstMac: '00:d0:58:aa:01:00' });
    expect(p.hops[0].layers.ip).toMatchObject({ src: '10.10.99.40', dst: '10.10.10.10' });
    expect(p.hops[1].layers.ethernet.srcMac).toBe('00:d0:58:aa:01:00');
    expect(p.hops[1].layers.ip!.ttl).toBe(254); // IOS startuje z 255, SW-CORE zmniejsza o 1
    const back = main('wifi-8021x', 'radius-accept');
    expect(back.hops.map((h) => h.link)).toEqual(['CORE-DC01', 'CORE-AP']);
    expect(back.hops[1].layers.dot1q).toBeUndefined();
    expect(back.hops[1].layers.ethernet.dstMac).toBe('00:3a:7d:40:00:01');
  });

  it('dopiero po logowaniu DHCP Discover idzie trunkiem z tagiem VLAN 70', () => {
    const p = main('wifi-8021x', 'dhcp');
    expect(p.hops.map((h) => h.link)).toEqual(['AP-LT-BIURO', 'CORE-AP']);
    expect(p.hops[1].layers.dot1q?.vlan).toBe(70);
    expect(p.hops[1].layers.ethernet.dstMac).toBe('ff:ff:ff:ff:ff:ff');
  });
});

describe('scenariusz: ARP i brama', () => {
  it('ARP do bramy zalewa VLAN 20 (inne komputery i drukarka też słyszą)', () => {
    const ps = packetsOf('arp-gateway', 'arp-gw');
    const reached = new Set(ps.map((p) => p.hops[p.hops.length - 1].to));
    expect(reached).toEqual(new Set(['SW-CORE', 'PC-BIURO-02', 'PC-BIURO-03', 'PRN-BIURO']));
    for (const p of ps) expect(p.hops[0].layers.ethernet).toMatchObject({ dstMac: 'ff:ff:ff:ff:ff:ff', etherType: 'ARP' });
  });

  it('ARP z bramy w VLAN 10 dostają oba serwery', () => {
    const ps = packetsOf('arp-gateway', 'arp-fs');
    expect(new Set(ps.map((p) => p.hops[p.hops.length - 1].to))).toEqual(new Set(['FS01', 'DC01']));
    expect(ps[0].hops[0].layers.ethernet.srcMac).toBe('00:d0:58:aa:01:00');
  });

  it('pierwszy ping kończy się na bramie: IP celu = FS01, MAC celu = brama', () => {
    const p = main('arp-gateway', 'ping-1');
    expect(p.hops.map((h) => h.link)).toEqual(['BIURO-PC01', 'CORE-BIURO']);
    const L = p.hops[0].layers;
    expect(L.ip!.dst).toBe('10.10.10.20');
    expect(L.ethernet.dstMac).toBe('00:d0:58:aa:01:00');
  });

  it('odpowiedź z FS01 ma TTL 127 (128 − 1 na SW-CORE)', () => {
    const p = main('arp-gateway', 'pong');
    expect(p.hops[p.hops.length - 1].layers.ip!.ttl).toBe(127);
  });

  it('ARP do drukarki nie wychodzi poza przełącznik Biura', () => {
    const p = main('arp-gateway', 'arp-prn-r');
    expect(p.hops.map((h) => h.link)).toEqual(['BIURO-PRN', 'BIURO-PC01']);
  });
});

describe('scenariusz: wydruk i blokada konta', () => {
  it('wydruk idzie PC → FS01 → drukarka, a RAW 9100 jest routowany z VLAN 10 do VLAN 20', () => {
    expect(main('print-job', 'job').hops.at(-1)!.to).toBe('FS01');
    const raw = main('print-job', 'raw');
    expect(raw.hops.map((h) => h.link)).toEqual(['CORE-FS01', 'CORE-BIURO', 'BIURO-PRN']);
    expect(raw.hops[1].layers.dot1q?.vlan).toBe(20);
    expect(raw.hops[2].layers.ethernet.dstMac).toBe('00:80:77:4e:20:fa');
    expect(raw.hops[0].layers.transport).toMatchObject({ kind: 'TCP', dstPort: 9100 });
  });

  it('odblokowanie konta idzie z komputera IT do DC01 po LDAP 389', () => {
    const p = main('account-lockout', 'unlock');
    expect(p.hops[0].from).toBe('PC-IT-01');
    expect(p.hops.at(-1)!.to).toBe('DC01');
    expect(p.hops[0].layers.transport?.dstPort).toBe(389);
  });
});
