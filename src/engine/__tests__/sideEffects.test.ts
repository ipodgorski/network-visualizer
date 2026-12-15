import { beforeEach, describe, expect, it } from 'vitest';
import { applySideEffect, blocksReporter, describeChange } from '../sideEffects';
import { activeFaults, useHelpdesk } from '../../state/helpdeskStore';
import { deriveTopology } from '../network';
import { topology } from '../../data/topology';
import type { Fault } from '../../types';

const reporter = { user: 'jkowalska', device: 'PC-BIURO-01' as const };

describe('skutki zmian „obok” naprawy', () => {
  it('wyłączenie konta zostaje w systemie, a włączenie je cofa', () => {
    const a = applySideEffect('ad.disable:jkowalska', []);
    expect(a.faults).toEqual([{ type: 'accountDisabled', user: 'jkowalska' }]);
    expect(blocksReporter(a.faults[0], reporter)).toBe(true);
    const b = applySideEffect('ad.enable:jkowalska', a.faults);
    expect(b).toEqual({ faults: [], reverted: true });
  });

  it('ręczny DNS inny niż kontroler domeny psuje, DNS kontrolera albo „automatycznie” nie', () => {
    const bad = applySideEffect('net.dns:PC-BIURO-01:8.8.8.8', []);
    expect(bad.faults[0]).toMatchObject({ type: 'setDns', dns: ['8.8.8.8'] });
    expect(blocksReporter(bad.faults[0], reporter)).toBe(true);
    expect(describeChange(bad.faults[0]).pl).toMatch(/8\.8\.8\.8/);
    expect(applySideEffect('net.dns:PC-BIURO-01:10.10.10.10', bad.faults)).toEqual({ faults: [], reverted: true });
    expect(applySideEffect('net.dnsauto:PC-BIURO-01', bad.faults)).toEqual({ faults: [], reverted: true });
  });

  it('port przestawiony do innego VLAN-u odcina komputer podłączony do tego portu; powrót do VLAN-u z konfiguracji to cofnięcie', () => {
    const sw = topology.devices.find((d) => d.id === 'SW-BIURO')!;
    const port = sw.interfaces.find((i) => i.mode === 'access' && i.accessVlan === 20)!;
    const link = topology.links.find((l) => (l.a.device === 'SW-BIURO' && l.a.iface === port.name) || (l.b.device === 'SW-BIURO' && l.b.iface === port.name))!;
    const pc = (link.a.device === 'SW-BIURO' ? link.b.device : link.a.device) as typeof reporter.device;
    const moved = applySideEffect(`sw.vlan:SW-BIURO:${port.name}:30`, []);
    expect(blocksReporter(moved.faults[0], { user: 'x', device: pc })).toBe(true);
    expect(blocksReporter(moved.faults[0], { user: 'x', device: 'PC-IT-01' })).toBe(false);
    expect(deriveTopology(topology, moved.faults).devices.find((d) => d.id === 'SW-BIURO')!.interfaces.find((i) => i.name === port.name)!.accessVlan).toBe(30);
    expect(applySideEffect(`sw.vlan:SW-BIURO:${port.name}:20`, moved.faults)).toEqual({ faults: [], reverted: true });
  });

  it('dodanie do grupy i usunięcie z niej się znoszą', () => {
    const added = applySideEffect('ad.addgroup:Domain Admins:jkowalska', []);
    expect(added.faults).toEqual([{ type: 'addToGroup', user: 'jkowalska', group: 'Domain Admins' }]);
    expect(blocksReporter(added.faults[0], reporter)).toBe(false);
    expect(applySideEffect('ad.removegroup:Domain Admins:jkowalska', added.faults)).toEqual({ faults: [], reverted: true });
  });
});

