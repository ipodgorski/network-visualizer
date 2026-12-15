import { describe, expect, it } from 'vitest';
import { activeDirectory } from '../../data/activeDirectory';
import { DESK_SCENES } from '../../data/desktopScenes';
import { tickets } from '../../data/tickets';
import { topology } from '../../data/topology';
import { activeFaults, terminalOf, useHelpdesk } from '../../state/helpdeskStore';
import { matchFixes } from '../actions';
import { deriveAd } from '../ad';
import { desktopState } from '../desktop';
import { deriveTopology } from '../network';
import { applySideEffect, blocksReporter, describeChange } from '../sideEffects';
import { execute, type TermCtx } from '../terminal';
import type { Fault } from '../../types';

const ticket = (id: string) => tickets.find((x) => x.id === id)!;
function ctxFor(ticketId: string, variant = 0, extra: Fault[] = []): TermCtx {
  const t = ticket(ticketId);
  const faults = [...t.variants[variant].faults, ...extra];
  const at = terminalOf(t);
  return { topo: deriveTopology(topology, faults), ad: deriveAd(activeDirectory, faults), host: at.device, user: at.user, session: { mapped: {} }, faults };
}
const text = (r: ReturnType<typeof execute>) => r.lines.map((l) => l.text).join('\n');
/** Fragment wyniku gpresult od nagłówka do następnej sekcji. */
const section = (out: string, from: string, to: string) => out.slice(out.indexOf(from), to ? out.indexOf(to) : undefined);
const fixFor = (ticketId: string, action: string) => matchFixes(ticket(ticketId), [action], action).map((f) => f.id);

