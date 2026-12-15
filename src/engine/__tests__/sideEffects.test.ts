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
    expect(useHelpdesk.getState().phase).toBe('verifying');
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