describe('nauka na błędach: bez werdyktu na gorąco', () => {
  beforeEach(() => {
    useHelpdesk.getState().openTicket('logon-dns', 'dns-8888', 0);
    useHelpdesk.getState().setDiagnosis('v:dns-8888');
    useHelpdesk.getState().greet(0);
  });

  it('zła naprawa nie dostaje „✗”, użytkownik przy próbie mówi, że dalej nie działa, a wyjaśnienie czeka na podsumowanie', () => {
    const lines = useHelpdesk.getState().doAction('ad.reset:jkowalska');
    expect(lines.map((l) => l.text).join(' ')).not.toMatch(/✗/);
    expect(lines[0].text).toMatch(/Czy pomogła\?/);
    expect(useHelpdesk.getState().wrongFixes).toContain('reset-pass');
    expect(useHelpdesk.getState().awaitingTest).toBe(true);
    useHelpdesk.getState().askToTest();
    expect(useHelpdesk.getState().phase).toBe('diagnosing');
    expect(useHelpdesk.getState().failedTests).toBe(1);
    expect(useHelpdesk.getState().chat.at(-1)!.text.pl).toMatch(/Nadal nie działa/);
    expect(useHelpdesk.getState().awaitingTest).toBe(false);
  });

  it('pomyłka na koncie zgłaszającej naprawdę go psuje; po cofnięciu i właściwej naprawie działa', () => {
    useHelpdesk.getState().doAction('ad.disable:jkowalska');
    const hd = useHelpdesk.getState();
    expect(activeFaults(hd)).toContainEqual({ type: 'accountDisabled', user: 'jkowalska' });
    // Właściwa naprawa jest zrobiona, ale konto dalej wyłączone – użytkowniczka mówi, co widzi
    useHelpdesk.getState().doAction('net.dnsauto:PC-BIURO-01');
    expect(useHelpdesk.getState().fixedPending).toBe(true);
    useHelpdesk.getState().askToTest();
    expect(useHelpdesk.getState().chat.at(-1)!.text.pl).toMatch(/konto jest wyłączone/);
    expect(useHelpdesk.getState().phase).toBe('diagnosing');
    // Cofnięcie własnej pomyłki nie jest kolejną złą naprawą
    const wrongBefore = useHelpdesk.getState().wrongFixes.length;
    useHelpdesk.getState().doAction('ad.enable:jkowalska');
    expect(useHelpdesk.getState().wrongFixes.length).toBe(wrongBefore);
    useHelpdesk.getState().askToTest();
    expect(useHelpdesk.getState().phase).not.toBe('diagnosing');
    expect(useHelpdesk.getState().leftovers).toEqual([]);
  });

  it('po właściwej naprawie awaria znika od razu – można to sprawdzić samemu poleceniem, zanim zapyta się użytkownika', () => {
    const before = deriveTopology(topology, activeFaults(useHelpdesk.getState()));
    const pc = (t: typeof before) => t.devices.find((d) => d.id === 'PC-BIURO-01')!.interfaces[0].ip!.dns;
    expect(pc(before)).toEqual(['8.8.8.8']);
    useHelpdesk.getState().doAction('net.dnsauto:PC-BIURO-01');
    expect(pc(deriveTopology(topology, activeFaults(useHelpdesk.getState())))).toEqual(['10.10.10.10']);
    expect(useHelpdesk.getState().phase).toBe('diagnosing');
  });

  it('zmiana, która psuje komuś innemu, zostaje zapisana w podsumowaniu jako do cofnięcia', () => {
    useHelpdesk.getState().doAction('ad.disable:pnowak');
    useHelpdesk.getState().doAction('net.dnsauto:PC-BIURO-01');
    useHelpdesk.getState().askToTest();
    expect(useHelpdesk.getState().phase).toBe('verifying');
    const left: Fault[] = useHelpdesk.getState().leftovers;
    expect(left).toEqual([{ type: 'accountDisabled', user: 'pnowak' }]);
  });
});

