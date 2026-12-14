import { describe, expect, it } from 'vitest';
import { loadProfiles, defaultLoadLevels } from '../../data/loadProfiles';
import { topology } from '../../data/topology';
import { computeLoad, findBottlenecks } from '../load';
import { deriveTopology } from '../network';
import { reachability } from '../reachability';

describe('obciążenie', () => {
  it('domyślnie żadne łącze nie jest wąskim gardłem', () => {
    const loads = computeLoad(topology, loadProfiles, defaultLoadLevels);
    expect(findBottlenecks(topology, loads, loadProfiles)).toHaveLength(0);
  });

  it('wideokonferencje zapychają upload WAN (50 Mb/s), a przyczyną jest wideo', () => {
    const loads = computeLoad(topology, loadProfiles, { ...defaultLoadLevels, video: 22 });
    const [b] = findBottlenecks(topology, loads, loadProfiles);
    expect(b.load.link.id).toBe('WAN');
    expect(b.dir).toBe('ba'); // R1 → ISP = upload
    expect(b.cause.id).toBe('video');
  });

  it('aktualizacje zapychają download WAN', () => {
    const loads = computeLoad(topology, loadProfiles, { ...defaultLoadLevels, updates: 30 });
    const [b] = findBottlenecks(topology, loads, loadProfiles);
    expect(b.dir).toBe('ab');
    expect(b.cause.id).toBe('updates');
  });
});

describe('tryb awarii', () => {
  it('wyłączony DC01: internet „działa częściowo”, bo nie ma DNS', () => {
    const cur = deriveTopology(topology, [{ type: 'deviceDown', device: 'DC01' }]);
    const [pc] = reachability(topology, cur, ['PC-BIURO-01']);
    const net = pc.services.find((s) => s.key === 'internet')!;
    expect(net.ok).toBe(false);
    expect(net.degraded).toBe(true);
  });

  it('przecięty trunk do SW-BIURO odcina biuro, ale nie księgowość', () => {
    const cur = deriveTopology(topology, [{ type: 'linkDown', link: 'CORE-BIURO' }]);
    const [biuro, ksieg] = reachability(topology, cur, ['PC-BIURO-01', 'PC-KSIEG-01']);
    expect(biuro.services.every((s) => !s.ok)).toBe(true);
    expect(biuro.services[0].reason?.pl).toContain('przecięte łącze SW-CORE ↔ SW-BIURO');
    expect(ksieg.services.every((s) => s.ok)).toBe(true);
  });
});
