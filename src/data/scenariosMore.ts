/**
 * Dodatkowe scenariusze: wydruk, blokada konta, logowanie do Wi-Fi (802.1X) i ARP.
 * Zasada jak w scenarios.ts: każdy krok to JEDEN komunikat, a trasę, MAC-i i tagi 802.1Q liczy silnik.
 *
 * Kroki EAPOL (802.1X) nie mają nagłówka IP – w polach src/dst trzymamy wtedy adresy MAC,
 * bo to one są „adresem” ramki w panelu kroku.
 */
import type { Scenario } from '../types';

const PC1_MAC = '3c:52:82:1a:20:65';
const CORE_SVI_MAC = '00:d0:58:aa:01:00';
const FS01_MAC = '00:15:5d:0a:10:20';
const PRN_MAC = '00:80:77:4e:20:fa';
const LT_MAC = '8c:8d:28:4b:70:21';
/** BSSID sieci „Firma” = MAC radia Dot11Radio0.70 na AP-01. */
const AP_BSSID = '00:3a:7d:40:00:03';
/** Interfejs RPC usługi drukowania (MS-RPRN). */
const MS_RPRN = '12345678-1234-ABCD-EF00-0123456789AB';

export const moreScenarios: Scenario[] = [
  // ───────────────────────────────────────────────────────────────────────────
  {
    id: 'print-job',
    title: { pl: 'Wydruk na drukarce sieciowej', en: 'Printing to a network printer' },
    summary: { pl: 'Jak dokument trafia z komputera przez serwer wydruku do drukarki.', en: 'How a document travels from a PC through the print server to the printer.' },
    steps: [
      {
        id: 'epm',
        title: { pl: '1. RPC: na którym porcie są wydruki?', en: '1. RPC: which port takes print jobs?' },
        protocol: 'PRINT', from: 'PC-BIURO-01', to: 'FS01', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.20.101', port: 50320 }, dst: { ip: '10.10.10.20', port: 135 },
        app: {
          protocol: 'PRINT',
          summary: { pl: 'RPC Endpoint Mapper: Map(MS-RPRN)', en: 'RPC Endpoint Mapper: Map(MS-RPRN)' },
          fields: { Service: 'EPM (Endpoint Mapper), TCP 135', Interface: `MS-RPRN ${MS_RPRN} v1.0`, Protocol: 'ncacn_ip_tcp' },
        },
        simple: { pl: 'Joanna klika „Drukuj”. Drukarka jest udostępniona na serwerze FS01, więc komputer najpierw pyta serwer: „Na którym porcie przyjmujesz wydruki?”.', en: 'Joanna clicks "Print". The printer is shared on the FS01 server, so the PC first asks the server: "Which port do you take print jobs on?".' },
        explanation: {
          pl: 'Drukarka \\\\FS01\\PRN-BIURO (wdraża ją GPO_Drukarki_Biuro) to kolejka na serwerze wydruku. Windows rozmawia z buforem wydruku (usługa Spooler) przez RPC, protokołem MS-RPRN. Ta usługa nie ma stałego portu, więc klient najpierw pyta Endpoint Mapper na TCP 135, pod jakim portem jest interfejs MS-RPRN.',
          en: 'The printer \\\\FS01\\PRN-BIURO (deployed by GPO_Drukarki_Biuro) is a queue on the print server. Windows talks to the print spooler (the Spooler service) over RPC using MS-RPRN. The service has no fixed port, so the client first asks the Endpoint Mapper on TCP 135 which port the MS-RPRN interface uses.',
        },
        simplification: {
          pl: 'Pominięto uzgadnianie TCP i uwierzytelnienie Kerberos (bilet do FS01) przed wywołaniami RPC.',
          en: 'The TCP handshake and Kerberos authentication (a ticket for FS01) before the RPC calls are skipped.',
        },
      },
      {
        id: 'epm-r',
        title: { pl: '2. Odpowiedź: port 49668', en: '2. Reply: port 49668' },
        protocol: 'PRINT', from: 'FS01', to: 'PC-BIURO-01', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.10.20', port: 135 }, dst: { ip: '10.10.20.101', port: 50320 },
        app: {
          protocol: 'PRINT',
          summary: { pl: 'EPM: MS-RPRN → ncacn_ip_tcp:10.10.10.20[49668]', en: 'EPM: MS-RPRN → ncacn_ip_tcp:10.10.10.20[49668]' },
          fields: { Interface: 'MS-RPRN', Endpoint: 'ncacn_ip_tcp:10.10.10.20[49668]' },
        },
        simple: { pl: 'Serwer odpowiada: „Wydruki przyjmuję na porcie 49668”. Ten numer jest losowy i po restarcie serwera może być inny.', en: 'The server replies: "I take print jobs on port 49668". The number is random and may change after a server restart.' },
        explanation: {
          pl: 'RPC używa portów dynamicznych z zakresu 49152–65535. Dlatego zapora między komputerami a serwerem wydruku musi przepuszczać nie tylko port 135, ale też ten zakres. Częsta pułapka: ping do serwera działa, a drukowanie nie.',
          en: 'RPC uses dynamic ports from 49152–65535. So a firewall between PCs and the print server must allow not only port 135 but that range too. A common trap: ping to the server works, printing does not.',
        },
      },
      {
        id: 'open',
        title: { pl: '3. Otwarcie kolejki i sprawdzenie uprawnień', en: '3. Opening the queue and checking permissions' },
        protocol: 'PRINT', from: 'PC-BIURO-01', to: 'FS01', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.20.101', port: 50321 }, dst: { ip: '10.10.10.20', port: 49668 },
        app: {
          protocol: 'PRINT',
          summary: { pl: 'RpcOpenPrinterEx("\\\\FS01\\PRN-BIURO")', en: 'RpcOpenPrinterEx("\\\\FS01\\PRN-BIURO")' },
          fields: { Opnum: '69 (RpcOpenPrinterEx)', Printer: '\\\\FS01\\PRN-BIURO', DesiredAccess: 'PRINTER_ACCESS_USE', User: 'FIRMA\\jkowalska' },
        },
        simple: { pl: 'Komputer otwiera kolejkę drukarki na serwerze. Serwer sprawdza, czy Joanna może tu drukować. Może, bo należy do grupy Biuro.', en: 'The PC opens the printer queue on the server. The server checks whether Joanna may print here. Yes – Joanna is in the Office group.' },
        explanation: {
          pl: 'Spooler sprawdza uprawnienia drukarki (karta Zabezpieczenia): grupa GG_Biuro ma prawo „Drukuj”. Gdyby go nie miała, użytkownik dostałby „Odmowa dostępu” – to jeden z wariantów zgłoszenia o dodaniu drukarki.',
          en: 'The spooler checks the printer permissions (Security tab): GG_Biuro has the "Print" right. Without it the user would get "Access denied" – one of the variants of the add-printer ticket.',
        },
      },
      {
        id: 'job',
        title: { pl: '4. Dane wydruku trafiają do kolejki na FS01', en: '4. Print data lands in the queue on FS01' },
        protocol: 'PRINT', from: 'PC-BIURO-01', to: 'FS01', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.20.101', port: 50321 }, dst: { ip: '10.10.10.20', port: 49668 },
        app: {
          protocol: 'PRINT',
          summary: { pl: 'RpcStartDocPrinter + RpcWritePrinter: Faktura_12.pdf', en: 'RpcStartDocPrinter + RpcWritePrinter: Faktura_12.pdf' },
          fields: { Document: 'Faktura_12.pdf (2 str.)', Datatype: 'RAW (PCL 6, przygotowane przez sterownik na PC)', Size: '1,2 MB', JobId: '27' },
        },
        simple: { pl: 'Sterownik na komputerze Joanny zamienia dokument na język, który rozumie drukarka, i wysyła gotowe dane na serwer. Wydruk czeka w kolejce na FS01.', en: 'The driver on Joanna\'s PC turns the document into the printer\'s language and sends the ready data to the server. The job waits in the queue on FS01.' },
        explanation: {
          pl: 'Domyślnie dokument renderuje sterownik na komputerze klienta (client-side rendering). Serwer zapisuje zadanie w C:\\Windows\\System32\\spool\\PRINTERS (pliki .SPL i .SHD). Jedno zawieszone zadanie na początku kolejki blokuje wszystkie następne – to zgłoszenie „drukarka nic nie drukuje”.',
          en: 'By default the driver on the client renders the document (client-side rendering). The server stores the job in C:\\Windows\\System32\\spool\\PRINTERS (.SPL and .SHD files). One stuck job at the head of the queue blocks all the others – that is the "printer prints nothing" ticket.',
        },
        simplification: {
          pl: 'Dane idą w wielu wywołaniach RpcWritePrinter, a na końcu jest RpcEndDocPrinter – pokazujemy to jako jeden krok.',
          en: 'The data goes in many RpcWritePrinter calls and ends with RpcEndDocPrinter – shown here as one step.',
        },
      },
      {
        id: 'snmp',
        title: { pl: '5. Serwer pyta drukarkę o stan (SNMP)', en: '5. The server asks the printer for its status (SNMP)' },
        protocol: 'PRINT', from: 'FS01', to: 'PRN-BIURO', transport: 'UDP',
        src: { ip: '10.10.10.20', port: 61012 }, dst: { ip: '10.10.20.250', port: 161 },
        app: {
          protocol: 'PRINT',
          summary: { pl: 'SNMP GetRequest: hrPrinterStatus', en: 'SNMP GetRequest: hrPrinterStatus' },
          fields: { Version: 'SNMPv1', Community: 'public', OID: '1.3.6.1.2.1.25.3.5.1.1.1 (hrPrinterStatus)' },
        },
        simple: { pl: 'Zanim serwer wyśle wydruk, pyta drukarkę: „Jesteś gotowa?”.', en: 'Before sending the job, the server asks the printer: "Are you ready?".' },
        explanation: {
          pl: 'Port drukarki w Windows („Standardowy port TCP/IP”) ma domyślnie włączony stan SNMP. Serwer co jakiś czas pyta drukarkę o stan na UDP 161. Pakiet przechodzi przez przełącznik główny z VLAN 10 do VLAN 20.',
          en: 'The Windows printer port ("Standard TCP/IP Port") has SNMP status enabled by default. The server periodically asks the printer for its status on UDP 161. The packet is routed by the core switch from VLAN 10 to VLAN 20.',
        },
      },
      {
        id: 'snmp-r',
        title: { pl: '6. Drukarka: „czekam na pracę”', en: '6. Printer: "waiting for work"' },
        protocol: 'PRINT', from: 'PRN-BIURO', to: 'FS01', transport: 'UDP',
        src: { ip: '10.10.20.250', port: 161 }, dst: { ip: '10.10.10.20', port: 61012 },
        app: {
          protocol: 'PRINT',
          summary: { pl: 'SNMP GetResponse: hrPrinterStatus = idle (3)', en: 'SNMP GetResponse: hrPrinterStatus = idle (3)' },
          fields: { OID: '1.3.6.1.2.1.25.3.5.1.1.1', Value: 'idle (3)' },
        },
        simple: { pl: 'Drukarka odpowiada, że jest wolna. Gdyby nie odpowiedziała, Windows pokazałby ją jako „Offline”.', en: 'The printer replies that it is free. If it did not reply, Windows would show it as "Offline".' },
        explanation: {
          pl: 'Ciekawostka z praktyki: jeśli drukarka ma wyłączone SNMP albo inną nazwę społeczności niż „public”, Windows pokazuje ją jako „Offline”, choć drukowanie działa. Rozwiązanie: popraw ustawienia SNMP albo odznacz „Stan SNMP włączony” w ustawieniach portu.',
          en: 'A tip from practice: if the printer has SNMP disabled or a community other than "public", Windows shows it as "Offline" even though printing works. Fix: correct the SNMP settings or untick "SNMP Status Enabled" in the port settings.',
        },
      },
      {
        id: 'raw',
        title: { pl: '7. Wydruk do drukarki na port 9100 (RAW)', en: '7. The job goes to the printer on port 9100 (RAW)' },
        protocol: 'PRINT', from: 'FS01', to: 'PRN-BIURO', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.10.20', port: 50544 }, dst: { ip: '10.10.20.250', port: 9100 },
        app: {
          protocol: 'PRINT',
          summary: { pl: 'RAW / JetDirect: zadanie 27, 1,2 MB danych PCL 6', en: 'RAW / JetDirect: job 27, 1.2 MB of PCL 6 data' },
          fields: { Port: 'Standardowy port TCP/IP 10.10.20.250, RAW 9100', Data: 'PCL 6, 2 strony', JobId: '27' },
        },
        simple: { pl: 'Serwer wysyła wydruk prosto do drukarki. Drukarka drukuje, a zadanie znika z kolejki. Joanna może odebrać kartki.', en: 'The server sends the job straight to the printer. The printer prints and the job disappears from the queue. Joanna can collect her pages.' },
        explanation: {
          pl: 'RAW (JetDirect) to po prostu połączenie TCP na port 9100 i strumień danych bez żadnych nagłówków. Gdy drukarka odbierze całość, Spooler usuwa zadanie z kolejki. Jeśli port 9100 nie odpowiada (drukarka wyłączona albo zmieniła adres), zadanie zostaje w kolejce z błędem. Wydruk przechodzi przez przełącznik główny dwa razy: z Biura na serwer i z serwera z powrotem do Biura – za to wszystkie kolejki są w jednym miejscu.',
          en: 'RAW (JetDirect) is just a TCP connection to port 9100 and a data stream with no headers. Once the printer has everything, the spooler removes the job from the queue. If port 9100 does not answer (printer off or its address changed), the job stays in the queue with an error. The job crosses the core switch twice: from the Office to the server and back to the Office – in return all queues live in one place.',
        },
        simplification: {
          pl: 'Pominięto uzgadnianie i zamykanie połączenia TCP. Drukarki przyjmują też wydruki przez IPP (631) lub LPR (515).',
          en: 'The TCP handshake and teardown are skipped. Printers also accept jobs over IPP (631) or LPR (515).',
        },
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────────────────
  {
    id: 'account-lockout',
    title: { pl: 'Blokada konta po złych hasłach', en: 'Account lockout after wrong passwords' },
    summary: { pl: 'Co się dzieje, gdy ktoś 5 razy wpisze złe hasło, i jak Help Desk odblokowuje konto.', en: 'What happens when someone types a wrong password 5 times, and how Help Desk unlocks the account.' },
    steps: [
      {
        id: 'bad-1',
        title: { pl: '1. Złe hasło – Kerberos AS-REQ', en: '1. Wrong password – Kerberos AS-REQ' },
        protocol: 'KERBEROS', from: 'PC-BIURO-02', to: 'DC01', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.20.102', port: 50410 }, dst: { ip: '10.10.10.10', port: 88 },
        app: {
          protocol: 'KERBEROS',
          summary: { pl: 'AS-REQ pnowak@FIRMA.LOCAL (PA-ENC-TIMESTAMP)', en: 'AS-REQ pnowak@FIRMA.LOCAL (PA-ENC-TIMESTAMP)' },
          fields: { cname: 'pnowak', realm: 'FIRMA.LOCAL', sname: 'krbtgt/FIRMA.LOCAL', padata: 'PA-ENC-TIMESTAMP (zaszyfrowany kluczem ze ZŁEGO hasła)' },
        },
        simple: { pl: 'Piotr wraca z urlopu i wpisuje stare hasło. Komputer wysyła do DC01 dowód, że zna hasło, ale ten dowód powstał ze złego hasła.', en: 'Piotr is back from holiday and types his old password. The PC sends DC01 proof that it knows the password, but the proof was made from the wrong one.' },
        explanation: {
          pl: 'Tak samo jak przy zwykłym logowaniu: klient szyfruje znacznik czasu kluczem wyprowadzonym z wpisanego hasła. DC01 próbuje go odszyfrować kluczem z hasła zapisanego w AD – i to się nie udaje.',
          en: 'Same as a normal logon: the client encrypts a timestamp with a key derived from the typed password. DC01 tries to decrypt it with the key from the password stored in AD – and fails.',
        },
      },
      {
        id: 'err-1',
        title: { pl: '2. „Złe hasło” – licznik prób: 1 z 5', en: '2. "Wrong password" – attempt counter: 1 of 5' },
        protocol: 'KERBEROS', from: 'DC01', to: 'PC-BIURO-02', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.10.10', port: 88 }, dst: { ip: '10.10.20.102', port: 50410 },
        app: {
          protocol: 'KERBEROS',
          summary: { pl: 'KRB-ERROR 24: KDC_ERR_PREAUTH_FAILED', en: 'KRB-ERROR 24: KDC_ERR_PREAUTH_FAILED' },
          fields: { 'error-code': '24 (0x18) KDC_ERR_PREAUTH_FAILED', badPwdCount: '1 / 5', 'DC01 log': 'Security 4771, Failure Code 0x18, Client Address 10.10.20.102' },
        },
        simple: { pl: 'DC01 odpowiada: „Złe hasło”. Zapisuje też przy koncie Piotra: 1 nieudana próba. Po 5 takich próbach konto się zablokuje.', en: 'DC01 replies: "Wrong password". It also notes on Piotr\'s account: 1 failed attempt. After 5 such attempts the account locks.' },
        explanation: {
          pl: 'DC zwiększa atrybut badPwdCount i zapisuje zdarzenie 4771 z kodem 0x18 oraz adresem komputera. Windows pokazuje „Nazwa użytkownika lub hasło jest niepoprawne”. Polityka z Default Domain Policy: blokada po 5 błędach, licznik zeruje się po 15 minutach bez błędów.',
          en: 'The DC increments badPwdCount and logs event 4771 with code 0x18 and the computer\'s address. Windows shows "The user name or password is incorrect". Policy from the Default Domain Policy: lockout after 5 failures, the counter resets after 15 minutes without failures.',
        },
      },
      {
        id: 'bad-5',
        title: { pl: '3. Piąta zła próba', en: '3. The fifth wrong attempt' },
        protocol: 'KERBEROS', from: 'PC-BIURO-02', to: 'DC01', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.20.102', port: 50418 }, dst: { ip: '10.10.10.10', port: 88 },
        app: {
          protocol: 'KERBEROS',
          summary: { pl: 'AS-REQ pnowak (5. próba, znowu złe hasło)', en: 'AS-REQ pnowak (attempt 5, wrong password again)' },
          fields: { cname: 'pnowak', padata: 'PA-ENC-TIMESTAMP (złe hasło)' },
        },
        simple: { pl: 'Piotr próbuje dalej. Próby 2, 3 i 4 wyglądały dokładnie tak samo jak pierwsza. To jest piąta.', en: 'Piotr keeps trying. Attempts 2, 3 and 4 looked exactly like the first. This is the fifth.' },
        explanation: {
          pl: 'Każda nieudana próba to +1 w badPwdCount i jedno zdarzenie 4771 na DC01. W praktyce próby często robi nie człowiek, tylko urządzenie ze starym hasłem: telefon z pocztą, laptop zapisany w Wi-Fi „Firma”, dysk sieciowy z zapamiętanym hasłem albo zadanie w Harmonogramie zadań.',
          en: 'Each failed attempt adds 1 to badPwdCount and logs one 4771 on DC01. In practice the attempts often come not from a person but from a device with an old password: a phone with mail, a laptop saved on the "Firma" Wi-Fi, a mapped drive with a remembered password or a scheduled task.',
        },
      },
      {
        id: 'locked',
        title: { pl: '4. Konto zablokowane (zdarzenie 4740)', en: '4. Account locked (event 4740)' },
        protocol: 'KERBEROS', from: 'DC01', to: 'PC-BIURO-02', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.10.10', port: 88 }, dst: { ip: '10.10.20.102', port: 50418 },
        app: {
          protocol: 'KERBEROS',
          summary: { pl: 'KRB-ERROR 24 – licznik 5 / 5, konto zablokowane', en: 'KRB-ERROR 24 – counter 5 / 5, account locked' },
          fields: { 'error-code': '24 (0x18) KDC_ERR_PREAUTH_FAILED', badPwdCount: '5 / 5', lockoutTime: 'ustawiony – blokada na 15 min', 'DC01 log': 'Security 4740, Caller Computer Name: PC-BIURO-02' },
        },
        simple: { pl: 'Piąta zła próba. DC01 blokuje konto Piotra na 15 minut. W dzienniku zapisuje, z którego komputera przyszły próby, co bardzo pomaga Help Deskowi.', en: 'The fifth wrong attempt. DC01 locks Piotr\'s account for 15 minutes. It writes down which computer the attempts came from, which helps Help Desk a lot.' },
        explanation: {
          pl: 'Gdy badPwdCount dochodzi do progu, DC ustawia atrybut lockoutTime i zapisuje zdarzenie 4740. Pole Caller Computer Name mówi, skąd szły złe hasła. Tu to PC-BIURO-02, czyli sam Piotr. Gdyby była tam inna nazwa, to właśnie tamto urządzenie ma zapisane stare hasło.',
          en: 'When badPwdCount reaches the threshold, the DC sets lockoutTime and logs event 4740. The Caller Computer Name field tells where the wrong passwords came from. Here it is PC-BIURO-02, so it was Piotr at his own desk. If another name were there, that device would be the one holding the old password.',
        },
      },
      {
        id: 'good-pass',
        title: { pl: '5. Dobre hasło – za późno', en: '5. The right password – too late' },
        protocol: 'KERBEROS', from: 'PC-BIURO-02', to: 'DC01', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.20.102', port: 50420 }, dst: { ip: '10.10.10.10', port: 88 },
        app: {
          protocol: 'KERBEROS',
          summary: { pl: 'AS-REQ pnowak (tym razem dobre hasło)', en: 'AS-REQ pnowak (correct password this time)' },
          fields: { cname: 'pnowak', padata: 'PA-ENC-TIMESTAMP (dobre hasło)' },
        },
        simple: { pl: 'Piotr przypomina sobie nowe hasło i wpisuje je poprawnie.', en: 'Piotr remembers his new password and types it correctly.' },
        explanation: {
          pl: 'Znacznik czasu jest tym razem zaszyfrowany właściwym kluczem. Ale DC najpierw sprawdza stan konta.',
          en: 'This time the timestamp is encrypted with the right key. But the DC checks the account state first.',
        },
      },
      {
        id: 'revoked',
        title: { pl: '6. KDC_ERR_CLIENT_REVOKED – konto zablokowane', en: '6. KDC_ERR_CLIENT_REVOKED – account locked' },
        protocol: 'KERBEROS', from: 'DC01', to: 'PC-BIURO-02', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.10.10', port: 88 }, dst: { ip: '10.10.20.102', port: 50420 },
        app: {
          protocol: 'KERBEROS',
          summary: { pl: 'KRB-ERROR 18: KDC_ERR_CLIENT_REVOKED', en: 'KRB-ERROR 18: KDC_ERR_CLIENT_REVOKED' },
          fields: { 'error-code': '18 (0x12) KDC_ERR_CLIENT_REVOKED', Reason: 'konto zablokowane (lockoutTime ≠ 0)', 'DC01 log': 'Security 4771, Failure Code 0x12' },
        },
        simple: { pl: 'Konto jest zablokowane, więc DC01 odmawia nawet przy dobrym haśle. Piotr widzi komunikat „Konto, którego dotyczy odwołanie, jest obecnie zablokowane” i dzwoni do Help Desku.', en: 'The account is locked, so DC01 refuses even with the right password. Piotr sees "The referenced account is currently locked out" and calls Help Desk.' },
        explanation: {
          pl: 'Kod 0x12 oznacza, że konto jest zablokowane, wyłączone albo wygasło – hasło nie ma już znaczenia. Są dwie drogi: poczekać 15 minut (blokada zdejmie się sama) albo Help Desk odblokuje konto po sprawdzeniu, że dzwoni właściwa osoba.',
          en: 'Code 0x12 means the account is locked, disabled or expired – the password no longer matters. There are two ways out: wait 15 minutes (the lockout lifts itself) or Help Desk unlocks the account after checking it is the right person calling.',
        },
      },
      {
        id: 'unlock',
        title: { pl: '7. Help Desk odblokowuje konto (LDAP)', en: '7. Help Desk unlocks the account (LDAP)' },
        protocol: 'LDAP', from: 'PC-IT-01', to: 'DC01', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.50.101', port: 50512 }, dst: { ip: '10.10.10.10', port: 389 },
        app: {
          protocol: 'LDAP',
          summary: { pl: 'LDAP modifyRequest: lockoutTime = 0', en: 'LDAP modifyRequest: lockoutTime = 0' },
          fields: { operation: 'modifyRequest', object: 'CN=Piotr Nowak,OU=Biuro,DC=firma,DC=local', modification: 'replace lockoutTime: 0', security: 'Kerberos (SASL GSS-SPNEGO), podpis + szyfrowanie', 'DC01 log': 'Security 4767 (konto odblokowane)' },
        },
        simple: { pl: 'Technik z IT najpierw sprawdza, że dzwoni naprawdę Piotr. Potem w konsoli „Użytkownicy i komputery usługi AD” zaznacza „Odblokuj konto”. Konsola zmienia jedno pole w koncie Piotra na DC01.', en: 'The IT technician first checks it really is Piotr calling. Then in "Active Directory Users and Computers" they tick "Unlock account". The console changes one field on Piotr\'s account on DC01.' },
        explanation: {
          pl: 'Konsola ADUC wysyła przez LDAP (TCP 389) zmianę lockoutTime na 0, a DC zapisuje zdarzenie 4767. Polecenie PowerShell Unlock-ADAccount robi to samo, ale przez usługę AD Web Services (TCP 9389). Hasła nie trzeba resetować – Piotr zna nowe hasło, wystarczy odblokować konto.',
          en: 'The ADUC console sends an LDAP change (TCP 389) setting lockoutTime to 0, and the DC logs event 4767. The PowerShell command Unlock-ADAccount does the same via AD Web Services (TCP 9389). No password reset is needed – Piotr knows his new password, unlocking is enough.',
        },
      },
      {
        id: 'ok',
        title: { pl: '8. Logowanie działa – AS-REP', en: '8. Logon works – AS-REP' },
        protocol: 'KERBEROS', from: 'DC01', to: 'PC-BIURO-02', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.10.10', port: 88 }, dst: { ip: '10.10.20.102', port: 50422 },
        app: {
          protocol: 'KERBEROS',
          summary: { pl: 'AS-REP: TGT dla pnowak', en: 'AS-REP: TGT for pnowak' },
          fields: { ticket: 'krbtgt/FIRMA.LOCAL', badPwdCount: '0', 'DC01 log': 'Security 4768 (wydano TGT, Result Code 0x0)' },
        },
        simple: { pl: 'Piotr loguje się jeszcze raz dobrym hasłem. DC01 wydaje mu przepustkę i wszystko działa. Licznik złych prób wraca do zera.', en: 'Piotr logs on again with the right password. DC01 issues his pass and everything works. The failed-attempt counter goes back to zero.' },
        explanation: {
          pl: 'Po udanym logowaniu DC zeruje badPwdCount i zapisuje zdarzenie 4768. Dalej logowanie przebiega jak w scenariuszu „Logowanie do domeny”.',
          en: 'After a successful logon the DC resets badPwdCount and logs event 4768. The rest of the logon goes as in the "Logging on to the domain" scenario.',
        },
        simplification: {
          pl: 'Pominięto nowe AS-REQ z dobrym hasłem – wygląda jak w kroku 5.',
          en: 'The new AS-REQ with the right password is skipped – it looks like step 5.',
        },
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────────────────
  {
    id: 'wifi-8021x',
    title: { pl: 'Logowanie do firmowego Wi-Fi (802.1X)', en: 'Signing in to the company Wi-Fi (802.1X)' },
    summary: { pl: 'Jak laptop łączy się z siecią „Firma” kontem z AD: punkt dostępowy pyta serwer RADIUS na DC01.', en: 'How a laptop joins the "Firma" network with an AD account: the access point asks the RADIUS server on DC01.' },
    steps: [
      {
        id: 'eap-id-req',
        title: { pl: '1. Punkt dostępowy: „Kim jesteś?”', en: '1. Access point: "Who are you?"' },
        protocol: 'EAPOL', from: 'AP-01', to: 'LT-BIURO-01', transport: 'EAPOL',
        src: { ip: AP_BSSID }, dst: { ip: LT_MAC },
        app: {
          protocol: 'EAPOL',
          summary: { pl: 'EAP-Request / Identity', en: 'EAP-Request / Identity' },
          fields: { 'EAPOL type': 'EAP-Packet (0)', 'EAP code': 'Request (1)', 'EAP type': 'Identity (1)', SSID: 'Firma (WPA2-Enterprise)' },
        },
        simple: { pl: 'Piotr otwiera laptop w sali konferencyjnej. Laptop łączy się z siecią „Firma”, a punkt dostępowy od razu pyta: „Kim jesteś?”. Na razie laptop może wysyłać tylko odpowiedzi na to pytanie – żadnego internetu ani serwerów.', en: 'Piotr opens his laptop in the meeting room. The laptop joins the "Firma" network and the access point asks right away: "Who are you?". For now the laptop can only answer that question – no internet, no servers.' },
        explanation: {
          pl: 'W 802.1X są trzy strony: laptop (suplikant), punkt dostępowy (authenticator) i serwer RADIUS (NPS na DC01). Do czasu zalogowania AP przepuszcza od laptopa wyłącznie ramki EAPOL (EtherType 0x888E). To nie jest pakiet IP – laptop nie ma jeszcze adresu.',
          en: '802.1X has three parties: the laptop (supplicant), the access point (authenticator) and the RADIUS server (NPS on DC01). Until sign-in the AP only passes EAPOL frames (EtherType 0x888E) from the laptop. This is not an IP packet – the laptop has no address yet.',
        },
        simplification: {
          pl: 'Pominięto ramki zarządzające 802.11 (wyszukiwanie sieci, uwierzytelnienie Open System i asocjację), które są przed tym krokiem.',
          en: 'The 802.11 management frames before this step (scanning, Open System authentication and association) are skipped.',
        },
      },
      {
        id: 'eap-id',
        title: { pl: '2. Laptop: „Jestem FIRMA\\pnowak”', en: '2. Laptop: "I am FIRMA\\pnowak"' },
        protocol: 'EAPOL', from: 'LT-BIURO-01', to: 'AP-01', transport: 'EAPOL',
        src: { ip: LT_MAC }, dst: { ip: AP_BSSID },
        app: {
          protocol: 'EAPOL',
          summary: { pl: 'EAP-Response / Identity: FIRMA\\pnowak', en: 'EAP-Response / Identity: FIRMA\\pnowak' },
          fields: { 'EAP code': 'Response (2)', 'EAP type': 'Identity (1)', Identity: 'FIRMA\\pnowak' },
        },
        simple: { pl: 'Laptop podaje login Piotra. Hasła jeszcze nie wysyła.', en: 'The laptop gives Piotr\'s login. It does not send the password yet.' },
        explanation: {
          pl: 'To tzw. tożsamość zewnętrzna. AP jej nie sprawdza – nie zna kont z AD. Jego zadaniem jest tylko przekazać rozmowę do serwera RADIUS.',
          en: 'This is the so-called outer identity. The AP does not check it – it does not know AD accounts. Its only job is to relay the conversation to the RADIUS server.',
        },
      },
      {
        id: 'radius-req',
        title: { pl: '3. RADIUS Access-Request do NPS na DC01', en: '3. RADIUS Access-Request to NPS on DC01' },
        protocol: 'RADIUS', from: 'AP-01', to: 'DC01', transport: 'UDP',
        src: { ip: '10.10.99.40', port: 1645 }, dst: { ip: '10.10.10.10', port: 1812 },
        app: {
          protocol: 'RADIUS',
          summary: { pl: 'Access-Request: User-Name FIRMA\\pnowak (EAP w środku)', en: 'Access-Request: User-Name FIRMA\\pnowak (EAP inside)' },
          fields: {
            'User-Name': 'FIRMA\\pnowak',
            'NAS-IP-Address': '10.10.99.40 (AP-01)',
            'Called-Station-Id': '00-3A-7D-40-00-03:Firma',
            'Calling-Station-Id': '8C-8D-28-4B-70-21',
            'NAS-Port-Type': 'Wireless-802.11 (19)',
            'EAP-Message': 'EAP-Response / Identity',
            'Message-Authenticator': 'HMAC-MD5 ze wspólnym sekretem',
          },
        },
        simple: { pl: 'Punkt dostępowy nie zna haseł, więc pakuje odpowiedź laptopa i wysyła ją do serwera logowania na DC01.', en: 'The access point does not know passwords, so it wraps the laptop\'s answer and sends it to the sign-in server on DC01.' },
        explanation: {
          pl: 'AP wysyła ze swojego adresu zarządzającego 10.10.99.40 (VLAN 99). Na trunku do SW-CORE to natywny VLAN, więc ramka idzie bez tagu 802.1Q. SW-CORE routuje ją do VLAN 10. NPS wpuszcza tylko zapytania od znanych klientów RADIUS: AP-01 jest dodany z adresem 10.10.99.40 i wspólnym sekretem.',
          en: 'The AP sends from its management address 10.10.99.40 (VLAN 99). On the trunk to SW-CORE that is the native VLAN, so the frame has no 802.1Q tag. SW-CORE routes it into VLAN 10. NPS only accepts requests from known RADIUS clients: AP-01 is added with address 10.10.99.40 and a shared secret.',
        },
      },
      {
        id: 'radius-challenge',
        title: { pl: '4. Access-Challenge: certyfikat serwera (PEAP)', en: '4. Access-Challenge: the server certificate (PEAP)' },
        protocol: 'RADIUS', from: 'DC01', to: 'AP-01', transport: 'UDP',
        src: { ip: '10.10.10.10', port: 1812 }, dst: { ip: '10.10.99.40', port: 1645 },
        app: {
          protocol: 'RADIUS',
          summary: { pl: 'Access-Challenge: EAP-Request PEAP (TLS Server Hello + certyfikat)', en: 'Access-Challenge: EAP-Request PEAP (TLS Server Hello + certificate)' },
          fields: { 'EAP type': 'PEAP (25)', TLS: 'Server Hello, Certificate', Certificate: 'CN=dc01.firma.local, wystawca: FIRMA-CA' },
        },
        simple: { pl: 'Serwer pokazuje laptopowi swój certyfikat, czyli „dowód osobisty”. Laptop sprawdza, czy to na pewno firmowy serwer, a nie podstawiony punkt dostępowy.', en: 'The server shows the laptop its certificate, its "ID card". The laptop checks that it really is the company server and not a fake access point.' },
        explanation: {
          pl: 'PEAP buduje szyfrowany tunel TLS między laptopem a NPS. AP przekazuje tę rozmowę dalej, ale nie widzi jej treści. Laptop sprawdza certyfikat: zaufany urząd FIRMA-CA, właściwa nazwa i data ważności. Wygasły certyfikat na DC01 = nikt nie połączy się z Wi-Fi (to jeden z wariantów zgłoszenia).',
          en: 'PEAP builds an encrypted TLS tunnel between the laptop and NPS. The AP relays it but cannot see inside. The laptop checks the certificate: trusted FIRMA-CA, correct name and validity date. An expired certificate on DC01 = nobody can join the Wi-Fi (one of the ticket variants).',
        },
        simplification: {
          pl: 'Uzgadnianie TLS to kilka wymian Access-Request / Access-Challenge – pokazujemy jedną.',
          en: 'The TLS handshake takes several Access-Request / Access-Challenge exchanges – one is shown.',
        },
      },
      {
        id: 'mschap',
        title: { pl: '5. Login i hasło w zaszyfrowanym tunelu', en: '5. Login and password inside the encrypted tunnel' },
        protocol: 'EAPOL', from: 'LT-BIURO-01', to: 'AP-01', transport: 'EAPOL',
        src: { ip: LT_MAC }, dst: { ip: AP_BSSID },
        app: {
          protocol: 'EAPOL',
          summary: { pl: 'EAP-Response PEAP: dane zaszyfrowane (EAP-MSCHAPv2)', en: 'EAP-Response PEAP: encrypted data (EAP-MSCHAPv2)' },
          fields: { 'EAP type': 'PEAP (25)', 'Inside the tunnel': 'EAP-MSCHAPv2 Response (pnowak)', Visible: 'tylko szyfrogram TLS' },
        },
        simple: { pl: 'Certyfikat jest w porządku, więc laptop wysyła dowód znajomości hasła Piotra – w zaszyfrowanym tunelu. Punkt dostępowy przekazuje go dalej do serwera, ale sam nic nie widzi.', en: 'The certificate is fine, so the laptop sends proof of Piotr\'s password – inside the encrypted tunnel. The access point forwards it to the server but sees nothing itself.' },
        explanation: {
          pl: 'W tunelu działa MS-CHAPv2: wyzwanie i odpowiedź wyliczona z hasła. Złe hasło liczy się do blokady konta tak samo jak przy logowaniu do Windows. Dlatego stare hasło zapisane w profilu Wi-Fi potrafi zablokować konto (zobacz scenariusz „Blokada konta”).',
          en: 'MS-CHAPv2 runs inside the tunnel: a challenge and a response computed from the password. A wrong password counts towards account lockout just like a Windows logon. That is why an old password saved in the Wi-Fi profile can lock the account (see the "Account lockout" scenario).',
        },
        simplification: {
          pl: 'Pominięto Access-Request, którym AP przekazuje tę odpowiedź do NPS, oraz kolejne wymiany wewnątrz tunelu.',
          en: 'The Access-Request in which the AP relays this answer to NPS and further exchanges inside the tunnel are skipped.',
        },
      },
      {
        id: 'radius-accept',
        title: { pl: '6. Access-Accept: wpuszczam', en: '6. Access-Accept: let them in' },
        protocol: 'RADIUS', from: 'DC01', to: 'AP-01', transport: 'UDP',
        src: { ip: '10.10.10.10', port: 1812 }, dst: { ip: '10.10.99.40', port: 1645 },
        app: {
          protocol: 'RADIUS',
          summary: { pl: 'Access-Accept + EAP-Success + klucze MS-MPPE', en: 'Access-Accept + EAP-Success + MS-MPPE keys' },
          fields: { 'EAP-Message': 'EAP-Success', 'MS-MPPE-Recv-Key': '(klucz główny PMK dla AP, zaszyfrowany sekretem)', 'MS-MPPE-Send-Key': '(zaszyfrowany)', 'NPS policy': 'Wi-Fi Firma – Domain Users, PEAP' , 'DC01 log': 'Security 6272 (NPS przyznał dostęp)' },
        },
        simple: { pl: 'Hasło jest dobre, a Piotr może korzystać z Wi-Fi. Serwer mówi punktowi dostępowemu: „Wpuść go” i przekazuje mu klucz do szyfrowania połączenia.', en: 'The password is correct and Piotr may use the Wi-Fi. The server tells the access point: "Let Piotr in" and hands it the key for encrypting the connection.' },
        explanation: {
          pl: 'NPS sprawdził hasło w AD i dopasował zasadę sieciową. Zapisuje zdarzenie 6272 (odmowa to 6273 z kodem przyczyny, np. 16 = złe dane logowania). W odpowiedzi jest klucz PMK – ten sam klucz laptop wyliczył po swojej stronie z rozmowy TLS, więc nie trzeba go wysyłać przez radio.',
          en: 'NPS checked the password in AD and matched a network policy. It logs event 6272 (a denial is 6273 with a reason code, e.g. 16 = bad credentials). The reply carries the PMK – the laptop computed the same key on its side from the TLS exchange, so it never crosses the air.',
        },
      },
      {
        id: 'eap-success',
        title: { pl: '7. EAP-Success do laptopa', en: '7. EAP-Success to the laptop' },
        protocol: 'EAPOL', from: 'AP-01', to: 'LT-BIURO-01', transport: 'EAPOL',
        src: { ip: AP_BSSID }, dst: { ip: LT_MAC },
        app: {
          protocol: 'EAPOL',
          summary: { pl: 'EAP-Success', en: 'EAP-Success' },
          fields: { 'EAP code': 'Success (3)' },
        },
        simple: { pl: 'Punkt dostępowy mówi laptopowi: „Zalogowano”. Zostało jeszcze ustalenie kluczy do szyfrowania radia.', en: 'The access point tells the laptop: "Signed in". Only the radio encryption keys are left to agree.' },
        explanation: {
          pl: 'Logowanie skończone. Teraz AP i laptop mają ten sam klucz PMK i na jego podstawie wyliczą klucze do szyfrowania ruchu (4-way handshake).',
          en: 'Sign-in is done. The AP and the laptop now share the same PMK and will derive the traffic encryption keys from it (4-way handshake).',
        },
      },
      {
        id: 'key-1',
        title: { pl: '8. 4-way handshake: wiadomość 1/4', en: '8. 4-way handshake: message 1/4' },
        protocol: 'EAPOL', from: 'AP-01', to: 'LT-BIURO-01', transport: 'EAPOL',
        src: { ip: AP_BSSID }, dst: { ip: LT_MAC },
        app: {
          protocol: 'EAPOL',
          summary: { pl: 'EAPOL-Key 1/4 (ANonce)', en: 'EAPOL-Key 1/4 (ANonce)' },
          fields: { 'EAPOL type': 'Key (3)', 'Key info': 'Pairwise, ACK', ANonce: 'losowa liczba od AP' },
        },
        simple: { pl: 'Punkt dostępowy wysyła liczbę losową. Z niej i z klucza z logowania obie strony wyliczą klucz do szyfrowania.', en: 'The access point sends a random number. From it and the sign-in key both sides will compute the encryption key.' },
        explanation: {
          pl: 'Klucz do szyfrowania ruchu (PTK) powstaje z PMK, dwóch liczb losowych (ANonce od AP, SNonce od laptopa) i adresów MAC obu stron. Dzięki temu każde połączenie ma inny klucz.',
          en: 'The traffic key (PTK) is derived from the PMK, two random numbers (ANonce from the AP, SNonce from the laptop) and both MAC addresses. So every connection gets a different key.',
        },
      },
      {
        id: 'key-2',
        title: { pl: '9. 4-way handshake: wiadomość 2/4', en: '9. 4-way handshake: message 2/4' },
        protocol: 'EAPOL', from: 'LT-BIURO-01', to: 'AP-01', transport: 'EAPOL',
        src: { ip: LT_MAC }, dst: { ip: AP_BSSID },
        app: {
          protocol: 'EAPOL',
          summary: { pl: 'EAPOL-Key 2/4 (SNonce + MIC)', en: 'EAPOL-Key 2/4 (SNonce + MIC)' },
          fields: { 'Key info': 'Pairwise, MIC', SNonce: 'losowa liczba od laptopa', MIC: 'podpis kluczem PTK' },
        },
        simple: { pl: 'Laptop odsyła swoją liczbę losową i podpis. Punkt dostępowy widzi, że oba mają ten sam klucz. Od teraz ruch w powietrzu jest szyfrowany.', en: 'The laptop sends back its random number and a signature. The access point sees they both have the same key. From now on the traffic over the air is encrypted.' },
        explanation: {
          pl: 'MIC (podpis) zgadza się tylko wtedy, gdy obie strony mają ten sam PMK. W wiadomościach 3/4 i 4/4 AP przekazuje klucz grupowy (do broadcastów) i obie strony potwierdzają instalację kluczy.',
          en: 'The MIC (signature) only matches if both sides hold the same PMK. In messages 3/4 and 4/4 the AP delivers the group key (for broadcasts) and both sides confirm the keys are installed.',
        },
        simplification: {
          pl: 'Pominięto wiadomości 3/4 i 4/4.',
          en: 'Messages 3/4 and 4/4 are skipped.',
        },
      },
      {
        id: 'dhcp',
        title: { pl: '10. Dopiero teraz DHCP w VLAN 70', en: '10. Only now: DHCP in VLAN 70' },
        protocol: 'DHCP', from: 'LT-BIURO-01', to: 'SW-CORE', transport: 'UDP', broadcast: true,
        src: { ip: '0.0.0.0', port: 68 }, dst: { ip: '255.255.255.255', port: 67 },
        app: {
          protocol: 'DHCP',
          summary: { pl: 'DHCP Discover (VLAN 70, Wi-Fi pracowników)', en: 'DHCP Discover (VLAN 70, staff Wi-Fi)' },
          fields: { op: 'BOOTREQUEST (1)', chaddr: LT_MAC, 'Option 53': 'DHCPDISCOVER', 'Option 12': 'LT-BIURO-01' },
        },
        simple: { pl: 'Laptop jest zalogowany do Wi-Fi, ale nie ma jeszcze adresu IP. Teraz prosi o niego – dalej wszystko idzie jak w scenariuszu z DHCP.', en: 'The laptop is signed in to the Wi-Fi but has no IP address yet. Now it asks for one – from here on it goes as in the DHCP scenario.' },
        explanation: {
          pl: 'AP wkłada ramkę z SSID „Firma” do VLAN 70 i wysyła ją trunkiem z tagiem 802.1Q 70. SW-CORE (ip helper-address) przekaże prośbę do DHCP na DC01. Gdy pula 10.10.70.0/24 jest pełna, laptop jest „połączony”, ale dostaje 169.254.x.x – to inne zgłoszenie z symulatora.',
          en: 'The AP puts the "Firma" SSID frame into VLAN 70 and sends it up the trunk with 802.1Q tag 70. SW-CORE (ip helper-address) relays the request to DHCP on DC01. When the 10.10.70.0/24 pool is full, the laptop is "connected" but gets 169.254.x.x – another ticket in the simulator.',
        },
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────────────────
  {
    id: 'arp-gateway',
    title: { pl: 'ARP: skąd komputer zna adres MAC', en: 'ARP: how a PC learns a MAC address' },
    summary: { pl: 'Ping do serwera w innej sieci krok po kroku: brama, ARP i dlaczego pierwszy ping czasem ginie.', en: 'A ping to a server in another network step by step: the gateway, ARP and why the first ping sometimes gets lost.' },
    steps: [
      {
        id: 'arp-gw',
        title: { pl: '1. ARP: kto ma 10.10.20.1? (brama)', en: '1. ARP: who has 10.10.20.1? (gateway)' },
        protocol: 'ARP', from: 'PC-BIURO-01', to: 'SW-CORE', transport: 'ARP', broadcast: true,
        src: { ip: '10.10.20.101' }, dst: { ip: '10.10.20.1' },
        app: {
          protocol: 'ARP',
          summary: { pl: 'ARP Request: kto ma 10.10.20.1? Odpowiedz 10.10.20.101', en: 'ARP Request: who has 10.10.20.1? Tell 10.10.20.101' },
          fields: { Opcode: 'request (1)', 'Sender MAC': PC1_MAC, 'Sender IP': '10.10.20.101', 'Target MAC': '00:00:00:00:00:00', 'Target IP': '10.10.20.1' },
        },
        simple: { pl: 'Joanna wpisuje „ping fs01”. Serwer jest w innej sieci, więc paczkę trzeba oddać bramie. Komputer zna adres IP bramy, ale nie zna jej adresu MAC – pyta więc wszystkich w Biurze.', en: 'Joanna types "ping fs01". The server is in another network, so the packet must go to the gateway. The PC knows the gateway\'s IP address but not its MAC address – so it asks everyone in the Office.' },
        explanation: {
          pl: 'Komputer porównuje adres celu 10.10.10.20 ze swoją siecią 10.10.20.0/24 (maska /24). Inna sieć = wysyłam do bramy domyślnej 10.10.20.1. W tablicy ARP nie ma jej MAC (np. po arp -d), więc leci zapytanie ARP na ff:ff:ff:ff:ff:ff. Dostaje je cały VLAN 20.',
          en: 'The PC compares the target 10.10.10.20 with its own network 10.10.20.0/24 (mask /24). Different network = send to the default gateway 10.10.20.1. Its MAC is not in the ARP table (e.g. after arp -d), so an ARP request goes to ff:ff:ff:ff:ff:ff. All of VLAN 20 receives it.',
        },
      },
      {
        id: 'arp-gw-r',
        title: { pl: '2. Brama odpowiada swoim MAC', en: '2. The gateway answers with its MAC' },
        protocol: 'ARP', from: 'SW-CORE', to: 'PC-BIURO-01', transport: 'ARP',
        src: { ip: '10.10.20.1' }, dst: { ip: '10.10.20.101' },
        app: {
          protocol: 'ARP',
          summary: { pl: `ARP Reply: 10.10.20.1 to ${CORE_SVI_MAC}`, en: `ARP Reply: 10.10.20.1 is at ${CORE_SVI_MAC}` },
          fields: { Opcode: 'reply (2)', 'Sender MAC': CORE_SVI_MAC, 'Sender IP': '10.10.20.1', 'Target MAC': PC1_MAC, 'Target IP': '10.10.20.101' },
        },
        simple: { pl: 'Odpowiada tylko przełącznik główny, bo to on jest bramą: „10.10.20.1 to ja, mój MAC to …01:00”. Komputer zapisuje to w swojej tablicy ARP.', en: 'Only the core switch answers, because it is the gateway: "10.10.20.1 is me, my MAC is …01:00". The PC stores it in its ARP table.' },
        explanation: {
          pl: 'Odpowiedź ARP to już zwykła ramka do jednego odbiorcy. Po drodze SW-BIURO uczy się, na którym porcie jest który MAC (tablica MAC). Wpis w tablicy ARP Windows trzyma kilkadziesiąt sekund i odświeża go, gdy jest używany. Podejrzysz go poleceniem arp -a.',
          en: 'The ARP reply is an ordinary frame to one receiver. On the way SW-BIURO learns which MAC is on which port (MAC table). Windows keeps the ARP entry for tens of seconds and refreshes it while it is used. You can see it with arp -a.',
        },
      },
      {
        id: 'ping-1',
        title: { pl: '3. Pierwszy ping dociera do bramy', en: '3. The first ping reaches the gateway' },
        protocol: 'ICMP', from: 'PC-BIURO-01', to: 'SW-CORE', transport: 'ICMP',
        src: { ip: '10.10.20.101' }, dst: { ip: '10.10.10.20' },
        app: {
          protocol: 'ICMP',
          summary: { pl: 'ICMP Echo Request → 10.10.10.20 (seq 1)', en: 'ICMP Echo Request → 10.10.10.20 (seq 1)' },
          fields: { Type: '8 (Echo Request)', Code: '0', Identifier: '0x0001', Sequence: '1' },
        },
        simple: { pl: 'Teraz ping rusza. Zwróć uwagę w inspektorze: adres IP celu to serwer FS01, ale adres MAC celu to brama.', en: 'Now the ping sets off. Look at the inspector: the target IP is the FS01 server, but the target MAC is the gateway.' },
        explanation: {
          pl: 'To najważniejsza lekcja tego scenariusza: IP mówi, dokąd paczka ma ostatecznie dojść, a MAC – do kogo trafia w tym jednym odcinku sieci. Ramka idzie do MAC bramy, a w środku jest pakiet IP dla 10.10.10.20.',
          en: 'The key lesson of this scenario: the IP says where the packet must finally arrive, the MAC says who gets it on this one network segment. The frame goes to the gateway\'s MAC, with an IP packet for 10.10.10.20 inside.',
        },
      },
      {
        id: 'arp-fs',
        title: { pl: '4. Brama pyta: kto ma 10.10.10.20?', en: '4. The gateway asks: who has 10.10.10.20?' },
        protocol: 'ARP', from: 'SW-CORE', to: 'FS01', transport: 'ARP', broadcast: true,
        src: { ip: '10.10.10.1' }, dst: { ip: '10.10.10.20' },
        app: {
          protocol: 'ARP',
          summary: { pl: 'ARP Request: kto ma 10.10.10.20? Odpowiedz 10.10.10.1', en: 'ARP Request: who has 10.10.10.20? Tell 10.10.10.1' },
          fields: { Opcode: 'request (1)', 'Sender MAC': CORE_SVI_MAC, 'Sender IP': '10.10.10.1', 'Target MAC': '00:00:00:00:00:00', 'Target IP': '10.10.10.20' },
        },
        simple: { pl: 'Przełącznik główny musi teraz oddać paczkę serwerowi, ale też nie zna jego MAC. Pyta więc wszystkich w sieci serwerów (VLAN 10).', en: 'The core switch now has to hand the packet to the server, but it does not know its MAC either. So it asks everyone in the server network (VLAN 10).' },
        explanation: {
          pl: 'Ten sam mechanizm, tylko w drugim segmencie: SVI Vlan10 (10.10.10.1) pyta o 10.10.10.20. Zapytanie dostają DC01 i FS01. Na wielu przełącznikach i routerach Cisco pakiet, który wywołał zapytanie ARP, jest odrzucany – dlatego pierwszy ping do „zimnej” sieci często kończy się komunikatem „Upłynął limit czasu żądania”.',
          en: 'Same mechanism, second segment: SVI Vlan10 (10.10.10.1) asks for 10.10.10.20. DC01 and FS01 receive the request. On many Cisco switches and routers the packet that triggered the ARP request is dropped – that is why the first ping into a "cold" network often ends with "Request timed out".',
        },
      },
      {
        id: 'arp-fs-r',
        title: { pl: '5. FS01 odpowiada swoim MAC', en: '5. FS01 answers with its MAC' },
        protocol: 'ARP', from: 'FS01', to: 'SW-CORE', transport: 'ARP',
        src: { ip: '10.10.10.20' }, dst: { ip: '10.10.10.1' },
        app: {
          protocol: 'ARP',
          summary: { pl: `ARP Reply: 10.10.10.20 to ${FS01_MAC}`, en: `ARP Reply: 10.10.10.20 is at ${FS01_MAC}` },
          fields: { Opcode: 'reply (2)', 'Sender MAC': FS01_MAC, 'Sender IP': '10.10.10.20', 'Target MAC': CORE_SVI_MAC, 'Target IP': '10.10.10.1' },
        },
        simple: { pl: 'Serwer FS01 odpowiada: „To ja”. Przy okazji sam zapamiętuje MAC bramy, bo był w pytaniu.', en: 'The FS01 server answers: "That\'s me". It also remembers the gateway\'s MAC, because it was in the question.' },
        explanation: {
          pl: 'Zgodnie z RFC 826 odbiorca zapytania ARP od razu zapisuje adres pytającego. Dzięki temu FS01 nie musi pytać o bramę, gdy będzie odpowiadać na ping. DC01 też dostał zapytanie, ale go zignorował, bo nie pytano o jego adres.',
          en: 'Per RFC 826, the target of an ARP request stores the asker\'s address straight away. So FS01 does not need to ask for the gateway when it replies to the ping. DC01 also got the request but ignored it, because nobody asked for its address.',
        },
      },
      {
        id: 'ping-2',
        title: { pl: '6. Kolejny ping przechodzi całą drogę', en: '6. The next ping makes it all the way' },
        protocol: 'ICMP', from: 'PC-BIURO-01', to: 'FS01', transport: 'ICMP',
        src: { ip: '10.10.20.101' }, dst: { ip: '10.10.10.20' },
        app: {
          protocol: 'ICMP',
          summary: { pl: 'ICMP Echo Request → 10.10.10.20 (seq 2)', en: 'ICMP Echo Request → 10.10.10.20 (seq 2)' },
          fields: { Type: '8 (Echo Request)', Code: '0', Identifier: '0x0001', Sequence: '2' },
        },
        simple: { pl: 'Teraz obie strony znają potrzebne adresy MAC. Ping przechodzi przez bramę do serwera bez zatrzymywania się.', en: 'Now both sides know the MAC addresses they need. The ping passes through the gateway to the server without stopping.' },
        explanation: {
          pl: 'Kliknij pakiet na kolejnych łączach: na odcinku w Biurze MAC docelowy to brama, a na odcinku do serwera – FS01, a źródłowy to brama. Adresy IP przez całą drogę się nie zmieniają, za to TTL spada o 1 na przełączniku głównym.',
          en: 'Click the packet on each link: on the Office segment the destination MAC is the gateway, on the server segment it is FS01 and the source is the gateway. The IP addresses never change along the way, but TTL drops by 1 at the core switch.',
        },
      },
      {
        id: 'pong',
        title: { pl: '7. Odpowiedź z FS01', en: '7. The reply from FS01' },
        protocol: 'ICMP', from: 'FS01', to: 'PC-BIURO-01', transport: 'ICMP',
        src: { ip: '10.10.10.20' }, dst: { ip: '10.10.20.101' },
        app: {
          protocol: 'ICMP',
          summary: { pl: 'ICMP Echo Reply ← 10.10.10.20 (seq 2)', en: 'ICMP Echo Reply ← 10.10.10.20 (seq 2)' },
          fields: { Type: '0 (Echo Reply)', Code: '0', Identifier: '0x0001', Sequence: '2' },
        },
        simple: { pl: 'Serwer odpowiada. Joanna widzi „Odpowiedź z 10.10.10.20: bajtów=32 czas<1ms TTL=127”.', en: 'The server replies. Joanna sees "Reply from 10.10.10.20: bytes=32 time<1ms TTL=127".' },
        explanation: {
          pl: 'TTL=127, a nie 128: Windows wysyła z TTL 128, a przełącznik główny po drodze zmniejszył go o 1. Po TTL można więc zgadnąć, ile routerów jest między komputerami.',
          en: 'TTL=127, not 128: Windows sends with TTL 128 and the core switch decreased it by 1 on the way. So the TTL hints how many routers sit between the computers.',
        },
      },
      {
        id: 'arp-prn',
        title: { pl: '8. Dla porównania: drukarka w tej samej sieci', en: '8. For comparison: the printer in the same network' },
        protocol: 'ARP', from: 'PC-BIURO-01', to: 'PRN-BIURO', transport: 'ARP', broadcast: true,
        src: { ip: '10.10.20.101' }, dst: { ip: '10.10.20.250' },
        app: {
          protocol: 'ARP',
          summary: { pl: 'ARP Request: kto ma 10.10.20.250? Odpowiedz 10.10.20.101', en: 'ARP Request: who has 10.10.20.250? Tell 10.10.20.101' },
          fields: { Opcode: 'request (1)', 'Sender MAC': PC1_MAC, 'Sender IP': '10.10.20.101', 'Target MAC': '00:00:00:00:00:00', 'Target IP': '10.10.20.250' },
        },
        simple: { pl: 'Teraz Joanna pinguje drukarkę. Drukarka jest w tej samej sieci co komputer, więc brama nie jest potrzebna – komputer pyta od razu o MAC drukarki.', en: 'Now Joanna pings the printer. The printer is in the same network as the PC, so no gateway is needed – the PC asks for the printer\'s MAC directly.' },
        explanation: {
          pl: '10.10.20.250 należy do 10.10.20.0/24 – ta sama sieć. Komputer pyta przez ARP bezpośrednio o adres drukarki, a nie o bramę. Gdyby ktoś wpisał złą maskę (np. /32 albo /16), komputer źle oceniłby, co jest „w tej samej sieci” – klasyczna przyczyna dziwnych problemów z łącznością.',
          en: '10.10.20.250 is in 10.10.20.0/24 – the same network. The PC asks via ARP for the printer\'s address directly, not for the gateway. If someone set a wrong mask (e.g. /32 or /16), the PC would misjudge what is "in the same network" – a classic cause of odd connectivity problems.',
        },
      },
      {
        id: 'arp-prn-r',
        title: { pl: '9. Drukarka odpowiada – bez udziału bramy', en: '9. The printer answers – no gateway involved' },
        protocol: 'ARP', from: 'PRN-BIURO', to: 'PC-BIURO-01', transport: 'ARP',
        src: { ip: '10.10.20.250' }, dst: { ip: '10.10.20.101' },
        app: {
          protocol: 'ARP',
          summary: { pl: `ARP Reply: 10.10.20.250 to ${PRN_MAC}`, en: `ARP Reply: 10.10.20.250 is at ${PRN_MAC}` },
          fields: { Opcode: 'reply (2)', 'Sender MAC': PRN_MAC, 'Sender IP': '10.10.20.250', 'Target MAC': PC1_MAC, 'Target IP': '10.10.20.101' },
        },
        simple: { pl: 'Drukarka odpowiada wprost do komputera. Ruch nie przechodzi przez przełącznik główny – zostaje w przełączniku Biura.', en: 'The printer answers the PC directly. The traffic does not pass through the core switch – it stays in the Office switch.' },
        explanation: {
          pl: 'W obrębie jednego VLAN-u ramki przełącza SW-BIURO na podstawie tablicy MAC – nie ma routingu ani zmiany TTL. Gdy dwa urządzenia mają ten sam adres IP, odpowiedzą na ARP oba i Windows zgłosi konflikt adresów.',
          en: 'Inside one VLAN, SW-BIURO switches frames using its MAC table – no routing and no TTL change. When two devices share an IP address, both answer the ARP and Windows reports an address conflict.',
        },
      },
    ],
  },
];
