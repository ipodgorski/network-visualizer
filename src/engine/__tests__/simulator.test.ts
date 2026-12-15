import { describe, expect, it } from 'vitest';
import { activeDirectory } from '../../data/activeDirectory';
import { DESK_SCENES } from '../../data/desktopScenes';
import { tickets } from '../../data/tickets';
import { topology } from '../../data/topology';
import { personaOf, politeForm, satisfactionStars, startPatience } from '../../data/callers';
import { summarize, type HistoryEntry } from '../../state/historyStore';
import { SLA_MIN } from '../../state/shiftStore';
import { deriveAd } from '../ad';
import { desktopState } from '../desktop';
import { deriveTopology } from '../network';

function deskFor(ticketId: string, variant = 0) {
  const t = tickets.find((x) => x.id === ticketId)!;
  const v = t.variants[variant];
  return desktopState(deriveTopology(topology, v.faults), deriveAd(activeDirectory, v.faults), t.reporter.device, t.reporter.user, DESK_SCENES[t.id]?.(v.id) ?? {});
}

describe('pulpit Windows', () => {
  it('zdrowy komputer: zdalnie, internet, domena, DHCP', () => {
    const d = desktopState(topology, activeDirectory, 'PC-BIURO-01', 'jkowalska');
    expect(d.access).toBe('remote');
    expect(d.logon).toBeNull();
    expect(d.net).toMatchObject({ connected: true, internet: true, domain: true, mode: 'dhcp' });
    expect(d.printer.status).toBe('ready');
  });

  it('Księgowość ma dysk K: z GPO', () => {
    const d = desktopState(topology, activeDirectory, 'PC-KSIEG-01', 'awisniewska');
    expect(d.drives.map((x) => x.letter)).toContain('K:');
  });

  it('konto: wygasłe hasło / wyłączone / zaufanie → ekran logowania', () => {
    expect(deskFor('password-expired').logon?.pl).toContain('musi zostać zmienione');
    expect(deskFor('account-disabled').logon?.pl).toContain('wyłączone');
    expect(deskFor('trust-broken').logon?.pl).toContain('Relacja zaufania');
    expect(deskFor('account-locked').logon?.pl).toContain('zablokowane');
  });

  it('odłączony kabel: przy biurku, brak połączenia', () => {
    const d = deskFor('cable-unplugged');
    expect(d.access).toBe('desk');
    expect(d.net.connected).toBe(false);
  });

  it('stały adres z innej sieci widać w ustawieniach', () => {
    const d = deskFor('static-ip');
    expect(d.net.mode).toBe('static');
    expect(d.net.ip).toBe('192.168.1.50');
    expect(d.net.domain).toBe(false);
    expect(d.access).toBe('desk');
  });

  it('pełny dysk, spooler, drukarka, ekran, poczta, wyłączony PC', () => {
    expect(deskFor('disk-full').drives[0].freeGb).toBeLessThan(1);
    expect(deskFor('printer-not-printing', 0).printer.status).toBe('offline');
    expect(deskFor('printer-not-printing', 1).printer.status).toBe('jam');
    expect(deskFor('printer-not-printing', 2).printer.status).toBe('spooler');
    expect(deskFor('second-monitor').display).toBe('duplicate');
    expect(deskFor('phishing').mails[0].suspicious).toBe(true);
    expect(deskFor('pc-no-power').power).toBe('off');
  });

  it('wrong-ou: brak K: mimo dostępu do folderu', () => {
    expect(deskFor('wrong-ou').drives.map((x) => x.letter)).not.toContain('K:');
  });
});

describe('rozmowa i dzień pracy', () => {
  it('każdy zgłaszający ma osobowość, pilne = mniej cierpliwości', () => {
    tickets.forEach((t) => expect(personaOf(t.reporter.user)).toBeDefined());
    expect(startPatience('kwojcik', 'high')).toBeLessThan(startPatience('kwojcik', 'low'));
    expect(startPatience('pnowak', 'medium')).toBeGreaterThan(startPatience('mzielinski', 'medium'));
  });

  it('formy grzecznościowe i gwiazdki', () => {
    expect(politeForm('Co według Pana/Pani?', personaOf('kwojcik'))).toBe('Co według Pani?');
    expect(politeForm('Co według Pana/Pani?', personaOf('pnowak'))).toBe('Co według Pana?');
    expect(satisfactionStars(95)).toBe(5);
    expect(satisfactionStars(5)).toBe(1);
  });

  it('SLA: wysoki priorytet ma najmniej czasu', () => {
    expect(SLA_MIN.high).toBeLessThan(SLA_MIN.medium);
    expect(SLA_MIN.medium).toBeLessThan(SLA_MIN.low);
  });

  it('statystyki: średnie, kategorie, trend', () => {
    const e = (score: number, i: number): HistoryEntry => ({ at: i, ticketId: tickets[i % 3].id, variantId: 'x', category: i % 2 ? 'ad' : 'network', score, timeMs: 1000, hints: i % 2, wrongFixes: 0, satisfaction: 4, mode: 'practice' });
    const entries = [...Array.from({ length: 10 }, (_, i) => e(90, i)), ...Array.from({ length: 10 }, (_, i) => e(60, i + 10))];
    const s = summarize(entries);
    expect(s.total).toBe(20);
    expect(s.avgScore).toBe(75);
    expect(s.trend).toBe(30);
    expect(s.unique).toBe(3);
    expect(s.categories.map((c) => c.category).sort()).toEqual(['ad', 'network']);
  });
});
