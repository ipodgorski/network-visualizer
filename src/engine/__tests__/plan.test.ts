import { describe, expect, it } from 'vitest';
import { tickets } from '../../data/tickets';
import { buildPlan, cardDone, evaluatePlan, kindOf, modelOrder, type PlanProgress } from '../plan';

const all = tickets.flatMap((t) => t.variants.map((v) => ({ t, v })));
const none: PlanProgress = { commands: [], asked: [], checked: [], toolsOpened: [], identityDone: false, diagnosed: false, fixed: false, verified: false, noteDone: false };
const plan = (id: string, variant: string) => {
  const t = tickets.find((x) => x.id === id)!;
  return buildPlan(t, t.variants.find((v) => v.id === variant)!);
};

describe('plan działania – budowa', () => {
  it.each(all.map(({ t, v }) => [`${t.id}/${v.id}`, t, v] as const))('%s: diagnoza przed naprawą, na końcu sprawdzenie i notatka', (_, t, v) => {
    const p = buildPlan(t, v);
    const kinds = p.expected.map((c) => c.kind);
    expect(kinds.filter((k) => k === 'diagnose')).toHaveLength(1);
    const firstAct = kinds.indexOf('act');
    if (firstAct >= 0) expect(kinds.indexOf('diagnose')).toBeLessThan(firstAct);
    expect(kinds.slice(-2)).toEqual(['verify', 'note']);
    // Wzorcowa kolejność przechodzi własną ocenę
    expect(evaluatePlan(p, modelOrder(p))).toEqual({ ok: true, issues: [] });
    // Unikalne id, pułapki tylko w puli
    const ids = p.pool.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    const traps = p.pool.filter((c) => c.kind === 'trap');
    expect(traps.length).toBeLessThanOrEqual(2);
    expect(traps.every((c) => !!c.trapWhy?.pl && !p.expected.includes(c))).toBe(true);
    // Karty mówią o celu, a nie podają polecenia wprost (polecenie jest dopiero w 3. podpowiedzi)
    for (const c of p.expected) expect(c.text.pl).not.toMatch(/^([A-Z][a-z]+-[A-Z]|ipconfig|nslookup|ping |ssh |show |net |gpupdate|netsh|w32tm|tracert|whoami|klist|dsregcmd|manage-bde|nltest|taskkill|tasklist|interface )/i);
  });

  it('naprawa wymagająca weryfikacji dzwoniącego dostaje krok „Zweryfikuj tożsamość” przed zmianą', () => {
    const p = plan('account-locked', 'lockout');
    const kinds = p.expected.map((c) => c.kind);
    expect(kinds).toContain('identity');
    expect(kinds.indexOf('identity')).toBeLessThan(kinds.indexOf('act'));
  });

  it('kroki ze ścieżki dostają właściwy rodzaj', () => {
    expect(kindOf('ipconfig /all')).toBe('check');
    expect(kindOf('Get-ADUser pnowak -Properties *')).toBe('check');
    expect(kindOf('Unlock-ADAccount pnowak')).toBe('act');
    expect(kindOf('ssh SW-BIURO → show interfaces status')).toBe('check');
    expect(kindOf('💬 czy mysz świeci')).toBe('ask');
    expect(kindOf('🔐 weryfikacja tożsamości')).toBe('identity');
  });
});

describe('plan działania – ocena', () => {
  it('pułapka, brak kroku i naprawa przed diagnozą dają konkretne uwagi', () => {
    const p = plan('logon-dns', 'dns-8888');
    const model = modelOrder(p);
    const trap = p.pool.find((c) => c.kind === 'trap')!;
    const withTrap = evaluatePlan(p, [...model.slice(0, -1), trap.id, model.at(-1)!]);
    expect(withTrap.ok).toBe(false);
    expect(withTrap.issues.some((i) => i.kind === 'trap' && i.text.pl.includes(trap.text.pl))).toBe(true);

    expect(evaluatePlan(p, model.slice(1)).issues.some((i) => i.kind === 'missing')).toBe(true);

    const act = p.expected.find((c) => c.kind === 'act')!.id;
    const swapped = [act, ...model.filter((id) => id !== act)];
    expect(evaluatePlan(p, swapped).issues.some((i) => i.kind === 'order' && /przed diagnozą/.test(i.text.pl))).toBe(true);
  });

  it('notatka nie na końcu i sprawdzenie z użytkownikiem przed naprawą to błędy kolejności', () => {
    const p = plan('logon-dns', 'dns-8888');
    const model = modelOrder(p);
    const noteFirst = ['note', ...model.filter((id) => id !== 'note')];
    expect(evaluatePlan(p, noteFirst).issues.some((i) => /ostatni krok/.test(i.text.pl))).toBe(true);
    const verifyFirst = ['verify', ...model.filter((id) => id !== 'verify')];
    expect(evaluatePlan(p, verifyFirst).issues.some((i) => /dopiero po naprawie/.test(i.text.pl))).toBe(true);
  });
});

describe('plan działania – odhaczanie', () => {
  it('polecenie w terminalu odhacza krok, nawet z innymi parametrami', () => {
    const p = plan('account-locked', 'lockout');
    const check = p.expected.find((c) => c.step?.startsWith('Get-ADUser'))!;
    expect(cardDone(check, none)).toBe(false);
    expect(cardDone(check, { ...none, commands: ['get-aduser pnowak -Properties *'] })).toBe(true);
    expect(cardDone(check, { ...none, commands: ['Get-ADGroupMember IT'] })).toBe(false);
  });

  it('pytanie do użytkownika i oględziny na miejscu odhaczają swoje kroki', () => {
    const p = plan('mouse-dead', 'receiver');
    const ask = p.expected.find((c) => c.kind === 'ask')!;
    const look = p.expected.find((c) => c.kind === 'check')!;
    expect(ask.ref?.q).toBe(0);
    expect(look.ref?.c).toBe('usb');
    expect(cardDone(ask, { ...none, asked: [0] })).toBe(true);
    expect(cardDone(look, { ...none, checked: ['gpo'] })).toBe(false);
    expect(cardDone(look, { ...none, checked: ['usb'] })).toBe(true);
    // „Dioda pod myszką” sprawdza się pytaniem do użytkownika
    const led = plan('mouse-dead', 'battery').expected.find((c) => c.kind === 'check')!;
    expect(led.tool).toBe('chat');
  });

  it('diagnoza, naprawa i notatka odhaczają się ze stanu zgłoszenia', () => {
    const p = plan('account-locked', 'lockout');
    const by = (k: string) => p.expected.find((c) => c.kind === k)!;
    expect(cardDone(by('diagnose'), { ...none, diagnosed: true })).toBe(true);
    expect(cardDone(by('act'), { ...none, fixed: true })).toBe(true);
    expect(cardDone(by('identity'), { ...none, identityDone: true })).toBe(true);
    expect(cardDone(by('note'), { ...none, noteDone: true })).toBe(true);
    // Zmiana sama w sobie nie zdradza, czy była dobra – „sprawdź z użytkownikiem” odhacza dopiero jego odpowiedź
    expect(cardDone(by('verify'), { ...none, fixed: true })).toBe(false);
    expect(cardDone(by('verify'), { ...none, verified: true })).toBe(true);
  });
});
