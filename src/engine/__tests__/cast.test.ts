import { describe, expect, it } from 'vitest';
import { tickets } from '../../data/tickets';
import { topology } from '../../data/topology';
import { castCandidates, castPerson, castTicket } from '../cast';

const stem = (w: string) => w.slice(0, Math.max(4, w.length - 2));

describe('losowanie obsady zgłoszeń', () => {
  const cast = tickets.filter((t) => t.cast);

  it('kilka zgłoszeń ma losowaną obsadę i każde ma więcej niż jedną osobę do wyboru', () => {
    expect(cast.length).toBeGreaterThanOrEqual(8);
    for (const t of cast) expect(castCandidates(t).length, t.id).toBeGreaterThan(1);
  });

  it('po podmianie nie zostaje ślad po oryginalnej osobie ani jej komputerze', () => {
    for (const t of cast) {
      const from = castPerson(t.reporter.user)!;
      for (const sam of castCandidates(t).filter((x) => x !== t.reporter.user)) {
        const c = castTicket(t, sam);
        const json = JSON.stringify(c);
        const to = castPerson(sam)!;
        expect(c.reporter.user, t.id).toBe(sam);
        expect(c.reporter.device, t.id).toBe(to.device);
        for (const bad of [from.sam, from.device, stem(from.first), stem(from.last)]) expect(json.includes(bad), `${t.id} → ${sam}: zostało „${bad}”`).toBe(false);
      }
    }
  });

  it('urządzenia w awariach po podmianie istnieją w sieci', () => {
    const ids = new Set(topology.devices.map((d) => d.id));
    for (const t of cast)
      for (const sam of castCandidates(t)) {
        const c = castTicket(t, sam);
        for (const v of c.variants) for (const f of v.faults) if ('device' in f) expect(ids.has(f.device), `${t.id}/${sam}: ${f.device}`).toBe(true);
      }
  });

  it('ta sama para zwraca ten sam obiekt (stabilność dla Reacta)', () => {
    const t = cast[0];
    const sam = castCandidates(t).find((x) => x !== t.reporter.user)!;
    expect(castTicket(t, sam)).toBe(castTicket(t, sam));
  });
});

describe('podmiana działu', () => {
  it('ścieżka udziału i dział zmieniają się razem, a „Microsoft Office” zostaje', () => {
    const t = tickets.find((x) => x.id === 'disk-full')!;
    const toSales = castCandidates(t).find((s) => castPerson(s)!.dept.ou === 'OU=Sprzedaz')!;
    const json = JSON.stringify(castTicket(t, toSales));
    expect(json).toContain('FS01\\\\Sprzedaz');
    expect(json).not.toContain('FS01\\\\Biuro');
    const sw = tickets.find((x) => x.id === 'install-software')!;
    const other = castCandidates(sw).find((s) => castPerson(s)!.dept.ou !== 'OU=Biuro')!;
    const before = (JSON.stringify(sw).match(/Microsoft Office/g) ?? []).length;
    expect((JSON.stringify(castTicket(sw, other)).match(/Microsoft Office/g) ?? []).length).toBe(before);
  });
});
