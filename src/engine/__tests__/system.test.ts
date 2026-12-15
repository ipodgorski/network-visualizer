import { describe, expect, it } from 'vitest';
import { activeDirectory } from '../../data/activeDirectory';
import { tickets } from '../../data/tickets';
import { topology } from '../../data/topology';
import { useHelpdesk } from '../../state/helpdeskStore';
import { deriveAd } from '../ad';
import { deriveCloud } from '../m365';
import { deriveTopology } from '../network';
import { execute } from '../terminal';
import type { TermCtx, TermSession } from '../terminal/types';

function ctxFor(ticketId: string, variantId?: string, session: TermSession = { mapped: {} }): TermCtx {
  const t = tickets.find((x) => x.id === ticketId)!;
  const v = variantId ? t.variants.find((x) => x.id === variantId)! : t.variants[0];
  return { topo: deriveTopology(topology, v.faults), ad: deriveAd(activeDirectory, v.faults), host: t.terminalFrom?.device ?? t.reporter.device, user: t.terminalFrom?.user ?? t.reporter.user, session, lang: 'pl', faults: v.faults };
}
const plain = (host: string, user: string): TermCtx => ({ topo: topology, ad: activeDirectory, host, user, session: { mapped: {} }, lang: 'pl', faults: [] });
const text = (r: ReturnType<typeof execute>) => r.lines.map((l) => l.text).join('\n');

describe('nowe polecenia: w32tm, nltest, dsregcmd, manage-bde, tasklist / taskkill', () => {
  it('w32tm: zatrzymana usługa czasu zwraca błąd 0x80070426', () => {
    const c = ctxFor('time-skew', 'time-service');
    expect(text(execute('w32tm /query /status', c))).toContain('0x80070426');
    expect(execute('w32tm /resync', c).effects?.action).toBeUndefined();
    expect(text(execute('w32tm /stripchart /computer:dc01 /samples:1', c))).toContain('+720');
  });

  it('w32tm: złe źródło czasu → „Local CMOS Clock”, po /config domhier resync działa', () => {
    const c = ctxFor('time-skew', 'wrong-source');
    expect(text(execute('w32tm /query /status', c))).toContain('Local CMOS Clock');
    expect(text(execute('w32tm /query /configuration', c))).toContain('10.10.10.5');
    expect(text(execute('w32tm /resync', c))).toContain('no time data was available');
    const cfg = execute('w32tm /config /syncfromflags:domhier /update', c);
    expect(cfg.effects?.action).toBe('pc.ntpdomain:PC-BIURO-03');
    const after = { ...c, session: { ...c.session, ...cfg.effects?.session } };
    expect(execute('w32tm /resync', after).effects?.action).toBe('pc.timesync:PC-BIURO-03');
  });

  it('w32tm: zdrowy komputer bierze czas z DC01', () => {
    expect(text(execute('w32tm /query /status', plain('PC-BIURO-01', 'jkowalska')))).toContain('Source: DC01.firma.local');
  });

  it('nltest: relacja zaufania i lokalizacja kontrolera domeny', () => {
    expect(text(execute('nltest /sc_verify:firma.local', plain('PC-BIURO-01', 'jkowalska')))).toContain('NERR_Success');
    expect(text(execute('nltest /sc_verify:firma.local', ctxFor('trust-broken')))).toContain('ERROR_ACCESS_DENIED');
    expect(text(execute('nltest /dsgetdc:firma.local', plain('PC-BIURO-01', 'jkowalska')))).toContain('DC01.firma.local');
    expect(text(execute('nltest /dsgetdc:firma.local', ctxFor('logon-dns')))).toContain('ERROR_NO_SUCH_DOMAIN');
  });

  it('dsregcmd: komputer firmowy w Entra ID, laptop gościa nie; wygasłe hasło = brak PRT', () => {
    const pc = text(execute('dsregcmd /status', plain('PC-BIURO-01', 'jkowalska')));
    expect(pc).toMatch(/AzureAdJoined : YES/);
    expect(pc).toMatch(/AzureAdPrt : YES/);
    expect(text(execute('dsregcmd /status', plain('GOSC-LAPTOP', 'gosc')))).toMatch(/DomainJoined : NO/);
    const t = tickets.find((x) => x.id === 'password-expired')!;
    const f = t.variants[0].faults;
    const user = f.find((x) => x.type === 'passwordExpired') as { user: string };
    const c: TermCtx = { ...plain('PC-BIURO-01', user.user), ad: deriveAd(activeDirectory, f), faults: f };
    expect(text(execute('dsregcmd /status', c))).toMatch(/AzureAdPrt : NO/);
  });

  it('manage-bde: dysk zaszyfrowany, ID klucza zgodne z portalem', () => {
    expect(text(execute('manage-bde -status C:', plain('PC-BIURO-01', 'jkowalska')))).toContain('Protection On');
    const keyId = deriveCloud([]).devices.find((d) => d.id === 'LT-BIURO-01')!.recoveryKeyId;
    expect(text(execute('manage-bde -protectors -get C:', plain('LT-BIURO-01', 'pnowak')))).toContain(keyId);
    expect(text(execute('manage-bde -status', plain('GOSC-LAPTOP', 'gosc')))).toContain('Protection Off');
  });

  it('tasklist / taskkill: zawieszony Excel wymaga /f i zwraca akcję naprawczą', () => {
    const c = ctxFor('excel-locked', 'ghost');
    expect(text(execute('tasklist', c))).toContain('EXCEL.EXE');
    expect(text(execute('tasklist /v', c))).toContain('Not Responding');
    expect(text(execute('taskkill /im excel.exe', c))).toContain('/F');
    const kill = execute('taskkill /im excel.exe /f', c);
    expect(kill.effects?.action).toBe('pc.kill:PC-KSIEG-01:excel.exe');
    expect(text(execute('tasklist', { ...c, session: { ...c.session, ...kill.effects?.session } }))).not.toContain('EXCEL.EXE');
    expect(text(execute('taskkill /im lsass.exe /f', c))).toContain('Access is denied');
    expect(text(execute('tasklist', ctxFor('excel-locked', 'colleague')))).not.toContain('EXCEL.EXE');
  });
});

