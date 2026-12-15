import { describe, expect, it } from 'vitest';
import { topology } from '../../../data/topology';
import { outsideLinks, outsideNodes } from '../../../data/outside';
import { tickets } from '../../../data/tickets';
import { orientTopology, zoneBounds } from '../geometry';

type Box = { id: string; x: number; y: number; w: number; h: number };
const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('układ mapy', () => {
  it.each([false, true])('strefy (VLAN-y, chmura, dom) nie nachodzą na siebie – układ pionowy: %s', (portrait) => {
    const t = orientTopology(topology, portrait);
    const boxes: Box[] = [
      ...t.vlans.flatMap((v) => {
        const b = zoneBounds(t, v, portrait ? 76 : 62, portrait);
        return b ? [{ id: `VLAN ${v.id}`, ...b }] : [];
      }),
      ...outsideNodes.map((n) => {
        const p = portrait ? n.layout.portrait : n.layout;
        return { id: n.id, x: p.x - 150, y: p.y - 62, w: 300, h: 154 };
      }),
    ];
    const clashes = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => overlap(a, b)).map((b) => `${a.id} × ${b.id}`));
    expect(clashes).toEqual([]);
  });

  it('linie „poza firmą” prowadzą do istniejących urządzeń, a panele do istniejących zgłoszeń', () => {
    const ids = new Set(topology.devices.map((d) => d.id));
    for (const l of outsideLinks) expect(ids.has(l.to), l.id).toBe(true);
    const ticketIds = new Set(tickets.map((t) => t.id));
    for (const id of ['mfa-new-phone', 'vpn-home']) expect(ticketIds.has(id), id).toBe(true);
  });
});
