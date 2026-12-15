import { describe, expect, it } from 'vitest';
import { idleClients } from '../../anim/idleTraffic';
import { topology } from '../../data/topology';
import { buildStepPackets } from '../packetBuilder';
import { primaryIface, getDevice } from '../network';

describe('ruch tła', () => {
  it('obejmuje komputery ze wszystkich działów, także IT, Sprzedaży i obu sieci Wi-Fi', () => {
    const vlans = new Set(idleClients(topology).map((id) => getDevice(topology, id).vlan));
    expect([...vlans].sort()).toEqual([20, 30, 40, 50, 60, 70]);
  });

  it('pakiety z IT i Sprzedaży docierają do DC01, FS01 i internetu', () => {
    for (const from of ['PC-IT-02', 'PC-SPRZED-03']) {
      const src = primaryIface(getDevice(topology, from)).ip!.address;
      for (const [to, ip, port] of [['DC01', '10.10.10.10', 53], ['FS01', '10.10.10.20', 445], ['INTERNET', '198.51.100.24', 443]] as const) {
        const [p] = buildStepPackets(topology, { from, to, protocol: 'DNS', transport: 'TCP', src: { ip: src, port: 50000 }, dst: { ip, port } });
        expect(p, `${from} → ${to}`).toBeDefined();
        expect(p.blockedAt, `${from} → ${to}`).toBeUndefined();
      }
    }
  });
});
