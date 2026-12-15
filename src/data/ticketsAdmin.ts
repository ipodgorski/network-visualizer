/**
 * ============================================================================
 *  ZGŁOSZENIA ADMINISTRACYJNE – praca w PowerShellu, konsoli AD i zasadach grupy (GPO)
 * ============================================================================
 *  Tu nie wystarczy wybrać odpowiedzi: przyczynę widać dopiero w narzędziach (gpresult, Get-GPInheritance,
 *  Get-GPOReport, Get-ADGroupMember, Get-ADDefaultDomainPasswordPolicy), a naprawa to prawdziwa zmiana w domenie.
 */
import type { LocalizedText, Ticket } from '../types';

const t = (pl: string, en: string): LocalizedText => ({ pl, en });
const decision = { via: 'decision' as const };
const IT_LEAD = { user: 'kdabrowski', device: 'PC-IT-02' };

export const adminTickets: Ticket[] = [
  // ═══════════════════════════ DRUKARKA Z GPO ZNIKNĘŁA CAŁEMU DZIAŁOWI ═══════════════════════════
  {
    id: 'printer-gpo-gone',
    category: 'printer',
    priority: 'high',
    level: 2,
    kb: ['group-policy', 'printer'],
    reporter: { user: 'pnowak', device: 'PC-BIURO-02' },
    subject: t('Drukarka zniknęła całemu Biuru', 'The printer disappeared for the whole Office'),
    body: t(
      'Od rana nikt w Biurze nie ma drukarki – zniknęła z listy u mnie, u Joanny i u Marka. Wczoraj wszystko działało. Mamy dziś do wysłania umowy. – Piotr Nowak, Biuro',
      'Since this morning nobody in the Office has the printer – it vanished from the list for me, Joanna and Marek. Yesterday everything worked. We have contracts to send today. – Piotr Nowak, Office',
    ),
    variants: [
      {
        id: 'unlinked',
        faults: [{ type: 'gpoLink', gpo: 'GPO_Drukarki_Biuro', target: 'OU=Biuro', linked: false }],
        correctFix: 'relink',
        inShort: t('Przy porządkach ktoś odpiął zasadę GPO_Drukarki_Biuro od jednostki Biuro, więc drukarka przestała się dodawać wszystkim w Biurze.', 'During a clean-up someone unlinked GPO_Drukarki_Biuro from the Office OU, so the printer stopped being added for everyone in the Office.'),
        rootCause: t(
          'Drukarkę \\\\FS01\\PRN-BIURO dodaje zasada GPO_Drukarki_Biuro – ale tylko tam, gdzie jest podpięta. Wczoraj wieczorem ktoś odpiął ją od OU=Biuro. gpresult /r nie pokazuje jej wśród zasad użytkownika, a Get-GPInheritance dla OU=Biuro też jej nie ma. Wystarczy podpiąć ją z powrotem (New-GPLink) – po odświeżeniu zasad drukarka wraca.',
          'Printer \\\\FS01\\PRN-BIURO is added by GPO_Drukarki_Biuro – but only where it is linked. Last night someone unlinked it from OU=Biuro. gpresult /r does not list it among the user policies, and Get-GPInheritance for OU=Biuro does not show it either. Just link it again (New-GPLink) – after a policy refresh the printer is back.',
        ),
        idealPath: ['💬 czy drukarka zniknęła też innym w Biurze', 'gpresult /r', 'Get-GPInheritance -Target "OU=Biuro,DC=firma,DC=local"', 'New-GPLink -Name GPO_Drukarki_Biuro -Target "OU=Biuro,DC=firma,DC=local"'],
      },
      {
        id: 'emptied',
        faults: [{ type: 'gpoSet', gpo: 'GPO_Drukarki_Biuro', key: 'printerBiuro', state: 'notConfigured' }],
        correctFix: 'restore-setting',
        inShort: t('Zasada GPO_Drukarki_Biuro dalej jest podpięta, ale ktoś usunął z niej ustawienie z drukarką – zasada jest pusta i nic nie dodaje.', 'GPO_Drukarki_Biuro is still linked, but someone removed the printer setting from it – the policy is empty and adds nothing.'),
        rootCause: t(
          'gpresult /r pokazuje GPO_Drukarki_Biuro jako „Not Applied (Empty)” – zasada obejmuje Biuro, ale nic w niej nie ma. Raport zasady (Get-GPOReport) albo zakładka „Ustawienia” w GPMC potwierdza: brakuje drukarki \\\\FS01\\PRN-BIURO. Trzeba przywrócić to ustawienie w edytorze zasady.',
          'gpresult /r shows GPO_Drukarki_Biuro as "Not Applied (Empty)" – the policy covers the Office but contains nothing. The policy report (Get-GPOReport) or the GPMC "Settings" tab confirms: printer \\\\FS01\\PRN-BIURO is missing. Restore that setting in the policy editor.',
        ),
        idealPath: ['💬 czy drukarka zniknęła też innym w Biurze', 'gpresult /r', 'Get-GPOReport -Name GPO_Drukarki_Biuro -ReportType Html', 'GPMC: przywróć w GPO_Drukarki_Biuro ustawienie drukarki \\\\FS01\\PRN-BIURO'],
      },
    ],
    questions: [
      { q: t('Czy drukarka zniknęła też innym w Biurze?', 'Did the printer disappear for others in the Office too?'), a: t('Tak, nikt w Biurze jej nie ma. Kolega z Księgowości mówi, że u nich drukuje normalnie.', 'Yes, nobody in the Office has it. A colleague from Accounting says they print normally.') },
      { q: t('Czy coś się wczoraj zmieniało?', 'Did anything change yesterday?'), a: t('Słyszałem, że Kamil z IT robił wieczorem porządki w zasadach grupy.', 'I heard Kamil from IT was tidying up the group policies last night.') },
      { q: t('Co pokazuje wyświetlacz drukarki?', 'What does the printer display show?'), a: t('„Gotowa”. Świeci normalnie, papier jest.', '"Ready". It looks normal and has paper.') },
    ],
    checks: [
      { id: 'printer-panel', where: 'desk', label: t('Podejdź do drukarki i wydrukuj stronę testową z jej panelu', 'Walk to the printer and print a test page from its panel'), result: t('Drukarka jest włączona i „Gotowa”. Strona testowa drukuje się bez problemu – sama drukarka działa.', 'The printer is on and "Ready". The test page prints fine – the printer itself works.') },
      { id: 'printers-pc', where: 'remote', label: t('Zobacz listę drukarek na komputerze Piotra', "Look at the printer list on Piotr's PC"), result: t('Jest tylko „Microsoft Print to PDF”. Drukarki \\\\FS01\\PRN-BIURO nie ma na liście.', 'Only "Microsoft Print to PDF". Printer \\\\FS01\\PRN-BIURO is not on the list.') },
    ],
    hints: [
      t('Zniknęło wszystkim naraz, a drukarka działa? Drukarkę dodaje zasada grupy – sprawdź gpresult /r.', 'Gone for everyone at once while the printer works? A Group Policy adds the printer – check gpresult /r.'),
      t('Brak zasady na liście = sprawdź, czy jest podpięta (Get-GPInheritance). Zasada jest, ale „Empty” = zajrzyj do jej ustawień (Get-GPOReport).', 'Policy missing from the list = check whether it is linked (Get-GPInheritance). Policy there but "Empty" = look at its settings (Get-GPOReport).'),
    ],
    wrongCauses: [t('Drukarka jest wyłączona albo odłączona od sieci.', 'The printer is off or disconnected from the network.'), t('Na komputerach w Biurze zatrzymała się usługa bufora wydruku.', 'The print spooler stopped on the Office PCs.')],
    fixes: [
      {
        id: 'relink',
        label: t('Podepnij GPO_Drukarki_Biuro z powrotem do OU=Biuro', 'Link GPO_Drukarki_Biuro back to OU=Biuro'),
        command: 'New-GPLink -Name GPO_Drukarki_Biuro -Target "OU=Biuro,DC=firma,DC=local"',
        feedback: t('', ''),
        feedbackByVariant: { emptied: t('Zasada jest podpięta do Biura – problem w tym, że jest pusta. Drugie podpięcie nic nie zmieni.', 'The policy is linked to the Office – the problem is that it is empty. Linking it again changes nothing.') },
        actions: [['gpo.link:GPO_Drukarki_Biuro:OU=Biuro']],
        via: 'terminal',
      },
      {
        id: 'restore-setting',
        label: t('Przywróć w GPO_Drukarki_Biuro ustawienie drukarki \\\\FS01\\PRN-BIURO', 'Restore the \\\\FS01\\PRN-BIURO printer setting in GPO_Drukarki_Biuro'),
        command: 'GPMC → GPO_Drukarki_Biuro → Edytuj → Preferencje → Drukarki',
        feedback: t('', ''),
        feedbackByVariant: { unlinked: t('Ustawienie w zasadzie jest w porządku – zasada po prostu nie jest podpięta do Biura, więc nikt jej nie dostaje.', 'The setting in the policy is fine – the policy is simply not linked to the Office, so nobody gets it.') },
        actions: [['gpo.set:GPO_Drukarki_Biuro:printerBiuro:enabled']],
        via: 'aduc',
      },
      { id: 'manual-add', label: t('Dodaj drukarkę ręcznie na każdym komputerze w Biurze', 'Add the printer by hand on every Office PC'), feedback: t('Zadziała do pierwszej wymiany komputera, a zasada dalej jest zepsuta – nowa osoba w Biurze znowu nie dostanie drukarki. Napraw przyczynę, nie skutki.', 'It works until the next PC swap, and the policy stays broken – the next new person in the Office again gets no printer. Fix the cause, not the symptoms.'), ...decision },
      { id: 'restart-fs01', label: t('Uruchom ponownie serwer wydruku FS01', 'Restart print server FS01'), command: 'Restart-Computer -ComputerName FS01', feedback: t('Serwer i drukarka działają (strona testowa się drukuje, Księgowość drukuje). Restart w środku dnia zatrzyma pracę całej firmy i nic nie zmieni.', 'The server and printer work (the test page prints, Accounting prints). A restart mid-day stops the whole company and changes nothing.'), actions: [['pc.restart:FS01']], via: 'terminal' },
      { id: 'gpupdate-all', label: t('Poproś wszystkich w Biurze o gpupdate /force', 'Ask everyone in the Office to run gpupdate /force'), feedback: t('gpupdate tylko pobiera zasady od nowa – a zasada z drukarką do Biura nie trafia. Najpierw napraw zasadę, odświeżenie jest dopiero na końcu.', 'gpupdate only fetches policies again – and the printer policy does not reach the Office. Fix the policy first; the refresh comes last.'), ...decision },
    ],
    lesson: t(
      'Coś zniknęło wszystkim w dziale naraz – szukaj w zasadach grupy, nie w komputerach. gpresult /r pokaże, czy zasada działa, Get-GPInheritance – czy jest podpięta, a Get-GPOReport – co naprawdę ustawia.',
      'Something vanished for a whole department at once – look at Group Policy, not the PCs. gpresult /r shows whether a policy applies, Get-GPInheritance whether it is linked, and Get-GPOReport what it really sets.',
    ),
  },

  // ═══════════════════════════ AUDYT: ZWYKŁY PRACOWNIK W DOMAIN ADMINS ═══════════════════════════
  {
    id: 'audit-admins',
    category: 'security',
    priority: 'high',
    level: 2,
    kb: ['admin-rights', 'groups-ou'],
    reporter: IT_LEAD,
    subject: t('Audyt: kto jest w Domain Admins?', 'Audit: who is in Domain Admins?'),
    body: t(
      'Cześć, przed piątkową kontrolą bezpieczeństwa sprawdź proszę, kto jest w grupie Domain Admins. Według naszych zasad ma tam być tylko konto Administrator. Jeśli znajdziesz kogoś zbędnego – popraw to i opisz w notatce. – Kamil Dąbrowski, kierownik IT',
      'Hi, before Friday\'s security review please check who is in the Domain Admins group. By our rules only the Administrator account belongs there. If you find anyone unneeded – fix it and describe it in the note. – Kamil Dąbrowski, IT manager',
    ),
    variants: [
      {
        id: 'leftover',
        faults: [{ type: 'addToGroup', user: 'mzielinski', group: 'Domain Admins' }],
        correctFix: 'remove-member',
        inShort: t('Marek Zieliński z Biura został w Domain Admins po instalacji programu dwa lata temu – zwykły pracownik ma pełną władzę nad całą domeną.', 'Marek Zieliński from the Office stayed in Domain Admins after a software install two years ago – a regular employee has full power over the whole domain.'),
        rootCause: t(
          'Przy instalacji programu do faktur ktoś „na chwilę” dodał Marka do Domain Admins i zapomniał go usunąć. Get-ADGroupMember "Domain Admins" pokazuje Administratora i mzielinski. Marek tych uprawnień nie potrzebuje, więc trzeba go usunąć z grupy. Konta nie wyłączamy – Marek dalej normalnie pracuje.',
          'During an invoicing software install someone added Marek to Domain Admins "for a moment" and forgot to remove him. Get-ADGroupMember "Domain Admins" shows Administrator and mzielinski. Marek does not need these rights, so remove him from the group. The account stays enabled – Marek keeps working normally.',
        ),
        idealPath: ['Get-ADGroupMember "Domain Admins"', '💬 czy Marek potrzebuje uprawnień administratora', 'Get-ADPrincipalGroupMembership mzielinski', 'Remove-ADGroupMember "Domain Admins" -Members mzielinski'],
      },
    ],
    questions: [
      { q: t('Kto poza Administratorem może być w Domain Admins?', 'Who besides Administrator may be in Domain Admins?'), a: t('Nikt. Nawet my w IT nie pracujemy na co dzień z takimi uprawnieniami.', 'Nobody. Even we in IT do not work with such rights day to day.') },
      { q: t('Czy Marek Zieliński potrzebuje uprawnień administratora?', 'Does Marek Zieliński need admin rights?'), a: t('Nie. Kiedyś instalowaliśmy mu program do faktur i ktoś dodał go „na chwilę”. Program działa bez tego.', 'No. We once installed invoicing software for him and someone added him "for a moment". The program works without it.') },
      { q: t('Czy mam wyłączyć konto, jeśli kogoś znajdę?', 'Should I disable the account if I find someone?'), a: t('Nie, ludzie mają dalej pracować. Odbierz tylko zbędne uprawnienia.', 'No, people must keep working. Just remove the unneeded rights.') },
    ],
    checks: [
      { id: 'group-log', where: 'remote', label: t('Sprawdź w dzienniku zabezpieczeń DC01, kiedy zmieniano członków Domain Admins', 'Check the DC01 security log for changes to Domain Admins'), result: t('Zdarzenie 4728 (dodano członka do globalnej grupy zabezpieczeń): mzielinski dodany do Domain Admins 14.03.2024 przez konto Administrator. Od tamtej pory bez zmian.', 'Event 4728 (a member was added to a security-enabled global group): mzielinski added to Domain Admins on 14 Mar 2024 by Administrator. No changes since.') },
    ],
    hints: [
      t('Get-ADGroupMember "Domain Admins" pokaże wszystkich administratorów domeny.', 'Get-ADGroupMember "Domain Admins" shows all domain admins.'),
      t('Zbędne uprawnienia odbierasz, usuwając konto z grupy – samo konto zostaje włączone.', 'You remove unneeded rights by taking the account out of the group – the account itself stays enabled.'),
    ],
    wrongCauses: [t('Ktoś włamał się na konto Marka i sam nadał sobie uprawnienia.', "Someone broke into Marek's account and granted themselves rights."), t('Konto Administrator ma za słabe hasło.', 'The Administrator account has a weak password.')],
    fixes: [
      { id: 'remove-member', label: t('Usuń Marka z grupy Domain Admins (konto zostaje włączone)', 'Remove Marek from Domain Admins (the account stays enabled)'), command: 'Remove-ADGroupMember "Domain Admins" -Members mzielinski', feedback: t('', ''), actions: [['ad.removegroup:Domain Admins:mzielinski']], via: 'aduc' },
      { id: 'disable-account', label: t('Wyłącz konto Marka, dopóki sprawa się nie wyjaśni', "Disable Marek's account until it is cleared up"), command: 'Disable-ADAccount mzielinski', feedback: t('Marek ma normalnie pracować – problemem są uprawnienia, nie konto. Wyłączenie zatrzyma mu pracę, a z grupy i tak trzeba go usunąć.', 'Marek must keep working – the problem is the rights, not the account. Disabling stops his work, and he still has to be removed from the group.'), actions: [['ad.disable:mzielinski']], via: 'aduc' },
      { id: 'reset-password', label: t('Zresetuj hasło Marka na wszelki wypadek', "Reset Marek's password just in case"), command: 'Set-ADAccountPassword mzielinski -Reset', feedback: t('Nowe hasło nie odbiera uprawnień – Marek dalej jest administratorem całej domeny.', 'A new password does not remove rights – Marek is still an admin of the whole domain.'), actions: [['ad.reset:mzielinski']], via: 'aduc' },
      { id: 'leave', label: t('Zostaw – skoro jest tak od dwóch lat, widocznie jest potrzebne', 'Leave it – if it has been like this for two years, it must be needed'), feedback: t('Każde konto w Domain Admins to przepustka do całej firmy. Gdy ktoś wyłudzi hasło Marka (np. phishingiem), przejmie wszystkie serwery i konta.', 'Every account in Domain Admins is a pass to the whole company. If someone phishes Marek\'s password, they take over every server and account.'), ...decision },
    ],
    lesson: t(
      'Uprawnienia administratora daje się tylko na czas zadania i zawsze się je odbiera. Regularnie sprawdzaj Domain Admins (Get-ADGroupMember) – zbędne konto usuń z grupy, ale nie wyłączaj człowiekowi pracy.',
      'Admin rights are given only for the task and always taken back. Check Domain Admins regularly (Get-ADGroupMember) – remove an unneeded account from the group, but do not stop the person from working.',
    ),
  },

  // ═══════════════════════════ AUDYT: KONTA NIE BLOKUJĄ SIĘ ═══════════════════════════
  {
    id: 'audit-lockout',
    category: 'security',
    priority: 'high',
    level: 3,
    kb: ['admin-rights', 'password-reset'],
    reporter: IT_LEAD,
    subject: t('Audyt: konta nie blokują się po złych hasłach', 'Audit: accounts do not lock after wrong passwords'),
    body: t(
      'Test przed audytem: na koncie testowym wpisałem 30 razy złe hasło i konto się nie zablokowało. Według standardu firmy blokada ma być po 5 błędnych próbach, na 15 minut. Sprawdź i przywróć, proszę. – Kamil Dąbrowski, kierownik IT',
      'Pre-audit test: I typed a wrong password 30 times on a test account and it did not lock. Our company standard is a lockout after 5 wrong attempts, for 15 minutes. Please check and restore it. – Kamil Dąbrowski, IT manager',
    ),
    variants: [
      {
        id: 'threshold-zero',
        faults: [{ type: 'gpoSet', gpo: 'Default Domain Policy', key: 'lockoutThreshold', state: 'enabled', value: '0' }],
        correctFix: 'restore-threshold',
        inShort: t('W zasadach domeny próg blokady kont ustawiono na 0, czyli „nigdy nie blokuj”. Hasła można zgadywać bez końca.', 'The domain lockout threshold was set to 0, meaning "never lock". Passwords can be guessed forever.'),
        rootCause: t(
          'Ktoś „na chwilę” wyłączył blokadę kont (próg 0 w Default Domain Policy), żeby było mniej telefonów o zablokowanych kontach, i zapomniał ją przywrócić. Get-ADDefaultDomainPasswordPolicy pokazuje LockoutThreshold : 0, a net accounts – „Lockout threshold: Never”. Trzeba wrócić do standardu firmy: 5 prób.',
          'Someone turned account lockout off "for a moment" (threshold 0 in the Default Domain Policy) to get fewer locked-account calls, and forgot to restore it. Get-ADDefaultDomainPasswordPolicy shows LockoutThreshold : 0, and net accounts shows "Lockout threshold: Never". Go back to the company standard: 5 attempts.',
        ),
        idealPath: ['💬 jaki jest firmowy standard blokady kont', 'Get-ADDefaultDomainPasswordPolicy', 'Get-GPOReport -Name "Default Domain Policy" -ReportType Html', 'Set-ADDefaultDomainPasswordPolicy -Identity firma.local -LockoutThreshold 5'],
      },
    ],
    questions: [
      { q: t('Jaki jest firmowy standard blokady kont?', 'What is the company lockout standard?'), a: t('Blokada po 5 błędnych hasłach, na 15 minut. Tak mamy zapisane w polityce bezpieczeństwa.', 'Lockout after 5 wrong passwords, for 15 minutes. That is what our security policy says.') },
      { q: t('Czy ktoś ostatnio zmieniał zasady haseł?', 'Did anyone change the password policy recently?'), a: t('Miesiąc temu było mnóstwo telefonów o zablokowanych kontach. Możliwe, że ktoś coś „tymczasowo” wyłączył.', 'A month ago there were loads of locked-account calls. Maybe someone switched something off "temporarily".') },
    ],
    checks: [
      { id: 'security-log', where: 'remote', label: t('Przejrzyj dziennik zabezpieczeń na DC01', 'Read the security log on DC01'), result: t('30 zdarzeń 4625 (nieudane logowanie) na koncie testowym w ciągu 2 minut i ani jednego 4740 (konto zablokowane).', '30 events 4625 (failed logon) on the test account within 2 minutes and not a single 4740 (account locked out).') },
    ],
    hints: [
      t('Zasady blokady kont są w Default Domain Policy. Get-ADDefaultDomainPasswordPolicy pokaże próg (LockoutThreshold).', 'Lockout settings live in the Default Domain Policy. Get-ADDefaultDomainPasswordPolicy shows the threshold (LockoutThreshold).'),
      t('Próg 0 oznacza „nigdy nie blokuj”. Przywróć wartość ze standardu firmy – w PowerShellu albo w GPMC (Zasady konta → Zasady blokady konta).', 'Threshold 0 means "never lock". Restore the company standard value – in PowerShell or in GPMC (Account Policies → Account Lockout Policy).'),
    ],
    wrongCauses: [t('Konto testowe ma ustawione „hasło nigdy nie wygasa”.', 'The test account has "password never expires" set.'), t('Kontroler domeny nie zapisuje nieudanych logowań.', 'The domain controller does not record failed logons.')],
    fixes: [
      { id: 'restore-threshold', label: t('Ustaw w Default Domain Policy próg blokady na 5 prób (standard firmy)', 'Set the lockout threshold in the Default Domain Policy to 5 attempts (company standard)'), command: 'Set-ADDefaultDomainPasswordPolicy -Identity firma.local -LockoutThreshold 5', feedback: t('', ''), actions: [['gpo.set:Default Domain Policy:lockoutThreshold:enabled:5']], via: 'terminal' },
      { id: 'other-threshold', label: t('Ustaw próg blokady „na oko” – np. 0, 2 albo 50 prób', 'Set the lockout threshold by feel – e.g. 0, 2 or 50 attempts'), feedback: t('Standard firmy to 5 prób. Za mało (np. 2) – lawina zablokowanych kont i telefonów, za dużo albo 0 – hasła da się zgadywać. Zasady domeny zmienia się według standardu, nie „na oko”.', 'The company standard is 5 attempts. Too few (e.g. 2) – an avalanche of locked accounts and calls; too many or 0 – passwords can be guessed. Domain policy follows the standard, not a guess.'), actions: [['gpo.set:Default Domain Policy:lockoutThreshold:enabled:*'], ['gpo.set:Default Domain Policy:lockoutThreshold:disabled'], ['gpo.set:Default Domain Policy:lockoutThreshold:notConfigured']], via: 'terminal' },
      { id: 'longer-passwords', label: t('Zamiast blokady wydłuż minimalne hasło do 16 znaków', 'Instead of a lockout, raise the minimum password length to 16'), command: 'Set-ADDefaultDomainPasswordPolicy -Identity firma.local -MinPasswordLength 16', feedback: t('Dłuższe hasła są dobre, ale nie zatrzymają zgadywania bez końca – brakuje blokady po błędnych próbach. Do tego to zmiana dla całej firmy bez uzgodnienia.', 'Longer passwords are good but do not stop endless guessing – the lockout is missing. And it is a company-wide change nobody agreed on.'), actions: [['gpo.set:Default Domain Policy:minPwdLength:enabled:*']], via: 'terminal' },
      { id: 'unlock-all', label: t('Odblokuj wszystkie zablokowane konta', 'Unlock all locked accounts'), command: 'Search-ADAccount -LockedOut | Unlock-ADAccount', feedback: t('Problem w tym, że konta się NIE blokują – nie ma czego odblokowywać.', 'The problem is that accounts do NOT lock – there is nothing to unlock.'), ...decision },
    ],
    lesson: t(
      'Blokada kont chroni przed zgadywaniem haseł; próg 0 = brak ochrony. Zasady domeny zmienia się według standardu firmy i opisuje w notatce – nigdy „na chwilę”, żeby było mniej telefonów.',
      'Account lockout protects against password guessing; threshold 0 = no protection. Domain policy follows the company standard and goes into the ticket note – never "for a moment" to get fewer calls.',
    ),
  },

  // ═══════════════════════════ NOWY TECHNIK BEZ UPRAWNIEŃ HELP DESKU ═══════════════════════════
  {
    id: 'helpdesk-rights',
    category: 'ad',
    priority: 'medium',
    level: 2,
    kb: ['admin-rights', 'groups-ou'],
    reporter: { user: 'mszymanski', device: 'PC-IT-03' },
    subject: t('Nie mogę odblokować konta – „Odmowa dostępu”', 'I cannot unlock an account – "Access is denied"'),
    body: t(
      'Cześć, od poniedziałku jestem w Help Desku. Próbuję odblokować konto Ewy ze Sprzedaży w konsoli AD i dostaję „Odmowa dostępu”. Tomek u siebie robi to bez problemu, a Kamil mówił, że mam mieć takie same uprawnienia jak Tomek. – Michał Szymański, IT',
      'Hi, I joined the Help Desk on Monday. I try to unlock Ewa\'s account from Sales in the AD console and get "Access is denied". Tomek does it on his PC without any problem, and Kamil said I should have the same rights as Tomek. – Michał Szymański, IT',
    ),
    variants: [
      {
        id: 'no-group',
        faults: [],
        correctFix: 'add-helpdesk',
        inShort: t('Michał jest w grupie GG_IT, ale nikt nie dodał go do GG_HelpDesk – a to ta grupa może odblokowywać konta i resetować hasła.', 'Michał is in GG_IT, but nobody added him to GG_HelpDesk – and that group is the one allowed to unlock accounts and reset passwords.'),
        rootCause: t(
          'Prawo do odblokowywania kont i resetu haseł jest przekazane (delegowane) grupie GG_HelpDesk na jednostkach działów. Tomek jest w GG_IT i GG_HelpDesk, Michał tylko w GG_IT – porównanie grup (Get-ADPrincipalGroupMembership) od razu to pokazuje. Po dodaniu do GG_HelpDesk Michał musi się wylogować i zalogować ponownie.',
          'The right to unlock accounts and reset passwords is delegated to GG_HelpDesk on the department OUs. Tomek is in GG_IT and GG_HelpDesk, Michał only in GG_IT – comparing groups (Get-ADPrincipalGroupMembership) shows it at once. After being added to GG_HelpDesk Michał has to sign out and in again.',
        ),
        idealPath: ['💬 jaki komunikat pojawia się przy odblokowaniu', 'Get-ADPrincipalGroupMembership mszymanski', 'Get-ADPrincipalGroupMembership tlewandowski', 'Add-ADGroupMember GG_HelpDesk -Members mszymanski'],
      },
    ],
    questions: [
      { q: t('Jaki dokładnie komunikat się pojawia?', 'What exact message appears?'), a: t('„Usługi domenowe w usłudze Active Directory: Odmowa dostępu.” Konsola działa, wszystkie konta widzę – tylko nic nie mogę zmienić.', '"Active Directory Domain Services: Access is denied." The console works and I see all accounts – I just cannot change anything.') },
      { q: t('Czy kierownik zatwierdził Twoje uprawnienia?', 'Did your manager approve your rights?'), a: t('Tak, Kamil napisał we wniosku: „takie same uprawnienia jak Tomek – Help Desk”. Mogę przesłać maila.', 'Yes, Kamil wrote in the request: "same rights as Tomek – Help Desk". I can forward the email.') },
      { q: t('Czy konto Ewy jest dalej zablokowane?', "Is Ewa's account still locked?"), a: t('Tomek już je odblokował, ale ja muszę umieć to robić sam.', 'Tomek already unlocked it, but I need to be able to do it myself.') },
    ],
    checks: [
      { id: 'delegation', where: 'remote', label: t('Sprawdź, komu przekazano odblokowywanie kont na OU=Sprzedaz (Zabezpieczenia → Zaawansowane)', 'Check who was delegated unlocking on OU=Sprzedaz (Security → Advanced)'), result: t('GG_HelpDesk: „Zapis lockoutTime” i „Resetuj hasło” dla obiektów użytkowników. Grupa GG_IT nie ma tu żadnych uprawnień.', 'GG_HelpDesk: "Write lockoutTime" and "Reset password" on user objects. GG_IT has no rights here.') },
    ],
    hints: [
      t('Porównaj grupy Michała i Tomka: Get-ADPrincipalGroupMembership mszymanski i tlewandowski.', "Compare Michał's and Tomek's groups: Get-ADPrincipalGroupMembership mszymanski and tlewandowski."),
      t('Odblokowywanie kont ma grupa GG_HelpDesk. Domain Admins to zdecydowanie za dużo.', 'Unlocking accounts belongs to GG_HelpDesk. Domain Admins is far too much.'),
    ],
    wrongCauses: [t('Konsola Active Directory na komputerze Michała jest uszkodzona.', "The AD console on Michał's PC is broken."), t('Konto Ewy jest wyłączone, a nie zablokowane.', "Ewa's account is disabled, not locked.")],
    fixes: [
      { id: 'add-helpdesk', label: t('Dodaj Michała do grupy GG_HelpDesk (zatwierdził kierownik IT)', 'Add Michał to GG_HelpDesk (approved by the IT manager)'), command: 'Add-ADGroupMember GG_HelpDesk -Members mszymanski', feedback: t('', ''), actions: [['ad.addgroup:GG_HelpDesk:mszymanski']], via: 'aduc' },
      { id: 'domain-admins', label: t('Dodaj Michała do Domain Admins – wtedy na pewno wszystko zrobi', 'Add Michał to Domain Admins – then he can surely do everything'), command: 'Add-ADGroupMember "Domain Admins" -Members mszymanski', feedback: t('Domain Admins daje władzę nad całą domeną, a Michał potrzebuje tylko odblokowywać konta i resetować hasła. Najmniejsze uprawnienia: GG_HelpDesk.', 'Domain Admins gives power over the whole domain, while Michał only needs to unlock accounts and reset passwords. Least privilege: GG_HelpDesk.'), actions: [['ad.addgroup:Domain Admins:mszymanski']], via: 'aduc' },
      { id: 'share-account', label: t('Niech Michał na razie korzysta z konta Tomka', "Let Michał use Tomek's account for now"), feedback: t('Kont się nie pożycza: w dziennikach wszystko zapisze się na Tomka, a jego hasło przestaje być tajne.', 'Accounts are never shared: the logs will show everything as Tomek, and his password stops being secret.'), ...decision },
      { id: 'delegate-user', label: t('Nadaj uprawnienia samemu Michałowi na każdej OU (Deleguj kontrolę → konto Michała)', "Grant rights to Michał's account itself on every OU (Delegate Control → Michał)"), feedback: t('Uprawnienia nadaje się grupom, nie pojedynczym osobom. Przy kolejnym techniku znowu trzeba by klikać po wszystkich OU, a po odejściu Michała – szukać, gdzie co zostało.', 'Rights go to groups, not single people. For the next technician you would click through every OU again, and when Michał leaves – hunt for what was left where.'), ...decision },
    ],
    lesson: t(
      'Uprawnienia nadaje się przez grupy z delegacją (GG_HelpDesk) – nigdy przez Domain Admins i nigdy przez pożyczanie konta. Porównanie grup z kolegą, któremu działa, to najszybsza diagnoza. Nowe grupy działają po ponownym zalogowaniu.',
      'Rights come from delegated groups (GG_HelpDesk) – never from Domain Admins and never by sharing an account. Comparing groups with a colleague for whom it works is the fastest diagnosis. New groups apply after signing in again.',
    ),
  },

  // ═══════════════════════════ BLOKADA USB NIE DZIAŁA ═══════════════════════════
  {
    id: 'usb-block',
    category: 'security',
    priority: 'medium',
    level: 3,
    kb: ['group-policy', 'security-incident'],
    reporter: IT_LEAD,
    subject: t('Pendrive działa, choć powinien być zablokowany', 'USB stick works although it should be blocked'),
    body: t(
      'W firmie obowiązuje blokada pendrive’ów (zasada GPO_Blokada_USB). Dziś sprawdziłem na swoim komputerze i u Katarzyny w Księgowości – pendrive otwiera się normalnie i można kopiować pliki. Sprawdź, co się stało z blokadą. – Kamil Dąbrowski, kierownik IT',
      'The company blocks USB sticks (GPO_Blokada_USB). Today I tested on my PC and on Katarzyna\'s in Accounting – the stick opens normally and files can be copied. Please find out what happened to the block. – Kamil Dąbrowski, IT manager',
    ),
    variants: [
      {
        id: 'unlinked',
        faults: [{ type: 'gpoLink', gpo: 'GPO_Blokada_USB', target: 'OU=Komputery', linked: false }],
        correctFix: 'relink-usb',
        inShort: t('Zasada GPO_Blokada_USB została odpięta od jednostki Komputery, więc nie działa na żadnym komputerze.', 'GPO_Blokada_USB was unlinked from the Komputery OU, so it applies to no computer.'),
        rootCause: t(
          'Blokada nośników to ustawienie KOMPUTERA, więc zasada musi być podpięta do OU=Komputery – tam są konta komputerów. Ktoś ją odpiął: gpresult /r nie pokazuje jej w części COMPUTER SETTINGS, a Get-GPInheritance dla OU=Komputery też nie. Podepnij ją z powrotem i odśwież zasady (gpupdate /force).',
          'Removable storage blocking is a COMPUTER setting, so the policy must be linked to OU=Komputery – where the computer accounts are. Someone unlinked it: gpresult /r does not show it under COMPUTER SETTINGS, and Get-GPInheritance for OU=Komputery does not either. Link it again and refresh policies (gpupdate /force).',
        ),
        idealPath: ['💬 na których komputerach pendrive działa', 'gpresult /r', 'Get-GPInheritance -Target "OU=Komputery,DC=firma,DC=local"', 'New-GPLink -Name GPO_Blokada_USB -Target "OU=Komputery,DC=firma,DC=local"'],
      },
      {
        id: 'not-configured',
        faults: [{ type: 'gpoSet', gpo: 'GPO_Blokada_USB', key: 'usbDeny', state: 'notConfigured' }],
        correctFix: 'reenable-usb',
        inShort: t('Zasada GPO_Blokada_USB jest podpięta, ale ktoś zmienił jej jedyne ustawienie na „Nie skonfigurowano” – zasada nic nie blokuje.', 'GPO_Blokada_USB is linked, but someone changed its only setting to "Not configured" – it blocks nothing.'),
        rootCause: t(
          'gpresult /r pokazuje GPO_Blokada_USB jako „Not Applied (Empty)”: zasada jest podpięta do OU=Komputery, ale pusta. Raport (Get-GPOReport) albo zakładka „Ustawienia” w GPMC potwierdza brak ustawienia „Wszystkie klasy magazynu wymiennego: Odmowa dostępu wszystkim”. Trzeba je znowu włączyć w edytorze zasady.',
          'gpresult /r shows GPO_Blokada_USB as "Not Applied (Empty)": the policy is linked to OU=Komputery but empty. The report (Get-GPOReport) or the GPMC "Settings" tab confirms the missing "All Removable Storage classes: Deny all access" setting. Enable it again in the policy editor.',
        ),
        idealPath: ['💬 na których komputerach pendrive działa', 'gpresult /r', 'Get-GPOReport -Name GPO_Blokada_USB -ReportType Html', 'GPMC: w GPO_Blokada_USB włącz „Odmowa dostępu wszystkim” dla magazynu wymiennego'],
      },
    ],
    questions: [
      { q: t('Na których komputerach pendrive działa?', 'On which PCs does the stick work?'), a: t('Sprawdziłem dwa: mój (PC-IT-02) i PC-KSIEG-02. Na obu działa, więc pewnie wszędzie.', 'I checked two: mine (PC-IT-02) and PC-KSIEG-02. It works on both, so probably everywhere.') },
      { q: t('Czy ktoś ostatnio zmieniał zasady grupy?', 'Did anyone change group policies recently?'), a: t('', ''), aByVariant: { unlinked: t('W zeszłym tygodniu porządkowaliśmy linki zasad przy przenoszeniu komputerów.', 'Last week we tidied up the policy links while moving computers around.'), 'not-configured': t('Michał coś testował w GPO_Blokada_USB, bo jeden skaner na USB nie chciał działać.', 'Michał was testing something in GPO_Blokada_USB because a USB scanner would not work.') } },
      { q: t('Czy myszy i klawiatury na USB działają normalnie?', 'Do USB mice and keyboards work normally?'), a: t('Tak, blokada dotyczy tylko nośników. Myszy i klawiatury zawsze działały.', 'Yes, the block only covers storage. Mice and keyboards always worked.') },
    ],
    checks: [
      { id: 'usb-test', where: 'desk', label: t('Włóż firmowy pendrive testowy do komputera w Księgowości', 'Plug the company test stick into a PC in Accounting'), result: t('Pendrive pojawia się jako dysk E: i otwiera się bez żadnego komunikatu. Pliki da się kopiować.', 'The stick shows up as drive E: and opens without any message. Files can be copied.') },
    ],
    hints: [
      t('Blokada USB to ustawienie KOMPUTERA – w gpresult /r patrz na część COMPUTER SETTINGS.', 'USB blocking is a COMPUTER setting – in gpresult /r look at the COMPUTER SETTINGS part.'),
      t('Brak zasady = sprawdź podpięcie do OU=Komputery (Get-GPInheritance). Zasada jest, ale „Empty” = zajrzyj do jej ustawień (Get-GPOReport).', 'Policy missing = check the link to OU=Komputery (Get-GPInheritance). Policy there but "Empty" = look at its settings (Get-GPOReport).'),
    ],
    wrongCauses: [t('Pendrive jest nowego typu i blokada go nie rozpoznaje.', 'The stick is a new type the block does not recognise.'), t('Na tych komputerach brakuje sterownika USB.', 'Those PCs are missing a USB driver.')],
    fixes: [
      {
        id: 'relink-usb',
        label: t('Podepnij GPO_Blokada_USB z powrotem do OU=Komputery', 'Link GPO_Blokada_USB back to OU=Komputery'),
        command: 'New-GPLink -Name GPO_Blokada_USB -Target "OU=Komputery,DC=firma,DC=local"',
        feedback: t('', ''),
        feedbackByVariant: { 'not-configured': t('Zasada jest podpięta – ale pusta. Drugie podpięcie nic nie zmieni.', 'The policy is linked – but empty. Linking it again changes nothing.') },
        actions: [['gpo.link:GPO_Blokada_USB:OU=Komputery']],
        via: 'terminal',
      },
      {
        id: 'reenable-usb',
        label: t('Włącz w GPO_Blokada_USB „Odmowa dostępu wszystkim” dla magazynu wymiennego', 'Enable "Deny all access" for removable storage in GPO_Blokada_USB'),
        command: 'GPMC → GPO_Blokada_USB → Edytuj → Konfiguracja komputera → … → Dostęp do magazynu wymiennego',
        feedback: t('', ''),
        feedbackByVariant: { unlinked: t('Ustawienie w zasadzie jest włączone – zasada po prostu nie jest podpięta do OU=Komputery, więc nie działa na żadnym komputerze.', 'The setting in the policy is enabled – the policy is just not linked to OU=Komputery, so it applies to no computer.') },
        actions: [['gpo.set:GPO_Blokada_USB:usbDeny:enabled']],
        via: 'aduc',
      },
      { id: 'link-users', label: t('Podepnij GPO_Blokada_USB do OU działów (Biuro, Księgowość, Sprzedaż)', 'Link GPO_Blokada_USB to the department OUs (Office, Accounting, Sales)'), feedback: t('Blokada USB to ustawienie komputera, a w OU działów są konta ludzi, nie komputerów – zasada podpięta tam niczego nie zablokuje.', 'USB blocking is a computer setting, and the department OUs hold people, not computers – linked there it blocks nothing.'), actions: [['gpo.link:GPO_Blokada_USB:OU=Biuro'], ['gpo.link:GPO_Blokada_USB:OU=Ksiegowosc'], ['gpo.link:GPO_Blokada_USB:OU=Sprzedaz']], via: 'terminal' },
      { id: 'devmgr', label: t('Wyłącz pendrive w Menedżerze urządzeń na tych dwóch komputerach', 'Disable the stick in Device Manager on those two PCs'), feedback: t('To zmiana tylko na dwóch komputerach i tylko dla jednego pendrive’a. Blokada ma działać wszędzie i dla każdego nośnika – przez zasadę grupy.', 'That changes only two PCs and only one stick. The block must work everywhere and for every device – through Group Policy.'), ...decision },
    ],
    lesson: t(
      'Ustawienia komputera (np. blokada USB) działają tylko z zasady podpiętej do OU z kontami komputerów. gpresult /r pokazuje osobno część komputera i użytkownika – od razu widać, czy zasada działa, czy jest pusta („Empty”), czy jej brakuje.',
      'Computer settings (like USB blocking) apply only from a policy linked to the OU with computer accounts. gpresult /r shows the computer and user parts separately – you see at once whether a policy applies, is empty ("Empty") or is missing.',
    ),
  },
];
