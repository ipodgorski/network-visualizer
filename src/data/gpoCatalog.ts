/**
 * Katalog ustawień w edytorze zasad grupy (Group Policy Management Editor).
 * UPROSZCZENIE: prawdziwy edytor ma tysiące ustawień; tu jest kilkanaście najczęstszych w małej firmie,
 * z prawdziwymi nazwami i ścieżkami (PL jak w polskim Windows, EN jak w angielskim).
 */
import type { LocalizedText } from '../types';

const t = (pl: string, en: string): LocalizedText => ({ pl, en });

export type PolicyScope = 'computer' | 'user';

export interface PolicyFolder {
  id: string;
  scope: PolicyScope;
  /** Ścieżka w drzewie edytora (bez „Konfiguracja komputera/użytkownika”). */
  path: LocalizedText[];
}

export interface PolicyDef {
  key: string;
  folder: string;
  name: LocalizedText;
  help: LocalizedText;
  /** Ustawienie z liczbą (np. długość hasła). */
  number?: { label: LocalizedText; min: number; max: number };
  /** Ustawienie z tekstem pokazywanym tylko do odczytu (np. ścieżka tapety). */
  text?: boolean;
}

export const POLICY_FOLDERS: PolicyFolder[] = [
  { id: 'pwd', scope: 'computer', path: [t('Zasady', 'Policies'), t('Ustawienia systemu Windows', 'Windows Settings'), t('Ustawienia zabezpieczeń', 'Security Settings'), t('Zasady konta', 'Account Policies'), t('Zasady haseł', 'Password Policy')] },
  { id: 'lockout', scope: 'computer', path: [t('Zasady', 'Policies'), t('Ustawienia systemu Windows', 'Windows Settings'), t('Ustawienia zabezpieczeń', 'Security Settings'), t('Zasady konta', 'Account Policies'), t('Zasady blokady konta', 'Account Lockout Policy')] },
  { id: 'storage', scope: 'computer', path: [t('Zasady', 'Policies'), t('Szablony administracyjne', 'Administrative Templates'), t('System', 'System'), t('Dostęp do magazynu wymiennego', 'Removable Storage Access')] },
  { id: 'logon', scope: 'computer', path: [t('Zasady', 'Policies'), t('Szablony administracyjne', 'Administrative Templates'), t('System', 'System'), t('Logowanie', 'Logon')] },
  { id: 'wu', scope: 'computer', path: [t('Zasady', 'Policies'), t('Szablony administracyjne', 'Administrative Templates'), t('Składniki systemu Windows', 'Windows Components'), t('Windows Update', 'Windows Update')] },
  { id: 'desktop', scope: 'user', path: [t('Zasady', 'Policies'), t('Szablony administracyjne', 'Administrative Templates'), t('Pulpit', 'Desktop'), t('Pulpit', 'Desktop')] },
  { id: 'cpl', scope: 'user', path: [t('Zasady', 'Policies'), t('Szablony administracyjne', 'Administrative Templates'), t('Panel sterowania', 'Control Panel')] },
  { id: 'drives', scope: 'user', path: [t('Preferencje', 'Preferences'), t('Ustawienia systemu Windows', 'Windows Settings'), t('Mapowania dysków', 'Drive Maps')] },
  { id: 'printers', scope: 'user', path: [t('Preferencje', 'Preferences'), t('Ustawienia Panelu sterowania', 'Control Panel Settings'), t('Drukarki', 'Printers')] },
];

