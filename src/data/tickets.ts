/**
 * Zgłoszenia trybu Help Desk.
 * Każde zgłoszenie = treść od użytkownika + warianty awarii (lista Fault) + możliwe naprawy.
 * Terminal liczy wyniki poleceń z „topologia + awarie”, więc nowe zgłoszenie dopisujesz tutaj,
 * bez zmian w komponentach. Wariant jest losowany przy każdym otwarciu zgłoszenia.
 */
import type { Ticket } from '../types';
import { moreTickets } from './ticketsMore';
import { cloudTickets } from './ticketsCloud';
import { extraTickets } from './ticketsExtra';
import { securityTickets } from './ticketsSecurity';
import { adminTickets } from './ticketsAdmin';
import { applyMeta } from './ticketMeta';

const baseTickets: Ticket[] = [
  // ─────────────────────────────────────────────────────────────
  {
    id: 'logon-dns',
    category: 'network',
    priority: 'high',
    reporter: { user: 'jkowalska', device: 'PC-BIURO-01' },
    subject: { pl: 'Nie mogę się zalogować', en: 'I cannot sign in' },
    body: {
      pl: 'Dzień dobry, od rana przy logowaniu wyskakuje „Obecnie nie ma dostępnych serwerów logowania”. Wczoraj kolega „przyspieszał mi internet” i coś zmieniał w ustawieniach karty sieciowej. Pilne, mam raport na 10:00! – Joanna Kowalska, Biuro',
      en: 'Hi, since this morning sign-in says "There are currently no logon servers available". Yesterday a colleague was "speeding up my internet" and changed something in the network adapter settings. Urgent, report due at 10:00! – Joanna Kowalska, Office',
    },
    variants: [
      {
        id: 'dns-8888',
        faults: [{ type: 'setDns', device: 'PC-BIURO-01', dns: ['8.8.8.8'] }],
        correctFix: 'dns-auto',
        inShort: { pl: 'Ktoś wpisał na komputerze Joanny „internetowy” DNS 8.8.8.8. On nie zna firmowej domeny, więc komputer nie może znaleźć serwera logowania.', en: 'Someone set an "internet" DNS 8.8.8.8 on Joanna\'s PC. It doesn\'t know the company domain, so the PC can\'t find the logon server.' },
        rootCause: {
          pl: 'Na karcie sieciowej ręcznie ustawiono DNS 8.8.8.8. Publiczny DNS nie zna strefy firma.local, więc zapytanie SRV _ldap._tcp.dc._msdcs.firma.local „ucieka” do internetu i wraca z NXDOMAIN – komputer nie znajduje kontrolera domeny. Ping po IP do DC01 działa, po nazwie – nie.',
          en: 'DNS 8.8.8.8 was set manually on the adapter. Public DNS does not know firma.local, so the SRV query _ldap._tcp.dc._msdcs.firma.local "escapes" to the internet and returns NXDOMAIN – the PC cannot find a domain controller. Ping to DC01 by IP works, by name it does not.',
        },
        idealPath: ['ipconfig /all', 'nslookup -type=SRV _ldap._tcp.dc._msdcs.firma.local', 'ping 10.10.10.10'],
      },
    ],
    hints: [
      { pl: 'Komputer w domenie szuka kontrolera przez DNS. Sprawdź, jakiego serwera DNS używa (ipconfig /all).', en: 'A domain PC finds the DC through DNS. Check which DNS server it uses (ipconfig /all).' },
      { pl: 'Porównaj: ping 10.10.10.10 i ping dc01. Spróbuj nslookup -type=SRV _ldap._tcp.dc._msdcs.firma.local.', en: 'Compare: ping 10.10.10.10 and ping dc01. Try nslookup -type=SRV _ldap._tcp.dc._msdcs.firma.local.' },
    ],
    fixes: [
      { id: 'dns-auto', label: { pl: 'Przywróć „Uzyskaj adres serwera DNS automatycznie” (DHCP poda 10.10.10.10)', en: 'Restore "Obtain DNS server address automatically" (DHCP gives 10.10.10.10)' }, command: 'Set-DnsClientServerAddress -InterfaceAlias Ethernet -ResetServerAddresses', feedback: { pl: '', en: '' } },
      { id: 'dns-secondary', label: { pl: 'Zostaw 8.8.8.8 i dodaj 10.10.10.10 jako drugi DNS', en: 'Keep 8.8.8.8 and add 10.10.10.10 as secondary DNS' }, command: 'Set-DnsClientServerAddress -ServerAddresses 8.8.8.8,10.10.10.10', feedback: { pl: 'Windows pyta najpierw pierwszy serwer. 8.8.8.8 odpowie (NXDOMAIN to też odpowiedź), więc drugi nie zostanie użyty. W domenie DNS ma wskazywać tylko na kontrolery.', en: 'Windows asks the first server first. 8.8.8.8 answers (NXDOMAIN is an answer too), so the second one is never used. In a domain, DNS must point only to DCs.' } },
      { id: 'reset-pass', label: { pl: 'Zresetuj hasło użytkowniczki w AD', en: "Reset the user's password in AD" }, command: 'Set-ADAccountPassword jkowalska -Reset', feedback: { pl: 'Hasło nie ma tu nic do rzeczy – komputer w ogóle nie dociera do kontrolera domeny (błąd „brak serwerów logowania”, a nie „złe hasło”).', en: 'The password is irrelevant – the PC never reaches a domain controller ("no logon servers", not "wrong password").' } },
      { id: 'rejoin', label: { pl: 'Wypnij i ponownie dołącz komputer do domeny', en: 'Unjoin and rejoin the PC to the domain' }, command: 'Remove-Computer / Add-Computer -DomainName firma.local', feedback: { pl: 'Do ponownego dołączenia też potrzebny jest DNS wskazujący na DC – nie uda się, a niepotrzebnie psujesz relację zaufania komputera.', en: 'Rejoining also needs DNS pointing at the DC – it fails, and you needlessly break the computer trust.' } },
    ],
    verify: 'domain-logon',
  },

  // ─────────────────────────────────────────────────────────────
  {
    id: 'no-internet-apipa',
    category: 'network',
    priority: 'medium',
    reporter: { user: 'jkowalska', device: 'PC-BIURO-01' },
    subject: { pl: 'Nie mam internetu', en: 'No internet' },
    body: {
      pl: 'Po weekendzie włączyłam komputer i nie działa nic – ani internet, ani poczta. Ikonka sieci ma żółty wykrzyknik. Kolega obok ma internet. – Joanna',
      en: 'I turned the PC on after the weekend and nothing works – no internet, no mail. The network icon has a yellow exclamation mark. My colleague next to me has internet. – Joanna',
    },
    variants: [
      {
        id: 'dhcp-stopped',
        faults: [
          { type: 'serviceStopped', device: 'DC01', service: 'DHCP' },
          { type: 'apipa', device: 'PC-BIURO-01' },
        ],
        correctFix: 'start-dhcp',
        inShort: { pl: 'Na serwerze DC01 zatrzymała się usługa, która rozdaje adresy IP. Komputer Joanny nie dostał adresu, więc nie ma sieci.', en: 'The service that hands out IP addresses stopped on DC01. Joanna\'s PC didn\'t get an address, so it has no network.' },
        rootCause: {
          pl: 'Usługa DHCP Server na DC01 jest zatrzymana. Komputer po weekendzie nie odnowił dzierżawy i nadał sobie adres APIPA 169.254.x.x (bez bramy). Kolega ma jeszcze ważną 8-dniową dzierżawę, dlatego u niego działa – za kilka dni padliby wszyscy.',
          en: 'The DHCP Server service on DC01 is stopped. After the weekend the PC could not renew its lease and self-assigned an APIPA 169.254.x.x address (no gateway). The colleague still has a valid 8-day lease, which is why it works for him – in a few days everyone would be down.',
        },
        idealPath: ['ipconfig /all', 'ipconfig /renew', 'Get-Service DHCPServer -ComputerName DC01'],
      },
      {
        id: 'no-helper',
        faults: [
          { type: 'removeHelper', device: 'SW-CORE', iface: 'Vlan20' },
          { type: 'apipa', device: 'PC-BIURO-01' },
        ],
        correctFix: 'add-helper',
        inShort: { pl: 'Z przełącznika głównego zniknęło ustawienie, które przekazuje prośby o adres do DC01. Komputer nie dostał adresu IP.', en: 'The setting that forwards address requests to DC01 disappeared from the core switch. The PC didn\'t get an IP address.' },
        rootCause: {
          pl: 'Z interfejsu Vlan20 na SW-CORE zniknęło „ip helper-address 10.10.10.10” (np. po zmianie konfiguracji w piątek). Broadcast DHCP Discover nie przechodzi przez router, więc nie trafia do DC01 – komputer dostaje APIPA 169.254.x.x. Usługa DHCP działa, inne VLAN-y mają adresy.',
          en: '"ip helper-address 10.10.10.10" disappeared from Vlan20 on SW-CORE (e.g. after a Friday config change). The DHCP Discover broadcast is not forwarded by the router, so it never reaches DC01 – the PC gets APIPA 169.254.x.x. The DHCP service is running, other VLANs have addresses.',
        },
        idealPath: ['ipconfig /all', 'ipconfig /renew', 'Get-Service DHCPServer -ComputerName DC01', 'ssh SW-CORE', 'show running-config interface vlan20'],
      },
    ],
    hints: [
      { pl: 'Zacznij od ipconfig /all. Adres zaczynający się od 169.254 to APIPA – Windows nadaje go sobie sam, gdy nie dostanie odpowiedzi od DHCP.', en: 'Start with ipconfig /all. An address starting with 169.254 is APIPA – Windows assigns it itself when DHCP does not answer.' },
      { pl: 'DHCP w tej sieci to usługa na DC01, a broadcast z VLAN 20 przenosi do niej SW-CORE (ip helper-address). Sprawdź oba elementy: Get-Service … -ComputerName DC01 oraz ssh SW-CORE → show running-config interface vlan20.', en: 'DHCP here is a service on DC01, and SW-CORE relays VLAN 20 broadcasts to it (ip helper-address). Check both: Get-Service … -ComputerName DC01 and ssh SW-CORE → show running-config interface vlan20.' },
    ],
    fixes: [
      { id: 'start-dhcp', label: { pl: 'Uruchom usługę DHCP Server na DC01 i odnów adres', en: 'Start the DHCP Server service on DC01 and renew' }, command: 'Start-Service DHCPServer -ComputerName DC01; ipconfig /renew', feedback: { pl: '', en: '' }, feedbackByVariant: { 'no-helper': { pl: 'Usługa DHCP działa (Get-Service pokazuje Running) – zapytanie po prostu do niej nie dociera. Sprawdź, co przenosi broadcast z VLAN 20.', en: 'The DHCP service is running (Get-Service shows Running) – the request simply never reaches it. Check what relays the VLAN 20 broadcast.' } } },
      { id: 'add-helper', label: { pl: 'Dodaj „ip helper-address 10.10.10.10” na Vlan20 (SW-CORE)', en: 'Add "ip helper-address 10.10.10.10" on Vlan20 (SW-CORE)' }, command: 'SW-CORE(config)# interface vlan20 → ip helper-address 10.10.10.10', feedback: { pl: '', en: '' }, feedbackByVariant: { 'dhcp-stopped': { pl: 'Helper jest skonfigurowany (show run int vlan20) – relay działa, ale po drugiej stronie nikt nie odpowiada.', en: 'The helper is configured (show run int vlan20) – the relay works, but nobody answers on the other side.' } } },
      { id: 'static-ip', label: { pl: 'Ustaw na komputerze statyczny adres 10.10.20.150', en: 'Set a static address 10.10.20.150 on the PC' }, command: 'New-NetIPAddress -IPAddress 10.10.20.150 …', feedback: { pl: 'Objaw zniknie, przyczyna zostanie: kolejne komputery będą tracić adresy, a ręczny adres może kolidować z pulą DHCP. Help desk naprawia przyczynę, nie objaw.', en: 'The symptom goes away, the cause stays: more PCs will lose addresses, and a manual address may collide with the DHCP pool. Help desk fixes the cause, not the symptom.' } },
      { id: 'reinstall-nic', label: { pl: 'Przeinstaluj sterownik karty sieciowej', en: 'Reinstall the network adapter driver' }, command: 'pnputil /remove-device …', feedback: { pl: 'Karta działa – ma link i nadała sobie APIPA. Problem jest po stronie DHCP, nie sterownika.', en: 'The adapter works – it has link and assigned itself APIPA. The problem is on the DHCP side, not the driver.' } },
    ],
    verify: 'dhcp-dora',
  },

  // ─────────────────────────────────────────────────────────────
  {
    id: 'missing-drive',
    category: 'ad',
    priority: 'medium',
    reporter: { user: 'awisniewska', device: 'PC-KSIEG-01' },
    subject: { pl: 'Nie widzę dysku Księgowość', en: 'I cannot see the Accounting drive' },
    body: {
      pl: 'Od dzisiaj nie mam dysku K:. Jak wpisuję \\\\FS01\\Ksiegowosc, pokazuje „Brak dostępu”. Wczoraj była reorganizacja grup w AD. Reszta działa normalnie. – Anna Wiśniewska, Księgowość',
      en: 'Since today drive K: is gone. When I type \\\\FS01\\Ksiegowosc it says "Access denied". Yesterday AD groups were reorganised. Everything else works. – Anna Wiśniewska, Accounting',
    },
    variants: [
      {
        id: 'not-in-group',
        faults: [{ type: 'removeFromGroup', user: 'awisniewska', group: 'GG_Ksiegowosc' }],
        correctFix: 'add-group',
        inShort: { pl: 'Anna wypadła z grupy Księgowości w AD. Sieć działa, ale serwer plików jej nie wpuszcza, bo nie jest w tej grupie.', en: 'Anna was removed from the Accounting group in AD. The network works, but the file server won\'t let her in because she\'s not in that group.' },
        rootCause: {
          pl: 'Podczas porządków w AD użytkowniczka wypadła z grupy GG_Ksiegowosc. Uprawnienia udziału i NTFS do \\\\FS01\\Ksiegowosc ma tylko ta grupa, a GPO mapuje dysk K: tylko jej członkom (item-level targeting). Sieć działa poprawnie – to problem uprawnień.',
          en: 'During the AD clean-up the user was dropped from GG_Ksiegowosc. Only that group has share and NTFS permissions to \\\\FS01\\Ksiegowosc, and the GPO maps drive K: only for its members (item-level targeting). The network is fine – it is a permissions problem.',
        },
        idealPath: ['net use', 'net use K: \\\\FS01\\Ksiegowosc', 'whoami /groups', 'Get-ADPrincipalGroupMembership awisniewska'],
      },
    ],
    hints: [
      { pl: 'Komunikat „Brak dostępu” (System error 5) to nie problem sieci – sprawdź ping fs01, a potem uprawnienia.', en: '"Access denied" (System error 5) is not a network problem – check ping fs01, then permissions.' },
      { pl: 'Kto ma dostęp do udziału? Sprawdź grupy użytkowniczki: whoami /groups albo Get-ADPrincipalGroupMembership awisniewska.', en: 'Who has access to the share? Check her groups: whoami /groups or Get-ADPrincipalGroupMembership awisniewska.' },
    ],
    fixes: [
      { id: 'add-group', label: { pl: 'Dodaj użytkowniczkę do GG_Ksiegowosc, potem wylogowanie (nowy bilet Kerberos)', en: 'Add the user to GG_Ksiegowosc, then sign out (new Kerberos ticket)' }, command: 'Add-ADGroupMember GG_Ksiegowosc -Members awisniewska', feedback: { pl: '', en: '' } },
      { id: 'everyone-full', label: { pl: 'Nadaj „Everyone: Full Control” na udziale Ksiegowosc', en: 'Grant "Everyone: Full Control" on the Ksiegowosc share' }, command: 'Grant-SmbShareAccess -Name Ksiegowosc -AccountName Everyone -AccessRight Full', feedback: { pl: 'Zadziała, ale otwierasz dane finansowe całej firmie (i gościom domeny). Zasada najmniejszych uprawnień: dostęp przez grupę, nie dla wszystkich.', en: 'It works, but you open financial data to the whole company. Least privilege: access through the group, not for everyone.' } },
      { id: 'manual-map', label: { pl: 'Zmapuj dysk ręcznie: net use K: \\\\FS01\\Ksiegowosc /persistent:yes', en: 'Map the drive manually: net use K: \\\\FS01\\Ksiegowosc /persistent:yes' }, command: 'net use K: \\\\FS01\\Ksiegowosc /persistent:yes', feedback: { pl: 'Mapowanie nie daje uprawnień – dostaniesz ten sam „System error 5: Access is denied”.', en: 'Mapping does not grant permissions – you get the same "System error 5: Access is denied".' } },
      { id: 'move-ou', label: { pl: 'Przenieś konto do OU=Ksiegowosc', en: 'Move the account to OU=Ksiegowosc' }, command: 'Move-ADObject …', feedback: { pl: 'Konto już jest w OU=Ksiegowosc (GPO się stosuje – sprawdź gpresult /r). OU decyduje o GPO, a o dostępie do plików – grupy.', en: 'The account is already in OU=Ksiegowosc (the GPO applies – check gpresult /r). OUs drive GPOs; file access is driven by groups.' } },
    ],
    verify: 'smb-share',
  },

  // ─────────────────────────────────────────────────────────────
  {
    id: 'account-locked',
    category: 'ad',
    priority: 'high',
    reporter: { user: 'pnowak', device: 'PC-BIURO-02' },
    subject: { pl: 'Konto zablokowane', en: 'Account locked out' },
    body: {
      pl: 'Wróciłem z urlopu, chyba pomyliłem hasło kilka razy i teraz Windows pisze „Konto odwołane jest obecnie zablokowane”. Telefon też co chwilę pyta o hasło do poczty. – Piotr Nowak',
      en: 'Back from holiday, I probably mistyped the password a few times and now Windows says "The referenced account is currently locked out". My phone keeps asking for the mail password too. – Piotr Nowak',
    },
    variants: [
      {
        id: 'lockout',
        faults: [{ type: 'lockout', user: 'pnowak' }],
        correctFix: 'unlock',
        inShort: { pl: 'Piotr kilka razy wpisał złe hasło (telefon też próbował starym), więc AD zablokował konto na 15 minut.', en: 'Piotr typed a wrong password several times (his phone also tried an old one), so AD locked the account for 15 minutes.' },
        rootCause: {
          pl: 'Polityka domeny blokuje konto po 5 błędnych hasłach na 15 minut. Część prób pochodziła z telefonu ze starym hasłem do poczty – po odblokowaniu trzeba je tam zaktualizować, inaczej konto zaraz zablokuje się ponownie.',
          en: 'Domain policy locks the account for 15 minutes after 5 bad passwords. Some attempts came from the phone with the old mail password – after unlocking it must be updated there or the account locks again.',
        },
        idealPath: ['Search-ADAccount -LockedOut', 'Get-ADUser pnowak -Properties LockedOut,BadLogonCount'],
      },
    ],
    hints: [
      { pl: 'Problem nie jest w sieci – sprawdź stan konta w AD: Get-ADUser pnowak -Properties *.', en: 'It is not a network problem – check the account in AD: Get-ADUser pnowak -Properties *.' },
      { pl: 'Szybka lista zablokowanych kont: Search-ADAccount -LockedOut.', en: 'Quick list of locked accounts: Search-ADAccount -LockedOut.' },
    ],
    fixes: [
      { id: 'unlock', label: { pl: 'Odblokuj konto i poproś o zmianę hasła w telefonie', en: 'Unlock the account and ask to update the password on the phone' }, command: 'Unlock-ADAccount -Identity pnowak', feedback: { pl: '', en: '' } },
      { id: 'reset', label: { pl: 'Zresetuj hasło', en: 'Reset the password' }, command: 'Set-ADAccountPassword pnowak -Reset', feedback: { pl: 'Reset hasła nie zdejmuje blokady (to osobna flaga), a użytkownik pamięta hasło – pomylił je tylko na telefonie. Niepotrzebna zmiana.', en: 'A password reset does not clear the lockout (separate flag), and the user knows the password – the phone was the problem. Unneeded change.' } },
      { id: 'wait', label: { pl: 'Powiedz, żeby odczekał 15 minut', en: 'Tell him to wait 15 minutes' }, command: '—', feedback: { pl: 'Blokada sama minie, ale telefon ze starym hasłem zablokuje konto znowu. Do tego użytkownik czeka, a zgłoszenie ma priorytet wysoki.', en: 'The lockout expires, but the phone with the old password locks it again. And the user waits on a high-priority ticket.' } },
      { id: 'disable-policy', label: { pl: 'Wyłącz blokadę kont w Default Domain Policy', en: 'Disable account lockout in Default Domain Policy' }, command: 'Set-ADDefaultDomainPasswordPolicy -LockoutThreshold 0', feedback: { pl: 'To osłabia bezpieczeństwo całej domeny (ataki słownikowe na hasła) z powodu jednego użytkownika.', en: 'This weakens security for the whole domain (password guessing) because of one user.' } },
    ],
    verify: {
      id: 'verify-unlock',
      title: { pl: 'Weryfikacja: pnowak loguje się ponownie', en: 'Verification: pnowak signs in again' },
      summary: { pl: 'Kerberos AS-REQ po odblokowaniu konta.', en: 'Kerberos AS-REQ after unlocking the account.' },
      steps: [
        {
          id: 'as-req',
          title: { pl: '1. AS-REQ pnowak', en: '1. AS-REQ pnowak' },
          protocol: 'KERBEROS', from: 'PC-BIURO-02', to: 'DC01', transport: 'TCP', tcpFlags: 'PSH, ACK',
          src: { ip: '10.10.20.102', port: 50211 }, dst: { ip: '10.10.10.10', port: 88 },
          app: { protocol: 'KERBEROS', summary: { pl: 'AS-REQ pnowak@FIRMA.LOCAL', en: 'AS-REQ pnowak@FIRMA.LOCAL' } },
          simple: { pl: 'Piotr loguje się jeszcze raz. Konto jest już odblokowane.', en: 'Piotr logs on again. The account is unlocked now.' },
          explanation: { pl: 'Przed odblokowaniem KDC odpowiadał błędem KDC_ERR_CLIENT_REVOKED (konto zablokowane). Teraz flaga lockout jest zdjęta, a licznik błędnych haseł wyzerowany.', en: 'Before unlocking the KDC replied KDC_ERR_CLIENT_REVOKED (account locked). Now the lockout flag is cleared and the bad password count reset.' },
        },
        {
          id: 'as-rep',
          title: { pl: '2. AS-REP – TGT wydany', en: '2. AS-REP – TGT issued' },
          protocol: 'KERBEROS', from: 'DC01', to: 'PC-BIURO-02', transport: 'TCP', tcpFlags: 'PSH, ACK',
          src: { ip: '10.10.10.10', port: 88 }, dst: { ip: '10.10.20.102', port: 50211 },
          app: { protocol: 'KERBEROS', summary: { pl: 'AS-REP: TGT dla pnowak', en: 'AS-REP: TGT for pnowak' } },
          simple: { pl: 'Hasło się zgadza, DC01 wpuszcza użytkownika. Jeszcze tylko nowe hasło w telefonie.', en: 'The password matches and DC01 lets Piotr in. Just update the password on the phone.' },
          explanation: { pl: 'Logowanie działa. Na koniec: zaktualizuj hasło w telefonie, inaczej po kilku próbach synchronizacji poczty konto znowu się zablokuje.', en: 'Sign-in works. Finally: update the password on the phone, otherwise mail sync will lock the account again after a few tries.' },
        },
      ],
    },
  },

  // ─────────────────────────────────────────────────────────────
  {
    id: 'one-desk-dead',
    category: 'network',
    priority: 'high',
    reporter: { user: 'pnowak', device: 'PC-BIURO-02' },
    subject: { pl: 'Nic nie działa na jednym stanowisku', en: 'Nothing works at one desk' },
    body: {
      pl: 'Przesiadłem się na biurko przy oknie (PC-BIURO-02) i tu nic nie działa – ani internet, ani dyski, ani drukarka. Na innych komputerach wszystko OK. Rano ktoś z IT „porządkował szafę”. – Piotr Nowak',
      en: 'I moved to the desk by the window (PC-BIURO-02) and nothing works here – no internet, drives or printer. Other PCs are fine. Someone from IT was "tidying the rack" this morning. – Piotr Nowak',
    },
    variants: [
      {
        id: 'wrong-vlan',
        faults: [
          { type: 'wrongAccessVlan', device: 'SW-BIURO', iface: 'Gi1/0/2', vlan: 30 },
          { type: 'apipa', device: 'PC-BIURO-02' },
        ],
        correctFix: 'set-vlan20',
        inShort: { pl: 'Ktoś przełączył gniazdko przy biurku do sieci Księgowości. Komputer Piotra trafił do złej sieci i nikt mu nie odpowiada.', en: 'Someone moved the desk\'s wall port to the Accounting network. Piotr\'s PC ended up in the wrong network and nobody answers it.' },
        rootCause: {
          pl: 'Port Gi1/0/2 na SW-BIURO przypisano do VLAN 30 (Księgowość). VLAN 30 nie jest przepuszczany przez trunk SW-BIURO ↔ SW-CORE (allowed 20,99), więc komputer jest sam w swojej domenie rozgłoszeniowej: brak DHCP → APIPA, brak bramy. Usługi i reszta sieci działają poprawnie.',
          en: 'Port Gi1/0/2 on SW-BIURO was assigned to VLAN 30 (Accounting). VLAN 30 is not allowed on the SW-BIURO ↔ SW-CORE trunk (allowed 20,99), so the PC is alone in its broadcast domain: no DHCP → APIPA, no gateway. Services and the rest of the network are fine.',
        },
        idealPath: ['ipconfig /all', 'ssh SW-BIURO', 'show interfaces status', 'show vlan brief'],
      },
      {
        id: 'err-disabled',
        faults: [{ type: 'errDisabled', device: 'SW-BIURO', iface: 'Gi1/0/2' }],
        correctFix: 'shut-noshut',
        inShort: { pl: 'Ktoś podłączył pod biurkiem mały przełącznik. Przełącznik w szafie uznał to za zagrożenie i wyłączył gniazdko.', en: 'Someone plugged a small switch in under the desk. The switch in the rack saw it as a threat and shut the port down.' },
        rootCause: {
          pl: 'Port Gi1/0/2 jest w stanie err-disabled: BPDU Guard wykrył ramki BPDU – ktoś podłączył pod biurkiem mały przełącznik. Port jest wyłączony, więc karta sieciowa widzi „Media disconnected”. Trzeba usunąć urządzenie i podnieść port (shutdown / no shutdown).',
          en: 'Port Gi1/0/2 is err-disabled: BPDU Guard saw BPDUs – someone plugged a small switch under the desk. The port is shut, so the adapter shows "Media disconnected". Remove the device and bounce the port (shutdown / no shutdown).',
        },
        idealPath: ['ipconfig', 'ssh SW-BIURO', 'show interfaces status', 'show logging'],
      },
    ],
    hints: [
      { pl: 'Skoro działa wszędzie poza jednym stanowiskiem, problem jest „blisko” – karta, kabel albo port przełącznika. Zacznij od ipconfig.', en: 'If it works everywhere but one desk, the problem is "close" – adapter, cable or switch port. Start with ipconfig.' },
      { pl: 'Zaloguj się na przełącznik dostępowy: ssh SW-BIURO, potem show interfaces status (i ewentualnie show logging / show vlan brief).', en: 'Log in to the access switch: ssh SW-BIURO, then show interfaces status (and maybe show logging / show vlan brief).' },
    ],
    fixes: [
      { id: 'set-vlan20', label: { pl: 'Ustaw port Gi1/0/2 z powrotem w VLAN 20', en: 'Put port Gi1/0/2 back into VLAN 20' }, command: 'interface Gi1/0/2 → switchport access vlan 20', feedback: { pl: '', en: '' }, feedbackByVariant: { 'err-disabled': { pl: 'Port jest w VLAN 20 (show interfaces status) – ale w ogóle nie działa: status err-disabled.', en: 'The port is in VLAN 20 (show interfaces status) – but it is down: err-disabled.' } } },
      { id: 'shut-noshut', label: { pl: 'Usuń przełącznik spod biurka i podnieś port: shutdown / no shutdown', en: 'Remove the desk switch and bounce the port: shutdown / no shutdown' }, command: 'interface Gi1/0/2 → shutdown → no shutdown', feedback: { pl: '', en: '' }, feedbackByVariant: { 'wrong-vlan': { pl: 'Port działa (connected) – restart nic nie zmieni, bo jest w złym VLAN-ie.', en: 'The port is up (connected) – bouncing it changes nothing, it is in the wrong VLAN.' } } },
      { id: 'trunk-add30', label: { pl: 'Dodaj VLAN 30 do trunku SW-BIURO ↔ SW-CORE', en: 'Add VLAN 30 to the SW-BIURO ↔ SW-CORE trunk' }, command: 'switchport trunk allowed vlan add 30', feedback: { pl: 'Komputer biura dostałby adres z księgowości (10.10.30.x) i inne uprawnienia sieciowe. Leczysz objaw i mieszasz segmenty – port ma być w VLAN 20.', en: 'The office PC would get an accounting address (10.10.30.x) and its network rights. You treat the symptom and mix segments – the port belongs in VLAN 20.' } },
      { id: 'replace-pc', label: { pl: 'Wymień komputer na zapasowy', en: 'Swap the PC for a spare' }, command: '—', feedback: { pl: 'Nowy komputer w tym samym porcie będzie miał ten sam problem – usterka jest na przełączniku.', en: 'A new PC in the same port has the same problem – the fault is on the switch.' } },
    ],
    verify: {
      id: 'verify-port',
      title: { pl: 'Weryfikacja: PC-BIURO-02 znowu w sieci', en: 'Verification: PC-BIURO-02 back online' },
      summary: { pl: 'Ping bramy i zapytanie DNS po naprawie portu.', en: 'Gateway ping and DNS query after the port fix.' },
      steps: [
        {
          id: 'ping-gw',
          title: { pl: '1. Ping bramy 10.10.20.1', en: '1. Ping the gateway 10.10.20.1' },
          protocol: 'ICMP', from: 'PC-BIURO-02', to: 'SW-CORE', transport: 'ICMP',
          src: { ip: '10.10.20.102' }, dst: { ip: '10.10.20.1' },
          app: { protocol: 'ICMP', summary: { pl: 'ICMP Echo Request', en: 'ICMP Echo Request' } },
          simple: { pl: 'Gniazdko jest naprawione. Komputer dostał adres i „widzi” bramę sieci.', en: 'The port is fixed. The PC got an address and can reach the network gateway.' },
          explanation: { pl: 'Port znowu jest w VLAN 20 i w stanie connected. Komputer odnowił adres z DHCP (10.10.20.102) i osiąga bramę – SVI Vlan20 na SW-CORE.', en: 'The port is back in VLAN 20 and connected. The PC renewed its DHCP address (10.10.20.102) and reaches the gateway – SVI Vlan20 on SW-CORE.' },
        },
        {
          id: 'dns',
          title: { pl: '2. DNS do DC01', en: '2. DNS to DC01' },
          protocol: 'DNS', from: 'PC-BIURO-02', to: 'DC01', transport: 'UDP',
          src: { ip: '10.10.20.102', port: 59110 }, dst: { ip: '10.10.10.10', port: 53 },
          app: { protocol: 'DNS', summary: { pl: 'DNS Query A fs01.firma.local', en: 'DNS Query A fs01.firma.local' } },
          simple: { pl: 'Komputer znowu rozmawia z serwerami firmy: działają dyski, drukarka i logowanie.', en: 'The PC talks to company servers again: drives, printer and logon work.' },
          explanation: { pl: 'Routing między VLAN-ami działa – stanowisko ma znowu dostęp do domeny, dysków i drukarki.', en: 'Inter-VLAN routing works – the desk has access to the domain, drives and printer again.' },
        },
      ],
    },
  },
];

/** Wszystkie zgłoszenia trybu Help Desk (podstawowe + rozszerzone). */
export const tickets: Ticket[] = applyMeta([...baseTickets, ...moreTickets, ...cloudTickets, ...extraTickets, ...securityTickets, ...adminTickets]);