describe('zgłoszenia administracyjne – diagnoza w narzędziach', () => {
  it('drukarka z GPO odpięta od Biura: gpresult i Get-GPInheritance jej nie pokazują, Get-Printer – też nie', () => {
    const c = ctxFor('printer-gpo-gone', 0);
    const g = text(execute('gpresult /r', c));
    expect(section(g, 'USER SETTINGS', '')).not.toContain('GPO_Drukarki_Biuro');
    expect(text(execute('Get-GPInheritance -Target "OU=Biuro,DC=firma,DC=local"', c))).not.toContain('GPO_Drukarki_Biuro');
    expect(text(execute('Get-Printer', c))).not.toContain('PRN-BIURO');
    const r = execute('New-GPLink -Name GPO_Drukarki_Biuro -Target "OU=Biuro,DC=firma,DC=local"', c);
    expect(r.effects?.action).toBe('gpo.link:GPO_Drukarki_Biuro:OU=Biuro');
    expect(fixFor('printer-gpo-gone', r.effects!.action!)).toContain('relink');
  });

  it('pusta zasada: gpresult pokazuje „Not Applied (Empty)”, a raport GPO nie ma ustawień użytkownika', () => {
    const c = ctxFor('printer-gpo-gone', 1);
    const user = section(text(execute('gpresult /r', c)), 'USER SETTINGS', '');
    expect(user).toMatch(/filtered out[\s\S]*GPO_Drukarki_Biuro[\s\S]*Not Applied \(Empty\)/);
    const rep = text(execute('Get-GPOReport -Name GPO_Drukarki_Biuro -ReportType Html', c));
    expect(rep).toContain('OU=Biuro,DC=firma,DC=local');
    expect(section(rep, 'User Configuration', '')).toContain('No settings defined');
    // Zwykły stan: zasada działa i ma drukarkę
    const base = ctxFor('printer-add', 1, []);
    expect(text(execute('Get-GPOReport -Name GPO_Drukarki_Biuro', { ...base, ad: activeDirectory }))).toContain('PRN-BIURO');
    expect(fixFor('printer-gpo-gone', 'gpo.set:GPO_Drukarki_Biuro:printerBiuro:enabled')).toContain('restore-setting');
  });

  it('audyt Domain Admins: Get-ADGroupMember pokazuje Administratora i zbędne konto, naprawa = usunięcie z grupy', () => {
    const c = ctxFor('audit-admins');
    const out = text(execute('Get-ADGroupMember "Domain Admins"', c));
    expect(out).toContain('Administrator');
    expect(out).toContain('mzielinski');
    expect(text(execute('Get-ADGroupMember "Domain Admins"', { ...c, ad: activeDirectory }))).not.toContain('mzielinski');
    const r = execute('Remove-ADGroupMember "Domain Admins" -Members mzielinski', c);
    expect(r.effects?.action).toBe('ad.removegroup:Domain Admins:mzielinski');
    expect(fixFor('audit-admins', r.effects!.action!)).toEqual(['remove-member']);
  });

  it('audyt blokady kont: próg 0 widać w Get-ADDefaultDomainPasswordPolicy i net accounts; tylko standard (5) naprawia', () => {
    const c = ctxFor('audit-lockout');
    expect(text(execute('Get-ADDefaultDomainPasswordPolicy', c))).toMatch(/LockoutThreshold\s+: 0/);
    expect(text(execute('Get-ADDefaultDomainPasswordPolicy', { ...c, ad: activeDirectory }))).toMatch(/LockoutThreshold\s+: 5/);
    expect(text(execute('net accounts', c))).toMatch(/Lockout threshold:\s+Never/);
    const five = execute('Set-ADDefaultDomainPasswordPolicy -Identity firma.local -LockoutThreshold 5', c).effects?.action;
    expect(five).toBe('gpo.set:Default Domain Policy:lockoutThreshold:enabled:5');
    const ok = matchFixes(ticket('audit-lockout'), [five!], five!).map((f) => f.id);
    expect(ok).toContain('restore-threshold');
    const two = 'gpo.set:Default Domain Policy:lockoutThreshold:enabled:2';
    expect(fixFor('audit-lockout', two)).toEqual(['other-threshold']);
    expect(execute('Set-ADDefaultDomainPasswordPolicy -LockoutThreshold abc', c).lines[0].tone).toBe('err');
  });

  it('wyłączenie blokady w zgłoszeniu „konto zablokowane” to dalej zła naprawa – w PowerShellu i w GPMC', () => {
    const c = ctxFor('account-locked');
    const a = execute('Set-ADDefaultDomainPasswordPolicy -LockoutThreshold 0', c).effects!.action!;
    expect(fixFor('account-locked', a)).toEqual(['disable-policy']);
    expect(fixFor('account-locked', 'gpo.set:Default Domain Policy:lockoutThreshold:disabled')).toEqual(['disable-policy']);
  });

  it('nowy technik: porównanie grup pokazuje brak GG_HelpDesk', () => {
    const c = ctxFor('helpdesk-rights');
    expect(text(execute('Get-ADPrincipalGroupMembership mszymanski', c))).not.toContain('GG_HelpDesk');
    expect(text(execute('Get-ADPrincipalGroupMembership tlewandowski', c))).toContain('GG_HelpDesk');
    const r = execute('Add-ADGroupMember GG_HelpDesk -Members mszymanski', c);
    expect(fixFor('helpdesk-rights', r.effects!.action!)).toEqual(['add-helpdesk']);
  });

  it('blokada USB: bez linku do OU=Komputery pendrive się otwiera; zasada podpięta do OU ludzi niczego nie blokuje', () => {
    const t = ticket('usb-block');
    const c = ctxFor('usb-block', 0);
    const g = text(execute('gpresult /r', c));
    expect(section(g, 'COMPUTER SETTINGS', 'USER SETTINGS')).not.toContain('GPO_Blokada_USB');
    const desk = (faults: Fault[]) => desktopState(deriveTopology(topology, faults), deriveAd(activeDirectory, faults), t.reporter.device, t.reporter.user, DESK_SCENES['usb-block']('unlinked'), faults).usb;
    expect(desk(t.variants[0].faults)).toBe('open');
    expect(desk([])).toBe('blocked');
    const wrong = applySideEffect('gpo.link:GPO_Blokada_USB:OU=Biuro', []).faults;
    expect(desk([...t.variants[0].faults, ...wrong])).toBe('open');
    // Wariant „pusta zasada”: gpresult pokazuje ją w części komputera jako odfiltrowaną
    const g2 = text(execute('gpresult /r', ctxFor('usb-block', 1)));
    expect(section(g2, 'COMPUTER SETTINGS', 'USER SETTINGS')).toMatch(/GPO_Blokada_USB\s+Filtering:\s+Not Applied \(Empty\)/);
    expect(desk(t.variants[1].faults)).toBe('open');
  });
});

