import { describe, expect, it } from 'vitest';
import { activeDirectory } from '../../data/activeDirectory';
import { tickets } from '../../data/tickets';
import { topology } from '../../data/topology';
import { pickWeighted, terminalOf, ticketWeight } from '../../state/helpdeskStore';
import { pickVariant, workWeight } from '../../state/ticketPick';
import { deriveAd } from '../ad';
import { deriveTopology } from '../network';
import { execute, type TermCtx } from '../terminal';

function ctxFor(ticketId: string, variant = 0): TermCtx {
  const t = tickets.find((x) => x.id === ticketId)!;
  const v = t.variants[variant];
  const at = terminalOf(t);
  return { topo: deriveTopology(topology, v.faults), ad: deriveAd(activeDirectory, v.faults), host: at.device, user: at.user, session: { mapped: {} } };
}
const text = (r: ReturnType<typeof execute>) => r.lines.map((l) => l.text).join('\n');

describe('dane zgłoszeń – spójność', () => {
  const deviceIds = new Set(topology.devices.map((d) => d.id));
  const linkIds = new Set(topology.links.map((l) => l.id));
  const users = new Set(activeDirectory.users.map((u) => u.sam));

  it('unikalne id i co najmniej 20 zgłoszeń', () => {
    expect(tickets.length).toBeGreaterThanOrEqual(20);
    expect(new Set(tickets.map((t) => t.id)).size).toBe(tickets.length);
  });

  it.each(tickets.map((t) => [t.id, t] as const))('%s: odwołania są poprawne', (_id, t) => {
    expect(deviceIds.has(t.reporter.device)).toBe(true);
    if (t.reporter.user !== 'gosc') expect(users.has(t.reporter.user)).toBe(true);
    if (t.terminalFrom) expect(deviceIds.has(t.terminalFrom.device)).toBe(true);
    const fixIds = new Set(t.fixes.map((f) => f.id));
    const variantIds = new Set(t.variants.map((v) => v.id));
    for (const v of t.variants) {
      expect(fixIds.has(v.correctFix)).toBe(true);
      for (const f of v.faults) {
        if ('device' in f) expect(deviceIds.has(f.device)).toBe(true);
        if ('link' in f) expect(linkIds.has(f.link)).toBe(true);
        if ('user' in f) expect(users.has(f.user)).toBe(true);
      }
    }
    const byVariantKeys = [
      ...t.fixes.flatMap((f) => Object.keys(f.feedbackByVariant ?? {})),
      ...(t.questions ?? []).flatMap((q) => Object.keys(q.aByVariant ?? {})),
      ...(t.checks ?? []).flatMap((c) => Object.keys(c.resultByVariant ?? {})),
    ];
    byVariantKeys.forEach((k) => expect(variantIds.has(k)).toBe(true));
    // Puste odpowiedzi/wyniki muszą mieć wersję dla każdego wariantu.
    for (const q of t.questions ?? []) if (!q.a.pl) t.variants.forEach((v) => expect(q.aByVariant?.[v.id]).toBeDefined());
    for (const c of t.checks ?? []) if (!c.result.pl) t.variants.forEach((v) => expect(c.resultByVariant?.[v.id]).toBeDefined());
    // Błędna naprawa zawsze ma wyjaśnienie.
    for (const v of t.variants)
      for (const f of t.fixes) if (f.id !== v.correctFix) expect((f.feedbackByVariant?.[v.id] ?? f.feedback).pl.length).toBeGreaterThan(0);
  });
});

