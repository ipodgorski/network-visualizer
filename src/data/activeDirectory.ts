/**
 * Struktura Active Directory domeny firma.local.
 * Używana przez panel DC01, scenariusze (logowanie, udział SMB) i terminal Help Desk.
 * Nazwy użytkowników są przykładowe – podmień na swoje.
 */
import type { ActiveDirectory } from '../types';

export const activeDirectory: ActiveDirectory = {
  domain: 'firma.local',
  netbios: 'FIRMA',
  ous: ['OU=Biuro', 'OU=Ksiegowosc', 'OU=Komputery', 'OU=Serwery'],
  groups: [
    { name: 'GG_Biuro', scope: 'Global', description: { pl: 'Pracownicy biura', en: 'Office staff' } },
    { name: 'GG_Ksiegowosc', scope: 'Global', description: { pl: 'Pracownicy księgowości – dostęp do \\\\FS01\\Ksiegowosc', en: 'Accounting staff – access to \\\\FS01\\Ksiegowosc' } },
  ],
  users: [
    { sam: 'jkowalska', displayName: 'Joanna Kowalska', ou: 'OU=Biuro', groups: ['Domain Users', 'GG_Biuro'], enabled: true, lockedOut: false, badPwdCount: 0 },
    { sam: 'pnowak', displayName: 'Piotr Nowak', ou: 'OU=Biuro', groups: ['Domain Users', 'GG_Biuro'], enabled: true, lockedOut: false, badPwdCount: 0 },
    { sam: 'awisniewska', displayName: 'Anna Wiśniewska', ou: 'OU=Ksiegowosc', groups: ['Domain Users', 'GG_Ksiegowosc'], enabled: true, lockedOut: false, badPwdCount: 0 },
  ],
  gpos: [
    { name: 'Default Domain Policy', linkedTo: ['DC=firma,DC=local'], settings: [{ pl: 'Hasło min. 12 znaków, złożoność, blokada po 5 błędach na 15 min', en: 'Password min. 12 chars, complexity, lockout after 5 failures for 15 min' }] },
    { name: 'GPO_Tapeta', linkedTo: ['DC=firma,DC=local'], settings: [{ pl: 'Firmowa tapeta z \\\\firma.local\\NETLOGON', en: 'Corporate wallpaper from \\\\firma.local\\NETLOGON' }] },
    { name: 'GPO_Mapowanie_Dyskow', linkedTo: ['OU=Ksiegowosc'], settings: [{ pl: 'K: → \\\\FS01\\Ksiegowosc (Item-level targeting: GG_Ksiegowosc)', en: 'K: → \\\\FS01\\Ksiegowosc (item-level targeting: GG_Ksiegowosc)' }] },
    { name: 'GPO_Blokada_USB', linkedTo: ['OU=Komputery'], settings: [{ pl: 'Odmowa dostępu do wszystkich nośników wymiennych', en: 'Deny access to all removable storage' }] },
  ],
  shares: [
    { unc: '\\\\FS01\\Biuro', server: 'FS01', driveLetter: 'B:', ntfs: [{ principal: 'GG_Biuro', rights: 'Modify' }] },
    { unc: '\\\\FS01\\Ksiegowosc', server: 'FS01', driveLetter: 'K:', ntfs: [{ principal: 'GG_Ksiegowosc', rights: 'Modify' }] },
  ],
};
