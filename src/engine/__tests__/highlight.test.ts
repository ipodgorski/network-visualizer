import { describe, expect, it } from 'vitest';
import { highlightPs, type PsToken } from '../terminal/highlight';

/** Słowa bez spacji z ich rodzajem – czytelniej w asercjach. */
const words = (line: string): [string, PsToken][] => highlightPs(line).filter((p) => p.text.trim()).map((p) => [p.text.trim(), p.kind]);

describe('kolorowanie poleceń jak w PowerShellu', () => {
  it('polecenie, argument i parametr', () => {
    expect(words('Get-ADUser jkowalska -Properties *')).toEqual([
      ['Get-ADUser', 'command'],
      ['jkowalska', 'default'],
      ['-Properties', 'parameter'],
      ['*', 'default'],
    ]);
  });

  it('tekst w cudzysłowie, liczba i zmienna', () => {
    expect(words('Get-ADGroupMember "Domain Admins"')).toEqual([
      ['Get-ADGroupMember', 'command'],
      ['"Domain Admins"', 'string'],
    ]);
    expect(words('ping -n 4 8.8.8.8')).toEqual([
      ['ping', 'command'],
      ['-n', 'parameter'],
      ['4', 'number'],
      ['8.8.8.8', 'default'],
    ]);
    expect(words('Set-ADUser jkowalska -Enabled:$true')).toEqual([
      ['Set-ADUser', 'command'],
      ['jkowalska', 'default'],
      ['-Enabled:', 'parameter'],
      ['$true', 'variable'],
    ]);
  });

  it('po potoku i po przypisaniu znowu jest polecenie', () => {
    expect(words('Search-ADAccount -LockedOut | Unlock-ADAccount')).toEqual([
      ['Search-ADAccount', 'command'],
      ['-LockedOut', 'parameter'],
      ['|', 'operator'],
      ['Unlock-ADAccount', 'command'],
    ]);
    expect(words('$u = Get-ADUser mzielinski')).toEqual([
      ['$u', 'variable'],
      ['=', 'operator'],
      ['Get-ADUser', 'command'],
      ['mzielinski', 'default'],
    ]);
  });

  it('operatory porównania, przecinki, komentarz i niedomknięty cudzysłów', () => {
    expect(words("Get-ADUser -Filter 'Enabled -eq $false' -Properties Name,LastLogonDate # konta")).toEqual([
      ['Get-ADUser', 'command'],
      ['-Filter', 'parameter'],
      ["'Enabled -eq $false'", 'string'],
      ['-Properties', 'parameter'],
      ['Name', 'default'],
      [',', 'operator'],
      ['LastLogonDate', 'default'],
      ['# konta', 'comment'],
    ]);
    expect(words('Where-Object { $_.Name -like "J*" }').map(([, k]) => k)).toEqual(['command', 'default', 'variable', 'default', 'operator', 'string', 'default']);
    expect(words('Write-Host "bez końca')).toEqual([
      ['Write-Host', 'command'],
      ['"bez końca', 'string'],
    ]);
  });

  it('nic nie ginie: części składają się z powrotem w ten sam tekst', () => {
    for (const line of ['ipconfig /all', '  Get-Service Spooler | Restart-Service -Force ', 'netsh interface ip set dns "Ethernet" static 10.10.10.10', '[int]5 + 3', '']) {
      expect(highlightPs(line).map((p) => p.text).join('')).toBe(line);
    }
  });
});
