/**
 * Świat poza siecią firmy: chmura Microsoft 365 i pracownik zdalny łączący się przez VPN.
 * Te elementy rysujemy na mapie i opisujemy w panelu, bo Help Desk codziennie ma z nimi do czynienia.
 *
 * UPROSZCZENIE: silnik pakietów ich nie symuluje (ruch kończy się na „Internet / ISP”).
 * Na mapie pokazujemy je jako osobną warstwę z animowanym ruchem HTTPS i tunelem VPN.
 */
import type { DeviceId, LocalizedText } from '../types';

export type OutsideId = 'M365' | 'REMOTE';

export interface OutsideNode {
  id: OutsideId;
  kind: 'cloud' | 'remote';
  hostname: string;
  /** Druga linia podpisu pod kafelkiem. */
  sub: LocalizedText;
  /** Trzecia linia (np. kto pracuje na laptopie). */
  sub2?: LocalizedText;
  zone: { label: LocalizedText; hint: LocalizedText; color: string; align?: 'left' | 'right' };
  layout: { x: number; y: number; portrait: { x: number; y: number } };
  /** Treść panelu po kliknięciu. */
  info: {
    title: LocalizedText;
    lead: LocalizedText;
    items: { name: string; text: LocalizedText }[];
    itemsTitle: LocalizedText;
    helpdesk: LocalizedText[];
    check: { cmd: string; text: LocalizedText }[];
  };
}

export interface OutsideLink {
  id: string;
  from: OutsideId;
  to: DeviceId;
  kind: 'internet' | 'vpn';
  label: LocalizedText;
}

const t = (pl: string, en: string): LocalizedText => ({ pl, en });

