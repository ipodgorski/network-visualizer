/**
 * Struktura Active Directory domeny firma.local.
 * Używana przez panel DC01, scenariusze (logowanie, udział SMB) i terminal Help Desk.
 * Nazwy użytkowników są przykładowe – podmień na swoje.
 */
import type { ActiveDirectory } from '../types';

export const activeDirectory: ActiveDirectory = {
  domain: 'firma.local',
  netbios: 'FIRMA',
  ous: ['OU=Biuro', 'OU=Ksiegowosc', 'OU=IT', 'OU=Sprzedaz', 'OU=Komputery', 'OU=Serwery'],
  groups: [
    { name: 'GG_Biuro', scope: 'Global', description: { pl: 'Pracownicy biura', en: 'Office staff' } },
    { name: 'GG_Ksiegowosc', scope: 'Global', description: { pl: 'Pracownicy księgowości – dostęp do \\\\FS01\\Ksiegowosc', en: 'Accounting staff – access to \\\\FS01\\Ksiegowosc' } },
    { name: 'GG_IT', scope: 'Global', description: { pl: 'Dział IT – dostęp do \\\\FS01\\IT (instalki, skrypty)', en: 'IT department – access to \\\\FS01\\IT (installers, scripts)' } },
    { name: 'GG_Sprzedaz', scope: 'Global', description: { pl: 'Handlowcy – dostęp do \\\\FS01\\Sprzedaz', en: 'Sales staff – access to \\\\FS01\\Sprzedaz' } },
    { name: 'GG_HelpDesk', scope: 'Global', description: { pl: 'Może odblokowywać konta i resetować hasła (delegacja na OU)', en: 'Can unlock accounts and reset passwords (delegated on OUs)' } },
  ],
  users: [
    { sam: 'jkowalska', displayName: 'Joanna Kowalska', ou: 'OU=Biuro', groups: ['Domain Users', 'GG_Biuro'], enabled: true, lockedOut: false, badPwdCount: 0 },
    { sam: 'pnowak', displayName: 'Piotr Nowak', ou: 'OU=Biuro', groups: ['Domain Users', 'GG_Biuro'], enabled: true, lockedOut: false, badPwdCount: 0 },
    { sam: 'awisniewska', displayName: 'Anna Wiśniewska', ou: 'OU=Ksiegowosc', groups: ['Domain Users', 'GG_Ksiegowosc'], enabled: true, lockedOut: false, badPwdCount: 0 },
    { sam: 'mzielinski', displayName: 'Marek Zieliński', ou: 'OU=Biuro', groups: ['Domain Users', 'GG_Biuro'], enabled: true, lockedOut: false, badPwdCount: 0 },
    { sam: 'kwojcik', displayName: 'Katarzyna Wójcik', ou: 'OU=Ksiegowosc', groups: ['Domain Users', 'GG_Ksiegowosc'], enabled: true, lockedOut: false, badPwdCount: 0 },
    { sam: 'tkaminska', displayName: 'Teresa Kamińska', ou: 'OU=Ksiegowosc', groups: ['Domain Users', 'GG_Ksiegowosc'], enabled: true, lockedOut: false, badPwdCount: 0 },
    { sam: 'tlewandowski', displayName: 'Tomasz Lewandowski', ou: 'OU=IT', groups: ['Domain Users', 'GG_IT', 'GG_HelpDesk'], enabled: true, lockedOut: false, badPwdCount: 0 },
    { sam: 'kdabrowski', displayName: 'Kamil Dąbrowski', ou: 'OU=IT', groups: ['Domain Users', 'GG_IT', 'GG_HelpDesk'], enabled: true, lockedOut: false, badPwdCount: 0 },
    { sam: 'mszymanski', displayName: 'Michał Szymański', ou: 'OU=IT', groups: ['Domain Users', 'GG_IT'], enabled: true, lockedOut: false, badPwdCount: 0 },
    { sam: 'awozniak', displayName: 'Agnieszka Woźniak', ou: 'OU=Sprzedaz', groups: ['Domain Users', 'GG_Sprzedaz'], enabled: true, lockedOut: false, badPwdCount: 0 },
    { sam: 'jkozlowski', displayName: 'Jan Kozłowski', ou: 'OU=Sprzedaz', groups: ['Domain Users', 'GG_Sprzedaz'], enabled: true, lockedOut: false, badPwdCount: 0 },
    { sam: 'ejankowska', displayName: 'Ewa Jankowska', ou: 'OU=Sprzedaz', groups: ['Domain Users', 'GG_Sprzedaz'], enabled: true, lockedOut: false, badPwdCount: 0 },
  ],
  gpos: [
    { name: 'Default Domain Policy', linkedTo: ['DC=firma,DC=local'], settings: [{ pl: 'Hasło min. 12 znaków, złożoność, blokada po 5 błędach na 15 min', en: 'Password min. 12 chars, complexity, lockout after 5 failures for 15 min' }], policies: { minPwdLength: { state: 'enabled', value: '12' }, pwdComplexity: { state: 'enabled' }, lockoutThreshold: { state: 'enabled', value: '5' }, lockoutDuration: { state: 'enabled', value: '15' } } },
    { name: 'GPO_Tapeta', linkedTo: ['DC=firma,DC=local'], settings: [{ pl: 'Firmowa tapeta z \\\\firma.local\\NETLOGON', en: 'Corporate wallpaper from \\\\firma.local\\NETLOGON' }], policies: { wallpaper: { state: 'enabled', value: '\\\\firma.local\\NETLOGON\\tapeta.jpg' } } },
    { name: 'GPO_Mapowanie_Dyskow', linkedTo: ['OU=Ksiegowosc'], settings: [{ pl: 'K: → \\\\FS01\\Ksiegowosc (Item-level targeting: GG_Ksiegowosc)', en: 'K: → \\\\FS01\\Ksiegowosc (item-level targeting: GG_Ksiegowosc)' }], policies: { driveK: { state: 'enabled' } } },
    { name: 'GPO_Drukarki_Biuro', linkedTo: ['OU=Biuro'], settings: [{ pl: 'Drukarka \\\\FS01\\PRN-BIURO (Item-level targeting: GG_Biuro)', en: 'Printer \\\\FS01\\PRN-BIURO (item-level targeting: GG_Biuro)' }], policies: { printerBiuro: { state: 'enabled' } } },
    { name: 'GPO_Blokada_USB', linkedTo: ['OU=Komputery'], settings: [{ pl: 'Odmowa dostępu do wszystkich nośników wymiennych', en: 'Deny access to all removable storage' }], policies: { usbDeny: { state: 'enabled' } } },
  ],
  shares: [
    { unc: '\\\\FS01\\Biuro', server: 'FS01', driveLetter: 'B:', ntfs: [{ principal: 'GG_Biuro', rights: 'Modify' }] },
    { unc: '\\\\FS01\\Ksiegowosc', server: 'FS01', driveLetter: 'K:', ntfs: [{ principal: 'GG_Ksiegowosc', rights: 'Modify' }] },
    { unc: '\\\\FS01\\IT', server: 'FS01', driveLetter: 'I:', ntfs: [{ principal: 'GG_IT', rights: 'Modify' }] },
    { unc: '\\\\FS01\\Sprzedaz', server: 'FS01', driveLetter: 'S:', ntfs: [{ principal: 'GG_Sprzedaz', rights: 'Modify' }] },
  ],
};
