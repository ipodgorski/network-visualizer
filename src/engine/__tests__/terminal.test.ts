import { describe, expect, it } from 'vitest';
import { activeDirectory } from '../../data/activeDirectory';
import { tickets } from '../../data/tickets';
import { topology } from '../../data/topology';
import { deriveAd } from '../ad';
import { deriveTopology } from '../network';
import { execute, type TermCtx } from '../terminal';

function ctxFor(ticketId: string, variant = 0): TermCtx {
  const t = tickets.find((x) => x.id === ticketId)!;
  const v = t.variants[variant];
  return { topo: deriveTopology(topology, v.faults), ad: deriveAd(activeDirectory, v.faults), host: t.reporter.device, user: t.reporter.user, session: { mapped: {} } };
}
const text = (r: ReturnType<typeof execute>) => r.lines.map((l) => l.text).join('\n');

describe('terminal – zgłoszenia', () => {
  it('DNS 8.8.8.8: ping po IP działa, po nazwie nie, SRV → NXDOMAIN', () => {
    const c = ctxFor('logon-dns');
    expect(text(execute('ipconfig /all', c))).toContain('8.8.8.8');
    expect(text(execute('ping 10.10.10.10', c))).toContain('Reply from 10.10.10.10');
    expect(text(execute('ping -n 4 10.10.10.10', c))).toContain('Reply from 10.10.10.10');
    expect(text(execute('ping dc01', c))).toContain('could not find host');
    expect(text(execute('nslookup -type=SRV _ldap._tcp.dc._msdcs.firma.local', c))).toContain('Non-existent domain');
    expect(text(execute('gpresult /r', c))).toContain('could not be contacted');
  });

  it('statyczny DNS: Set-DnsClientServerAddress i netsh dają tę samą akcję, show config pokazuje ręczny DNS', () => {
    const c = ctxFor('logon-dns');
    expect(execute('Set-DnsClientServerAddress -InterfaceAlias Ethernet -ServerAddresses 10.10.10.10', c).effects?.action).toBe('net.dns:PC-BIURO-01:10.10.10.10');
    expect(execute('netsh interface ip set dns name="Ethernet" static 10.10.10.10', c).effects?.action).toBe('net.dns:PC-BIURO-01:10.10.10.10');
    expect(execute('netsh interface ipv4 set dnsservers name="Ethernet" source=static address=10.10.10.10 validate=no', c).effects?.action).toBe('net.dns:PC-BIURO-01:10.10.10.10');
    expect(execute('netsh interface ip set dns "Ethernet" dhcp', c).effects?.action).toBe('net.dnsauto:PC-BIURO-01');
    expect(execute('netsh int ip set address name="Ethernet" dhcp', c).effects?.action).toBe('net.dhcp:PC-BIURO-01');
    const show = text(execute('netsh interface ip show config', c));
    expect(show).toContain('Statically Configured DNS Servers:');
    expect(show).toContain('8.8.8.8');
    const healthy: TermCtx = { topo: topology, ad: activeDirectory, host: 'PC-BIURO-01', user: 'jkowalska', session: { mapped: {} } };
    expect(text(execute('netsh interface ip show config', healthy))).toMatch(/DNS servers configured through DHCP:\s+10\.10\.10\.10/);
    expect(text(execute('netsh interface ip set dns', c))).toContain('syntax supplied for this command is not valid');
  });

  it('zdrowa sieć: SRV wskazuje dc01, tracert przez bramę', () => {
    const c: TermCtx = { topo: topology, ad: activeDirectory, host: 'PC-BIURO-01', user: 'jkowalska', session: { mapped: {} } };
    expect(text(execute('nslookup -type=SRV _ldap._tcp.dc._msdcs.firma.local', c))).toContain('svr hostname   = dc01.firma.local');
    const tr = text(execute('tracert fs01', c));
    expect(tr).toContain('10.10.20.1');
    expect(tr).toContain('fs01.firma.local [10.10.10.20]');
    expect(text(execute('ping portal.example.com', c))).toContain('Reply from 198.51.100.24');
  });

  it('APIPA: renew nie dostaje odpowiedzi; DHCP zatrzymany vs brak helpera', () => {
    const a = ctxFor('no-internet-apipa', 0);
    expect(text(execute('ipconfig', a))).toContain('169.254.');
    expect(text(execute('ipconfig /renew', a))).toContain('unable to contact your DHCP server');
    expect(text(execute('Get-Service DHCPServer -ComputerName DC01', a))).toContain('Stopped');
    const b = ctxFor('no-internet-apipa', 1);
    expect(text(execute('Get-Service DHCPServer -ComputerName DC01', b))).toContain('Running');
    const sw = { ...b, session: { mapped: {}, ssh: 'SW-CORE' } };
    expect(text(execute('sh run int vlan20', sw))).not.toContain('helper-address');
  });

  it('brak grupy: net use → Access is denied, whoami /groups bez GG_Ksiegowosc', () => {
    const c = ctxFor('missing-drive');
    expect(text(execute('net use K: \\\\FS01\\Ksiegowosc', c))).toContain('Access is denied');
    expect(text(execute('whoami /groups', c))).not.toContain('GG_Ksiegowosc');
    expect(text(execute('ping fs01', c))).toContain('Reply from 10.10.10.20');
  });

  it('blokada konta widoczna w AD', () => {
    const c = ctxFor('account-locked');
    expect(text(execute('Search-ADAccount -LockedOut', c))).toContain('pnowak');
    expect(text(execute('Get-ADUser pnowak -Properties *', c))).toContain('LockedOut         : True');
  });

  it('port w złym VLAN-ie i err-disabled widać na przełączniku', () => {
    const a = ctxFor('one-desk-dead', 0);
    expect(text(execute('ping 10.10.20.1', a))).toContain('General failure');
    expect(text(execute('ipconfig /renew', a))).toContain('unable to contact');
    const sa = { ...a, session: { mapped: {}, ssh: 'SW-BIURO' } };
    expect(text(execute('show interfaces status', sa))).toMatch(/Gi1\/0\/2\s+PC-BIURO-02\s+connected\s+30/);
    const b = ctxFor('one-desk-dead', 1);
    expect(text(execute('ipconfig', b))).toContain('Media disconnected');
    const sb = { ...b, session: { mapped: {}, ssh: 'SW-BIURO' } };
    expect(text(execute('show logging', sb))).toContain('BPDUGUARD');
  });
});