export const outsideNodes: OutsideNode[] = [
  {
    id: 'M365',
    kind: 'cloud',
    hostname: 'Microsoft 365',
    sub: t('Entra ID · Exchange · Teams', 'Entra ID · Exchange · Teams'),
    sub2: t('OneDrive · SharePoint · Intune', 'OneDrive · SharePoint · Intune'),
    zone: { label: t('Chmura', 'Cloud'), hint: t('usługi w internecie', 'services on the internet'), color: '#60a5fa' },
    layout: { x: 600, y: 50, portrait: { x: 105, y: 55 } },
    info: {
      title: t('Microsoft 365 – chmura', 'Microsoft 365 – the cloud'),
      lead: t(
        'Poczta, Teams i pliki nie stoją w serwerowni firmy. Działają w centrach danych Microsoftu, a komputery łączą się z nimi przez internet (HTTPS, port 443). Konta z AD na DC01 są kopiowane do chmury (Entra Connect), więc pracownik ma jedno hasło do komputera i do poczty.',
        'Mail, Teams and files are not in the company server room. They run in Microsoft data centres, and computers reach them over the internet (HTTPS, port 443). Accounts from AD on DC01 are copied to the cloud (Entra Connect), so an employee has one password for the computer and for mail.',
      ),
      itemsTitle: t('Co tam jest', 'What is there'),
      items: [
        { name: 'Entra ID', text: t('konta w chmurze, logowanie i MFA (także do VPN)', 'cloud accounts, sign-in and MFA (also for the VPN)') },
        { name: 'Exchange Online', text: t('poczta w Outlooku, skrzynki wspólne (np. faktury@)', 'mail in Outlook, shared mailboxes (e.g. faktury@)') },
        { name: 'Teams', text: t('czat, spotkania, rozmowy', 'chat, meetings, calls') },
        { name: 'OneDrive / SharePoint', text: t('pliki w chmurze i ich wcześniejsze wersje', 'files in the cloud and their earlier versions') },
        { name: 'Intune', text: t('zarządzanie laptopami: zgodność, szyfrowanie BitLocker, aplikacje', 'laptop management: compliance, BitLocker encryption, apps') },
      ],
      helpdesk: [
        t('reset MFA po zmianie telefonu', 'reset MFA after a phone change'),
        t('licencja i dostęp do skrzynki wspólnej', 'licences and shared mailbox access'),
        t('klucz odzyskiwania BitLocker dla laptopa', 'BitLocker recovery key for a laptop'),
        t('laptop „niezgodny” w Intune', 'a "non-compliant" laptop in Intune'),
      ],
      check: [
        { cmd: 'Test-NetConnection outlook.office365.com -Port 443', text: t('czy komputer w ogóle dochodzi do poczty w chmurze', 'can the computer reach cloud mail at all') },
      ],
    },
  },
  {
    id: 'REMOTE',
    kind: 'remote',
    hostname: 'LT-SPRZED-02',
    sub: t('laptop w domu · Wi-Fi', 'laptop at home · Wi-Fi'),
    sub2: t('jkozlowski', 'jkozlowski'),
    zone: { label: t('Praca zdalna', 'Remote work'), hint: t('dom pracownika', "employee's home"), color: '#fb923c', align: 'right' },
    layout: { x: 1180, y: 60, portrait: { x: 545, y: 60 } },
    info: {
      title: t('Praca zdalna przez VPN', 'Remote work over VPN'),
      lead: t(
        'Jan Kozłowski ze Sprzedaży pracuje z domu. Jego laptop nie jest w sieci firmy, więc dysk S: na FS01 widzi tylko przez VPN – szyfrowany tunel przez internet do routera R1.',
        'Jan Kozłowski from Sales works from home. His laptop is not on the company network, so it can only see drive S: on FS01 through the VPN – an encrypted tunnel over the internet to the R1 router.',
      ),
      itemsTitle: t('Jak to działa, krok po kroku', 'How it works, step by step'),
      items: [
        { name: '1', text: t('Laptop łączy się z internetem przez domowy router.', 'The laptop connects to the internet through the home router.') },
        { name: '2', text: t('Program VPN zestawia szyfrowany tunel do R1 (IKEv2/IPsec, porty UDP 500 i 4500).', 'The VPN client builds an encrypted tunnel to R1 (IKEv2/IPsec, UDP ports 500 and 4500).') },
        { name: '3', text: t('Login i hasło z AD sprawdza serwer NPS na DC01, a telefon prosi o potwierdzenie MFA.', 'NPS on DC01 checks the AD user name and password, and the phone asks for MFA approval.') },
        { name: '4', text: t('Laptop dostaje adres z puli VPN (10.10.80.x) i DNS 10.10.10.10 – widzi FS01 jak w biurze.', 'The laptop gets an address from the VPN pool (10.10.80.x) and DNS 10.10.10.10 – it sees FS01 like in the office.') },
        { name: '5', text: t('Teams i Outlook idą prosto do internetu, nie przez tunel (split tunneling).', 'Teams and Outlook go straight to the internet, not through the tunnel (split tunneling).') },
      ],
      helpdesk: [
        t('najpierw: czy w domu działa internet?', 'first: does the internet work at home?'),
        t('logowanie do VPN odrzucone: wygasłe hasło albo niezatwierdzone MFA', 'VPN sign-in rejected: expired password or unapproved MFA'),
        t('BitLocker prosi o klucz po aktualizacji – klucz jest w Intune', 'BitLocker asks for the key after an update – the key is in Intune'),
      ],
      check: [
        { cmd: 'ipconfig /all', text: t('czy jest karta VPN z adresem 10.10.80.x', 'is there a VPN adapter with a 10.10.80.x address') },
        { cmd: 'Test-NetConnection fs01 -Port 445', text: t('czy przez tunel widać serwer plików', 'can the file server be reached through the tunnel') },
      ],
    },
  },
];

export const outsideLinks: OutsideLink[] = [
  { id: 'OUT-M365', from: 'M365', to: 'INTERNET', kind: 'internet', label: t('HTTPS 443', 'HTTPS 443') },
  { id: 'OUT-HOME', from: 'REMOTE', to: 'INTERNET', kind: 'internet', label: t('internet domowy', 'home internet') },
  { id: 'OUT-VPN', from: 'REMOTE', to: 'R1', kind: 'vpn', label: t('tunel VPN', 'VPN tunnel') },
];

export const getOutside = (id: OutsideId) => outsideNodes.find((n) => n.id === id)!;
