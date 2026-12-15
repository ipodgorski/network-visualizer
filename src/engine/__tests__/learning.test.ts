import { describe, expect, it } from 'vitest';
import { activeDirectory } from '../../data/activeDirectory';
import { helpFor } from '../../data/cmdHelp';
import { tickets } from '../../data/tickets';
import { topology } from '../../data/topology';
import { UNLOCK_AT, availableTickets, levelOf, solvedAt, unlockedLevel } from '../../state/levels';
import { allCommands, execute, type TermCtx } from '../terminal';

const solveAll = (lvl: number, n: number) => Object.fromEntries(tickets.filter((t) => levelOf(t) === lvl).slice(0, n).map((t) => [t.id, 1]));

describe('poziomy trudności', () => {
  it('na start dostępny jest tylko poziom 1', () => {
    expect(unlockedLevel({})).toBe(1);
    const av = availableTickets({}, false);
    expect(av.length).toBeGreaterThan(0);
    expect(av.every((t) => levelOf(t) === 1)).toBe(true);
  });

  it(`poziom 2 po ${UNLOCK_AT} różnych z poziomu 1, poziom 3 po ${UNLOCK_AT} z poziomu 2`, () => {
    const s1 = solveAll(1, UNLOCK_AT - 1);
    expect(unlockedLevel(s1)).toBe(1);
    const s2 = solveAll(1, UNLOCK_AT);
    expect(solvedAt(s2, 1)).toBe(UNLOCK_AT);
    expect(unlockedLevel(s2)).toBe(2);
    expect(availableTickets(s2, false).some((t) => levelOf(t) === 2)).toBe(true);
    expect(availableTickets(s2, false).some((t) => levelOf(t) === 3)).toBe(false);
    expect(unlockedLevel({ ...s2, ...solveAll(2, UNLOCK_AT) })).toBe(3);
  });

  it('„Wszystkie poziomy” pokazuje cały katalog', () => {
    expect(availableTickets({}, true)).toHaveLength(tickets.length);
  });

  it('każdy poziom ma co najmniej kilka zgłoszeń', () => {
    for (const lvl of [1, 2, 3]) expect(tickets.filter((t) => levelOf(t) === lvl).length).toBeGreaterThanOrEqual(lvl === 3 ? 3 : UNLOCK_AT);
  });
});

describe('objaśnienia poleceń', () => {
  it('dopasowuje najdłuższe polecenie i skróty IOS', () => {
    expect(helpFor('ipconfig /all')?.pl).toMatch(/adres/i);
    expect(helpFor('Get-ADUser pnowak -Properties *')).toBeDefined();
    expect(helpFor('net use K: \\\\FS01\\Ksiegowosc')).not.toBe(helpFor('net user pnowak'));
    expect(helpFor('sh ip int br')).toBe(helpFor('show ip interface brief'));
    expect(helpFor('do show vlan brief')).toBe(helpFor('show vlan brief'));
    expect(helpFor('xyz')).toBeUndefined();
  });

  it('każde polecenie terminala ma objaśnienie PL i EN', () => {
    for (const c of allCommands) {
      const h = helpFor(c.names[0]);
      expect(h, c.names[0]).toBeDefined();
      expect(h!.pl.length).toBeGreaterThan(10);
      expect(h!.en.length).toBeGreaterThan(10);
    }
  });

  it('polecenie „wyjaśnij” w terminalu', () => {
    const ctx: TermCtx = { topo: topology, ad: activeDirectory, host: 'PC-BIURO-01', user: 'jkowalska', session: { mapped: {} } };
    const out = execute('wyjaśnij ipconfig /all', ctx).lines.map((l) => l.text).join('\n');
    expect(out).toContain('ℹ');
    expect(execute('explain', { ...ctx, lang: 'en' }).lines[0].text).toMatch(/Usage/);
  });
});
