import { beforeEach, describe, expect, it } from 'vitest';
import { activeDirectory } from '../../data/activeDirectory';
import { tickets } from '../../data/tickets';
import { topology } from '../../data/topology';
import { useHelpdesk } from '../../state/helpdeskStore';
import { describeAction, matchFixes, sameAction } from '../actions';
import { deriveAd } from '../ad';
import { deriveTopology } from '../network';
import { execute } from '../terminal';
import type { TermCtx, TermSession } from '../terminal/types';

function ctxFor(ticketId: string, session: TermSession = { mapped: {} }): TermCtx {
  const t = tickets.find((x) => x.id === ticketId)!;
  const f = t.variants[0].faults;
  return { topo: deriveTopology(topology, f), ad: deriveAd(activeDirectory, f), host: t.terminalFrom?.device ?? t.reporter.device, user: t.reporter.user, session, lang: 'pl' };
}

describe('akcje naprawcze', () => {
  it('gwiazdka pasuje do dowolnego fragmentu, wielkość liter bez znaczenia', () => {
    expect(sameAction('net.static:PC-BIURO-01:*', 'net.static:pc-biuro-01:10.10.20.77')).toBe(true);
    expect(sameAction('net.static:PC-BIURO-01:*', 'net.static:PC-BIURO-02:10.10.20.77')).toBe(false);
    expect(sameAction('ad.unlock:pnowak', 'ad.unlock:pnowak:extra')).toBe(false);
  });

  it('każda akcja z definicji zgłoszeń ma czytelny opis', () => {
    for (const t of tickets)
      for (const f of t.fixes)
        for (const set of f.actions ?? [])
          for (const a of set) expect(describeAction(a).pl, `${t.id}/${f.id}: ${a}`).not.toBe(a);
  });

  it('każdy wariant da się naprawić: poprawna naprawa ma akcje albo jest czynnością/decyzją', () => {
    for (const t of tickets)
      for (const v of t.variants) {
        const fix = t.fixes.find((f) => f.id === v.correctFix);
        expect(fix, `${t.id}/${v.id}`).toBeTruthy();
        expect(!!fix!.actions?.length || ['desk', 'rack', 'decision'].includes(fix!.via ?? '') || fix!.id === 'escalate', `${t.id}/${fix!.id}`).toBe(true);
      }
  });

  it('naprawa wieloetapowa wymaga wszystkich kroków', () => {
    const t = tickets.find((x) => x.id === 'phishing')!;
    expect(matchFixes(t, ['ad.reset:jkozlowski'], 'ad.reset:jkozlowski').map((f) => f.id)).not.toContain('contain');
    const all = ['ad.reset:jkozlowski', 'm365.revoke:jkozlowski', 'm365.delrule:jkozlowski'];
    expect(matchFixes(t, all, all[2]).map((f) => f.id)).toContain('contain');
  });
});

describe('polecenia naprawcze w terminalu', () => {
  it('Unlock-ADAccount i potok Get-ADUser | Unlock-ADAccount', () => {
    expect(execute('Unlock-ADAccount pnowak', ctxFor('account-locked')).effects?.action).toBe('ad.unlock:pnowak');
    expect(execute('Get-ADUser pnowak | Unlock-ADAccount', ctxFor('account-locked')).effects?.action).toBe('ad.unlock:pnowak');
  });

  it('Start-Service na serwerze przez -ComputerName', () => {
    expect(execute('Start-Service DHCPServer -ComputerName DC01', ctxFor('no-internet-apipa')).effects?.action).toBe('svc.start:DC01:DHCP');
  });

  it('nieistniejące konto → błąd jak w PowerShell, bez akcji', () => {
    const r = execute('Unlock-ADAccount nieistnieje', ctxFor('account-locked'));
    expect(r.effects?.action).toBeUndefined();
    expect(r.lines[0].tone).toBe('err');
  });

  it('konfiguracja switcha: conf t → interface → switchport access vlan', () => {
    let session: TermSession = { mapped: {}, ssh: 'SW-BIURO' };
    for (const line of ['configure terminal', 'interface Gi1/0/2']) {
      const r = execute(line, ctxFor('one-desk-dead', session));
      session = { ...session, ...r.effects?.session };
    }
    expect(session.cfg).toBe('if');
    const r = execute('switchport access vlan 20', ctxFor('one-desk-dead', session));
    expect(r.effects?.action).toBe('sw.vlan:SW-BIURO:Gi1/0/2:20');
  });
});

describe('przebieg zgłoszenia: diagnoza, tożsamość, naprawa', () => {
  beforeEach(() => useHelpdesk.getState().openTicket('account-locked', 'lockout', 0, 'pnowak'));

  it('bez diagnozy symulator nie pozwala nic zmienić', () => {
    const lines = useHelpdesk.getState().doAction('ad.unlock:pnowak');
    expect(lines[0].text).toMatch(/diagnoz/i);
    expect(useHelpdesk.getState().phase).toBe('diagnosing');
  });

  it('odblokowanie bez weryfikacji tożsamości to błąd, po weryfikacji – sukces', () => {
    const s = useHelpdesk.getState();
    s.setDiagnosis('v:lockout');
    expect(useHelpdesk.getState().doAction('ad.unlock:pnowak')[0].tone).toBe('err');
    expect(useHelpdesk.getState().mistakes.length).toBe(1);
    useHelpdesk.getState().verifyIdentity();
    useHelpdesk.getState().doAction('ad.unlock:pnowak');
    expect(useHelpdesk.getState().phase).toBe('diagnosing');
    useHelpdesk.getState().askToTest();
    expect(useHelpdesk.getState().phase).toBe('verifying');
  });

  it('niepotrzebna eskalacja jest błędem', () => {
    useHelpdesk.getState().setDiagnosis('v:lockout');
    useHelpdesk.getState().tryFix('escalate:l2');
    expect(useHelpdesk.getState().wrongFixes).toContain('escalate');
  });

  it('polecenie w terminalu uruchamia tę samą naprawę co przycisk w konsoli AD', () => {
    useHelpdesk.getState().setDiagnosis('v:lockout');
    useHelpdesk.getState().verifyIdentity();
    useHelpdesk.getState().run('Unlock-ADAccount -Identity pnowak');
    expect(useHelpdesk.getState().lastFeedback).toMatchObject({ fixId: 'unlock', ok: true });
    useHelpdesk.getState().askToTest();
    expect(useHelpdesk.getState().phase).toBe('verifying');
  });
});