describe('zmiany w AD i zasadach grupy zostają w domenie', () => {
  it('odpięcie GPO od OU zmienia to, co pokazuje Get-GPInheritance i gpresult; ponowne podpięcie to cofnięcie', async () => {
    const { deriveAd, gposFor } = await import('../ad');
    const { activeDirectory } = await import('../../data/activeDirectory');
    const un = applySideEffect('gpo.unlink:GPO_Drukarki_Biuro:OU=Biuro', []);
    expect(un.faults).toEqual([{ type: 'gpoLink', gpo: 'GPO_Drukarki_Biuro', target: 'OU=Biuro', linked: false }]);
    expect(gposFor(deriveAd(activeDirectory, un.faults), 'OU=Biuro')).not.toContain('GPO_Drukarki_Biuro');
    expect(describeChange(un.faults[0]).pl).toMatch(/odpięta od OU=Biuro/);
    expect(applySideEffect('gpo.link:GPO_Drukarki_Biuro:OU=Biuro', un.faults)).toEqual({ faults: [], reverted: true });
    // Podpięcie tam, gdzie już jest – nic nie zmienia
    expect(applySideEffect('gpo.link:GPO_Drukarki_Biuro:OU=Biuro', []).faults).toEqual([]);
  });

  it('zmiana ustawienia w GPO jest widoczna w zasadzie; powrót do poprzedniej wartości to cofnięcie', async () => {
    const { deriveAd } = await import('../ad');
    const { activeDirectory } = await import('../../data/activeDirectory');
    const off = applySideEffect('gpo.set:GPO_Blokada_USB:usbDeny:disabled', []);
    const ad = deriveAd(activeDirectory, off.faults);
    expect(ad.gpos.find((g) => g.name === 'GPO_Blokada_USB')!.policies!.usbDeny.state).toBe('disabled');
    expect(describeChange(off.faults[0]).pl).toMatch(/całej firmy/);
    expect(applySideEffect('gpo.set:GPO_Blokada_USB:usbDeny:enabled', off.faults)).toEqual({ faults: [], reverted: true });
    const len = applySideEffect('gpo.set:Default Domain Policy:minPwdLength:enabled:8', []);
    expect(deriveAd(activeDirectory, len.faults).gpos[0].policies!.minPwdLength).toEqual({ state: 'enabled', value: '8' });
    // Nieznane ustawienie albo GPO – bez zmian
    expect(applySideEffect('gpo.set:GPO_X:usbDeny:disabled', []).faults).toEqual([]);
  });

  it('nowe konto pojawia się w AD (kopia przejmuje OU i grupy), usunięcie konta zgłaszającego blokuje go', async () => {
    const { deriveAd } = await import('../ad');
    const { activeDirectory } = await import('../../data/activeDirectory');
    const made = applySideEffect('ad.copy:awisniewska:enowicka', []);
    const u = deriveAd(activeDirectory, made.faults).users.find((x) => x.sam === 'enowicka')!;
    expect(u.ou).toBe('OU=Ksiegowosc');
    expect(u.groups).toContain('GG_Ksiegowosc');
    expect(applySideEffect('ad.delete:enowicka', made.faults)).toEqual({ faults: [], reverted: true });
    const del = applySideEffect('ad.delete:jkowalska', []);
    expect(deriveAd(activeDirectory, del.faults).users.some((x) => x.sam === 'jkowalska')).toBe(false);
    expect(blocksReporter(del.faults[0], reporter)).toBe(true);
  });

  it('krok właściwej naprawy widać w AD od razu, ale nie trafia do „zostawionych zmian”', async () => {
    const { deriveAd } = await import('../ad');
    const { activeDirectory } = await import('../../data/activeDirectory');
    useHelpdesk.getState().openTicket('new-employee', 'onboarding', 0);
    useHelpdesk.getState().setDiagnosis('v:onboarding');
    useHelpdesk.getState().greet(0);
    useHelpdesk.getState().doAction('ad.new:mnowak:OU=Sprzedaz');
    const ad = () => deriveAd(activeDirectory, activeFaults(useHelpdesk.getState()));
    expect(ad().users.find((u) => u.sam === 'mnowak')?.ou).toBe('OU=Sprzedaz');
    useHelpdesk.getState().doAction('ad.addgroup:GG_Sprzedaz:mnowak');
    expect(ad().users.find((u) => u.sam === 'mnowak')?.groups).toContain('GG_Sprzedaz');
    expect(useHelpdesk.getState().fixedPending).toBe(true);
    useHelpdesk.getState().askToTest();
    expect(useHelpdesk.getState().phase).not.toBe('diagnosing');
    expect(useHelpdesk.getState().leftovers).toEqual([]);
  });
});