describe('losowanie zgłoszeń', () => {
  it('rozwiązane zgłoszenia mają mniejszą szansę', () => {
    expect(ticketWeight(0)).toBe(1);
    expect(ticketWeight(1)).toBeLessThan(ticketWeight(0));
    expect(ticketWeight(3)).toBeLessThan(ticketWeight(1));
  });

  it('pomija bieżące zgłoszenie i faworyzuje nierozwiązane', () => {
    const list = tickets.slice(0, 3);
    const solved = { [list[0].id]: 5 };
    const counts: Record<string, number> = {};
    for (let i = 0; i < 1000; i++) {
      const t = pickWeighted(list, solved, list[2].id, i / 1000)!;
      counts[t.id] = (counts[t.id] ?? 0) + 1;
    }
    expect(counts[list[2].id]).toBeUndefined();
    expect(counts[list[1].id]).toBeGreaterThan(counts[list[0].id] * 5);
  });
  it('zgłoszenia kończące się samą decyzją trafiają się rzadziej niż praca w narzędziach', () => {
    const decisionOnly = tickets.find((t) => t.id === 'teams-outage')!;
    const tool = tickets.find((t) => t.id === 'audit-admins')!;
    expect(workWeight(decisionOnly)).toBeCloseTo(0.35);
    expect(workWeight(tool)).toBe(1);
    let hits = 0;
    for (let i = 0; i < 1000; i++) if (pickWeighted([decisionOnly, tool], {}, null, i / 1000)!.id === tool.id) hits++;
    expect(hits).toBeGreaterThan(700);
    // W zgłoszeniu mieszanym wariant z pracą w narzędziach wypada częściej
    const mixed = tickets.find((t) => t.id === 'vpn-home')!;
    const toolVariant = mixed.variants.find((v) => mixed.fixes.find((f) => f.id === v.correctFix)?.actions?.length)!;
    let tv = 0;
    for (let i = 0; i < 1000; i++) if (pickVariant(mixed, i / 1000).id === toolVariant.id) tv++;
    expect(tv).toBeGreaterThan(500);
  });
});

describe('terminal – nowe zgłoszenia', () => {
  it('wygasłe hasło widać w Get-ADUser i Search-ADAccount', () => {
    const c = ctxFor('password-expired');
    expect(text(execute('Get-ADUser kwojcik -Properties *', c))).toMatch(/PasswordExpired\s*:\s*True/);
    expect(text(execute('Search-ADAccount -PasswordExpired', c))).toContain('kwojcik');
  });

  it('wyłączone konto', () => {
    const c = ctxFor('account-disabled');
    expect(text(execute('Get-ADUser jkozlowski', c))).toMatch(/Enabled\s*:\s*False/);
  });

  it('zerwana relacja zaufania', () => {
    expect(text(execute('Test-ComputerSecureChannel', ctxFor('trust-broken')))).toContain('False');
  });

  it('złe OU: gpresult nie pokazuje mapowania dysków', () => {
    const c = ctxFor('wrong-ou');
    const g = text(execute('gpresult /r', c));
    expect(g).toContain('OU=Biuro');
    expect(g).not.toContain('GPO_Mapowanie_Dyskow');
  });

  it('statyczny adres z innej sieci: brak łączności, renew zwraca błąd', () => {
    const c = ctxFor('static-ip');
    expect(text(execute('ipconfig', c))).toContain('192.168.1.50');
    expect(text(execute('ping 10.10.30.1', c))).not.toContain('Reply from 10.10.30.1');
    expect(text(execute('ipconfig /renew', c))).not.toContain('10.10.30.');
  });

  it('DNS zatrzymany: ping po IP działa, po nazwie nie', () => {
    const c = ctxFor('dns-down');
    expect(text(execute('ping 10.10.10.20', c))).toContain('Reply from 10.10.10.20');
    expect(text(execute('Get-Service DNS -ComputerName DC01', c))).toContain('Stopped');
  });

  it('pełny dysk w Get-Volume', () => {
    expect(text(execute('Get-Volume', ctxFor('disk-full')))).toMatch(/0[.,]3/);
  });

  it('drukarka wyłączona vs zatrzymany Spooler', () => {
    expect(text(execute('Get-Printer', ctxFor('printer-not-printing', 0)))).toContain('Offline');
    expect(text(execute('Get-Service Spooler', ctxFor('printer-not-printing', 2)))).toContain('Stopped');
  });

  it('cały dział offline: port do SW-SPRZED nie działa na SW-CORE', () => {
    const c = ctxFor('dept-offline', 1);
    expect(text(execute('ping 10.10.60.101', c))).not.toContain('Reply from 10.10.60.101');
  });
});