describe('kolejka wydruku – do zrobienia w narzędziach', () => {
  it('zablokowana kolejka na FS01: Get-PrintJob pokazuje zadanie z błędem, Remove-PrintJob je usuwa (naprawa)', () => {
    const c = ctxFor('printer-queue', 0);
    const jobs = text(execute('Get-PrintJob -PrinterName PRN-BIURO -ComputerName FS01', c));
    expect(jobs).toMatch(/1\s+FS01\s+PRN-BIURO\s+Katalog_2027\.pdf.*Error/);
    expect(text(execute('Get-Printer', c))).toContain('Error');
    const r = execute('Remove-PrintJob -PrinterName PRN-BIURO -ComputerName FS01 -ID 1', c);
    expect(r.effects?.action).toBe('prn.cancel:PRN-BIURO:1');
    expect(fixFor('printer-queue', r.effects!.action!)).toContain('cancel-job');
    expect(execute('Remove-PrintJob -PrinterName PRN-BIURO -ComputerName FS01 -ID 99', c).lines[0].tone).toBe('err');
  });

  it('tryb offline: kolejka na serwerze pusta, zadania czekają na komputerze', () => {
    const c = ctxFor('printer-queue', 1);
    expect(text(execute('Get-PrintJob -PrinterName PRN-BIURO -ComputerName FS01', c)).trim()).toBe('');
    expect(text(execute('Get-PrintJob -PrinterName PRN-BIURO', c))).toMatch(/Faktura_FV_1203\.pdf.*Offline/);
    expect(text(execute('Get-Printer', c))).toContain('Offline');
    expect(fixFor('printer-queue', 'prn.online:PC-BIURO-01')).toContain('online');
  });

  it('usunięcie cudzego zadania i tryb offline zostają jako zmiany w sesji', () => {
    const cancel = applySideEffect('prn.cancel:PRN-BIURO:3', []);
    const c = ctxFor('printer-queue', 0, cancel.faults);
    expect(text(execute('Get-PrintJob -PrinterName PRN-BIURO -ComputerName FS01', c))).not.toContain('Umowa_najmu');
    expect(describeChange(cancel.faults[0]).pl).toMatch(/drukować jeszcze raz/);
    const off = applySideEffect('prn.offline:PC-BIURO-01', []);
    expect(blocksReporter(off.faults[0], { user: 'jkowalska', device: 'PC-BIURO-01' })).toBe(true);
    expect(applySideEffect('prn.online:PC-BIURO-01', off.faults)).toEqual({ faults: [], reverted: true });
  });

  it('zatrzymana usługa zostaje w systemie i psuje druk zgłaszającemu, uruchomienie ją cofa', () => {
    const stop = applySideEffect('svc.stop:PC-BIURO-01:Spooler', []);
    expect(stop.faults).toEqual([{ type: 'serviceStopped', device: 'PC-BIURO-01', service: 'Spooler' }]);
    expect(blocksReporter(stop.faults[0], { user: 'jkowalska', device: 'PC-BIURO-01' })).toBe(true);
    expect(blocksReporter(applySideEffect('svc.stop:PC-BIURO-01:WSearch', []).faults[0], { user: 'jkowalska', device: 'PC-BIURO-01' })).toBe(false);
    expect(applySideEffect('svc.start:PC-BIURO-01:Spooler', stop.faults)).toEqual({ faults: [], reverted: true });
  });

  it('nowy komputer bez sterownika: drukarki Biura nie ma na liście', () => {
    expect(text(execute('Get-Printer', ctxFor('printer-add', 0)))).not.toContain('PRN-BIURO');
    expect(text(execute('Get-Printer', ctxFor('printer-add', 1)))).not.toContain('PRN-BIURO');
    expect(text(execute('Get-Printer', { ...ctxFor('printer-add', 0), faults: [], ad: activeDirectory }))).toContain('PRN-BIURO');
  });
});

describe('zgłoszenie administracyjne od początku do końca', () => {
  it('audyt Domain Admins: polecenie w terminalu → próba → podsumowanie bez zostawionych zmian', () => {
    const hd = useHelpdesk.getState();
    hd.openTicket('audit-admins', 'leftover', 0);
    hd.greet(0);
    hd.setDiagnosis('v:leftover');
    const ad = () => deriveAd(activeDirectory, activeFaults(useHelpdesk.getState()));
    expect(ad().users.find((u) => u.sam === 'mzielinski')?.groups).toContain('Domain Admins');
    hd.doAction('ad.removegroup:Domain Admins:mzielinski');
    expect(useHelpdesk.getState().fixedPending).toBe(true);
    expect(ad().users.find((u) => u.sam === 'mzielinski')?.groups).not.toContain('Domain Admins');
    useHelpdesk.getState().askToTest();
    expect(useHelpdesk.getState().phase).not.toBe('diagnosing');
    expect(useHelpdesk.getState().leftovers).toEqual([]);
  });

  it('blokada USB: zła zmiana (link do OU ludzi) nie naprawia i zostaje w podsumowaniu', () => {
    const hd = useHelpdesk.getState();
    hd.openTicket('usb-block', 'unlinked', 0);
    hd.greet(0);
    hd.setDiagnosis('v:unlinked');
    hd.doAction('gpo.link:GPO_Blokada_USB:OU=Biuro');
    useHelpdesk.getState().askToTest();
    expect(useHelpdesk.getState().phase).toBe('diagnosing');
    useHelpdesk.getState().doAction('gpo.link:GPO_Blokada_USB:OU=Komputery');
    useHelpdesk.getState().askToTest();
    expect(useHelpdesk.getState().phase).not.toBe('diagnosing');
    expect(useHelpdesk.getState().leftovers.map((f) => f.type)).toEqual(['gpoLink']);
  });
});