describe('nowe zgłoszenia – stan widoczny w narzędziach', () => {
  it('Windows Search zatrzymany i uruchamiany poleceniem', () => {
    const c = ctxFor('outlook-search', 'wsearch-off');
    expect(text(execute('Get-Service WSearch', c))).toContain('Stopped');
    expect(execute('Start-Service WSearch', c).effects?.action).toBe('svc.start:PC-KSIEG-03:WSearch');
  });

  it('pełna pula DHCP: ipconfig /renew kończy się przekroczeniem czasu, DC01 notuje 1063', () => {
    const c = ctxFor('dhcp-scope-full');
    expect(text(execute('ipconfig', c))).toContain('169.254.');
    expect(text(execute('ipconfig /renew', c))).toContain('unable to contact your DHCP server');
    expect(text(execute('Get-WinEvent -LogName System -MaxEvents 20 -ComputerName DC01 | fl', c))).toContain('1063');
  });

  it('różnica czasu: DC01 notuje 4771 z kodem 0x25', () => {
    expect(text(execute('Get-EventLog -LogName Security -Newest 20 -ComputerName DC01 | fl', ctxFor('time-skew')))).toContain('0x25');
  });

  it('Wi-Fi 802.1X: odmowa NPS z kodem 16 w dzienniku DC01', () => {
    expect(text(execute('Get-EventLog -LogName Security -Newest 20 -ComputerName DC01 | fl', ctxFor('wifi-staff', 'old-password')))).toContain('Reason Code: 16');
  });

  it('atak na MFA: logowania z Frankfurtu, po zatwierdzeniu – udane i reguła w skrzynce', () => {
    const denied = deriveCloud(tickets.find((x) => x.id === 'mfa-fatigue')!.variants[0].faults).users.find((u) => u.sam === 'awozniak')!;
    expect(denied.signIns.filter((s) => s.where.startsWith('Frankfurt')).every((s) => !s.ok)).toBe(true);
    const approved = deriveCloud(tickets.find((x) => x.id === 'mfa-fatigue')!.variants[1].faults).users.find((u) => u.sam === 'awozniak')!;
    expect(approved.signIns.some((s) => s.where.startsWith('Frankfurt') && s.ok)).toBe(true);
    expect(approved.rules.some((r) => r.suspicious)).toBe(true);
  });

  it('gpresult w Biurze pokazuje zasadę z drukarką', () => {
    expect(text(execute('gpresult /r', plain('PC-BIURO-02', 'pnowak')))).toContain('GPO_Drukarki_Biuro');
  });
});

describe('naprawa wieloetapowa: część właściwej naprawy to krok, nie błąd', () => {
  it('hasło + sesje przy zatwierdzonym ataku MFA czekają na usunięcie reguły', () => {
    const s = useHelpdesk.getState();
    s.openTicket('mfa-fatigue', 'approved', 0, 'awozniak');
    useHelpdesk.getState().setDiagnosis('v:approved');
    useHelpdesk.getState().verifyIdentity();
    useHelpdesk.getState().doAction('ad.reset:awozniak');
    useHelpdesk.getState().doAction('m365.revoke:awozniak');
    expect(useHelpdesk.getState().wrongFixes).not.toContain('contain');
    expect(useHelpdesk.getState().fixedPending).toBe(false);
    useHelpdesk.getState().doAction('m365.delrule:awozniak');
    expect(useHelpdesk.getState().lastFeedback).toMatchObject({ fixId: 'contain-full', ok: true });
  });

  it('przy odrzuconych prośbach hasło + sesje wystarczają', () => {
    useHelpdesk.getState().openTicket('mfa-fatigue', 'denied', 0, 'awozniak');
    useHelpdesk.getState().setDiagnosis('v:denied');
    useHelpdesk.getState().verifyIdentity();
    useHelpdesk.getState().doAction('ad.reset:awozniak');
    useHelpdesk.getState().doAction('m365.revoke:awozniak');
    expect(useHelpdesk.getState().lastFeedback).toMatchObject({ fixId: 'contain', ok: true });
  });
});

describe('DNS na sztywno też naprawia zgłoszenie z 8.8.8.8', () => {
  it('ręczny DNS 10.10.10.10 (netsh) jest przyjęty jak powrót do DHCP, 8.8.8.8 + 10.10.10.10 – nie', () => {
    useHelpdesk.getState().openTicket('logon-dns', 'dns-8888', 0, 'jkowalska');
    useHelpdesk.getState().setDiagnosis('v:dns-8888');
    // netsh przyjmuje jeden adres (kolejne dodaje „add dns”), listę ustawia Set-DnsClientServerAddress
    expect(useHelpdesk.getState().run('netsh interface ip set dns name="Ethernet" static 8.8.8.8,10.10.10.10')).toBeUndefined();
    expect(useHelpdesk.getState().lastFeedback).toBeNull();
    useHelpdesk.getState().run('Set-DnsClientServerAddress -InterfaceAlias Ethernet -ServerAddresses 8.8.8.8,10.10.10.10');
    expect(useHelpdesk.getState().lastFeedback).toMatchObject({ ok: false });
    useHelpdesk.getState().run('netsh interface ip set dns name="Ethernet" static 10.10.10.10');
    expect(useHelpdesk.getState().lastFeedback).toMatchObject({ fixId: 'dns-auto', ok: true });
  });
});