export const POLICIES: PolicyDef[] = [
  { key: 'minPwdLength', folder: 'pwd', name: t('Minimalna długość hasła', 'Minimum password length'), help: t('Najkrótsze dozwolone hasło. Działa tylko w zasadzie podpiętej do całej domeny (Default Domain Policy).', 'The shortest allowed password. Works only in a policy linked to the whole domain (Default Domain Policy).'), number: { label: t('znaków', 'characters'), min: 0, max: 14 } },
  { key: 'pwdComplexity', folder: 'pwd', name: t('Hasło musi spełniać wymagania co do złożoności', 'Password must meet complexity requirements'), help: t('Wielkie i małe litery, cyfry, znaki specjalne – co najmniej 3 z 4 grup.', 'Upper and lower case, digits, symbols – at least 3 of 4 groups.') },
  { key: 'lockoutThreshold', folder: 'lockout', name: t('Próg blokady konta', 'Account lockout threshold'), help: t('Po tylu błędnych hasłach konto się blokuje. 0 = nigdy (niebezpieczne: można zgadywać hasła bez końca).', 'After this many wrong passwords the account locks. 0 = never (dangerous: passwords can be guessed forever).'), number: { label: t('nieudanych prób', 'invalid attempts'), min: 0, max: 999 } },
  { key: 'lockoutDuration', folder: 'lockout', name: t('Czas trwania blokady konta', 'Account lockout duration'), help: t('Po ilu minutach zablokowane konto samo się odblokuje.', 'After how many minutes a locked account unlocks itself.'), number: { label: t('minut', 'minutes'), min: 0, max: 99999 } },
  { key: 'usbDeny', folder: 'storage', name: t('Wszystkie klasy magazynu wymiennego: Odmowa dostępu wszystkim', 'All Removable Storage classes: Deny all access'), help: t('Blokuje pendrive’y i dyski USB. Myszy, klawiatury i drukarki działają dalej.', 'Blocks USB sticks and drives. Mice, keyboards and printers keep working.') },
  { key: 'waitNetwork', folder: 'logon', name: t('Zawsze czekaj na sieć podczas uruchamiania i logowania komputera', 'Always wait for the network at computer startup and logon'), help: t('Komputer czeka na sieć przed logowaniem, więc zasady i mapowania dysków działają od pierwszego logowania.', 'The PC waits for the network before logon, so policies and drive maps apply from the first logon.') },
  { key: 'autoUpdate', folder: 'wu', name: t('Konfiguruj aktualizacje automatyczne', 'Configure Automatic Updates'), help: t('Czy i kiedy Windows sam instaluje aktualizacje.', 'Whether and when Windows installs updates by itself.') },
  { key: 'wallpaper', folder: 'desktop', name: t('Tapeta pulpitu', 'Desktop Wallpaper'), help: t('Ustawia tapetę z udziału sieciowego i blokuje jej zmianę.', 'Sets the wallpaper from a network share and prevents changing it.'), text: true },
  { key: 'noControlPanel', folder: 'cpl', name: t('Zabroń dostępu do Panelu sterowania i ustawień komputera', 'Prohibit access to Control Panel and PC settings'), help: t('Użytkownik nie otworzy Panelu sterowania ani Ustawień. Uwaga: utrudnia też samodzielną zmianę drukarki domyślnej.', 'The user cannot open Control Panel or Settings. Note: it also blocks changing the default printer.') },
  { key: 'driveK', folder: 'drives', name: t('K: → \\\\FS01\\Ksiegowosc (tylko GG_Ksiegowosc)', 'K: → \\\\FS01\\Ksiegowosc (GG_Ksiegowosc only)'), help: t('Preferencja: mapuje dysk K:, ale tylko członkom grupy GG_Ksiegowosc (filtr na poziomie elementu).', 'Preference: maps drive K:, but only for GG_Ksiegowosc members (item-level targeting).') },
  { key: 'printerBiuro', folder: 'printers', name: t('\\\\FS01\\PRN-BIURO (tylko GG_Biuro)', '\\\\FS01\\PRN-BIURO (GG_Biuro only)'), help: t('Preferencja: dodaje drukarkę Biura, ale tylko członkom grupy GG_Biuro.', 'Preference: adds the Office printer, but only for GG_Biuro members.') },
];

export const policyByKey = (key: string) => POLICIES.find((p) => p.key === key);
