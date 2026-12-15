/**
 * Baza wiedzy Help Desku i słowniczek – krótkie, proste instrukcje, takie jak w firmowej wiki.
 * Zgłoszenia wskazują powiązane artykuły (Ticket.kb).
 */
import type { LocalizedText } from '../types';

const t = (pl: string, en: string): LocalizedText => ({ pl, en });

export interface KbArticle {
  id: string;
  title: LocalizedText;
  /** O czym jest artykuł – jedno, dwa zdania. */
  intro: LocalizedText;
  steps: LocalizedText[];
  /** Przydatne polecenia: polecenie + co robi. */
  cmds?: [string, LocalizedText][];
}

export const KB: KbArticle[] = [
  {
    id: 'network-first-steps',
    title: t('Brak sieci – pierwsze kroki', 'No network – first steps'),
    intro: t('Idź od dołu: kabel, adres IP, brama, DNS. Każdy krok wyklucza jedną warstwę.', 'Work bottom-up: cable, IP address, gateway, DNS. Each step rules out one layer.'),
    steps: [
      t('Czy działa tylko u tej osoby, czy u wielu? Wiele osób = problem centralny (switch, serwer).', 'One person or many? Many = a central problem (switch, server).'),
      t('Kabel i dioda przy gnieździe – świeci? Ikona sieci w zasobniku.', 'Cable and port LED – lit? Network icon in the tray.'),
      t('ipconfig /all – jest adres z właściwej sieci? 169.254.x.x = brak DHCP.', 'ipconfig /all – is the address from the right network? 169.254.x.x = no DHCP.'),
      t('ping brama → ping serwer → nslookup nazwa. Pierwszy błąd wskazuje warstwę.', 'ping gateway → ping server → nslookup name. The first failure shows the layer.'),
    ],
    cmds: [
      ['ipconfig /all', t('adres, maska, brama, DNS, DHCP', 'address, mask, gateway, DNS, DHCP')],
      ['ping 10.10.20.1', t('czy brama odpowiada', 'does the gateway answer')],
      ['Test-NetConnection FS01 -Port 445', t('czy serwer plików odpowiada na porcie SMB', 'does the file server answer on the SMB port')],
      ['tracert 8.8.8.8', t('na którym routerze ginie ruch', 'which router drops the traffic')],
    ],
  },
  {
    id: 'ip-basics',
    title: t('IP, maska, brama, DNS – w prostych słowach', 'IP, mask, gateway, DNS – in plain words'),
    intro: t('Adres IP to „numer domu” komputera, maska mówi, które domy są na tej samej ulicy, brama to wyjazd z osiedla, a DNS to książka telefoniczna.', 'The IP address is the computer\'s "house number", the mask says which houses are on the same street, the gateway is the exit from the estate and DNS is the phone book.'),
    steps: [
      t('Komputery z tej samej sieci (np. 10.10.20.x/24) rozmawiają bezpośrednio.', 'Computers in the same network (e.g. 10.10.20.x/24) talk directly.'),
      t('Do innej sieci ruch idzie przez bramę (u nas zawsze .1).', 'Traffic to another network goes via the gateway (always .1 here).'),
      t('W domenie DNS musi wskazywać kontroler domeny (10.10.10.10) – inaczej logowanie i dyski nie działają.', 'In a domain, DNS must point to the domain controller (10.10.10.10) – otherwise logon and drives fail.'),
    ],
  },
  {
    id: 'apipa',
    title: t('Adres 169.254.x.x (APIPA)', 'A 169.254.x.x address (APIPA)'),
    intro: t('Windows nadaje sobie taki adres, gdy nikt nie odpowiedział na prośbę o adres (DHCP). Komputer jest wtedy „sam”.', 'Windows gives itself this address when nobody answered its address request (DHCP). The computer is then "alone".'),
    steps: [
      t('Jedna osoba: kabel, port w złym VLAN-ie, port wyłączony.', 'One person: cable, port in the wrong VLAN, port disabled.'),
      t('Cały dział: serwer DHCP zatrzymany albo brak ip helper-address na bramie.', 'Whole department: DHCP server stopped or no ip helper-address on the gateway.'),
      t('Po naprawie: ipconfig /renew.', 'After the fix: ipconfig /renew.'),
    ],
    cmds: [
      ['Get-Service DHCPServer -ComputerName DC01', t('czy serwer DHCP działa', 'is the DHCP server running')],
      ['ipconfig /renew', t('poproś ponownie o adres', 'request an address again')],
    ],
  },
  {
    id: 'dns-domain',
    title: t('DNS w domenie', 'DNS in a domain'),
    intro: t('Komputer w domenie znajduje kontroler domeny przez DNS. Publiczny DNS (8.8.8.8) nie zna nazwy firma.local.', 'A domain computer finds the domain controller through DNS. A public DNS (8.8.8.8) does not know firma.local.'),
    steps: [
      t('Objaw: internet działa, ale logowanie, dyski i drukarki nie.', 'Symptom: internet works, but logon, drives and printers do not.'),
      t('Sprawdź: ipconfig /all → Serwery DNS; nslookup dc01.firma.local.', 'Check: ipconfig /all → DNS servers; nslookup dc01.firma.local.'),
      t('Napraw: DNS automatycznie (z DHCP) albo ręcznie 10.10.10.10.', 'Fix: DNS automatic (from DHCP) or manually 10.10.10.10.'),
    ],
    cmds: [
      ['nslookup dc01.firma.local', t('czy DNS zna kontroler domeny', 'does DNS know the domain controller')],
      ['ipconfig /flushdns', t('wyczyść pamięć podręczną DNS', 'clear the DNS cache')],
    ],
  },
  {
    id: 'vlan-ports',
    title: t('VLAN-y i porty switcha', 'VLANs and switch ports'),
    intro: t('Każdy dział ma swój VLAN. Port, do którego wpięty jest komputer, musi być w VLAN-ie działu.', 'Each department has its own VLAN. The port the PC is plugged into must be in the department VLAN.'),
    steps: [
      t('show interfaces status – stan portów i ich VLAN.', 'show interfaces status – port states and their VLANs.'),
      t('err-disabled = port wyłączony przez zabezpieczenie: shutdown, no shutdown.', 'err-disabled = port shut by a protection: shutdown, no shutdown.'),
      t('Zły VLAN: configure terminal → interface Gi1/0/x → switchport access vlan N.', 'Wrong VLAN: configure terminal → interface Gi1/0/x → switchport access vlan N.'),
    ],
    cmds: [
      ['ssh SW-BIURO', t('połącz się ze switchem', 'connect to the switch')],
      ['show interfaces status', t('porty, VLAN-y, stan', 'ports, VLANs, state')],
      ['show mac address-table', t('który komputer jest na którym porcie', 'which PC is on which port')],
    ],
  },
  {
    id: 'many-users',
    title: t('Nie działa wielu osobom naraz', 'Many people affected at once'),
    intro: t('Gdy dzwoni kilka osób z tym samym problemem, szukaj wspólnego elementu: switch, serwer, łącze.', 'When several people call with the same problem, look for the common element: switch, server, link.'),
    steps: [
      t('Jeden dział = switch działu albo jego połączenie z rdzeniem.', 'One department = that department\'s switch or its uplink.'),
      t('Wszyscy = rdzeń, serwer (DC01, DHCP, DNS) albo internet.', 'Everyone = core, server (DC01, DHCP, DNS) or internet.'),
      t('Daj znać pozostałym zgłaszającym, że sprawa jest znana (jedno zgłoszenie główne).', 'Tell the other callers the issue is known (one master ticket).'),
    ],
  },
  {
    id: 'guest-wifi',
    title: t('Wi-Fi dla gości', 'Guest Wi-Fi'),
    intro: t('Goście są w osobnym VLAN-ie 40: mają internet, ale nie widzą firmowych serwerów. To celowe.', 'Guests are in a separate VLAN 40: internet yes, company servers no. That is on purpose.'),
    steps: [
      t('Nie podłączaj gości do sieci firmowej ani nie dawaj hasła do niej.', 'Do not connect guests to the company network or give its password.'),
      t('Pliki dla gościa: udostępnij przez OneDrive/link, nie przez dysk firmowy.', 'Files for a guest: share via OneDrive/link, not a company drive.'),
    ],
  },
  {
    id: 'account-states',
    title: t('Stany konta: zablokowane, wyłączone, hasło wygasło', 'Account states: locked, disabled, password expired'),
    intro: t('Trzy różne sytuacje, trzy różne naprawy. Najpierw sprawdź, która to.', 'Three different situations, three different fixes. Check which one first.'),
    steps: [
      t('Zablokowane (LockedOut) – za dużo złych haseł. Odblokuj; hasło zostaje.', 'Locked out – too many bad passwords. Unlock; the password stays.'),
      t('Wyłączone (Enabled = False) – ktoś celowo wyłączył. Ustal dlaczego, zanim włączysz.', 'Disabled (Enabled = False) – someone did it on purpose. Find out why before enabling.'),
      t('Hasło wygasło – reset z wymuszeniem zmiany przy logowaniu.', 'Password expired – reset with change required at logon.'),
    ],
    cmds: [
      ['Get-ADUser <login> -Properties LockedOut,Enabled,PasswordExpired', t('stan konta', 'account state')],
      ['Unlock-ADAccount <login>', t('odblokuj konto', 'unlock the account')],
    ],
  },
  {
    id: 'password-reset',
    title: t('Reset hasła krok po kroku', 'Password reset step by step'),
    intro: t('Reset hasła to najczęstsze zgłoszenie – i ulubiony cel oszustów. Zawsze najpierw tożsamość.', 'A password reset is the most common ticket – and a favourite target of fraudsters. Identity always comes first.'),
    steps: [
      t('Zweryfikuj tożsamość (patrz: Weryfikacja tożsamości).', 'Verify identity (see: Caller identity check).'),
      t('Ustaw hasło tymczasowe i zaznacz „Użytkownik musi zmienić hasło przy logowaniu”.', 'Set a temporary password and tick "User must change password at next logon".'),
      t('Nigdy nie ustawiaj „Hasło nigdy nie wygasa” zwykłym użytkownikom.', 'Never set "Password never expires" for regular users.'),
    ],
    cmds: [
      ['Set-ADAccountPassword <login> -Reset', t('ustaw nowe hasło', 'set a new password')],
      ['Set-ADUser <login> -ChangePasswordAtLogon $true', t('wymuś zmianę przy logowaniu', 'require change at logon')],
    ],
  },
  {
    id: 'identity',
    title: t('Weryfikacja tożsamości dzwoniącego', 'Caller identity check'),
    intro: t('Zanim zresetujesz hasło, odblokujesz konto, zmienisz MFA albo podasz klucz BitLocker – upewnij się, kto dzwoni.', 'Before resetting a password, unlocking, changing MFA or giving a BitLocker key – make sure who is calling.'),
    steps: [
      t('Zapytaj o coś, czego oszust nie wie (numer pracownika, przełożony).', 'Ask for something a fraudster does not know (employee number, manager).'),
      t('Oddzwoń na numer z firmowej książki adresowej, nie na podany w rozmowie.', 'Call back on the directory number, not one given in the call.'),
      t('Presja czasu („prezes czeka!”) to typowa socjotechnika – nie skracaj procedury.', 'Time pressure ("the CEO is waiting!") is classic social engineering – do not skip steps.'),
    ],
  },
  {
    id: 'groups-ou',
    title: t('Grupy i OU – skąd biorą się uprawnienia', 'Groups and OUs – where permissions come from'),
    intro: t('OU (folder w AD) decyduje o zasadach (GPO), a grupa – o dostępie do danych.', 'The OU (folder in AD) decides the policies (GPO); the group decides data access.'),
    steps: [
      t('Brak dysku działu: sprawdź grupy (Get-ADUser -Properties MemberOf) i OU.', 'Missing department drive: check groups (Get-ADUser -Properties MemberOf) and OU.'),
      t('Uprawnienia nadaje się grupom, nigdy pojedynczym osobom ani „Wszystkim”.', 'Permissions go to groups, never to single people or "Everyone".'),
      t('Po dodaniu do grupy użytkownik musi się wylogować i zalogować.', 'After adding to a group the user must sign out and in.'),
    ],
    cmds: [
      ['Get-ADUser <login> -Properties MemberOf', t('grupy użytkownika', 'user\'s groups')],
      ['Add-ADGroupMember GG_Ksiegowosc -Members <login>', t('dodaj do grupy', 'add to group')],
      ['gpresult /r', t('jakie zasady (GPO) dostał komputer i użytkownik', 'which policies (GPO) applied')],
    ],
  },
  {
    id: 'group-policy',
    title: t('Zasady grupy (GPO) – jak działają i jak je sprawdzić', 'Group Policy (GPO) – how it works and how to check it'),
    intro: t('GPO działa tylko tam, gdzie jest podpięte: na OU albo na całej domenie. Ustawienia komputera dotyczą kont komputerów (OU=Komputery), ustawienia użytkownika – kont ludzi (OU działów).', 'A GPO applies only where it is linked: to an OU or the whole domain. Computer settings affect computer accounts (OU=Komputery), user settings affect people (department OUs).'),
    steps: [
      t('Coś zniknęło „wszystkim naraz” (drukarka, dysk, blokada)? Najpierw sprawdź GPO, a nie komputery po kolei.', 'Something disappeared "for everyone at once" (printer, drive, block)? Check the GPO first, not the PCs one by one.'),
      t('gpresult /r: lista „Applied” to zasady, które zadziałały. „Not Applied (Empty)” = zasada podpięta, ale nic nie ustawia.', 'gpresult /r: the "Applied" list shows policies that worked. "Not Applied (Empty)" = linked, but sets nothing.'),
      t('Brak zasady na liście? Get-GPInheritance pokaże, czy jest podpięta do tej OU. Podepnij ją: New-GPLink.', 'Policy missing from the list? Get-GPInheritance shows whether it is linked to that OU. Link it: New-GPLink.'),
      t('Zasada jest, ale nie działa? Get-GPOReport albo zakładka „Ustawienia” w GPMC pokaże, co naprawdę ustawia.', 'Policy is there but does nothing? Get-GPOReport or the GPMC "Settings" tab shows what it really sets.'),
      t('Ustawienia komputera podpięte do OU z ludźmi nie zadziałają (i odwrotnie).', 'Computer settings linked to an OU with people do nothing (and the other way round).'),
      t('Zmiana GPO dotyczy wszystkich w danej OU – rób ją świadomie i zapisz w notatce zgłoszenia.', 'A GPO change affects everyone in that OU – do it deliberately and write it in the ticket note.'),
    ],
    cmds: [
      ['gpresult /r', t('jakie zasady dostał komputer i użytkownik', 'which policies the PC and user got')],
      ['Get-GPInheritance -Target "OU=Biuro,DC=firma,DC=local"', t('co jest podpięte do OU', 'what is linked to an OU')],
      ['Get-GPOReport -Name <GPO> -ReportType Html', t('co ustawia zasada', 'what a policy sets')],
      ['New-GPLink -Name <GPO> -Target "OU=…,DC=firma,DC=local"', t('podepnij zasadę', 'link a policy')],
      ['gpupdate /force', t('odśwież zasady na komputerze', 'refresh policies on the PC')],
    ],
  },
  {
    id: 'admin-rights',
    title: t('Uprawnienia administracyjne – najmniej, ile trzeba', 'Admin rights – as little as needed'),
    intro: t('Każde konto ma dostać tylko te uprawnienia, których naprawdę potrzebuje do pracy (zasada najmniejszych uprawnień).', 'Every account gets only the rights it really needs for work (least privilege).'),
    steps: [
      t('W Domain Admins powinno być tylko konto Administrator (i osobne konta adminów). Zwykły pracownik – nigdy.', 'Domain Admins should hold only Administrator (and separate admin accounts). A regular employee – never.'),
      t('Help Desk dostaje grupę z delegacją (GG_HelpDesk: odblokowanie kont, reset haseł), a nie Domain Admins.', 'The Help Desk gets a delegated group (GG_HelpDesk: unlock accounts, reset passwords), not Domain Admins.'),
      t('Zbędne uprawnienia usuń, ale nie wyłączaj przy tym konta – człowiek dalej pracuje.', 'Remove unneeded rights, but do not disable the account – the person still works.'),
      t('Zasady haseł i blokady kont (Default Domain Policy) chronią przed zgadywaniem haseł: próg blokady 0 = brak ochrony.', 'Password and lockout policy (Default Domain Policy) protects from password guessing: lockout threshold 0 = no protection.'),
      t('Po zmianie grup użytkownik musi się wylogować i zalogować, żeby nowe uprawnienia zadziałały.', 'After a group change the user must sign out and in for the new rights to apply.'),
    ],
    cmds: [
      ['Get-ADGroupMember "Domain Admins"', t('kto jest administratorem domeny', 'who is a domain admin')],
      ['Remove-ADGroupMember "Domain Admins" -Members <login>', t('odbierz uprawnienia', 'remove rights')],
      ['Get-ADDefaultDomainPasswordPolicy', t('zasady haseł i blokady', 'password and lockout policy')],
      ['net accounts', t('to samo starszym poleceniem', 'the same with an older command')],
    ],
  },
  {
    id: 'shares',
    title: t('Dyski sieciowe i uprawnienia', 'Network drives and permissions'),
    intro: t('Dyski K:, B:, S:, I: mapuje zasada GPO. Dostęp dają grupy GG_ działu.', 'Drives K:, B:, S:, I: are mapped by a GPO. Access comes from the department GG_ groups.'),
    steps: [
      t('Dysk niedostępny u jednej osoby: grupa lub OU tej osoby.', 'Drive missing for one person: that person\'s group or OU.'),
      t('Dysk niedostępny u wszystkich: serwer FS01 lub sieć do niego.', 'Drive missing for everyone: server FS01 or the network to it.'),
      t('O dostęp do cudzych danych decyduje właściciel danych (kierownik działu), nie Help Desk.', 'Access to another team\'s data is decided by the data owner (department head), not the Help Desk.'),
    ],
    cmds: [['net use', t('zmapowane dyski', 'mapped drives')]],
  },
  {
    id: 'trust',
    title: t('Relacja zaufania z domeną', 'Domain trust relationship'),
    intro: t('Komputer też ma konto w AD i hasło. Gdy się rozjadą (np. przywrócenie z kopii), logowanie domenowe przestaje działać.', 'A computer also has an AD account and password. When they get out of sync (e.g. restore from backup), domain logon stops working.'),
    steps: [
      t('Objaw: „Relacja zaufania między tą stacją a domeną nie powiodła się”.', 'Symptom: "The trust relationship between this workstation and the primary domain failed".'),
      t('Napraw: Test-ComputerSecureChannel -Repair (jako admin) albo ponowne dołączenie do domeny.', 'Fix: Test-ComputerSecureChannel -Repair (as admin) or rejoin the domain.'),
      t('Reset hasła użytkownika tu nie pomoże – to konto komputera.', 'Resetting the user\'s password does not help – it is the computer account.'),
    ],
    cmds: [['Test-ComputerSecureChannel -Repair', t('napraw relację zaufania', 'repair the trust')]],
  },
  {
    id: 'onboarding',
    title: t('Nowy pracownik – konto krok po kroku', 'New employee – account step by step'),
    intro: t('Konto zakładasz na podstawie wniosku z kadr – w OU działu i z grupami jak u kolegów z działu.', 'Create the account from the HR request – in the department OU with the same groups as colleagues.'),
    steps: [
      t('Najprościej: skopiuj konto osoby z tego samego stanowiska (Kopiuj… w konsoli AD).', 'Simplest: copy an account of someone in the same role (Copy… in the AD console).'),
      t('Nie twórz w domyślnym kontenerze Users – tam nie działają GPO działu.', 'Do not create it in the default Users container – department GPOs do not apply there.'),
      t('Zero uprawnień administratora „na zapas”. Licencja M365 i laptop – według wniosku.', 'No admin rights "just in case". M365 licence and laptop – per the request.'),
    ],
    cmds: [['New-ADUser enowicka -Path "OU=Sprzedaz,DC=firma,DC=local"', t('nowe konto w OU działu', 'new account in the department OU')]],
  },
  {
    id: 'offboarding',
    title: t('Odejście pracownika', 'Employee leaving'),
    intro: t('Konto osoby odchodzącej wyłączasz (nie usuwasz od razu), zabezpieczasz dane i pocztę.', 'Disable the leaver\'s account (do not delete it right away), keep the data and mail.'),
    steps: [
      t('Wyłącz konto w AD i wyloguj wszystkie sesje Microsoft 365.', 'Disable the AD account and sign out all Microsoft 365 sessions.'),
      t('Skrzynkę zamień na współdzieloną i daj dostęp przełożonemu – poczta od klientów nie przepada.', 'Convert the mailbox to shared and give the manager access – customer mail is not lost.'),
      t('Zwolnij licencję. Usunięcie konta dopiero po okresie z polityki firmy.', 'Free the licence. Delete the account only after the policy period.'),
    ],
  },
  {
    id: 'hardware-first-steps',
    title: t('Sprzęt – najpierw kable i diody', 'Hardware – cables and LEDs first'),
    intro: t('Większość „awarii sprzętu” to luźny kabel, wyłączony przycisk albo złe wejście monitora.', 'Most "hardware failures" are a loose cable, a switched-off button or the wrong monitor input.'),
    steps: [
      t('Czy urządzenie ma prąd (dioda)? Czy kabel jest wpięty z obu stron?', 'Does the device have power (LED)? Is the cable seated at both ends?'),
      t('Zamień na sprawny element (kabel, mysz) – szybki test.', 'Swap in a known-good part (cable, mouse) – a quick test.'),
      t('Sprzęt na gwarancji – nie rozkręcaj, zgłoś do serwisu producenta.', 'Hardware under warranty – do not open it, raise it with the vendor.'),
    ],
  },
  {
    id: 'printer',
    title: t('Drukarka nie drukuje', 'Printer not printing'),
    intro: t('Sprawdź po kolei: drukarka (papier, błąd na wyświetlaczu), sieć (ping), komputer (bufor wydruku).', 'Check in order: the printer (paper, display error), network (ping), the PC (print spooler).'),
    steps: [
      t('Błąd tylko u jednej osoby → usługa Spooler na jej komputerze.', 'Error for one person only → the Spooler service on their PC.'),
      t('Nie drukuje nikt → drukarka lub jej sieć.', 'Nobody can print → the printer or its network.'),
    ],
    cmds: [
      ['Get-Service Spooler', t('czy bufor wydruku działa', 'is the print spooler running')],
      ['Restart-Service Spooler', t('uruchom ponownie bufor', 'restart the spooler')],
    ],
  },
  {
    id: 'disk-space',
    title: t('Mało miejsca na dysku', 'Low disk space'),
    intro: t('Najpierw sprawdź, co zajmuje miejsce. Nie kasuj plików systemowych.', 'First check what takes the space. Never delete system files.'),
    steps: [
      t('Duże pliki użytkownika (nagrania, ISO) → dysk sieciowy lub OneDrive.', 'Big user files (recordings, ISOs) → network drive or OneDrive.'),
      t('Kosz i pliki tymczasowe → Oczyszczanie dysku.', 'Recycle Bin and temp files → Disk Cleanup.'),
      t('C:\\Windows\\WinSxS – nigdy ręcznie.', 'C:\\Windows\\WinSxS – never by hand.'),
    ],
    cmds: [['Get-Volume', t('wolne miejsce na dyskach', 'free space on drives')]],
  },
  {
    id: 'software-requests',
    title: t('Prośby o instalację programów', 'Software install requests'),
    intro: t('Użytkownicy nie mają praw administratora – celowo. Instalujemy tylko programy z listy zatwierdzonych.', 'Users have no admin rights – on purpose. We install only approved software.'),
    steps: [
      t('Zapytaj, do czego potrzebny jest program – często mamy zatwierdzony odpowiednik.', 'Ask what the program is for – there is often an approved alternative.'),
      t('Nowy program spoza listy → wniosek do przełożonego i działu bezpieczeństwa.', 'A new program off the list → request to the manager and security team.'),
    ],
  },
  {
    id: 'phishing',
    title: t('Ktoś kliknął w phishing', 'Someone clicked a phishing link'),
    intro: t('Liczy się czas. Zablokuj dostęp oszustom, zanim go wykorzystają.', 'Time matters. Cut off the attackers before they use the access.'),
    steps: [
      t('Reset hasła i wylogowanie wszystkich sesji (portal M365).', 'Reset the password and sign out all sessions (M365 portal).'),
      t('Sprawdź reguły skrzynki – oszuści często dodają przekierowanie poczty.', 'Check mailbox rules – attackers often add forwarding.'),
      t('Zgłoś incydent do działu bezpieczeństwa. Nie wiń użytkownika – dobrze, że zadzwonił.', 'Report the incident to security. Do not blame the user – good that they called.'),
    ],
  },
  {
    id: 'm365-admin',
    title: t('Portal Microsoft 365 / Entra / Intune', 'Microsoft 365 / Entra / Intune portal'),
    intro: t('Konta w chmurze (poczta, Teams, OneDrive) zarządza się w portalu: licencje, MFA, sesje, skrzynki, urządzenia.', 'Cloud accounts (mail, Teams, OneDrive) are managed in the portal: licences, MFA, sessions, mailboxes, devices.'),
    steps: [
      t('Użytkownicy: licencje, metody MFA, logowania, sesje, reguły skrzynki.', 'Users: licences, MFA methods, sign-ins, sessions, mailbox rules.'),
      t('Skrzynki współdzielone: kto ma dostęp.', 'Shared mailboxes: who has access.'),
      t('Urządzenia (Intune): zgodność, klucz odzyskiwania BitLocker.', 'Devices (Intune): compliance, BitLocker recovery key.'),
    ],
  },
  {
    id: 'mfa',
    title: t('MFA – nowy telefon', 'MFA – new phone'),
    intro: t('Po zmianie telefonu aplikacja Authenticator nie ma kont. Trzeba usunąć stare metody i zarejestrować nowe.', 'After a phone change the Authenticator app has no accounts. Remove the old methods and register new ones.'),
    steps: [
      t('Zweryfikuj tożsamość – zmiana MFA to klucz do konta.', 'Verify identity – changing MFA is a key to the account.'),
      t('Portal → użytkownik → Metody uwierzytelniania → „Wymagaj ponownej rejestracji MFA” (albo kod TAP).', 'Portal → user → Authentication methods → "Require re-register MFA" (or a TAP code).'),
      t('Nigdy nie wyłączaj MFA „na chwilę”.', 'Never turn MFA off "for a moment".'),
    ],
  },
  {
    id: 'licenses',
    title: t('Licencje Microsoft 365', 'Microsoft 365 licences'),
    intro: t('Bez licencji z Exchange Online nie ma skrzynki; bez Teams – nie ma Teams.', 'No Exchange Online licence = no mailbox; no Teams = no Teams.'),
    steps: [
      t('Portal → użytkownik → Licencje. Porównaj z kolegą z działu.', 'Portal → user → Licences. Compare with a colleague.'),
      t('Po przypisaniu licencji skrzynka pojawia się w kilka minut.', 'After assigning a licence the mailbox appears in a few minutes.'),
    ],
  },
  {
    id: 'shared-mailbox',
    title: t('Skrzynki współdzielone', 'Shared mailboxes'),
    intro: t('Skrzynka typu biuro@ albo faktury@ – dostęp daje się konkretnym osobom (Pełny dostęp, Wyślij jako).', 'A mailbox like office@ or invoices@ – access is granted to specific people (Full access, Send as).'),
    steps: [
      t('Dostęp tylko za zgodą właściciela skrzynki (kierownika).', 'Access only with the mailbox owner\'s (manager\'s) approval.'),
      t('Po nadaniu dostępu Outlook dodaje skrzynkę sam – do godziny, przyspiesza restart Outlooka.', 'After granting, Outlook adds the mailbox itself – up to an hour, restarting Outlook speeds it up.'),
    ],
  },
  {
    id: 'teams-onedrive',
    title: t('Teams i OneDrive – częste problemy', 'Teams and OneDrive – common issues'),
    intro: t('Kamera i mikrofon: najpierw fizyczna zasłonka i prywatność Windows, potem wybór urządzenia w Teams. OneDrive: zalogowanie i za długie ścieżki.', 'Camera and mic: first the physical shutter and Windows privacy, then the device choice in Teams. OneDrive: sign-in and too-long paths.'),
    steps: [
      t('Ustawienia → Prywatność → Kamera: dostęp dla aplikacji włączony?', 'Settings → Privacy → Camera: app access on?'),
      t('Teams → Ustawienia → Urządzenia: wybrana właściwa kamera?', 'Teams → Settings → Devices: right camera selected?'),
      t('OneDrive z czerwonym krzyżykiem: zaloguj ponownie; błąd ścieżki: skróć nazwy folderów.', 'OneDrive with a red cross: sign in again; path error: shorten folder names.'),
    ],
  },
  {
    id: 'vpn',
    title: t('VPN i praca zdalna', 'VPN and remote work'),
    intro: t('VPN łączy laptop z domu z siecią firmy. Bez internetu w domu VPN nie zadziała.', 'VPN connects a home laptop to the company network. Without home internet the VPN cannot work.'),
    steps: [
      t('Czy działa internet w domu (strona www)?', 'Does home internet work (a web page)?'),
      t('Czy przy łączeniu przyszło powiadomienie MFA i zostało zatwierdzone?', 'Did an MFA prompt arrive and was it approved?'),
      t('Wewnątrz VPN-a działają dyski i serwery jak w biurze.', 'Inside the VPN, drives and servers work as in the office.'),
    ],
  },
  {
    id: 'bitlocker',
    title: t('Klucz odzyskiwania BitLocker', 'BitLocker recovery key'),
    intro: t('Dysk laptopa jest zaszyfrowany. Po zmianie sprzętu lub BIOS-u Windows prosi o 48-cyfrowy klucz.', 'The laptop disk is encrypted. After a hardware or BIOS change Windows asks for a 48-digit key.'),
    steps: [
      t('Zweryfikuj tożsamość – klucz otwiera wszystkie dane na dysku.', 'Verify identity – the key opens all data on the disk.'),
      t('Klucz: portal → Urządzenia → laptop → Klucze odzyskiwania. Porównaj identyfikator klucza z ekranu.', 'Key: portal → Devices → laptop → Recovery keys. Match the key ID shown on screen.'),
    ],
  },
  {
    id: 'windows-update',
    title: t('Windows Update nie działa', 'Windows Update failing'),
    intro: t('Najczęściej czeka restart albo zatrzymana jest usługa Windows Update (wuauserv).', 'Most often a restart is pending or the Windows Update service (wuauserv) is stopped.'),
    steps: [
      t('Ustawienia → Windows Update: komunikat „Wymagany restart”?', 'Settings → Windows Update: "Restart required"?'),
      t('Menedżer zadań → Usługi → wuauserv uruchomiona?', 'Task Manager → Services → wuauserv running?'),
    ],
    cmds: [['Get-Service wuauserv', t('stan usługi Windows Update', 'Windows Update service state')]],
  },
  {
    id: 'event-log',
    title: t('Dziennik zdarzeń – co znaczą najczęstsze wpisy', 'Event log – what the most common entries mean'),
    intro: t('Windows zapisuje błędy w dzienniku zdarzeń. Numer zdarzenia (ID) od razu mówi, gdzie szukać przyczyny.', 'Windows records errors in the event log. The event ID tells you right away where to look for the cause.'),
    steps: [
      t('Otwórz Podgląd zdarzeń (na pulpicie) albo Get-EventLog w terminalu. Szukaj czerwonych i żółtych wpisów z godziny, o której zaczął się problem.', 'Open Event Viewer (on the desktop) or Get-EventLog in the terminal. Look for red and yellow entries from the time the problem started.'),
      t('System komputera: 1001 Dhcp-Client = brak adresu z DHCP; 5719 NETLOGON = nie widzi kontrolera domeny; 3210 NETLOGON = zerwana relacja zaufania; 1055 / 1129 GroupPolicy = zasady grupy się nie pobrały (DNS albo sieć); 2013 srv = pełny dysk; 7034 = usługa nagle się zatrzymała.', 'PC System log: 1001 Dhcp-Client = no DHCP address; 5719 NETLOGON = cannot see a domain controller; 3210 NETLOGON = broken trust; 1055 / 1129 GroupPolicy = policies not applied (DNS or network); 2013 srv = full disk; 7034 = a service stopped unexpectedly.'),
      t('Zabezpieczenia na DC01: 4740 = konto zablokowane (pole „Caller Computer Name” mówi, z którego komputera szły złe hasła); 4771 = złe hasło; 4725 = konto wyłączone; 4768 z kodem 0x17 = hasło wygasło.', 'Security log on DC01: 4740 = account locked out ("Caller Computer Name" shows which computer sent the bad passwords); 4771 = bad password; 4725 = account disabled; 4768 with code 0x17 = password expired.'),
      t('Serwer: ostrzeżenia „disk 153” i wpisy kontrolera RAID to sprzęt serwerowy – zbierz informacje i eskaluj do II linii.', 'Server: "disk 153" warnings and RAID controller entries are server hardware – gather facts and escalate to second line.'),
    ],
    cmds: [
      ['Get-EventLog -LogName System -Newest 10', t('ostatnie wpisy systemowe tego komputera', 'latest system entries on this PC')],
      ['Get-EventLog -LogName Security -Newest 10 -ComputerName DC01', t('logowania i blokady kont na kontrolerze domeny', 'sign-ins and lockouts on the domain controller')],
      ['Get-WinEvent -LogName System -MaxEvents 5 | fl', t('pełna treść wpisów', 'full entry text')],
    ],
  },
  {
    id: 'escalation',
    title: t('Kiedy i jak eskalować', 'When and how to escalate'),
    intro: t('I linia rozwiązuje typowe sprawy. Eskalujesz, gdy brakuje uprawnień, wiedzy albo decyzja należy do kogoś innego.', 'First line solves common issues. Escalate when you lack rights or knowledge, or the decision belongs to someone else.'),
    steps: [
      t('II linia (administratorzy): serwery, sprzęt serwerowy, awarie infrastruktury.', 'Second line (admins): servers, server hardware, infrastructure failures.'),
      t('Dostawca / serwis: sprzęt na gwarancji, awarie usług zewnętrznych.', 'Vendor / service: hardware under warranty, external service outages.'),
      t('Bezpieczeństwo: incydenty, podejrzane logowania. Właściciel danych: dostęp do cudzych folderów.', 'Security: incidents, suspicious sign-ins. Data owner: access to other teams\' folders.'),
      t('W eskalacji opisz: objaw, co sprawdziłeś, wynik. Nikt nie powinien pytać od nowa.', 'In the escalation describe: symptom, what you checked, result. Nobody should have to ask again.'),
    ],
  },
  {
    id: 'ticket-notes',
    title: t('Jak pisać notatkę w zgłoszeniu', 'How to write a ticket note'),
    intro: t('Notatka jest dla kolegi, który jutro dostanie podobne zgłoszenie, i dla Ciebie za pół roku.', 'The note is for the colleague who gets a similar ticket tomorrow, and for you in six months.'),
    steps: [
      t('Objaw – co zgłosił użytkownik, jego słowami.', 'Symptom – what the user reported, in their words.'),
      t('Co sprawdziłem – polecenia i wyniki (np. ipconfig: 169.254.x.x).', 'What I checked – commands and results (e.g. ipconfig: 169.254.x.x).'),
      t('Przyczyna i rozwiązanie – konkretnie, bez „naprawione”.', 'Cause and solution – specific, not just "fixed".'),
    ],
  },
  {
    id: 'office-apps',
    title: t('Outlook, Excel, Teams i profil Windows – typowe usterki', 'Outlook, Excel, Teams and the Windows profile – common faults'),
    intro: t('Zanim przeinstalujesz program, ustal, czy problem ma jedna osoba, czy wszyscy – i co dokładnie mówi komunikat.', 'Before reinstalling anything, find out whether one person or everyone has the problem – and what the message says exactly.'),
    steps: [
      t('Excel „zablokowany do edycji przez…” – nazwisko mówi, kogo szukać. Jeśli przez samą zgłaszającą osobę: w tle wisi zawieszony Excel (tasklist / taskkill).', 'Excel "locked for editing by…" – the name tells you who to look for. If it is the caller herself: a hung Excel sits in the background (tasklist / taskkill).'),
      t('Outlook nic nie znajduje – wyszukiwanie zależy od usługi Windows Search (WSearch) i indeksu. Po nowym profilu indeks buduje się kilka godzin.', 'Outlook finds nothing – search depends on the Windows Search service (WSearch) and its index. After a new profile the index takes a few hours.'),
      t('Teams biały ekran – działa w przeglądarce i u innych? Reset aplikacji. Nie działa nikomu? Kondycja usług w centrum administracyjnym = awaria Microsoftu, informujesz ludzi.', 'Teams white screen – works in the browser and for others? Reset the app. Fails for everyone? Service health in the admin centre = a Microsoft outage, inform people.'),
      t('Profil tymczasowy – pliki zwykle są w C:\\Users\\login. Restart pomaga, gdy profil był zablokowany; wpis „.bak” w ProfileList naprawia się w rejestrze. Nigdy nie kasuj profilu ani konta.', 'Temporary profile – the files are usually in C:\\Users\\login. A restart helps when the profile was locked; a ".bak" entry in ProfileList is fixed in the registry. Never delete the profile or the account.'),
    ],
    cmds: [
      ['tasklist /v', t('programy działające w tle, z kolumną „Not Responding”', 'programs running in the background, with a "Not Responding" column')],
      ['taskkill /im excel.exe /f', t('zakończ zawieszony program', 'end a hung program')],
      ['Get-Service WSearch', t('czy działa usługa wyszukiwania', 'is the search service running')],
    ],
  },
  {
    id: 'time-kerberos',
    title: t('Czas w domenie i Kerberos', 'Time in the domain and Kerberos'),
    intro: t('Logowanie w domenie (Kerberos) wymaga zgodnych zegarów: komputer i kontroler domeny mogą się różnić najwyżej o 5 minut.', 'Domain sign-in (Kerberos) needs matching clocks: the PC and the domain controller may differ by at most 5 minutes.'),
    steps: [
      t('Objaw: „Istnieje różnica w czasie i/lub dacie między klientem a serwerem”, a na DC01 zdarzenie 4771 z kodem 0x25.', 'Symptom: "There is a time and/or date difference between the client and server", and event 4771 with code 0x25 on DC01.'),
      t('Komputery w domenie biorą czas z kontrolera domeny (DC01), a DC01 – z wiarygodnego serwera w internecie.', 'Domain PCs take time from the domain controller (DC01), and DC01 from a trusted internet server.'),
      t('Sprawdź usługę Czas systemu Windows (W32Time) i źródło czasu: w32tm /query /status. „Local CMOS Clock” = komputer się nie synchronizuje.', 'Check the Windows Time service (W32Time) and the time source: w32tm /query /status. "Local CMOS Clock" = the PC is not syncing.'),
      t('Nie ustawiaj godziny ręcznie i nie zwiększaj tolerancji w zasadach domeny – napraw źródło czasu.', 'Do not set the time by hand or raise the tolerance in domain policy – fix the time source.'),
    ],
    cmds: [
      ['w32tm /query /status', t('skąd komputer bierze czas i kiedy ostatnio się zsynchronizował', 'where the PC gets time and when it last synced')],
      ['w32tm /stripchart /computer:dc01 /samples:3', t('o ile zegar różni się od DC01', 'how far the clock is from DC01')],
      ['w32tm /config /syncfromflags:domhier /update', t('bierz czas z domeny', 'take time from the domain')],
      ['nltest /sc_verify:firma.local', t('czy relacja zaufania z domeną działa', 'is the trust with the domain working')],
    ],
  },
  {
    id: 'wifi-8021x',
    title: t('Wi-Fi firmowe (802.1X) i DHCP dla Wi-Fi', 'Company Wi-Fi (802.1X) and DHCP for Wi-Fi'),
    intro: t('Sieć „Firma” to WPA2-Enterprise: każdy loguje się swoim kontem domenowym, a sprawdza to serwer RADIUS (NPS na DC01). Goście mają osobną sieć z jednym hasłem.', 'The "Firma" network is WPA2-Enterprise: everyone signs in with their own domain account, checked by the RADIUS server (NPS on DC01). Guests have a separate network with one password.'),
    steps: [
      t('Jedna osoba nie może się połączyć – zwykle stare hasło zapisane w profilu Wi-Fi po zmianie hasła. Zapomnij sieć i połącz ponownie. Uwaga na blokadę konta po 5 próbach.', 'One person cannot connect – usually an old password saved in the Wi-Fi profile after a change. Forget the network and reconnect. Watch for the account lockout after 5 attempts.'),
      t('Nikt nie może się połączyć – problem z serwerem NPS (np. wygasły certyfikat). Zbierz fakty i eskaluj do II linii.', 'Nobody can connect – an NPS server problem (e.g. an expired certificate). Gather facts and escalate to second line.'),
      t('Połączony, ale „brak internetu” i adres 169.254.x.x – DHCP nie dał adresu. Sprawdź, czy pula nie jest pełna (zdarzenie 1063 na DC01).', 'Connected but "no internet" and a 169.254.x.x address – DHCP gave no address. Check whether the pool is full (event 1063 on DC01).'),
      t('Nigdy nie wyłączaj sprawdzania certyfikatu serwera na laptopie – fałszywy punkt dostępowy mógłby przechwycić hasła.', 'Never turn off server certificate validation on a laptop – a fake access point could capture passwords.'),
    ],
    cmds: [
      ['Get-EventLog -LogName Security -Newest 10 -ComputerName DC01', t('odmowy NPS (6273) z kodem przyczyny', 'NPS denials (6273) with a reason code')],
      ['Get-WinEvent -LogName System -MaxEvents 10 -ComputerName DC01', t('zdarzenia serwera DHCP (1020, 1063)', 'DHCP server events (1020, 1063)')],
      ['ipconfig /all', t('czy laptop dostał adres z puli 10.10.70.x', 'did the laptop get an address from 10.10.70.x')],
    ],
  },
  {
    id: 'security-incident',
    title: t('Incydent bezpieczeństwa – pierwsze minuty', 'Security incident – the first minutes'),
    intro: t('Help Desk jest często pierwszy przy incydencie. Najważniejsze: zatrzymać szkody, nie niszczyć śladów i od razu zgłosić.', 'Help Desk is often first on an incident. Most important: stop the damage, keep the evidence and report at once.'),
    steps: [
      t('Ransomware (pliki z dziwnymi końcówkami, żądanie okupu): odłącz komputer od sieci, NIE wyłączaj go, zgłoś zespołowi bezpieczeństwa.', 'Ransomware (files with strange extensions, a ransom note): disconnect the PC from the network, do NOT power it off, report to the security team.'),
      t('Wyciek hasła (phishing, niespodziewane prośby MFA): zmiana hasła, wylogowanie sesji, sprawdzenie reguł w skrzynce, zgłoszenie.', 'A leaked password (phishing, unexpected MFA prompts): change the password, sign out sessions, check mailbox rules, report.'),
      t('Zgubiony laptop: ustal fakty (gdzie, kiedy ostatnia synchronizacja), po weryfikacji tożsamości wyloguj sesje i wyczyść urządzenie zdalnie.', 'A lost laptop: get the facts (where, last sync), after verifying identity sign out sessions and wipe the device remotely.'),
      t('Znaleziony pendrive: nie podłączaj nigdzie, przekaż zespołowi bezpieczeństwa. Nie płać okupu i nie podawaj nikomu kodów z telefonu.', 'A found USB stick: do not plug it in anywhere, hand it to the security team. Never pay a ransom or read phone codes to anyone.'),
    ],
  },
];

