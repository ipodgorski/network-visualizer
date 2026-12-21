import { describe, expect, it } from 'vitest';
import { tickets } from '../../data/tickets';
import { buildPlan, cardDone, kindOf, type PlanProgress } from '../plan';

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
    const ids = p.expected.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    // Karty mówią o celu, a nie podają polecenia wprost (polecenie podaje coach.ts)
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

describe('plan działania – odhaczanie', () => {
  it('polecenie w terminalu odhacza krok, nawet z innymi parametrami', () => {
    const p = plan('account-locked', 'lockout');
    const check = p.expected.find((c) => c.step?.startsWith('Get-ADUser'))!;
    expect(cardDone(check, none)).toBe(false);
    expect(cardDone(check, { ...none, commands: ['get-aduser pnowak -Properties *'] })).toBe(true);
    expect(cardDone(check, { ...none, commands: ['Get-ADGroupMember IT'] })).toBe(false);
  });

  it('to samo polecenie w dwóch krokach odhacza tylko ten, którego dotyczy', () => {
    const p = plan('helpdesk-rights', 'no-group');
    const two = p.expected.filter((c) => c.step?.startsWith('Get-ADPrincipalGroupMembership'));
    expect(two).toHaveLength(2);
    const typed = { ...none, commands: [two[0].step!] };
    expect(two.map((c) => cardDone(c, typed))).toEqual([true, false]);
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
