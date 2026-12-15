/**
 * Krótkie telefony, które przerywają pracę w trybie „Dzień pracy”. Trzeba zdecydować:
 * odebrać i pomóc od razu, poprosić o zgłoszenie przez portal albo odrzucić.
 * Sprawy pilne (bezpieczeństwo) trzeba obsłużyć od razu.
 */
import type { LocalizedText } from '../types';

const t = (pl: string, en: string): LocalizedText => ({ pl, en });

export interface QuickCall {
  id: string;
  from: string;
  q: LocalizedText;
  /** Pilne – nie wolno odkładać (bezpieczeństwo, pieniądze). */
  urgent?: boolean;
  answers: { text: LocalizedText; ok: boolean; why: LocalizedText }[];
}

export const QUICK_CALLS: QuickCall[] = [
  {
    id: 'change-password',
    from: 'mzielinski',
    q: t('Szybkie pytanie: jak samemu zmienić hasło do komputera?', 'Quick question: how do I change my PC password myself?'),
    answers: [
      { text: t('Ctrl+Alt+Del → „Zmień hasło”.', 'Ctrl+Alt+Del → "Change a password".'), ok: true, why: t('Tak – użytkownik zmienia hasło sam, technik go nie zna.', 'Yes – the user changes it themselves; the technician never knows it.') },
      { text: t('Proszę podać mi obecne hasło, zmienię je za Pana.', 'Give me your current password and I will change it for you.'), ok: false, why: t('Nigdy nie proś o hasło użytkownika – nawet „żeby pomóc”.', 'Never ask for a user\'s password – not even "to help".') },
      { text: t('Proszę wysłać nowe hasło mailem do IT.', 'Email the new password to IT.'), ok: false, why: t('Hasła nie wysyła się mailem. Nikt poza użytkownikiem nie powinien go znać.', 'Passwords are never emailed. Nobody but the user should know it.') },
    ],
  },
  {
    id: 'ceo-transfer',
    from: 'awisniewska',
    urgent: true,
    q: t('Dostałam maila od prezesa: „Pilnie zrób przelew 48 000 zł na nowe konto kontrahenta, jestem na spotkaniu, nie dzwoń”. Mam to zrobić?', 'I got an email from the CEO: "Urgently transfer 48,000 to a supplier\'s new account, I am in a meeting, do not call". Should I?'),
    answers: [
      { text: t('Nie rób przelewu. Potwierdź u prezesa innym kanałem (telefon) i prześlij maila do działu bezpieczeństwa.', 'Do not transfer. Confirm with the CEO another way (phone) and forward the email to security.'), ok: true, why: t('To klasyczne oszustwo „na prezesa”. Presja czasu i „nie dzwoń” to czerwone flagi.', 'Classic CEO fraud. Time pressure and "do not call" are red flags.') },
      { text: t('Jeśli adres wygląda dobrze, można zrobić.', 'If the address looks right, go ahead.'), ok: false, why: t('Adres nadawcy łatwo podrobić. Zmiana konta + pośpiech = zawsze weryfikacja telefoniczna.', 'Sender addresses are easy to fake. New account + hurry = always verify by phone.') },
      { text: t('Odpisz na maila z pytaniem, czy to na pewno on.', 'Reply to the email asking if it is really him.'), ok: false, why: t('Odpowiedź trafi do oszusta, który oczywiście potwierdzi. Weryfikuj innym kanałem.', 'The reply reaches the fraudster, who will of course confirm. Verify through another channel.') },
    ],
  },
  {
    id: 'mfa-unknown',
    from: 'jkowalska',
    urgent: true,
    q: t('Telefon co chwilę prosi mnie o zatwierdzenie logowania, a ja się nigdzie nie loguję. Zatwierdzić, żeby przestał?', 'My phone keeps asking me to approve a sign-in, but I am not signing in anywhere. Should I approve so it stops?'),
    answers: [
      { text: t('Nie zatwierdzaj! Odrzuć i zaraz zmienimy hasło – ktoś je zna.', 'Do not approve! Deny it, and we change your password now – someone knows it.'), ok: true, why: t('Seria powiadomień MFA = ktoś ma hasło i liczy na „zmęczenie” użytkownika. Reset hasła i zgłoszenie incydentu.', 'A burst of MFA prompts = someone has the password and hopes for "fatigue". Reset the password and report an incident.') },
      { text: t('Zatwierdź raz, pewnie to system.', 'Approve once, it is probably the system.'), ok: false, why: t('Zatwierdzenie wpuszcza atakującego na konto.', 'Approving lets the attacker into the account.') },
      { text: t('Wyłącz telefon do końca dnia.', 'Turn your phone off for the rest of the day.'), ok: false, why: t('Atakujący dalej zna hasło – trzeba je zmienić i zgłosić incydent.', 'The attacker still knows the password – change it and report an incident.') },
    ],
  },
  {
    id: 'share-screen',
    from: 'ejankowska',
    q: t('Jak w Teams pokazać klientowi swój ekran?', 'How do I show my screen to a customer in Teams?'),
    answers: [
      { text: t('W trakcie spotkania przycisk „Udostępnij” na górnym pasku, potem wybór ekranu albo okna.', 'During the meeting: "Share" on the top bar, then pick a screen or window.'), ok: true, why: t('Dobrze – i warto udostępniać jedno okno, a nie cały ekran z pocztą.', 'Right – and share one window rather than the whole screen with your mail.') },
      { text: t('Trzeba doinstalować dodatkowy program.', 'You need to install an extra program.'), ok: false, why: t('Teams ma to wbudowane.', 'Teams has it built in.') },
      { text: t('Zrobić zrzut ekranu i wysłać mailem.', 'Take a screenshot and email it.'), ok: false, why: t('Da się, ale to nie jest udostępnianie na żywo.', 'Possible, but that is not live sharing.') },
    ],
  },
  {
    id: 'where-save',
    from: 'tkaminska',
    q: t('Gdzie mam zapisywać pliki, żeby nie zginęły, jak komputer się zepsuje?', 'Where should I save files so they survive if my PC breaks?'),
    answers: [
      { text: t('Na dysku działu (K:) albo w OneDrive – tam jest kopia zapasowa.', 'On the department drive (K:) or in OneDrive – those are backed up.'), ok: true, why: t('Tak – pulpit i dysk C: nie mają kopii zapasowej.', 'Yes – the desktop and drive C: are not backed up.') },
      { text: t('Na pulpicie, żeby były pod ręką.', 'On the desktop, to keep them handy.'), ok: false, why: t('Pulpit to dysk lokalny – awaria komputera = utrata plików.', 'The desktop is a local disk – a PC failure = lost files.') },
      { text: t('Na prywatnym pendrive.', 'On a personal USB stick.'), ok: false, why: t('Pendrive łatwo zgubić, a dane firmy wychodzą poza firmę.', 'USB sticks get lost, and company data leaves the company.') },
    ],
  },
  {
    id: 'lock-screen',
    from: 'awozniak',
    q: t('Wychodzę na kawę – trzeba wyłączać komputer?', 'I am going for a coffee – do I need to shut down the PC?'),
    answers: [
      { text: t('Nie, wystarczy zablokować ekran: Windows + L.', 'No, just lock the screen: Windows + L.'), ok: true, why: t('Blokada ekranu chroni przed cudzymi oczami i nie przerywa pracy.', 'Locking protects from prying eyes and does not interrupt work.') },
      { text: t('Nie trzeba nic robić.', 'No need to do anything.'), ok: false, why: t('Odblokowany komputer to otwarta poczta i dane dla każdego przechodnia.', 'An unlocked PC is open mail and data for anyone passing by.') },
      { text: t('Tak, za każdym razem wyłączać.', 'Yes, shut it down every time.'), ok: false, why: t('Bezpieczne, ale niepotrzebne – blokada wystarczy.', 'Safe, but unnecessary – locking is enough.') },
    ],
  },
  {
    id: 'big-file',
    from: 'jkozlowski',
    q: t('Klient chce plik 2 GB, a mail go nie przepuszcza. Jak wysłać?', 'A customer wants a 2 GB file and email will not take it. How do I send it?'),
    answers: [
      { text: t('Wrzuć do OneDrive i udostępnij link tylko temu klientowi.', 'Put it in OneDrive and share a link with that customer only.'), ok: true, why: t('Firmowe narzędzie, kontrola dostępu, można link wyłączyć.', 'A company tool, access control, the link can be revoked.') },
      { text: t('Przez darmowy serwis do przesyłania plików z internetu.', 'Through a free file-transfer site.'), ok: false, why: t('Dane firmy w obcym serwisie bez kontroli – zwykle zabronione polityką.', 'Company data on an outside service without control – usually against policy.') },
      { text: t('Pociąć na 100 maili.', 'Split it into 100 emails.'), ok: false, why: t('Działa, ale to męczarnia dla obu stron. Jest prostsze narzędzie.', 'It works, but it is torture for both sides. There is a simpler tool.') },
    ],
  },
  {
    id: 'printer-color',
    from: 'pnowak',
    q: t('Drukarka drukuje tylko na czarno-biało, a potrzebuję kolor na jutro. Da się coś zrobić?', 'The printer prints only black-and-white and I need colour by tomorrow. Can anything be done?'),
    answers: [
      { text: t('Proszę w oknie drukowania wybrać „Kolor” we właściwościach drukarki.', 'In the print dialog choose "Colour" in printer properties.'), ok: true, why: t('Najczęściej domyślnie ustawiony jest druk czarno-biały (oszczędność).', 'Black-and-white is often the default (to save toner).') },
      { text: t('Trzeba kupić nową drukarkę.', 'A new printer is needed.'), ok: false, why: t('Drukarka drukuje kolor – to tylko ustawienie.', 'The printer does colour – it is just a setting.') },
      { text: t('Przeinstaluję sterownik.', 'I will reinstall the driver.'), ok: false, why: t('Za dużo pracy na ustawienie, które zmienia się jednym kliknięciem.', 'Too much work for a one-click setting.') },
    ],
  },
];
