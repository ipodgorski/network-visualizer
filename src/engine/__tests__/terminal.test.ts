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
    expect(text(execute('ping dc01', c))).toContain('could not find host');
    expect(text(execute('nslookup -type=SRV _ldap._tcp.dc._msdcs.firma.local', c))).toContain('Non-existent domain');
    expect(text(execute('gpresult /r', c))).toContain('could not be contacted');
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