describe('terminal – nowe polecenia diagnostyczne', () => {
  const withFaults = (id: string, variant = 0): TermCtx => {
    const t = tickets.find((x) => x.id === id)!;
    return { ...ctxFor(id, variant), faults: t.variants[variant].faults };
  };

  it('dziennik zabezpieczeń DC01 pokazuje blokadę konta (4740) i komputer, z którego szły błędne hasła', () => {
    const c = withFaults('account-locked');
    const out = text(execute('Get-WinEvent -LogName Security -MaxEvents 3 -ComputerName DC01 | fl', c));
    expect(out).toContain('4740');
    expect(out).toContain('Caller Computer Name: PC-BIURO-02');
    expect(text(execute('net user pnowak /domain', c))).toMatch(/Account active\s+Locked/);
  });

  it('dziennik systemu: NETLOGON 5719 przy złym DNS, DHCP 1001 przy APIPA, RAID na FS01', () => {
    expect(text(execute('Get-EventLog -LogName System -Newest 5', withFaults('logon-dns')))).toContain('5719');
    expect(text(execute('Get-EventLog -LogName System -EntryType Error', withFaults('no-internet-apipa')))).toContain('1001');
    expect(text(execute('Get-EventLog -LogName System -ComputerName FS01', withFaults('fs01-slow')))).toContain('DEGRADED');
    expect(text(execute('Get-EventLog -LogName System -ComputerName SW-BIURO', withFaults('fs01-slow')))).toContain('RPC server is unavailable');
  });

  it('Test-NetConnection: port otwarty, port zamknięty, brak nazwy', () => {
    const c = withFaults('account-locked');
    expect(text(execute('Test-NetConnection fs01 -Port 445', c))).toMatch(/TcpTestSucceeded\s+: True/);
    expect(text(execute('Test-NetConnection dc01 -Port 3389', c))).toMatch(/TcpTestSucceeded\s+: False/);
    expect(text(execute('tnc dc01', withFaults('logon-dns')))).toContain('Name resolution of dc01 failed');
  });

  it('arp -a: brama w tej samej sieci, przy APIPA brak bramy; netstat bez kontrolera domeny', () => {
    expect(text(execute('arp -a', withFaults('account-locked')))).toMatch(/10\.10\.20\.1\s+[0-9a-f-]{17}\s+dynamic/);
    const ap = text(execute('arp -a', withFaults('no-internet-apipa')));
    expect(ap).toContain('Interface: 169.254.');
    expect(ap).not.toContain('dynamic');
    expect(text(execute('netstat -an', withFaults('no-internet-apipa')))).not.toContain('10.10.10.10');
  });
});

describe('moduł GroupPolicy w PowerShellu', () => {
  it('Get-GPInheritance pokazuje zasady podpięte do OU i odziedziczone z domeny', () => {
    const ctx: TermCtx = { topo: deriveTopology(topology), ad: deriveAd(activeDirectory), host: 'PC-BIURO-01', user: 'jkowalska', session: { mapped: {} } };
    const out = execute('Get-GPInheritance -Target "OU=Biuro,DC=firma,DC=local"', ctx).lines.map((l) => l.text).join('\n');
    expect(out).toMatch(/GpoLinks\s+: \{GPO_Drukarki_Biuro\}/);
    expect(out).toMatch(/InheritedGpoLinks\s+: \{GPO_Drukarki_Biuro, Default Domain Policy, GPO_Tapeta\}/);
    const all = execute('Get-GPO -All', ctx).lines.map((l) => l.text).join('\n');
    expect(all).toMatch(/DisplayName\s+: GPO_Blokada_USB/);
    expect(execute('Get-GPO -Name Nieistniejace', ctx).lines[0].tone).toBe('err');
    const rm = execute('Remove-GPLink -Name GPO_Drukarki_Biuro -Target "OU=Biuro,DC=firma,DC=local"', ctx);
    expect(rm.effects?.action).toBe('gpo.unlink:GPO_Drukarki_Biuro:OU=Biuro');
    expect(execute('New-GPLink -Name GPO_Drukarki_Biuro -Target "OU=Biuro,DC=firma,DC=local"', ctx).lines[0].tone).toBe('err');
    expect(execute('New-GPLink -Name GPO_Tapeta -Target "OU=IT,DC=firma,DC=local"', ctx).effects?.action).toBe('gpo.link:GPO_Tapeta:OU=IT');
  });
});
