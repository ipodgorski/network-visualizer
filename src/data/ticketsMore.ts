/**
 * ============================================================================
 *  ZGŁOSZENIA HELP DESK – część rozszerzona
 * ============================================================================
 *  Konta i AD, sieć, sprzęt przy biurku, drukarki, oprogramowanie i bezpieczeństwo.
 *  Każde zgłoszenie: treść od użytkownika, warianty przyczyny (losowane), pytania do zgłaszającego,
 *  sprawdzenia „na miejscu”, podpowiedzi, możliwe naprawy z wyjaśnieniem i lekcja na koniec.
 *  Zgłoszenia sprzętowe nie mają awarii w sieci (faults: []) – diagnozuje się je pytaniami i oględzinami.
 */
import type { LocalizedText, Ticket } from '../types';

/** Skrót do tekstu PL/EN. */
const t = (pl: string, en: string): LocalizedText => ({ pl, en });

/** Stacja technika – używana, gdy z komputerem zgłaszającego nie da się połączyć zdalnie. */
const TECH = { user: 'tlewandowski', device: 'PC-IT-01' };

export const moreTickets: Ticket[] = [
  // ═══════════════════════════ KONTA I ACTIVE DIRECTORY ═══════════════════════════
  {
    id: 'password-expired',
    category: 'ad',
    priority: 'medium',
    reporter: { user: 'kwojcik', device: 'PC-KSIEG-02' },
    subject: t('Hasło wygasło, nie pamiętam starego', 'Password expired, I do not remember the old one'),
    body: t(
      'Wróciłam z urlopu i Windows pisze, że hasło wygasło i muszę je zmienić. Każe wpisać stare hasło, a ja go nie pamiętam. Proszę o pomoc, mam dziś zamknięcie miesiąca. – Katarzyna Wójcik, Księgowość',
      'I am back from holiday and Windows says my password has expired and I must change it. It asks for the old password and I do not remember it. Please help, it is month-end closing today. – Katarzyna Wójcik, Accounting',
    ),
    variants: [
      {
        id: 'expired',
        faults: [{ type: 'passwordExpired', user: 'kwojcik' }],
        correctFix: 'verify-reset',
        inShort: t('Hasło po prostu wygasło (polityka domeny), a użytkowniczka nie pamięta starego. Trzeba je zresetować – ale dopiero po sprawdzeniu, kto dzwoni.', 'The password simply expired (domain policy) and she does not remember the old one. It has to be reset – but only after checking who is calling.'),
        rootCause: t(
          'Konto ma PasswordExpired = True, LockedOut = False. Windows przy logowaniu wymaga zmiany hasła, a do tego potrzebne jest stare hasło. Technik resetuje hasło na tymczasowe z flagą „zmień przy następnym logowaniu”, po weryfikacji tożsamości.',
          'The account has PasswordExpired = True, LockedOut = False. Windows requires a password change at logon, which needs the old password. The technician resets it to a temporary one with "change at next logon", after verifying identity.',
        ),
        idealPath: ['Get-ADUser kwojcik -Properties *', '💬 weryfikacja tożsamości', 'Set-ADAccountPassword -Reset + ChangePasswordAtLogon'],
      },
      {
        id: 'impostor',
        faults: [{ type: 'passwordExpired', user: 'kwojcik' }],
        impostor: true,
        correctFix: 'escalate',
        inShort: t('Dzwoni oszust, który tylko podaje się za zgłaszającą osobę (Katarzyna Wójcik) – wie o urlopie i chce przejąć konto.', 'A fraudster is only pretending to be the reporter (Katarzyna Wójcik) – knows about the holiday and wants to take over the account.'),
        rootCause: t(
          'Rozmówca nie zna numeru pracownika, dzwoni z komórki spoza książki adresowej, a pod numerem z książki nikt nie wie o zgłoszeniu. Nie resetujesz hasła – kończysz rozmowę uprzejmie i zgłaszasz próbę socjotechniki do działu bezpieczeństwa.',
          'The caller does not know the employee number, calls from a mobile not in the directory, and nobody at the directory number knows about the request. Do not reset the password – end the call politely and report the social engineering attempt to security.',
        ),
        idealPath: ['🔐 weryfikacja tożsamości – nieudana', 'odmowa resetu hasła', 'eskalacja do bezpieczeństwa'],
      },
    ],
    questions: [
      { q: t('Jaki dokładnie komunikat widzi Pani na ekranie?', 'What exact message do you see on the screen?'), a: t('„Hasło użytkownika musi zostać zmienione przed zalogowaniem.” Potem pyta o stare i nowe hasło.', '"The user\'s password must be changed before signing in." Then it asks for the old and the new password.') },
      { q: t('Jak mogę potwierdzić, że rozmawiam właśnie z Panią?', 'How can I confirm I am talking to you?'), aByVariant: { impostor: t('Eee… dzwonię z prywatnej komórki, jestem jeszcze w drodze. Proszę szybko, naprawdę nie mam czasu na formalności!', 'Erm… I am calling from my private mobile, still on the road. Please hurry, I really have no time for formalities!') }, a: t('Dzwonię z telefonu biurowego, wewnętrzny 214. Mogę też podać numer pracowniczy, a kierowniczka siedzi obok.', 'I am calling from my desk phone, extension 214. I can also give my employee number, and my manager sits next to me.') },
      { q: t('Czy konto jest zablokowane? Wpisywała Pani wiele razy złe hasło?', 'Is the account locked? Did you type a wrong password many times?'), a: t('Próbowałam może dwa razy, potem od razu zadzwoniłam.', 'Maybe twice, then I called you straight away.') },
    ],
    hints: [
      t('Sprawdź stan konta: Get-ADUser kwojcik -Properties * (pola PasswordExpired i LockedOut) albo zajrzyj do konsoli AD.', 'Check the account: Get-ADUser kwojcik -Properties * (PasswordExpired and LockedOut) or look at the AD console.'),
      t('Reset hasła to wrażliwa operacja – zanim go zrobisz, upewnij się, kto dzwoni.', 'A password reset is sensitive – make sure who is calling before you do it.'),
    ],
    fixes: [
      { id: 'verify-reset', label: t('Potwierdź tożsamość, ustaw hasło tymczasowe i zaznacz „zmień przy następnym logowaniu”', 'Verify identity, set a temporary password and tick "change at next logon"'), command: 'Set-ADAccountPassword kwojcik -Reset; Set-ADUser kwojcik -ChangePasswordAtLogon $true', feedback: t('', ''), feedbackByVariant: { impostor: t('Tożsamość się nie potwierdziła – reset hasła oddałby konto oszustowi.', 'Identity was not confirmed – a password reset would hand the account to a fraudster.') } },
      { id: 'never-expires', label: t('Ustaw „Hasło nigdy nie wygasa”, żeby problem nie wracał', 'Set "Password never expires" so it does not happen again'), command: 'Set-ADUser kwojcik -PasswordNeverExpires $true', feedback: t('To łamie politykę haseł firmy i nie rozwiązuje problemu – użytkowniczka nadal nie zna starego hasła.', 'It breaks the company password policy and does not solve anything – she still does not know the old password.') },
      { id: 'unlock', label: t('Odblokuj konto', 'Unlock the account'), command: 'Unlock-ADAccount kwojcik', feedback: t('Konto nie jest zablokowane (LockedOut = False). Problemem jest wygasłe hasło.', 'The account is not locked (LockedOut = False). The problem is the expired password.') },
      { id: 'escalate', label: t('Eskaluj', 'Escalate'), feedback: t('To prawdziwa użytkowniczka po weryfikacji – zresetuj hasło, nie odsyłaj sprawy dalej.', 'This is the real user, verified – reset the password, do not pass it on.'), escalateTo: 'security' },
      { id: 'reset-blind', label: t('Od razu zresetuj hasło i podyktuj nowe przez telefon', 'Reset the password straight away and read the new one over the phone'), command: 'Set-ADAccountPassword kwojcik -Reset', feedback: t('Bez sprawdzenia, kto dzwoni, to prezent dla oszusta (socjotechnika). Najpierw weryfikacja tożsamości, potem hasło tymczasowe do zmiany.', 'Without checking who is calling, this is a gift for a scammer (social engineering). Verify identity first, then a temporary password to change.') },
    ],
    lesson: t('Wygasłe hasło to nie blokada konta. Zanim zresetujesz komuś hasło, zawsze potwierdź, z kim rozmawiasz – to podstawowa ochrona przed socjotechniką.', 'An expired password is not a lockout. Before resetting anyone\'s password, always confirm who you are talking to – it is the basic protection against social engineering.'),
  },
  {
    id: 'account-disabled',
    category: 'ad',
    priority: 'high',
    reporter: { user: 'jkozlowski', device: 'PC-SPRZED-02' },
    subject: t('„Konto zostało wyłączone”', '"Your account has been disabled"'),
    body: t(
      'Wróciłem dziś po trzech miesiącach zwolnienia. Przy logowaniu pojawia się: „Twoje konto zostało wyłączone. Skontaktuj się z administratorem systemu”. – Jan Kozłowski, Sprzedaż',
      'I am back today after three months of sick leave. At logon I get: "Your account has been disabled. Please see your system administrator." – Jan Kozłowski, Sales',
    ),
    variants: [
      {
        id: 'disabled',
        faults: [{ type: 'accountDisabled', user: 'jkozlowski' }],
        correctFix: 'enable',
        inShort: t('Na czas długiej nieobecności konto zostało wyłączone. Po potwierdzeniu powrotu trzeba je włączyć.', 'The account was disabled for the long absence. After confirming the return it has to be enabled.'),
        rootCause: t('Konto ma Enabled = False (procedura bezpieczeństwa przy nieobecności > 30 dni). Hasło i grupy są bez zmian. Wystarczy Enable-ADAccount po potwierdzeniu powrotu u przełożonej.', 'The account has Enabled = False (security procedure for absences > 30 days). Password and groups are unchanged. Enable-ADAccount after the manager confirms the return is enough.'),
        idealPath: ['Get-ADUser jkozlowski', '💬 potwierdzenie u przełożonej', 'Enable-ADAccount jkozlowski'],
      },
      {
        id: 'no-confirmation',
        faults: [{ type: 'accountDisabled', user: 'jkozlowski' }],
        correctFix: 'ask-manager',
        inShort: t('Konto wyłączono na czas nieobecności, ale nikt nie potwierdził powrotu – nie wiadomo, czy można je włączyć.', 'The account was disabled for the absence, but nobody confirmed the return – it is unclear whether it may be enabled.'),
        rootCause: t('Enabled = False, a w skrzynce Help Desku nie ma potwierdzenia od przełożonej ani kadr. Konto mogło zostać wyłączone także z innego powodu (np. koniec umowy). Najpierw potwierdzenie u przełożonej, potem włączenie.', 'Enabled = False, and the Help Desk mailbox has no confirmation from the manager or HR. The account may have been disabled for another reason (e.g. contract end). Confirm with the manager first, then enable.'),
        idealPath: ['Get-ADUser jkozlowski', '💬 czy przełożona zgłosiła powrót', 'prośba o potwierdzenie do przełożonej'],
      },
    ],
    questions: [
      { q: t('Czy przełożona zgłaszała do IT Pana powrót?', 'Did your manager tell IT that you are back?'), a: t('Tak, moja przełożona wysłała wczoraj maila na helpdesk, że wracam od dziś.', 'Yes, my manager emailed the helpdesk yesterday that I am back today.'), aByVariant: { 'no-confirmation': t('Hmm… nie wiem. Myślałem, że kadry same dadzą znać.', 'Hmm… I do not know. I thought HR would let you know.') } },
      { q: t('Czy pamięta Pan hasło?', 'Do you remember your password?'), a: t('Tak, zapisałem… to znaczy, pamiętam.', 'Yes, I wrote it… I mean, I remember it.') },
    ],
    hints: [
      t('Komunikat mówi wprost, co jest nie tak. Sprawdź pole Enabled w Get-ADUser albo w konsoli AD.', 'The message says exactly what is wrong. Check Enabled in Get-ADUser or the AD console.'),
      t('Search-ADAccount -AccountDisabled pokaże wszystkie wyłączone konta.', 'Search-ADAccount -AccountDisabled lists all disabled accounts.'),
    ],
    fixes: [
      { id: 'enable', label: t('Potwierdź zgłoszenie od przełożonej i włącz konto', 'Confirm the manager\'s request and enable the account'), command: 'Enable-ADAccount jkozlowski', feedback: t('', ''), feedbackByVariant: { 'no-confirmation': t('Nikt nie potwierdził powrotu. Konto mogło zostać wyłączone celowo (np. koniec umowy) – najpierw potwierdzenie.', 'Nobody confirmed the return. The account may have been disabled on purpose (e.g. contract end) – confirm first.') } },
      { id: 'ask-manager', via: 'decision', label: t('Poproś przełożoną o potwierdzenie powrotu, włącz konto po potwierdzeniu', 'Ask the manager to confirm the return, enable the account once confirmed'), command: '—', feedback: t('', ''), feedbackByVariant: { disabled: t('Potwierdzenie już jest – przełożona wysłała wczoraj maila. Możesz włączyć konto.', 'The confirmation is already there – the manager emailed yesterday. You can enable the account.') } },
      { id: 'unlock', label: t('Odblokuj konto', 'Unlock the account'), command: 'Unlock-ADAccount jkozlowski', feedback: t('Wyłączone i zablokowane to dwie różne rzeczy. Konto nie jest zablokowane, tylko wyłączone.', 'Disabled and locked out are two different things. The account is disabled, not locked.') },
      { id: 'new-account', label: t('Załóż nowe konto', 'Create a new account'), command: 'New-ADUser jkozlowski2 …', feedback: t('Nowe konto nie ma jego plików, grup, skrzynki ani historii. Stare konto wystarczy włączyć.', 'A new account has none of his files, groups, mailbox or history. The old one just needs to be enabled.') },
      { id: 'reset', label: t('Zresetuj hasło', 'Reset the password'), command: 'Set-ADAccountPassword jkozlowski -Reset', feedback: t('Z nowym hasłem konto nadal jest wyłączone.', 'With a new password the account is still disabled.') },
    ],
    lesson: t('Konta osób na długiej nieobecności wyłącza się ze względów bezpieczeństwa. Przed włączeniem potwierdź powrót u przełożonego albo w kadrach.', 'Accounts of people on long leave are disabled for security. Before enabling, confirm the return with the manager or HR.'),
  },
  {
    id: 'trust-broken',
    category: 'ad',
    priority: 'high',
    reporter: { user: 'ejankowska', device: 'PC-SPRZED-03' },
    subject: t('„Relacja zaufania… nie powiodła się”', '"The trust relationship… failed"'),
    body: t(
      'Wczoraj przywracaliście mój komputer z kopii po awarii dysku. Dziś przy logowaniu: „Relacja zaufania między tą stacją roboczą a domeną podstawową nie powiodła się”. Inni w dziale logują się normalnie. – Ewa Jankowska, Sprzedaż',
      'Yesterday you restored my PC from a backup after a disk failure. Today at logon: "The trust relationship between this workstation and the primary domain failed." Others in the team log on fine. – Ewa Jankowska, Sales',
    ),
    variants: [
      {
        id: 'old-image',
        faults: [{ type: 'trustBroken', device: 'PC-SPRZED-03' }],
        correctFix: 'repair-channel',
        inShort: t('Komputer przywrócono ze starej kopii, więc jego „hasło” w domenie jest nieaktualne. Domena go nie rozpoznaje.', 'The PC was restored from an old backup, so its domain "password" is out of date. The domain does not recognise it.'),
        rootCause: t('Konto komputera w AD też ma hasło, które komputer sam zmienia co 30 dni. Obraz sprzed kilku tygodni ma stare hasło, więc secure channel z DC01 nie działa (Test-ComputerSecureChannel = False). Konto użytkowniczki jest w porządku.', 'The computer account in AD also has a password that the PC changes every 30 days. The weeks-old image has the old password, so the secure channel with DC01 fails (Test-ComputerSecureChannel = False). Her user account is fine.'),
        idealPath: ['Get-ADUser ejankowska -Properties *', 'Test-ComputerSecureChannel', 'Test-ComputerSecureChannel -Repair'],
      },
    ],
    questions: [
      { q: t('Czy coś się ostatnio działo z komputerem?', 'Did anything happen to the PC recently?'), a: t('Tak, padł dysk i wczoraj wgraliście kopię sprzed kilku tygodni.', 'Yes, the disk died and yesterday you restored a backup from a few weeks ago.') },
      { q: t('Czy na innym komputerze może się Pani zalogować?', 'Can you log on at another PC?'), a: t('Tak, u koleżanki obok zalogowałam się bez problemu.', 'Yes, I logged on at my colleague\'s PC without any problem.') },
    ],
    hints: [
      t('Na innym komputerze logowanie działa – więc konto użytkowniczki jest OK. Problem dotyczy tego KOMPUTERA.', 'Logon works on another PC – so her account is fine. The problem is this COMPUTER.'),
      t('Test-ComputerSecureChannel sprawdza, czy komputer „ufa” domenie.', 'Test-ComputerSecureChannel checks whether the PC "trusts" the domain.'),
    ],
    fixes: [
      { id: 'repair-channel', label: t('Zaloguj się lokalnym kontem admina i napraw kanał zaufania (albo wypnij i dołącz do domeny)', 'Log on with the local admin and repair the secure channel (or unjoin and rejoin the domain)'), command: 'Test-ComputerSecureChannel -Repair -Credential FIRMA\\admin', feedback: t('', '') },
      { id: 'reset-user', label: t('Zresetuj hasło użytkowniczki', 'Reset the user\'s password'), command: 'Set-ADAccountPassword ejankowska -Reset', feedback: t('Na innym komputerze loguje się bez problemu, więc jej hasło jest dobre. Zepsute jest konto komputera.', 'She logs on fine elsewhere, so her password is fine. The computer account is broken.') },
      { id: 'reinstall', label: t('Przeinstaluj Windows', 'Reinstall Windows'), command: '—', feedback: t('To zadziała, ale zajmie pół dnia. Kanał zaufania naprawia się w dwie minuty.', 'It would work, but takes half a day. The secure channel can be fixed in two minutes.') },
      { id: 'unlock', label: t('Odblokuj konto', 'Unlock the account'), command: 'Unlock-ADAccount ejankowska', feedback: t('Konto nie jest zablokowane – komunikat dotyczy komputera, nie osoby.', 'The account is not locked – the message is about the computer, not the person.') },
    ],
    lesson: t('Po przywróceniu komputera ze starej kopii jego hasło w AD się nie zgadza. To częsty problem i naprawia się go w kilka minut, bez reinstalacji.', 'After restoring a PC from an old image its AD password no longer matches. It is common and takes minutes to fix, no reinstall needed.'),
  },
  {
    id: 'new-employee',
    category: 'ad',
    priority: 'medium',
    reporter: { user: 'awozniak', device: 'PC-SPRZED-01' },
    subject: t('Konto dla nowej osoby w Sprzedaży', 'Account for a new person in Sales'),
    body: t(
      'Od poniedziałku dołącza do nas Ewa Nowicka (handlowiec). Prośba o konto, dostęp do folderu Sprzedaż i drukarki. Wniosek z kadr w załączniku. – Agnieszka Woźniak, kierowniczka Sprzedaży',
      'Ewa Nowicka (sales rep) joins us on Monday. Please create an account with access to the Sales folder and the printer. HR request attached. – Agnieszka Woźniak, Sales manager',
    ),
    variants: [
      {
        id: 'onboarding',
        faults: [],
        correctFix: 'create-proper',
        inShort: t('To nie awaria, tylko standardowe zadanie: nowe konto we właściwym miejscu i z właściwymi uprawnieniami.', 'Not a fault but a standard task: a new account in the right place with the right permissions.'),
        rootCause: t('Konto zakłada się w OU działu (OU=Sprzedaz – stąd GPO), dodaje do grupy działu (GG_Sprzedaz – stąd folder \\\\FS01\\Sprzedaz) i ustawia hasło tymczasowe do zmiany przy pierwszym logowaniu. Uprawnienia jak u reszty handlowców, nic więcej.', 'The account goes into the department OU (OU=Sprzedaz – for GPOs), into the department group (GG_Sprzedaz – for \\\\FS01\\Sprzedaz) with a temporary password to change at first logon. Same permissions as the other sales reps, nothing more.'),
        idealPath: ['💬 wniosek z kadr / zakres uprawnień', 'Get-ADUser enowicka', 'Get-ADGroupMember GG_Sprzedaz', 'New-ADUser -Path OU=Sprzedaz + Add-ADGroupMember GG_Sprzedaz'],
      },
    ],
    questions: [
      { q: t('Czy jest formalny wniosek z kadr?', 'Is there a formal HR request?'), a: t('Tak, w załączniku: umowa od 21.12, stanowisko handlowiec.', 'Yes, attached: contract from 21 Dec, position sales rep.') },
      { q: t('Jakie uprawnienia ma mieć nowa osoba?', 'What permissions should the new person get?'), a: t('Takie jak reszta handlowców: folder Sprzedaż, drukarka, poczta. Nic więcej.', 'The same as the other sales reps: Sales folder, printer, email. Nothing more.') },
    ],
    hints: [
      t('Sprawdź, czy konto już nie istnieje: Get-ADUser enowicka. Zobacz też, kto jest w GG_Sprzedaz.', 'Check the account does not exist yet: Get-ADUser enowicka. Also see who is in GG_Sprzedaz.'),
      t('OU decyduje o zasadach GPO, a grupa – o dostępie do folderu.', 'The OU decides the GPOs, the group decides folder access.'),
    ],
    fixes: [
      { id: 'create-proper', label: t('Załóż konto w OU=Sprzedaz, dodaj do GG_Sprzedaz, hasło tymczasowe ze zmianą przy pierwszym logowaniu', 'Create the account in OU=Sprzedaz, add to GG_Sprzedaz, temporary password with change at first logon'), command: 'New-ADUser enowicka -Path "OU=Sprzedaz,DC=firma,DC=local" -ChangePasswordAtLogon $true; Add-ADGroupMember GG_Sprzedaz enowicka', feedback: t('', '') },
      { id: 'copy-it', label: t('Skopiuj konto kogoś z IT, żeby na pewno wszystko działało', 'Copy an IT person\'s account so that everything surely works'), command: 'Copy from tlewandowski', feedback: t('Konta IT mają dodatkowe uprawnienia (GG_HelpDesk). Handlowiec ich nie potrzebuje – zasada najmniejszych uprawnień.', 'IT accounts have extra rights (GG_HelpDesk). A sales rep does not need them – least privilege.') },
      { id: 'domain-admins', label: t('Dodaj do Domain Admins, żeby nie musiała dzwonić do IT', 'Add to Domain Admins so she never needs to call IT'), command: 'Add-ADGroupMember "Domain Admins" enowicka', feedback: t('Administrator domeny może wszystko w całej firmie. To ogromne ryzyko i nigdy nie daje się go zwykłym pracownikom.', 'A domain admin can do anything in the whole company. Huge risk – never for regular staff.') },
      { id: 'default-container', label: t('Załóż konto w domyślnym kontenerze Users, bez grup', 'Create the account in the default Users container, no groups'), command: 'New-ADUser enowicka', feedback: t('Konto poza OU działu nie dostanie GPO, a bez GG_Sprzedaz nie otworzy folderu Sprzedaż. Pierwszego dnia będzie kolejne zgłoszenie.', 'Outside the department OU there are no GPOs, and without GG_Sprzedaz no Sales folder. Expect another ticket on day one.') },
    ],
    lesson: t('Nowe konto = właściwe OU + grupa działu + hasło do zmiany przy pierwszym logowaniu. Dawaj tylko te uprawnienia, których ktoś naprawdę potrzebuje.', 'New account = right OU + department group + password to change at first logon. Grant only what the person really needs.'),
  },
  {
    id: 'wrong-ou',
    category: 'ad',
    priority: 'medium',
    reporter: { user: 'awisniewska', device: 'PC-KSIEG-01' },
    subject: t('Zniknął dysk K:, ale folder się otwiera', 'Drive K: is gone, but the folder opens'),
    body: t(
      'Od wczoraj nie mam dysku K:. Koleżanka wpisała mi w Eksploratorze \\\\FS01\\Ksiegowosc i wszystko się otworzyło, więc pliki są. Ale dysku K: nie ma. Wczoraj IT robiło porządki w AD. – Anna Wiśniewska',
      'Since yesterday I have no drive K:. A colleague typed \\\\FS01\\Ksiegowosc in Explorer and it opened, so the files are there. But no K: drive. IT was tidying up AD yesterday. – Anna Wiśniewska',
    ),
    variants: [
      {
        id: 'moved',
        faults: [{ type: 'moveUser', user: 'awisniewska', ou: 'OU=Biuro' }],
        correctFix: 'move-back',
        inShort: t('Przy porządkach konto Anny przeniesiono do OU Biura. Dostęp do folderu ma (grupa jest dobra), ale zasada, która mapuje dysk K:, działa tylko w OU Księgowości.', 'During the clean-up Anna\'s account was moved to the Office OU. She still has folder access (the group is fine), but the rule that maps drive K: only applies in the Accounting OU.'),
        rootCause: t('Konto trafiło do OU=Biuro. GPO_Mapowanie_Dyskow jest podpięte do OU=Ksiegowosc, więc gpresult /r go nie pokazuje. Członkostwo w GG_Ksiegowosc zostało, dlatego ręczne otwarcie udziału działa.', 'The account ended up in OU=Biuro. GPO_Mapowanie_Dyskow is linked to OU=Ksiegowosc, so gpresult /r does not list it. GG_Ksiegowosc membership remains, which is why opening the share manually works.'),
        idealPath: ['net use', 'gpresult /r', 'Get-ADUser awisniewska', 'Move-ADObject → OU=Ksiegowosc; gpupdate /force'],
      },
    ],
    questions: [{ q: t('Czy poza dyskiem K: coś jeszcze się zmieniło?', 'Has anything else changed apart from K:?'), a: t('Nie, poczta i drukarka działają. Tylko ten dysk.', 'No, email and printer work. Only this drive.') }],
    hints: [
      t('Folder się otwiera, więc uprawnienia (grupa) są OK. Kto tworzy dysk K:? Sprawdź gpresult /r.', 'The folder opens, so permissions (group) are fine. What creates drive K:? Check gpresult /r.'),
      t('GPO_Mapowanie_Dyskow jest podpięte do OU=Ksiegowosc. W którym OU jest konto? Get-ADUser awisniewska albo konsola AD.', 'GPO_Mapowanie_Dyskow is linked to OU=Ksiegowosc. Which OU is the account in? Get-ADUser awisniewska or the AD console.'),
    ],
    fixes: [
      { id: 'move-back', label: t('Przenieś konto z powrotem do OU=Ksiegowosc i odśwież zasady', 'Move the account back to OU=Ksiegowosc and refresh policies'), command: 'Move-ADObject "CN=Anna Wiśniewska,OU=Biuro,…" -TargetPath "OU=Ksiegowosc,DC=firma,DC=local"; gpupdate /force', feedback: t('', '') },
      { id: 'add-group', label: t('Dodaj ją do GG_Ksiegowosc', 'Add her to GG_Ksiegowosc'), command: 'Add-ADGroupMember GG_Ksiegowosc awisniewska', feedback: t('Już jest w tej grupie – dlatego folder się otwiera. Problemem jest OU.', 'She is already in it – that is why the folder opens. The problem is the OU.') },
      { id: 'manual-map', label: t('Zmapuj dysk ręcznie: net use K: \\\\FS01\\Ksiegowosc /persistent:yes', 'Map the drive manually: net use K: \\\\FS01\\Ksiegowosc /persistent:yes'), command: 'net use K: \\\\FS01\\Ksiegowosc /persistent:yes', feedback: t('Dysk się pojawi, ale konto nadal jest w złym OU i nie dostaje innych zasad Księgowości. To obejście, nie naprawa.', 'The drive appears, but the account is still in the wrong OU and misses other Accounting policies. A workaround, not a fix.') },
      { id: 'link-gpo', label: t('Podepnij GPO_Mapowanie_Dyskow także do OU=Biuro', 'Also link GPO_Mapowanie_Dyskow to OU=Biuro'), command: 'New-GPLink -Name GPO_Mapowanie_Dyskow -Target "OU=Biuro,…"', feedback: t('Wtedy całe Biuro dostanie próbę mapowania K: bez uprawnień – nowe zgłoszenia od wszystkich.', 'Then the whole Office gets a K: mapping attempt without permissions – new tickets from everyone.') },
    ],
    lesson: t('OU decyduje o tym, jakie zasady GPO dostaje konto, a grupy – do czego ma dostęp. Przeniesienie konta do złego OU potrafi „zgubić” dyski i ustawienia.', 'The OU decides which GPOs an account gets, groups decide what it can access. Moving an account to the wrong OU can "lose" drives and settings.'),
  },

  // ═══════════════════════════ SIEĆ ═══════════════════════════
  {
    id: 'cable-unplugged',
    category: 'network',
    priority: 'medium',
    reporter: { user: 'mzielinski', device: 'PC-BIURO-03' },
    subject: t('Brak sieci po sprzątaniu', 'No network after cleaning'),
    body: t(
      'Nie mam internetu ani dysków. Przy ikonce sieci jest globus z przekreśleniem. Wieczorem odsuwano biurka do mycia podłogi. – Marek Zieliński, Biuro',
      'No internet, no drives. The network icon shows a crossed-out globe. Desks were moved last night to clean the floor. – Marek Zieliński, Office',
    ),
    variants: [
      {
        id: 'unplugged',
        faults: [{ type: 'linkDown', link: 'BIURO-PC03' }],
        correctFix: 'replug',
        inShort: t('Kabel sieciowy wypadł z komputera przy przesuwaniu biurka.', 'The network cable came out of the PC when the desk was moved.'),
        rootCause: t('ipconfig: „Media disconnected”, port Gi1/0/4 na SW-BIURO: notconnect. Wtyczka RJ-45 wysunęła się z karty sieciowej.', 'ipconfig: "Media disconnected", port Gi1/0/4 on SW-BIURO: notconnect. The RJ-45 plug slipped out of the network card.'),
        idealPath: ['ipconfig', '🔎 kabel przy komputerze', 'wpięcie kabla'],
      },
      {
        id: 'damaged',
        faults: [{ type: 'linkDown', link: 'BIURO-PC03' }],
        correctFix: 'replace-cable',
        inShort: t('Kabel sieciowy został zgnieciony kółkiem krzesła i przestał działać.', 'The network cable was crushed by a chair wheel and stopped working.'),
        rootCause: t('ipconfig: „Media disconnected”, port Gi1/0/4: notconnect. Wtyczka siedzi dobrze, ale przewód jest uszkodzony. Gniazdko w ścianie działa (sprawdzone laptopem).', 'ipconfig: "Media disconnected", port Gi1/0/4: notconnect. The plug is seated, but the cable is damaged. The wall socket works (tested with a laptop).'),
        idealPath: ['ipconfig', '🔎 kabel przy komputerze', '🔎 test gniazdka laptopem', 'wymiana patchcordu'],
      },
    ],
    questions: [{ q: t('Czy inni w pokoju mają internet?', 'Do others in the room have internet?'), a: t('Tak, Piotr obok pracuje normalnie.', 'Yes, Piotr next to me works normally.') }],
    checks: [
      {
        id: 'pc-cable',
        where: 'desk',
        label: t('Obejrzyj kabel sieciowy z tyłu komputera', 'Look at the network cable at the back of the PC'),
        result: t('', ''),
        resultByVariant: {
          unplugged: t('Wtyczka jest wysunięta z gniazda karty sieciowej. Diody przy porcie nie świecą.', 'The plug is out of the network card socket. The port LEDs are off.'),
          damaged: t('Wtyczka siedzi mocno, ale kabel jest zgnieciony pod kółkiem krzesła, izolacja pęknięta. Diody nie świecą.', 'The plug is seated, but the cable is crushed under a chair wheel, insulation cracked. LEDs are off.'),
        },
      },
      { id: 'wall', where: 'desk', label: t('Podłącz laptop serwisowy do gniazdka w ścianie', 'Plug a service laptop into the wall socket'), result: t('Laptop od razu dostaje adres 10.10.20.x – gniazdko i okablowanie w ścianie działają.', 'The laptop gets a 10.10.20.x address right away – the wall socket and cabling work.') },
    ],
    hints: [
      t('Zacznij od ipconfig. „Media disconnected” oznacza problem fizyczny.', 'Start with ipconfig. "Media disconnected" means a physical problem.'),
      t('Problem fizyczny = obejrzyj kabel. Ten sam objaw może mieć różne przyczyny.', 'Physical problem = look at the cable. The same symptom can have different causes.'),
    ],
    fixes: [
      { id: 'replug', label: t('Wepnij kabel z powrotem do komputera (aż kliknie)', 'Plug the cable back into the PC (until it clicks)'), command: '—', feedback: t('', ''), feedbackByVariant: { damaged: t('Wtyczka była dobrze wpięta – uszkodzony jest sam kabel.', 'The plug was fine – the cable itself is damaged.') } },
      { id: 'replace-cable', label: t('Wymień kabel (patchcord) na nowy', 'Replace the patch cable'), command: '—', feedback: t('', ''), feedbackByVariant: { unplugged: t('Kabel jest cały, wystarczyło go wpiąć. Nowy kabel to strata czasu i sprzętu.', 'The cable is fine, it only needed plugging in. A new cable wastes time and kit.') } },
      { id: 'renew', label: t('ipconfig /renew', 'ipconfig /renew'), command: 'ipconfig /renew', feedback: t('Bez kabla komputer nie wyśle prośby o adres („The media is disconnected”).', 'Without a cable the PC cannot even ask for an address ("The media is disconnected").') },
      { id: 'reload-switch', label: t('Zrestartuj przełącznik SW-BIURO', 'Reload switch SW-BIURO'), command: 'reload', feedback: t('Restart wyłączyłby sieć całemu Biuru, a port jest w porządku – inni pracują.', 'A reload would cut off the whole Office, and the switch is fine – others are working.') },
    ],
    lesson: t('„Media disconnected” w ipconfig = problem fizyczny: kabel, gniazdko, port. Zanim zaczniesz grzebać w ustawieniach, obejrzyj kabel.', '"Media disconnected" in ipconfig = a physical problem: cable, socket, port. Look at the cable before touching settings.'),
  },
  {
    id: 'static-ip',
    category: 'network',
    priority: 'high',
    reporter: { user: 'kwojcik', device: 'PC-KSIEG-02' },
    subject: t('Po wizycie serwisanta nic nie działa', 'Nothing works after the technician\'s visit'),
    body: t(
      'Był u nas serwisant od programu księgowego. Powiedział, że „ustawił stały adres, żeby program szybciej działał”. Od tej pory nie mam internetu ani dysku K:. – Katarzyna Wójcik',
      'The accounting software technician visited us. He said he "set a fixed address so the program runs faster". Since then I have no internet and no drive K:. – Katarzyna Wójcik',
    ),
    variants: [
      {
        id: 'home-ip',
        faults: [{ type: 'setIp', device: 'PC-KSIEG-02', ip: { address: '192.168.1.50', prefix: 24, gateway: '192.168.1.1', dns: ['192.168.1.1'] } }],
        correctFix: 'dhcp',
        inShort: t('Serwisant wpisał ręcznie adres z zupełnie innej sieci (jak w domu: 192.168.1.x). Komputer nie może się z nikim porozumieć.', 'The technician typed an address from a completely different network (like at home: 192.168.1.x). The PC cannot talk to anyone.'),
        rootCause: t('Karta ma statyczny adres 192.168.1.50/24, bramę i DNS 192.168.1.1. W VLAN 30 obowiązuje 10.10.30.0/24 – brama 192.168.1.1 nie istnieje, więc nie działa nic poza samym komputerem.', 'The NIC has a static 192.168.1.50/24 with gateway and DNS 192.168.1.1. VLAN 30 uses 10.10.30.0/24 – gateway 192.168.1.1 does not exist, so nothing beyond the PC works.'),
        idealPath: ['ipconfig /all', 'ping 10.10.30.1', 'przywrócenie DHCP'],
      },
    ],
    questions: [{ q: t('Czy serwisant zostawił jakąś notatkę?', 'Did the technician leave a note?'), a: t('Karteczkę: „IP 192.168.1.50, brama .1”.', 'A sticky note: "IP 192.168.1.50, gateway .1".') }],
    hints: [
      t('ipconfig /all: skąd jest adres (DHCP Enabled?) i czy pasuje do sieci Księgowości 10.10.30.0/24?', 'ipconfig /all: where does the address come from (DHCP Enabled?) and does it fit the Accounting network 10.10.30.0/24?'),
      t('W firmie adresy rozdaje DHCP. Jeśli program naprawdę potrzebuje stałego adresu, robi się rezerwację na serwerze DHCP.', 'In the company DHCP hands out addresses. If a program really needs a fixed address, you create a DHCP reservation.'),
    ],
    fixes: [
      { id: 'dhcp', label: t('Przywróć automatyczne uzyskiwanie adresu (DHCP); jeśli trzeba stałego adresu – rezerwacja w DHCP', 'Restore automatic addressing (DHCP); if a fixed address is needed – a DHCP reservation'), command: 'Set-NetIPInterface -Dhcp Enabled; Set-DnsClientServerAddress -ResetServerAddresses', feedback: t('', '') },
      { id: 'dns-only', label: t('Zmień tylko DNS na 10.10.10.10', 'Change only DNS to 10.10.10.10'), command: 'Set-DnsClientServerAddress -ServerAddresses 10.10.10.10', feedback: t('Adres i brama nadal są z innej sieci – DNS-a nawet nie osiągnie.', 'The address and gateway are still from another network – it cannot even reach DNS.') },
      { id: 'manual-correct', label: t('Wpisz ręcznie poprawny adres 10.10.30.50, maskę i bramę 10.10.30.1', 'Type a correct static 10.10.30.50, mask and gateway 10.10.30.1'), command: 'New-NetIPAddress 10.10.30.50 …', feedback: t('Zadziała, ale ręczne adresy to bałagan i ryzyko konfliktów. Stały adres robi się rezerwacją w DHCP.', 'It works, but manual addresses are messy and risk conflicts. A fixed address is a DHCP reservation.') },
      { id: 'restart', label: t('Uruchom komputer ponownie', 'Restart the PC'), command: 'Restart-Computer', feedback: t('Statyczny adres zostaje po restarcie.', 'A static address survives a restart.') },
    ],
    lesson: t('Adres z innej sieci (np. domowej 192.168.1.x) odcina komputer od wszystkiego. W firmie adresy daje DHCP, a „stały adres” to rezerwacja na serwerze.', 'An address from another network (e.g. home 192.168.1.x) cuts the PC off from everything. In a company DHCP gives addresses, and a "fixed address" is a reservation on the server.'),
  },
  {
    id: 'dns-down',
    category: 'network',
    priority: 'high',
    reporter: { user: 'pnowak', device: 'PC-BIURO-02' },
    subject: t('Strony i dyski nie działają u wszystkich', 'Websites and drives fail for everyone'),
    body: t(
      'Nie otwiera się żadna strona ani dyski sieciowe. Ciekawe, że drukarka drukuje, a jak wpiszę w przeglądarce adres IP routera, to strona logowania się pokazuje. – Piotr Nowak',
      'No website or network drive opens. Funny thing: printing works, and if I type the router\'s IP in the browser, its login page shows. – Piotr Nowak',
    ),
    variants: [
      {
        id: 'dns-stopped',
        faults: [{ type: 'serviceStopped', device: 'DC01', service: 'DNS' }],
        correctFix: 'start-dns',
        inShort: t('Na serwerze DC01 zatrzymała się usługa DNS, która zamienia nazwy na adresy. Po adresach IP sieć działa, po nazwach – nie.', 'The DNS service on DC01, which turns names into addresses, has stopped. The network works by IP, not by name.'),
        rootCause: t('Usługa DNS Server na DC01 jest zatrzymana. Wszystkie komputery domenowe używają 10.10.10.10 jako DNS, więc nslookup kończy się timeoutem, a ping po IP działa. Logowanie i dyski też padają, bo wymagają DNS (rekordy SRV, fs01.firma.local).', 'The DNS Server service on DC01 is stopped. All domain PCs use 10.10.10.10 for DNS, so nslookup times out while ping by IP works. Logon and drives fail too, since they need DNS (SRV records, fs01.firma.local).'),
        idealPath: ['ping 10.10.10.10', 'nslookup fs01', 'Get-Service DNS -ComputerName DC01', 'Start-Service DNS'],
      },
    ],
    questions: [{ q: t('Czy to tylko u Pana, czy u innych też?', 'Is it only you or others too?'), a: t('Całe biuro, a z tego co słyszę, Księgowość też.', 'The whole Office, and I hear Accounting too.') }],
    hints: [
      t('Problem mają wszyscy – szukaj czegoś wspólnego. Porównaj ping po adresie IP i po nazwie.', 'Everyone is affected – look for something shared. Compare ping by IP and by name.'),
      t('Po IP działa, po nazwie nie = DNS. Kto jest serwerem DNS dla komputerów? Sprawdź tę usługę.', 'Works by IP, not by name = DNS. Who is the DNS server for the PCs? Check that service.'),
    ],
    fixes: [
      { id: 'start-dns', label: t('Uruchom usługę DNS na DC01 i sprawdź, dlaczego stanęła (Podgląd zdarzeń)', 'Start the DNS service on DC01 and check why it stopped (Event Viewer)'), command: 'Start-Service DNS -ComputerName DC01', feedback: t('', '') },
      { id: 'set-google', label: t('Ustaw wszystkim DNS 8.8.8.8', 'Set DNS 8.8.8.8 for everyone'), command: 'Set-DnsClientServerAddress -ServerAddresses 8.8.8.8', feedback: t('Internet ruszy, ale domena padnie: Google nie zna firma.local, więc logowanie, GPO i dyski przestaną działać (to osobne zgłoszenie w tym trybie!).', 'The internet would work, but the domain would break: Google does not know firma.local, so logon, GPOs and drives stop (that is another ticket here!).') },
      { id: 'flush', label: t('ipconfig /flushdns u wszystkich', 'ipconfig /flushdns for everyone'), command: 'ipconfig /flushdns', feedback: t('Czyszczenie pamięci podręcznej nie pomoże, gdy serwer DNS w ogóle nie odpowiada.', 'Clearing the cache does not help when the DNS server does not answer at all.') },
      { id: 'reboot-router', label: t('Zrestartuj router R1', 'Reboot router R1'), command: 'reload', feedback: t('Router działa – po IP wszystko przechodzi. Restart tylko przerwie pracę.', 'The router works – everything goes through by IP. A reboot only interrupts work.') },
    ],
    lesson: t('Gdy po IP działa, a po nazwie nie – to DNS. Gdy problem ma wiele osób naraz, szukaj wspólnego elementu (serwera), a nie przyczyny na jednym komputerze.', 'If it works by IP but not by name – it is DNS. When many people are hit at once, look for the shared element (a server), not one PC.'),
  },
  {
    id: 'guest-wifi',
    category: 'network',
    priority: 'medium',
    reporter: { user: 'gosc', device: 'GOSC-LAPTOP' },
    terminalFrom: TECH,
    subject: t('Gość nie łączy się z Wi-Fi', 'A guest cannot join Wi-Fi'),
    body: t(
      'Klient na spotkaniu nie może połączyć się z Wi-Fi dla gości. Wpisuje hasło z karteczki przy recepcji i laptop pisze „Nie można połączyć z tą siecią”. Spotkanie za 10 minut! – Recepcja',
      'A client in a meeting cannot join guest Wi-Fi. He types the password from the note at reception and the laptop says "Can\'t connect to this network". The meeting starts in 10 minutes! – Reception',
    ),
    variants: [
      {
        id: 'old-password',
        faults: [{ type: 'linkDown', link: 'AP-LAPTOP' }],
        correctFix: 'new-password',
        inShort: t('Hasło do Wi-Fi gości zmienia się co miesiąc, a na recepcji leżała stara karteczka.', 'The guest Wi-Fi password changes monthly and reception had an old note.'),
        rootCause: t('Punkt dostępowy działa, inni goście są połączeni. Laptop odrzuca uwierzytelnienie WPA2, bo hasło na karteczce jest listopadowe.', 'The access point works and other guests are connected. WPA2 authentication fails because the note has November\'s password.'),
        idealPath: ['💬 skąd hasło', '🔎 aktualne hasło w dokumentacji', 'nowe hasło + nowa karteczka'],
      },
    ],
    questions: [
      { q: t('Skąd jest hasło na karteczce?', 'Where is the password on the note from?'), a: t('Leży przy recepcji… od dawna. Chyba z zeszłego miesiąca.', 'It has been at reception… for a while. Probably last month.') },
      { q: t('Czy dziś łączyli się inni goście?', 'Have other guests connected today?'), a: t('Kurier rano też narzekał, że nie działa.', 'The courier also complained this morning.') },
    ],
    checks: [
      { id: 'doc', where: 'remote', label: t('Sprawdź aktualne hasło Wi-Fi gości w dokumentacji IT', 'Check the current guest Wi-Fi password in IT docs'), result: t('Hasło zmieniane 1. dnia miesiąca. Grudniowe jest inne niż na karteczce.', 'Changed on the 1st of each month. December\'s differs from the note.') },
      { id: 'ap', where: 'rack', label: t('Sprawdź punkt dostępowy AP-01', 'Check access point AP-01'), result: t('Dioda świeci na niebiesko, w panelu sieci Firma-Goscie widać 3 połączonych gości. AP działa.', 'LED is blue, the Firma-Goscie network panel shows 3 connected guests. The AP works.') },
    ],
    hints: [
      t('Z laptopem gościa nie połączysz się zdalnie – to nie jest firmowy komputer. Porozmawiaj i sprawdź infrastrukturę.', 'You cannot remote into a guest laptop – it is not a company PC. Talk to people and check the infrastructure.'),
      t('Skoro AP działa i inni są połączeni, problem leży po stronie tego, co gość wpisuje.', 'If the AP works and others are connected, the problem is what the guest types in.'),
    ],
    fixes: [
      { id: 'new-password', label: t('Podaj aktualne hasło i wymień karteczkę na recepcji', 'Give the current password and replace the note at reception'), command: '—', feedback: t('', '') },
      { id: 'corp-cable', label: t('Podłącz gościa kablem do sieci firmowej w sali', 'Plug the guest into the corporate network by cable'), command: '—', feedback: t('Obcy laptop w sieci firmowej to poważne ryzyko. Goście mają osobną, odizolowaną sieć.', 'A foreign laptop on the corporate network is a serious risk. Guests have a separate isolated network.') },
      { id: 'restart-ap', label: t('Zrestartuj punkt dostępowy', 'Restart the access point'), command: '—', feedback: t('AP działa, a restart rozłączy pozostałych gości.', 'The AP works and a restart would drop the other guests.') },
      { id: 'domain-acc', label: t('Daj gościowi login do domeny', 'Give the guest a domain login'), command: '—', feedback: t('Konto w domenie dla gościa to niepotrzebny dostęp do firmowych zasobów.', 'A domain account for a guest is unnecessary access to company resources.') },
    ],
    lesson: t('Nie każdy problem z siecią to awaria – często to stare hasło albo zła sieć. Goście nigdy nie trafiają do sieci firmowej.', 'Not every network problem is a failure – often it is an old password or the wrong network. Guests never go on the corporate network.'),
  },
  {
    id: 'dept-offline',
    category: 'network',
    priority: 'high',
    reporter: { user: 'awozniak', device: 'PC-SPRZED-01' },
    terminalFrom: TECH,
    subject: t('Cała Sprzedaż bez sieci', 'All of Sales offline'),
    body: t(
      'Od 10 minut nikt w Sprzedaży nie ma internetu ani dysków. Klienci czekają na oferty! – Agnieszka Woźniak',
      'For 10 minutes nobody in Sales has internet or drives. Customers are waiting for quotes! – Agnieszka Woźniak',
    ),
    variants: [
      {
        id: 'switch-power',
        faults: [{ type: 'deviceDown', device: 'SW-SPRZED' }],
        correctFix: 'power-on',
        inShort: t('Przełącznik działu Sprzedaży stracił zasilanie – ktoś wyłączył listwę w szafie.', 'The Sales switch lost power – someone switched off the power strip in the rack.'),
        rootCause: t('SW-SPRZED jest wyłączony: nie odpowiada na ssh ani ping (10.10.99.14), port Gi1/0/5 na SW-CORE: notconnect. Elektryk wyłączył listwę w szafie przy wymianie gniazdek.', 'SW-SPRZED is off: no ssh or ping (10.10.99.14), port Gi1/0/5 on SW-CORE: notconnect. An electrician switched off the rack power strip while replacing sockets.'),
        idealPath: ['ping 10.10.99.14', 'ssh SW-CORE → show interfaces status', '🔎 przełącznik w szafie', 'włączenie zasilania'],
      },
      {
        id: 'uplink',
        faults: [{ type: 'linkDown', link: 'CORE-SPRZED' }],
        correctFix: 'reconnect-uplink',
        inShort: t('Wypadł kabel łączący przełącznik Sprzedaży z przełącznikiem głównym.', 'The cable connecting the Sales switch to the core switch came out.'),
        rootCause: t('SW-SPRZED działa (komputery mają link), ale uplink Gi1/0/24 ↔ SW-CORE Gi1/0/5 jest rozłączony: patchcord wypięty z panelu podczas prac serwisu klimatyzacji.', 'SW-SPRZED is up (PCs have link), but uplink Gi1/0/24 ↔ SW-CORE Gi1/0/5 is down: the patch cable was pulled during AC maintenance.'),
        idealPath: ['ssh SW-CORE → show interfaces status', '🔎 przełącznik w szafie', 'wpięcie uplinku'],
      },
    ],
    questions: [
      { q: t('Czy problem mają wszyscy w dziale?', 'Does everyone in the team have the problem?'), a: t('Tak, cała Sprzedaż. Księgowość obok ma internet.', 'Yes, all of Sales. Accounting next door has internet.') },
      {
        q: t('Czy coś się działo w okolicy szafy z przełącznikami?', 'Did anything happen near the network rack?'),
        a: t('Nie wiem…', 'I do not know…'),
        aByVariant: {
          'switch-power': t('Elektryk wymieniał rano gniazdka na korytarzu.', 'An electrician replaced sockets in the corridor this morning.'),
          uplink: t('Byli panowie od klimatyzacji w pomieszczeniu z szafą.', 'The air-conditioning crew was in the rack room.'),
        },
      },
    ],
    checks: [
      {
        id: 'rack',
        where: 'rack',
        label: t('Obejrzyj przełącznik SW-SPRZED w szafie', 'Look at switch SW-SPRZED in the rack'),
        result: t('', ''),
        resultByVariant: {
          'switch-power': t('Wszystkie diody zgaszone, wentylator stoi. Listwa zasilająca w szafie jest wyłączona.', 'All LEDs off, fan stopped. The rack power strip is switched off.'),
          uplink: t('Przełącznik działa, diody portów komputerów migają, ale port 24 (uplink) jest ciemny. Patchcord wisi wypięty z panelu.', 'The switch is on, PC port LEDs blink, but port 24 (uplink) is dark. The patch cable hangs unplugged.'),
        },
      },
    ],
    hints: [
      t('Pada cały dział naraz – problem jest wspólny: przełącznik działu albo jego połączenie z rdzeniem. Sprawdź ssh SW-CORE → show interfaces status.', 'A whole team at once – the problem is shared: the department switch or its uplink. Check ssh SW-CORE → show interfaces status.'),
      t('Czy sam SW-SPRZED odpowiada? ping 10.10.99.14 / ssh SW-SPRZED.', 'Does SW-SPRZED itself respond? ping 10.10.99.14 / ssh SW-SPRZED.'),
    ],
    fixes: [
      { id: 'power-on', label: t('Włącz listwę w szafie (i podepnij przełącznik pod UPS)', 'Switch the rack strip back on (and put the switch on a UPS)'), command: '—', feedback: t('', ''), feedbackByVariant: { uplink: t('Przełącznik ma zasilanie – diody świecą. Coś innego go odcina.', 'The switch has power – the LEDs are on. Something else cuts it off.') } },
      { id: 'reconnect-uplink', label: t('Wepnij patchcord uplinku SW-SPRZED Gi1/0/24 ↔ SW-CORE Gi1/0/5', 'Reconnect the uplink patch SW-SPRZED Gi1/0/24 ↔ SW-CORE Gi1/0/5'), command: '—', feedback: t('', ''), feedbackByVariant: { 'switch-power': t('Uplink jest wpięty, ale przełącznik w ogóle nie ma prądu.', 'The uplink is connected, but the switch has no power at all.') } },
      { id: 'renew-all', label: t('Każdemu w dziale zrób ipconfig /renew', 'Run ipconfig /renew for everyone in the team'), command: 'ipconfig /renew', feedback: t('Naprawianie komputerów po kolei nie pomoże, gdy padła wspólna część sieci.', 'Fixing PCs one by one does not help when a shared part of the network is down.') },
      { id: 'reload-core', label: t('Zrestartuj SW-CORE', 'Reload SW-CORE'), command: 'reload', feedback: t('Restart rdzenia wyłączy sieć całej firmie, a rdzeń działa – inne działy pracują.', 'Reloading the core takes down the whole company, and it works – other teams are fine.') },
    ],
    lesson: t('Gdy pada cały dział naraz, problem jest wspólny: przełącznik działu albo jego połączenie z rdzeniem. Nie naprawiaj komputerów po kolei.', 'When a whole team goes down at once, the problem is shared: the department switch or its uplink. Do not fix PCs one by one.'),
  },

  // ═══════════════════════════ SPRZĘT PRZY BIURKU ═══════════════════════════
  // UPROSZCZENIE: awarie sprzętu nie są modelowane w sieci – diagnozuje się je pytaniami i oględzinami.
  {
    id: 'monitor-black',
    category: 'hardware',
    priority: 'medium',
    reporter: { user: 'tkaminska', device: 'PC-KSIEG-03' },
    subject: t('Czarny ekran monitora', 'Black monitor screen'),
    body: t(
      'Rano włączyłam komputer, słychać, że działa, ale monitor jest czarny. Wczoraj przestawiałam biurko. – Teresa Kamińska, Księgowość',
      'I switched the PC on this morning, I can hear it running, but the monitor is black. I rearranged my desk yesterday. – Teresa Kamińska, Accounting',
    ),
    variants: [
      { id: 'loose-cable', faults: [], correctFix: 'reseat', inShort: t('Kabel monitora (DisplayPort) wysunął się z karty graficznej przy przestawianiu biurka.', 'The monitor cable (DisplayPort) slipped out of the graphics card when the desk was moved.'), rootCause: t('Komputer działa i odpowiada na ping, monitor ma zasilanie (dioda pomarańczowa = brak sygnału). Wtyczka DP jest do połowy wysunięta.', 'The PC runs and answers ping, the monitor has power (orange LED = no signal). The DP plug is half out.'), idealPath: ['ping PC-KSIEG-03', '🔎 dioda monitora', '🔎 kabel DP', 'wpięcie kabla'] },
      { id: 'wrong-input', faults: [], correctFix: 'input', inShort: t('Monitor przełączył się na inne wejście (HDMI), a komputer jest podłączony przez DisplayPort.', 'The monitor switched to another input (HDMI) while the PC is connected via DisplayPort.'), rootCause: t('Komputer działa, kabel jest dobrze wpięty, ale monitor szuka sygnału na HDMI. Przy przestawianiu wciśnięto przycisk źródła.', 'The PC runs, the cable is seated, but the monitor looks for signal on HDMI. The source button was pressed while moving.'), idealPath: ['ping PC-KSIEG-03', '🔎 dioda monitora', '🔎 menu monitora', 'zmiana wejścia na DP'] },
      { id: 'monitor-off', faults: [], correctFix: 'power-button', inShort: t('Monitor jest po prostu wyłączony – przycisk zasilania wciśnięty przy przestawianiu.', 'The monitor is simply off – the power button got pressed while moving.'), rootCause: t('Dioda monitora nie świeci w ogóle, kabel zasilający jest wpięty. Wystarczy przycisk zasilania.', 'The monitor LED is completely off, the power cable is in. The power button is enough.'), idealPath: ['🔎 dioda monitora', 'włączenie monitora'] },
    ],
    questions: [
      { q: t('Czy słychać komputer i czy świecą się na nim diody?', 'Can you hear the PC and are its lights on?'), a: t('Tak, wentylator szumi, a na obudowie świeci się niebieska dioda.', 'Yes, the fan is humming and there is a blue light on the case.') },
      { q: t('Czy na monitorze świeci się jakaś dioda? Jakiego koloru?', 'Is there a light on the monitor? What colour?'), a: t('', ''), aByVariant: { 'loose-cable': t('Mała pomarańczowa dioda w rogu.', 'A small orange light in the corner.'), 'wrong-input': t('Pomarańczowa, a po chwili na ekranie mignął napis „HDMI – brak sygnału”.', 'Orange, and for a moment the screen showed "HDMI – no signal".'), 'monitor-off': t('Nie, nic się nie świeci.', 'No, nothing is lit.') } },
    ],
    checks: [
      { id: 'ping', where: 'remote', label: t('Sprawdź, czy komputer odpowiada w sieci (ping z konsoli)', 'Check if the PC responds on the network (ping from the console)'), result: t('PC-KSIEG-03 odpowiada na ping – komputer działa, użytkowniczka jest zalogowana.', 'PC-KSIEG-03 answers ping – the PC runs and she is logged on.') },
      { id: 'cable', where: 'desk', label: t('Obejrzyj kabel monitora z tyłu komputera', 'Look at the monitor cable at the back of the PC'), result: t('', ''), resultByVariant: { 'loose-cable': t('Wtyczka DisplayPort jest wysunięta do połowy z karty graficznej.', 'The DisplayPort plug is half out of the graphics card.'), 'wrong-input': t('Kabel DisplayPort wpięty mocno po obu stronach.', 'The DisplayPort cable is firmly connected on both ends.'), 'monitor-off': t('Kabel DisplayPort wpięty mocno po obu stronach.', 'The DisplayPort cable is firmly connected on both ends.') } },
      { id: 'menu', where: 'desk', label: t('Otwórz menu monitora (wybór źródła)', 'Open the monitor menu (input source)'), result: t('', ''), resultByVariant: { 'loose-cable': t('Źródło: DisplayPort. Brak sygnału.', 'Source: DisplayPort. No signal.'), 'wrong-input': t('Źródło: HDMI. Komputer jest podpięty do DisplayPort!', 'Source: HDMI. The PC is connected to DisplayPort!'), 'monitor-off': t('Menu się nie otwiera – monitor nie reaguje na przyciski poza zasilaniem.', 'The menu does not open – the monitor ignores everything but the power button.') } },
    ],
    hints: [
      t('Najpierw ustal, czy działa komputer, czy monitor. Ping z konsoli powie, czy komputer żyje.', 'First find out whether the PC or the monitor is the problem. A ping from the console tells you if the PC is alive.'),
      t('Dioda monitora: brak = brak prądu lub wyłączony, pomarańczowa = brak sygnału (kabel lub złe wejście).', 'Monitor LED: off = no power or switched off, orange = no signal (cable or wrong input).'),
    ],
    fixes: [
      { id: 'reseat', label: t('Wepnij mocno kabel DisplayPort', 'Firmly reconnect the DisplayPort cable'), command: '—', feedback: t('', ''), feedbackByVariant: { 'wrong-input': t('Kabel był dobrze wpięty. Monitor szuka obrazu na złym wejściu.', 'The cable was fine. The monitor looks for a picture on the wrong input.'), 'monitor-off': t('Kabel jest dobry – monitor jest wyłączony.', 'The cable is fine – the monitor is switched off.') } },
      { id: 'input', label: t('Przełącz wejście monitora na DisplayPort', 'Switch the monitor input to DisplayPort'), command: '—', feedback: t('', ''), feedbackByVariant: { 'loose-cable': t('Wejście jest dobre, ale kabel nie dochodzi do karty graficznej.', 'The input is right, but the cable is not seated in the graphics card.'), 'monitor-off': t('Monitor jest wyłączony – menu nawet się nie otworzy.', 'The monitor is off – the menu will not even open.') } },
      { id: 'power-button', label: t('Włącz monitor przyciskiem zasilania', 'Press the monitor power button'), command: '—', feedback: t('', ''), feedbackByVariant: { 'loose-cable': t('Monitor jest włączony (świeci na pomarańczowo). Brakuje sygnału.', 'The monitor is on (orange LED). The signal is missing.'), 'wrong-input': t('Monitor jest włączony (świeci na pomarańczowo). Brakuje sygnału.', 'The monitor is on (orange LED). The signal is missing.') } },
      { id: 'driver', label: t('Przeinstaluj sterownik karty graficznej', 'Reinstall the graphics driver'), command: '—', feedback: t('Bez obrazu nawet tego nie zrobisz, a problem jest fizyczny. Zawsze zacznij od kabli i przycisków.', 'Without a picture you cannot even do that, and the problem is physical. Always start with cables and buttons.') },
      { id: 'replace-pc', label: t('Wymień komputer na zapasowy', 'Swap the PC for a spare'), command: '—', feedback: t('Komputer działa (odpowiada na ping). Wymiana to godzina pracy zamiast 10 sekund.', 'The PC works (answers ping). A swap is an hour of work instead of 10 seconds.') },
    ],
    lesson: t('Czarny ekran: najpierw dioda monitora i kable, potem wejście w menu. Większość „awarii sprzętu” to luźny kabel albo wciśnięty przycisk.', 'Black screen: check the monitor LED and cables first, then the input menu. Most "hardware failures" are a loose cable or a pressed button.'),
  },
  {
    id: 'mouse-dead',
    category: 'hardware',
    priority: 'low',
    reporter: { user: 'jkowalska', device: 'PC-BIURO-01' },
    subject: t('Myszka nie działa', 'Mouse does not work'),
    body: t(
      'Kursor stoi w miejscu, myszka (bezprzewodowa) nie reaguje. Klawiatura działa. Czy to przez tę blokadę USB, o której był mail? – Joanna Kowalska',
      'The cursor does not move, the (wireless) mouse does nothing. The keyboard works. Is it because of the USB block from that email? – Joanna Kowalska',
    ),
    variants: [
      { id: 'battery', faults: [], correctFix: 'battery', inShort: t('W myszce rozładowała się bateria.', 'The mouse battery is flat.'), rootCause: t('Dioda pod myszką nie świeci, odbiornik USB jest wpięty. Bateria AA wyczerpana.', 'The LED under the mouse is off, the USB receiver is plugged in. The AA battery is flat.'), idealPath: ['💬 czy mysz świeci', '🔎 dioda pod myszką', 'nowa bateria'] },
      { id: 'receiver', faults: [], correctFix: 'receiver', inShort: t('Mały odbiornik USB myszki wypadł z komputera (został w torbie z laptopa koleżanki).', 'The small USB receiver came out of the PC (it ended up in a colleague\'s laptop bag).'), rootCause: t('Dioda pod myszką świeci, ale w portach USB nie ma odbiornika. Bez niego mysz nie ma z kim się połączyć.', 'The mouse LED is on, but there is no receiver in any USB port. Without it the mouse has nothing to talk to.'), idealPath: ['💬 czy mysz świeci', '🔎 porty USB', 'odbiornik / mysz przewodowa'] },
    ],
    questions: [{ q: t('Czy pod myszką świeci się czerwona dioda?', 'Is there a red light under the mouse?'), a: t('', ''), aByVariant: { battery: t('Nie, nic nie świeci.', 'No, nothing is lit.'), receiver: t('Tak, świeci normalnie.', 'Yes, it is lit as usual.') } }],
    checks: [
      { id: 'usb', where: 'desk', label: t('Sprawdź porty USB z przodu i z tyłu komputera', 'Check the USB ports at the front and back of the PC'), result: t('', ''), resultByVariant: { battery: t('Odbiornik myszki jest wpięty z tyłu.', 'The mouse receiver is plugged in at the back.'), receiver: t('W portach jest tylko klawiatura. Odbiornika myszki nie ma.', 'Only the keyboard is plugged in. The mouse receiver is missing.') } },
      { id: 'gpo', where: 'remote', label: t('Sprawdź, co dokładnie blokuje GPO_Blokada_USB', 'Check what exactly GPO_Blokada_USB blocks'), result: t('Blokuje tylko nośniki wymienne (pendrive, dyski). Myszy i klawiatury działają normalnie.', 'It blocks only removable storage (pendrives, drives). Mice and keyboards work normally.') },
    ],
    hints: [
      t('Myszka bezprzewodowa ma dwie części: samą mysz (bateria) i mały odbiornik w porcie USB.', 'A wireless mouse has two parts: the mouse (battery) and a small USB receiver.'),
      t('Blokada USB dotyczy pendrive’ów, nie myszy. Nie daj się zmylić podpowiedzi użytkownika.', 'The USB block is about pendrives, not mice. Do not be misled by the user\'s guess.'),
    ],
    fixes: [
      { id: 'battery', label: t('Wymień baterię w myszce', 'Replace the mouse battery'), command: '—', feedback: t('', ''), feedbackByVariant: { receiver: t('Bateria jest dobra (dioda świeci). Brakuje odbiornika.', 'The battery is fine (LED is on). The receiver is missing.') } },
      { id: 'receiver', label: t('Podłącz odbiornik (albo daj mysz przewodową na zastępstwo)', 'Plug in the receiver (or give a wired mouse as a stand-in)'), command: '—', feedback: t('', ''), feedbackByVariant: { battery: t('Odbiornik jest wpięty. Mysz nie ma zasilania.', 'The receiver is plugged in. The mouse has no power.') } },
      { id: 'disable-gpo', label: t('Wyłącz GPO_Blokada_USB dla tego komputera', 'Disable GPO_Blokada_USB for this PC'), command: '—', feedback: t('Ta zasada nie dotyczy myszy, a jej wyłączenie otwiera drogę dla pendrive’ów z wirusami.', 'That policy does not affect mice, and disabling it lets in virus-carrying pendrives.') },
      { id: 'driver', label: t('Przeinstaluj sterowniki USB', 'Reinstall USB drivers'), command: '—', feedback: t('Klawiatura działa, więc USB jest sprawne. Problem jest w samej myszce.', 'The keyboard works, so USB is fine. The problem is the mouse itself.') },
    ],
    lesson: t('Zaczynaj od najprostszych rzeczy: bateria, wtyczka, odbiornik. I nie zakładaj, że użytkownik ma rację co do przyczyny – sprawdź sam.', 'Start with the simplest things: battery, plug, receiver. And do not assume the user is right about the cause – check yourself.'),
  },
  {
    id: 'pc-no-power',
    category: 'hardware',
    priority: 'high',
    reporter: { user: 'jkozlowski', device: 'PC-SPRZED-02' },
    terminalFrom: TECH,
    subject: t('Komputer się nie włącza', 'PC will not turn on'),
    body: t(
      'Wciskam przycisk i nic. Żadnej diody, żadnego dźwięku. Wczoraj działał. – Jan Kozłowski, Sprzedaż',
      'I press the button and nothing. No lights, no sound. It worked yesterday. – Jan Kozłowski, Sales',
    ),
    variants: [
      { id: 'strip-off', faults: [{ type: 'deviceDown', device: 'PC-SPRZED-02' }], correctFix: 'strip', inShort: t('Listwa zasilająca pod biurkiem została wyłączona nogą.', 'The power strip under the desk was switched off with a foot.'), rootCause: t('Monitor i komputer są podpięte do jednej listwy, której przełącznik jest wyłączony. Komputer nie odpowiada w sieci, bo jest bez prądu.', 'The monitor and PC share one strip whose switch is off. The PC does not answer on the network because it has no power.'), idealPath: ['ping PC-SPRZED-02', '💬 czy monitor świeci', '🔎 listwa pod biurkiem', 'włączenie listwy'] },
      { id: 'cable-loose', faults: [{ type: 'deviceDown', device: 'PC-SPRZED-02' }], correctFix: 'power-cable', inShort: t('Kabel zasilający wysunął się z tyłu komputera.', 'The power cable came loose at the back of the PC.'), rootCause: t('Listwa działa (monitor świeci), ale kabel zasilający komputera jest wysunięty z gniazda zasilacza.', 'The strip works (the monitor is on), but the PC power cable is out of the PSU socket.'), idealPath: ['ping PC-SPRZED-02', '💬 czy monitor świeci', '🔎 kabel zasilający', 'wpięcie kabla'] },
    ],
    questions: [{ q: t('Czy monitor się świeci?', 'Is the monitor on?'), a: t('', ''), aByVariant: { 'strip-off': t('Nie, też nic.', 'No, nothing either.'), 'cable-loose': t('Tak, pisze „brak sygnału”.', 'Yes, it says "no signal".') } }],
    checks: [
      { id: 'strip', where: 'desk', label: t('Sprawdź listwę zasilającą pod biurkiem', 'Check the power strip under the desk'), result: t('', ''), resultByVariant: { 'strip-off': t('Przełącznik listwy jest w pozycji 0, czerwona lampka zgaszona.', 'The strip switch is at 0, the red light is off.'), 'cable-loose': t('Listwa włączona, lampka świeci.', 'The strip is on, the light is lit.') } },
      { id: 'psu', where: 'desk', label: t('Sprawdź kabel zasilający z tyłu komputera', 'Check the power cable at the back of the PC'), result: t('', ''), resultByVariant: { 'strip-off': t('Kabel jest wpięty mocno.', 'The cable is firmly in.'), 'cable-loose': t('Kabel wysunął się z gniazda zasilacza.', 'The cable has slipped out of the PSU socket.') } },
    ],
    hints: [
      t('Komputer bez prądu nie odpowie zdalnie – pracujesz ze swojego stanowiska i rozmawiasz z użytkownikiem.', 'A PC without power will not answer remotely – you work from your own desk and talk to the user.'),
      t('Czy monitor świeci? To powie, czy problem jest w listwie, czy w samym komputerze.', 'Is the monitor on? That tells you whether it is the strip or the PC itself.'),
    ],
    fixes: [
      { id: 'strip', label: t('Włącz listwę zasilającą', 'Switch the power strip on'), command: '—', feedback: t('', ''), feedbackByVariant: { 'cable-loose': t('Listwa działa – monitor świeci.', 'The strip works – the monitor is on.') } },
      { id: 'power-cable', label: t('Wepnij kabel zasilający do komputera', 'Plug the power cable back into the PC'), command: '—', feedback: t('', ''), feedbackByVariant: { 'strip-off': t('Kabel jest wpięty, ale listwa nie daje prądu.', 'The cable is in, but the strip gives no power.') } },
      { id: 'psu-replace', label: t('Zamów nowy zasilacz', 'Order a new power supply'), command: '—', feedback: t('Zanim uznasz, że sprzęt jest zepsuty, sprawdź zasilanie po drodze.', 'Before deciding hardware is broken, check the power along the way.') },
      { id: 'wol', label: t('Wybudź komputer przez sieć (Wake-on-LAN)', 'Wake the PC over the network (Wake-on-LAN)'), command: '—', feedback: t('Bez prądu Wake-on-LAN nie zadziała.', 'Wake-on-LAN cannot work without power.') },
    ],
    lesson: t('„Nie włącza się” – sprawdź zasilanie po kolei: gniazdko, listwa, kabel, przycisk. Pytanie „czy monitor świeci?” od razu zawęża szukanie.', '"Will not turn on" – check power step by step: socket, strip, cable, button. Asking "is the monitor on?" narrows it down at once.'),
  },
  {
    id: 'second-monitor',
    category: 'hardware',
    priority: 'low',
    reporter: { user: 'awisniewska', device: 'PC-KSIEG-01' },
    subject: t('Drugi monitor pokazuje to samo', 'Second monitor shows the same thing'),
    body: t(
      'Dostałam drugi monitor, ale pokazuje dokładnie to samo co pierwszy. Chciałabym mieć Excela na jednym, a pocztę na drugim. – Anna Wiśniewska',
      'I got a second monitor, but it shows exactly the same as the first. I would like Excel on one and email on the other. – Anna Wiśniewska',
    ),
    variants: [{ id: 'duplicate', faults: [], correctFix: 'extend', inShort: t('Windows jest ustawiony na „Duplikuj” zamiast „Rozszerz”.', 'Windows is set to "Duplicate" instead of "Extend".'), rootCause: t('Oba monitory działają, ale tryb wyświetlania to Duplikuj. Win+P → Rozszerz rozwiązuje sprawę.', 'Both monitors work, but the display mode is Duplicate. Win+P → Extend solves it.'), idealPath: ['💬 co widać na ekranach', 'Win+P → Rozszerz'] }],
    questions: [{ q: t('Czy na obu monitorach jest obraz?', 'Is there a picture on both monitors?'), a: t('Tak, identyczny. Jak przesuwam myszkę, kursor jest na obu naraz.', 'Yes, identical. When I move the mouse the cursor is on both at once.') }],
    checks: [{ id: 'display', where: 'desk', label: t('Otwórz Ustawienia → Ekran', 'Open Settings → Display'), result: t('Wykryte dwa ekrany, tryb: „Duplikuj te ekrany”.', 'Two displays detected, mode: "Duplicate these displays".') }],
    hints: [t('Skoro obraz jest na obu, kable i monitory działają. Chodzi o ustawienie w Windows.', 'Both show a picture, so cables and monitors work. It is a Windows setting.')],
    fixes: [
      { id: 'extend', label: t('Ustaw „Rozszerz te ekrany” (Win+P) i ułóż monitory jak na biurku', 'Set "Extend these displays" (Win+P) and arrange them as on the desk'), command: 'Win+P → Rozszerz', feedback: t('', '') },
      { id: 'second-only', label: t('Ustaw „Tylko drugi ekran”', 'Set "Second screen only"'), command: 'Win+P → Tylko drugi ekran', feedback: t('Wtedy pierwszy monitor zgaśnie – dalej jest jeden pulpit.', 'Then the first monitor goes dark – still one desktop.') },
      { id: 'driver', label: t('Zaktualizuj sterownik grafiki', 'Update the graphics driver'), command: '—', feedback: t('Oba ekrany działają, sterownik jest w porządku.', 'Both screens work, the driver is fine.') },
    ],
    lesson: t('Nie każde zgłoszenie to awaria – czasem to pytanie „jak to ustawić”. Krótkie pokazanie skrótu Win+P oszczędzi kolejnego telefonu.', 'Not every ticket is a fault – sometimes it is a "how do I" question. Showing the Win+P shortcut saves another call.'),
  },

  // ═══════════════════════════ DRUKARKI ═══════════════════════════
  {
    id: 'printer-not-printing',
    category: 'printer',
    priority: 'medium',
    reporter: { user: 'mzielinski', device: 'PC-BIURO-03' },
    subject: t('Nie drukuje', 'Printing does not work'),
    body: t(
      'Wysyłam dokument do drukarki w Biurze i nic nie wychodzi. Muszę wydrukować umowę na 12:00! – Marek Zieliński',
      'I send a document to the Office printer and nothing comes out. I need to print a contract by noon! – Marek Zieliński',
    ),
    variants: [
      { id: 'printer-off', faults: [{ type: 'deviceDown', device: 'PRN-BIURO' }], correctFix: 'power-on', inShort: t('Drukarka jest wyłączona (ktoś wyłączył ją wieczorem).', 'The printer is off (someone switched it off last night).'), rootCause: t('PRN-BIURO nie odpowiada na ping (10.10.20.250), Get-Printer pokazuje Offline. Nie drukuje nikt w Biurze.', 'PRN-BIURO does not answer ping (10.10.20.250), Get-Printer shows Offline. Nobody in the Office can print.'), idealPath: ['💬 czy inni drukują', 'ping 10.10.20.250', 'Get-Printer', 'włączenie drukarki'] },
      { id: 'paper-jam', faults: [], correctFix: 'clear-jam', inShort: t('W drukarce zaciął się papier.', 'There is a paper jam in the printer.'), rootCause: t('Drukarka odpowiada w sieci, ale na wyświetlaczu jest „Zacięcie papieru – podajnik 2”. Zadania czekają w kolejce u wszystkich.', 'The printer answers on the network, but the display says "Paper jam – tray 2". Jobs are queued for everyone.'), idealPath: ['💬 czy inni drukują', 'ping 10.10.20.250', '🔎 wyświetlacz drukarki', 'usunięcie zacięcia'] },
      { id: 'spooler', faults: [{ type: 'serviceStopped', device: 'PC-BIURO-03', service: 'Spooler' }], correctFix: 'restart-spooler', inShort: t('Na komputerze Marka zatrzymała się usługa bufora wydruku (Spooler). Drukarka jest OK, inni drukują.', 'The print spooler service stopped on Marek\'s PC. The printer is fine and others can print.'), rootCause: t('Get-Service Spooler: Stopped. Bez tej usługi Windows w ogóle nie wysyła wydruków. Drukarka odpowiada na ping.', 'Get-Service Spooler: Stopped. Without it Windows sends no print jobs at all. The printer answers ping.'), idealPath: ['💬 czy inni drukują', 'Get-Printer', 'Get-Service Spooler', 'Start-Service Spooler'] },
    ],
    questions: [
      { q: t('Czy inni w pokoju mogą drukować?', 'Can others in the room print?'), a: t('', ''), aByVariant: { 'printer-off': t('Piotr też próbował, u niego też nic.', 'Piotr tried too, nothing for him either.'), 'paper-jam': t('Nie, u Joanny też nie wychodzi.', 'No, nothing for Joanna either.'), spooler: t('Tak, Joanna przed chwilą drukowała.', 'Yes, Joanna just printed something.') } },
      { q: t('Czy drukarka coś wyświetla albo świeci?', 'Does the printer show or light anything?'), a: t('', ''), aByVariant: { 'printer-off': t('Ekran jest ciemny.', 'The screen is dark.'), 'paper-jam': t('Miga pomarańczowa lampka i coś pisze.', 'An orange light is blinking and it says something.'), spooler: t('Normalnie, „Gotowa”.', 'Normal, "Ready".') } },
    ],
    checks: [
      { id: 'display', where: 'desk', label: t('Podejdź do drukarki i sprawdź wyświetlacz', 'Walk to the printer and check its display'), result: t('', ''), resultByVariant: { 'printer-off': t('Drukarka jest wyłączona – ekran ciemny, przycisk zasilania nie świeci.', 'The printer is off – dark screen, power button unlit.'), 'paper-jam': t('„Zacięcie papieru – podajnik 2”. Pomarańczowa lampka miga.', '"Paper jam – tray 2". The orange light is blinking.'), spooler: t('„Gotowa”. Żadnych błędów.', '"Ready". No errors.') } },
      { id: 'queue', where: 'remote', label: t('Otwórz kolejkę wydruku na komputerze użytkownika', 'Open the print queue on the user\'s PC'), result: t('', ''), resultByVariant: { 'printer-off': t('Dokument w kolejce: „Błąd – drukarka w trybie offline”.', 'Document in queue: "Error – printer offline".'), 'paper-jam': t('Dokument w kolejce: „Błąd – zacięcie papieru”.', 'Document in queue: "Error – paper jam".'), spooler: t('Kolejka się nie otwiera: „Usługa bufora wydruku nie jest uruchomiona”.', 'The queue will not open: "The print spooler service is not running".') } },
    ],
    hints: [
      t('Kluczowe pytanie: czy inni też nie mogą drukować? Jeśli wszyscy – problem jest w drukarce. Jeśli tylko jedna osoba – w jej komputerze.', 'Key question: can others print? If nobody can – it is the printer. If only one person – it is their PC.'),
      t('Get-Printer i Get-Service Spooler w konsoli pokażą stan po stronie komputera.', 'Get-Printer and Get-Service Spooler in the console show the PC side.'),
    ],
    fixes: [
      { id: 'power-on', label: t('Włącz drukarkę', 'Switch the printer on'), command: '—', feedback: t('', ''), feedbackByVariant: { 'paper-jam': t('Drukarka jest włączona – na ekranie jest komunikat o błędzie.', 'The printer is on – there is an error on its screen.'), spooler: t('Drukarka działa – inni drukują.', 'The printer works – others print.') } },
      { id: 'clear-jam', label: t('Wyjmij zacięty papier z podajnika 2', 'Remove the jammed paper from tray 2'), command: '—', feedback: t('', ''), feedbackByVariant: { 'printer-off': t('Drukarka jest wyłączona – nie ma czego wyciągać.', 'The printer is off – nothing to remove.'), spooler: t('Drukarka jest gotowa, inni drukują.', 'The printer is ready, others print.') } },
      { id: 'restart-spooler', label: t('Uruchom ponownie usługę bufora wydruku na komputerze', 'Restart the print spooler service on the PC'), command: 'Restart-Service Spooler', feedback: t('', ''), feedbackByVariant: { 'printer-off': t('Usługa działa, ale drukarka jest wyłączona – problem mają wszyscy.', 'The service runs, but the printer is off – everyone is affected.'), 'paper-jam': t('Usługa działa, problem jest w samej drukarce – mają go wszyscy.', 'The service runs, the problem is the printer itself – everyone has it.') } },
      { id: 'reinstall-driver', label: t('Przeinstaluj sterownik drukarki', 'Reinstall the printer driver'), command: '—', feedback: t('Sterownik działał wczoraj i nic się nie zmieniło. Najpierw proste rzeczy.', 'The driver worked yesterday and nothing changed. Simple things first.') },
      { id: 'new-printer', label: t('Dodaj użytkownikowi inną drukarkę', 'Give the user another printer'), command: '—', feedback: t('To obejście, nie naprawa – problem dalej jest i wróci jutro.', 'A workaround, not a fix – the problem stays and comes back tomorrow.') },
    ],
    lesson: t('Przy drukarkach zawsze zapytaj: „czy inni drukują?”. To od razu mówi, czy szukać w drukarce, czy w komputerze.', 'With printers always ask: "can others print?". It tells you right away whether to look at the printer or the PC.'),
  },

  // ═══════════════════════════ OPROGRAMOWANIE ═══════════════════════════
  {
    id: 'disk-full',
    category: 'software',
    priority: 'medium',
    reporter: { user: 'pnowak', device: 'PC-BIURO-02' },
    subject: t('Komputer bardzo wolny, nie mogę zapisać pliku', 'PC very slow, cannot save a file'),
    body: t(
      'Wszystko strasznie zwalnia, a przy zapisie Worda wyskoczyło „Za mało miejsca na dysku”. Nagrywam spotkania na Teams, może to coś ma wspólnego? – Piotr Nowak',
      'Everything is very slow, and saving in Word gave "Not enough disk space". I record Teams meetings, could that be related? – Piotr Nowak',
    ),
    variants: [{ id: 'recordings', faults: [{ type: 'diskFull', device: 'PC-BIURO-02' }], correctFix: 'cleanup', inShort: t('Dysk C: jest zapchany nagraniami spotkań – zostało 0,3 GB.', 'Drive C: is filled with meeting recordings – 0.3 GB left.'), rootCause: t('Get-Volume: C: ma 0,3 GB wolnego. Folder Wideo zajmuje 180 GB nagrań. Windows bez wolnego miejsca zwalnia (plik stronicowania, aktualizacje).', 'Get-Volume: C: has 0.3 GB free. The Videos folder holds 180 GB of recordings. Windows without free space slows down (page file, updates).'), idealPath: ['Get-Volume', '🔎 co zajmuje miejsce', 'przeniesienie nagrań na \\\\FS01\\Biuro + Oczyszczanie dysku'] }],
    questions: [{ q: t('Gdzie zapisują się nagrania?', 'Where are the recordings saved?'), a: t('W Wideo na komputerze. Mam tam chyba wszystkie spotkania z całego roku.', 'In Videos on the PC. I think every meeting from the whole year is there.') }],
    checks: [{ id: 'treesize', where: 'remote', label: t('Sprawdź, które foldery zajmują najwięcej miejsca', 'Check which folders take the most space'), result: t('C:\\Users\\pnowak\\Videos – 180 GB (312 plików .mp4). Kosz – 4 GB. Pliki tymczasowe – 6 GB.', 'C:\\Users\\pnowak\\Videos – 180 GB (312 .mp4 files). Recycle Bin – 4 GB. Temp files – 6 GB.') }],
    hints: [
      t('Get-Volume pokaże, ile miejsca zostało na dysku C:.', 'Get-Volume shows how much space is left on C:.'),
      t('Nie kasuj plików użytkownika bez pytania. Przenieś je tam, gdzie jest miejsce i kopia zapasowa.', 'Do not delete user files without asking. Move them where there is space and backup.'),
    ],
    fixes: [
      { id: 'cleanup', label: t('Przenieś nagrania na dysk działu \\\\FS01\\Biuro, wyczyść kosz i pliki tymczasowe', 'Move recordings to \\\\FS01\\Biuro, empty the Recycle Bin and temp files'), command: 'robocopy Videos \\\\FS01\\Biuro\\Nagrania /MOVE; cleanmgr', feedback: t('', '') },
      { id: 'cleanmgr-only', label: t('Uruchom tylko Oczyszczanie dysku', 'Run Disk Cleanup only'), command: 'cleanmgr', feedback: t('Oczyszczanie zwolniło ok. 10 GB (kosz i pliki tymczasowe), ale 180 GB nagrań dalej leży na C:. Za kilka dni problem wróci – trzeba przenieść nagrania.', 'Cleanup freed about 10 GB (Recycle Bin and temp files), but 180 GB of recordings are still on C:. The problem returns in a few days – move the recordings.') },
      { id: 'ram', label: t('Zamów więcej pamięci RAM', 'Order more RAM'), command: '—', feedback: t('Problemem jest pełny dysk, nie pamięć. RAM nie zwolni ani bajta na C:.', 'The problem is a full disk, not memory. RAM frees no space on C:.') },
      { id: 'reinstall', label: t('Przeinstaluj Windows', 'Reinstall Windows'), command: '—', feedback: t('Nagrania i tak trzeba gdzieś przenieść, a reinstalacja to pół dnia bez komputera.', 'The recordings must be moved anyway, and a reinstall means half a day without a PC.') },
      { id: 'winsxs', label: t('Usuń folder C:\\Windows\\WinSxS, bo jest duży', 'Delete C:\\Windows\\WinSxS because it is big'), command: 'Remove-Item C:\\Windows\\WinSxS', feedback: t('To systemowy folder Windows – jego usunięcie psuje system. Nigdy nie kasuj plików systemowych ręcznie.', 'That is a Windows system folder – deleting it breaks the OS. Never delete system files by hand.') },
    ],
    lesson: t('Wolny komputer często oznacza pełny dysk. Sprawdź, co zajmuje miejsce, i przenieś pliki użytkownika na serwer, zamiast je kasować.', 'A slow PC often means a full disk. Find what uses the space and move user files to the server instead of deleting them.'),
  },
  {
    id: 'install-software',
    category: 'software',
    priority: 'low',
    reporter: { user: 'jkowalska', device: 'PC-BIURO-01' },
    subject: t('Prośba o program do PDF', 'Request for a PDF program'),
    body: t(
      'Potrzebuję łączyć pliki PDF. Znalazłam w internecie darmowy program „SuperPDF Pro Free”, ale przy instalacji pyta o hasło administratora. Możecie mi je podać? – Joanna Kowalska',
      'I need to merge PDF files. I found a free program "SuperPDF Pro Free" online, but the installer asks for an admin password. Can you give it to me? – Joanna Kowalska',
    ),
    variants: [{ id: 'request', faults: [], correctFix: 'approved', inShort: t('Użytkowniczka chce zainstalować nieznany program z internetu. Trzeba dać jej sprawdzone narzędzie z listy firmy.', 'The user wants to install an unknown program from the internet. Give her a vetted tool from the company list.'), rootCause: t('Zwykli użytkownicy nie mają praw administratora – to celowe. Firma ma zatwierdzony program PDF24, który IT instaluje zdalnie. Nieznane instalatory „Pro Free” często zawierają adware.', 'Regular users have no admin rights – on purpose. The company has an approved tool, PDF24, which IT installs remotely. Unknown "Pro Free" installers often bundle adware.'), idealPath: ['💬 do czego potrzebny program', '🔎 lista zatwierdzonego oprogramowania', 'instalacja PDF24 przez IT'] }],
    questions: [{ q: t('Do czego dokładnie potrzebuje Pani programu?', 'What exactly do you need the program for?'), a: t('Tylko łączenie kilku PDF-ów w jeden i czasem obracanie stron.', 'Just merging a few PDFs into one and sometimes rotating pages.') }],
    checks: [{ id: 'catalog', where: 'remote', label: t('Sprawdź listę zatwierdzonego oprogramowania', 'Check the approved software list'), result: t('PDF24 Creator – zatwierdzony, instalowany przez IT. „SuperPDF Pro Free” – nieznany, brak na liście.', 'PDF24 Creator – approved, installed by IT. "SuperPDF Pro Free" – unknown, not on the list.') }],
    hints: [t('Hasło administratora nigdy nie trafia do użytkownika. Sprawdź, czy firma ma już program, który robi to samo.', 'The admin password never goes to a user. Check whether the company already has a program that does the same.')],
    fixes: [
      { id: 'approved', label: t('Zainstaluj zdalnie zatwierdzony PDF24 i pokaż, jak łączyć pliki', 'Remotely install the approved PDF24 and show how to merge files'), command: '—', feedback: t('', '') },
      { id: 'give-password', label: t('Podaj hasło administratora', 'Give her the admin password'), command: '—', feedback: t('Hasło admina u użytkownika = każdy program, każdy wirus, bez kontroli. Nigdy.', 'An admin password with a user = any program, any virus, no control. Never.') },
      { id: 'local-admin', label: t('Dodaj ją do lokalnych administratorów', 'Add her to local administrators'), command: 'Add-LocalGroupMember Administrators FIRMA\\jkowalska', feedback: t('Zasada najmniejszych uprawnień: do łączenia PDF-ów nie trzeba być administratorem.', 'Least privilege: you do not need to be an admin to merge PDFs.') },
      { id: 'install-unknown', label: t('Zainstaluj jej „SuperPDF Pro Free” swoim kontem', 'Install "SuperPDF Pro Free" with your own account'), command: '—', feedback: t('Nieznany program z internetu może mieć dodatki (adware, malware). Instaluj tylko sprawdzone oprogramowanie.', 'An unknown program from the internet may bundle adware or malware. Install only vetted software.') },
    ],
    lesson: t('Help Desk nie rozdaje haseł administratora. Zapytaj, czego użytkownik potrzebuje, i daj sprawdzone narzędzie, które to robi.', 'Help Desk never hands out admin passwords. Ask what the user needs and provide a vetted tool that does it.'),
  },

  // ═══════════════════════════ BEZPIECZEŃSTWO ═══════════════════════════
  {
    id: 'phishing',
    category: 'security',
    priority: 'high',
    reporter: { user: 'jkozlowski', device: 'PC-SPRZED-02' },
    subject: t('Kliknąłem link z maila i wpisałem hasło', 'I clicked a link in an email and typed my password'),
    body: t(
      'Przyszedł mail „Twoja skrzynka jest pełna, zaloguj się, żeby nie stracić poczty”. Kliknąłem i wpisałem login i hasło. Potem strona się zawiesiła. Coś jest nie tak? – Jan Kozłowski',
      'I got an email "Your mailbox is full, log in so you do not lose mail". I clicked and typed my login and password. Then the page hung. Is something wrong? – Jan Kozłowski',
    ),
    variants: [{ id: 'phish', faults: [], correctFix: 'contain', inShort: t('To był phishing – oszuści mają teraz login i hasło Jana. Trzeba działać od razu.', 'It was phishing – attackers now have Jan\'s login and password. Act immediately.'), rootCause: t('Link prowadził do fałszywej strony logowania (firma-local-poczta.com). Hasło trzeba natychmiast zmienić, wylogować wszystkie sesje, sprawdzić, czy w skrzynce nie dodano reguły przekierowania, i zgłosić incydent.', 'The link led to a fake login page (firma-local-poczta.com). Change the password at once, sign out all sessions, check the mailbox for new forwarding rules and report the incident.'), idealPath: ['💬 kiedy i co wpisał', '🔎 nadawca i link w mailu', 'reset hasła + wylogowanie sesji + reguły skrzynki + zgłoszenie incydentu'] }],
    questions: [
      { q: t('Kiedy to było?', 'When was it?'), a: t('Jakieś 15 minut temu.', 'About 15 minutes ago.') },
      { q: t('Czy wpisał Pan coś jeszcze, np. kod z telefonu?', 'Did you type anything else, e.g. a code from your phone?'), a: t('Nie, tylko login i hasło.', 'No, just login and password.') },
    ],
    checks: [
      { id: 'mail', where: 'remote', label: t('Obejrzyj nadawcę i link w podejrzanym mailu', 'Inspect the sender and link in the suspicious email'), result: t('Nadawca: it-support@firma-local-poczta.com (nie nasza domena). Link prowadzi do tej samej obcej strony.', 'Sender: it-support@firma-local-poczta.com (not our domain). The link goes to that same foreign site.') },
      { id: 'rules', where: 'remote', label: t('Sprawdź reguły w skrzynce pocztowej', 'Check the mailbox rules'), result: t('Nowa reguła sprzed 5 minut: „przekazuj wszystkie maile na zewnętrzny adres”. Ktoś już był w skrzynce!', 'A new rule from 5 minutes ago: "forward all mail to an external address". Someone has already been in the mailbox!') },
    ],
    hints: [
      t('Liczy się czas. Hasło, które wpisano na obcej stronie, trzeba uznać za ukradzione.', 'Time matters. A password typed on a foreign site must be treated as stolen.'),
      t('Sama zmiana hasła nie wystarczy: zalogowane sesje i dodane reguły w skrzynce zostają.', 'Changing the password alone is not enough: signed-in sessions and added mailbox rules stay.'),
    ],
    fixes: [
      { id: 'contain', label: t('Zresetuj hasło, wyloguj wszystkie sesje, usuń podejrzane reguły w poczcie, zgłoś incydent', 'Reset the password, sign out all sessions, remove suspicious mail rules, report the incident'), command: 'Set-ADAccountPassword jkozlowski -Reset; revoke sessions; remove inbox rule; report', feedback: t('', '') },
      { id: 'delete-mail', label: t('Usuń maila i powiedz, żeby więcej nie klikał', 'Delete the email and tell him not to click again'), command: '—', feedback: t('Hasło już wyciekło, a ktoś dodał regułę w skrzynce. Usunięcie maila niczego nie cofa.', 'The password has leaked and someone already added a mailbox rule. Deleting the email undoes nothing.') },
      { id: 'av-scan', label: t('Uruchom skan antywirusowy', 'Run an antivirus scan'), command: '—', feedback: t('Problemem nie jest wirus na komputerze, tylko ukradzione hasło. Skan może się przydać, ale nie zastąpi zmiany hasła.', 'The problem is not a virus on the PC but a stolen password. A scan may help, but it does not replace a password change.') },
      { id: 'disable-forever', label: t('Wyłącz konto na stałe', 'Disable the account permanently'), command: 'Disable-ADAccount jkozlowski', feedback: t('Zatrzymasz atak, ale też pracę Jana. Wystarczy zabezpieczyć konto i je oczyścić.', 'It stops the attack and also Jan\'s work. Securing and cleaning the account is enough.') },
    ],
    lesson: t('Phishing to wyścig z czasem: nowe hasło, wylogowanie sesji, kontrola skrzynki i zgłoszenie. Nigdy nie wiń użytkownika – dobrze, że zgłosił od razu.', 'Phishing is a race against time: new password, sign out sessions, check the mailbox and report. Never blame the user – it is good he reported it straight away.'),
  },
];