export const kbById = (id: string) => KB.find((a) => a.id === id);

/** Słowniczek – pojęcia, które padają w zgłoszeniach i rozmowach. */
export const GLOSSARY: [string, LocalizedText][] = [
  ['Dziennik zdarzeń (Event Log)', t('Lista komunikatów, które Windows zapisuje: błędy, ostrzeżenia, logowania. Każdy wpis ma numer (ID), który łatwo wyszukać.', 'The list of messages Windows records: errors, warnings, sign-ins. Each entry has a number (ID) that is easy to look up.')],
  ['ARP', t('Tabela „adres IP → adres MAC” dla urządzeń w tej samej sieci lokalnej. arp -a pokazuje, czy komputer „widzi” bramę.', 'The "IP address → MAC address" table for devices on the same local network. arp -a shows whether the PC "sees" the gateway.')],
  ['Port (TCP)', t('Numer „drzwi” usługi na serwerze, np. 445 = udziały plików (SMB), 389 = AD (LDAP), 443 = strony WWW.', 'The number of a service\'s "door" on a server, e.g. 445 = file shares (SMB), 389 = AD (LDAP), 443 = websites.')],
  ['Active Directory (AD)', t('Spis wszystkich kont, komputerów i grup w firmie. Decyduje, kto może się zalogować i do czego ma dostęp.', 'The directory of all accounts, computers and groups. Decides who can log on and what they can access.')],
  ['APIPA (169.254.x.x)', t('Adres, który Windows nadaje sobie sam, gdy nie dostał adresu z DHCP. Oznacza brak sieci.', 'An address Windows gives itself when DHCP did not answer. Means no network.')],
  ['BitLocker', t('Szyfrowanie dysku. Bez klucza nikt nie odczyta danych z ukradzionego laptopa.', 'Disk encryption. Without the key nobody can read a stolen laptop.')],
  ['Brama domyślna', t('Router, przez który komputer wysyła ruch do innych sieci i do internetu.', 'The router through which the PC sends traffic to other networks and the internet.')],
  ['DC (kontroler domeny)', t('Serwer z Active Directory (u nas DC01). Sprawdza hasła przy logowaniu.', 'The Active Directory server (DC01 here). Checks passwords at logon.')],
  ['DHCP', t('Usługa, która automatycznie przydziela komputerom adresy IP.', 'A service that hands out IP addresses automatically.')],
  ['DNS', t('„Książka telefoniczna” sieci – zamienia nazwy (dc01.firma.local) na adresy IP.', 'The network\'s "phone book" – turns names (dc01.firma.local) into IP addresses.')],
  ['Eskalacja', t('Przekazanie zgłoszenia wyżej (II linia, dostawca, bezpieczeństwo) z pełnym opisem.', 'Handing a ticket up (2nd line, vendor, security) with a full description.')],
  ['Entra ID', t('Chmurowa część kont Microsoft (dawniej Azure AD): logowanie do poczty, Teams, MFA.', 'The cloud side of Microsoft accounts (formerly Azure AD): mail, Teams, MFA sign-in.')],
  ['Firewall (zapora)', t('Strażnik na styku z internetem: z zewnątrz wpuszcza tylko odpowiedzi na ruch, który zaczął się w firmie.', 'The guard at the internet edge: from outside it only lets in replies to traffic started inside the company.')],
  ['GPO (zasady grupy)', t('Ustawienia wysyłane automatycznie na komputery i konta w danym OU, np. mapowanie dysków.', 'Settings pushed automatically to computers and accounts in an OU, e.g. drive mapping.')],
  ['Grupa zabezpieczeń', t('Lista osób, której nadaje się uprawnienia (np. GG_Ksiegowosc → dysk K:).', 'A list of people that gets permissions (e.g. GG_Ksiegowosc → drive K:).')],
  ['Intune', t('Zarządzanie urządzeniami z chmury: zgodność, aplikacje, klucze BitLocker.', 'Cloud device management: compliance, apps, BitLocker keys.')],
  ['IP (adres)', t('Numer komputera w sieci, np. 10.10.20.101.', 'The computer\'s number on the network, e.g. 10.10.20.101.')],
  ['Kerberos', t('Sposób, w jaki domena potwierdza tożsamość bez wysyłania hasła przez sieć. Wymaga zgodnego czasu.', 'How the domain proves identity without sending the password. Needs matching clocks.')],
  ['Licencja M365', t('Uprawnienie do usług: poczta (Exchange), Teams, OneDrive. Bez licencji usługa nie działa.', 'The right to use services: mail (Exchange), Teams, OneDrive. No licence = no service.')],
  ['Maska podsieci', t('Mówi, które adresy są w tej samej sieci (/24 = 255.255.255.0 = 254 komputery).', 'Says which addresses share the network (/24 = 255.255.255.0 = 254 hosts).')],
  ['MFA', t('Logowanie dwuskładnikowe: hasło + potwierdzenie w telefonie.', 'Two-factor sign-in: password + approval on the phone.')],
  ['NAT', t('Zamiana adresów prywatnych na publiczny adres firmy przy wyjściu do internetu.', 'Translating private addresses to the company\'s public address on the way to the internet.')],
  ['OU (jednostka organizacyjna)', t('Folder w AD, np. OU=Biuro. Do OU podpina się GPO.', 'A folder in AD, e.g. OU=Biuro. GPOs are linked to OUs.')],
  ['Phishing', t('Fałszywy mail udający kogoś zaufanego, który ma wyłudzić hasło.', 'A fake email posing as someone trusted, trying to steal a password.')],
  ['Ping', t('Najprostszy test: „czy ten adres odpowiada?”.', 'The simplest test: "does this address answer?".')],
  ['Port access / trunk', t('Port access – jeden VLAN (komputer). Trunk – wiele VLAN-ów (między switchami).', 'Access port – one VLAN (a PC). Trunk – many VLANs (between switches).')],
  ['RDP / pulpit zdalny', t('Połączenie z ekranem komputera użytkownika przez sieć.', 'Connecting to a user\'s screen over the network.')],
  ['Relacja zaufania', t('„Umowa” komputera z domeną. Zerwana – nikt nie zaloguje się kontem domenowym.', 'The computer\'s "contract" with the domain. Broken – no domain logon.')],
  ['RSAT', t('Narzędzia administratora (konsola AD, polecenia Get-AD…) na stacji technika.', 'Admin tools (AD console, Get-AD… cmdlets) on the technician\'s PC.')],
  ['SLA', t('Czas, w jakim zgłoszenie musi być rozwiązane (zależy od priorytetu).', 'The time within which a ticket must be resolved (depends on priority).')],
  ['Socjotechnika', t('Manipulacja rozmówcą (presja, podszywanie się), żeby obejść zabezpieczenia.', 'Manipulating people (pressure, impersonation) to bypass security.')],
  ['802.1X / RADIUS (NPS)', t('Logowanie do sieci własnym kontem: punkt dostępowy pyta serwer RADIUS (u nas NPS na DC01), czy wpuścić daną osobę.', 'Signing in to the network with your own account: the access point asks the RADIUS server (NPS on DC01 here) whether to let a person in.')],
  ['Ransomware', t('Złośliwy program, który szyfruje pliki i żąda okupu. Pierwszy krok: odłączyć komputer od sieci.', 'Malware that encrypts files and demands a ransom. First step: disconnect the PC from the network.')],
  ['PRT (Primary Refresh Token)', t('„Przepustka” do Microsoft 365, którą Windows dostaje przy logowaniu – dzięki niej Outlook i Teams nie pytają o hasło. Widać ją w dsregcmd /status.', 'The Microsoft 365 "pass" Windows gets at sign-in – thanks to it Outlook and Teams do not ask for a password. Shown in dsregcmd /status.')],
  ['Spooler (bufor wydruku)', t('Usługa Windows, która kolejkuje wydruki. Zatrzymana = nic się nie drukuje.', 'The Windows service that queues print jobs. Stopped = nothing prints.')],
  ['SSID', t('Nazwa sieci Wi-Fi. Jeden punkt dostępowy może nadawać kilka (u nas Firma i Firma-Goscie).', 'The Wi-Fi network name. One access point can broadcast several (here Firma and Firma-Goscie).')],
  ['Switch', t('Urządzenie, do którego wpięte są komputery w dziale.', 'The device the department PCs plug into.')],
  ['VLAN', t('Wydzielona sieć na tym samym sprzęcie – każdy dział ma swoją.', 'A separate network on shared hardware – each department has its own.')],
  ['VPN', t('Szyfrowany „tunel” z domu do sieci firmy.', 'An encrypted "tunnel" from home to the company network.')],
];
