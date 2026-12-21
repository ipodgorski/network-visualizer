/**
 * Objaśnienia poleceń po polsku (i angielsku) – pokazywane w trybie nauki pod wynikiem polecenia
 * oraz przez polecenie `explain <polecenie>` / `wyjaśnij <polecenie>`.
 */
import type { LocalizedText } from '../types';

const t = (pl: string, en: string): LocalizedText => ({ pl, en });

export const CMD_HELP: Record<string, LocalizedText> = {
  ipconfig: t('Pokazuje adres IP, maskę, bramę i DNS karty sieciowej. /all – więcej szczegółów, /renew – poproś DHCP o nowy adres, /flushdns – wyczyść pamięć DNS.', 'Shows the IP address, mask, gateway and DNS. /all – more detail, /renew – ask DHCP for a new address, /flushdns – clear the DNS cache.'),
  ping: t('Sprawdza, czy adres odpowiada. Odpowiedź = urządzenie żyje i droga do niego działa.', 'Checks whether an address answers. A reply = the device is alive and the path works.'),
  nslookup: t('Pyta serwer DNS o adres IP dla nazwy. Błąd = DNS nie zna nazwy albo jest nieosiągalny.', 'Asks DNS for the IP of a name. An error = DNS does not know the name or cannot be reached.'),
  tracert: t('Pokazuje kolejne routery na drodze do celu. Gdzie się urywa, tam jest problem.', 'Shows each router on the way to the target. Where it stops, there is the problem.'),
  whoami: t('Pokazuje, jako kto jesteś zalogowany (DOMENA\\login).', 'Shows who you are signed in as (DOMAIN\\login).'),
  hostname: t('Pokazuje nazwę komputera.', 'Shows the computer name.'),
  gpresult: t('Pokazuje, które zasady grupy (GPO) dotarły do komputera i użytkownika.', 'Shows which Group Policies (GPO) reached the computer and the user.'),
  gpupdate: t('Wymusza ponowne pobranie zasad grupy (GPO) z kontrolera domeny.', 'Forces Group Policy (GPO) to be refreshed from the domain controller.'),
  'net use': t('Pokazuje (albo mapuje) dyski sieciowe, np. K: → \\\\FS01\\Ksiegowosc.', 'Shows (or maps) network drives, e.g. K: → \\\\FS01\\Ksiegowosc.'),
  'net user': t('Pokazuje informacje o koncie: aktywne, wygaśnięcie hasła, grupy.', 'Shows account details: active, password expiry, groups.'),
  net: t('Rodzina starszych poleceń Windows: net use (dyski), net user (konta), net accounts (zasady haseł).', 'A family of older Windows commands: net use (drives), net user (accounts), net accounts (password policy).'),
  klist: t('Pokazuje bilety Kerberos – dowód, że domena potwierdziła Twoją tożsamość.', 'Shows Kerberos tickets – proof the domain has confirmed your identity.'),
  arp: t('Tabela ARP: które adresy IP w tej samej sieci mają jakie adresy MAC. Pusta brama = brak łączności lokalnej.', 'The ARP table: which IPs on the local network map to which MACs. No gateway entry = no local connectivity.'),
  netstat: t('Lista połączeń sieciowych komputera i portów, na których słucha.', 'Lists the computer\'s network connections and listening ports.'),
  'test-netconnection': t('Nowoczesny ping: sprawdza adres, a z -Port także konkretną usługę (np. 445 = udostępnianie plików, 3389 = pulpit zdalny).', 'A modern ping: checks an address, and with -Port a specific service (e.g. 445 = file sharing, 3389 = remote desktop).'),
  'get-winevent': t('Czyta dziennik zdarzeń Windows – błędy i ostrzeżenia z systemu i usług.', 'Reads the Windows event log – errors and warnings from the system and services.'),
  'get-eventlog': t('Starsze polecenie do czytania dziennika zdarzeń (System, Application).', 'An older command for reading the event log (System, Application).'),
  dsregcmd: t('dsregcmd /status: czy komputer jest w domenie i w Entra ID (AzureAdJoined, DomainJoined) i czy użytkownik ma token PRT do logowania bez hasła w Microsoft 365.', 'dsregcmd /status: whether the PC is in the domain and Entra ID (AzureAdJoined, DomainJoined) and whether the user has a PRT for password-free Microsoft 365 sign-in.'),
  'manage-bde': t('BitLocker z wiersza poleceń: -status pokazuje, czy dysk jest zaszyfrowany, a -protectors -get – identyfikator klucza odzyskiwania (pasuje do tego z portalu).', 'BitLocker from the command line: -status shows whether the disk is encrypted, -protectors -get shows the recovery key ID (matches the one in the portal).'),
  nltest: t('Test domeny: /sc_verify sprawdza relację zaufania komputera z domeną, /dsgetdc – czy komputer znajduje kontroler domeny.', 'Domain test: /sc_verify checks the computer\'s trust with the domain, /dsgetdc checks whether the PC finds a domain controller.'),
  w32tm: t('Czas systemu: /query /status pokazuje źródło czasu i ostatnią synchronizację, /stripchart – różnicę zegara względem DC01, /resync – wymusza synchronizację. Kerberos toleruje 5 minut różnicy.', 'System time: /query /status shows the time source and last sync, /stripchart the clock difference from DC01, /resync forces a sync. Kerberos allows 5 minutes of difference.'),
  tasklist: t('Lista działających programów (jak Menedżer zadań). /v dodaje kolumnę Status – „Not Responding” = program zawieszony.', 'Lists running programs (like Task Manager). /v adds a Status column – "Not Responding" = a hung program.'),
  taskkill: t('Kończy program: /im nazwa.exe albo /pid numer. Zawieszony program wymaga /f (na siłę). Niezapisane dane w tym programie przepadną.', 'Ends a program: /im name.exe or /pid number. A hung program needs /f (force). Unsaved data in that program is lost.'),
  'get-aduser': t('Pokazuje konto w Active Directory. Z -Properties * widać m.in. LockedOut (zablokowane), Enabled (włączone), PasswordExpired.', 'Shows an Active Directory account. With -Properties * you see LockedOut, Enabled, PasswordExpired and more.'),
  'get-adprincipalgroupmembership': t('Lista grup, do których należy konto – stąd biorą się uprawnienia.', 'Lists the groups an account belongs to – that is where permissions come from.'),
  'get-adgroupmember': t('Lista członków grupy.', 'Lists the members of a group.'),
  'search-adaccount': t('Szuka kont w określonym stanie, np. -LockedOut (zablokowane) albo -AccountDisabled (wyłączone).', 'Finds accounts in a state, e.g. -LockedOut or -AccountDisabled.'),
  'get-adcomputer': t('Pokazuje konto komputera w AD (komputery też mają konta i hasła).', 'Shows a computer account in AD (computers have accounts and passwords too).'),
  'get-service': t('Pokazuje usługi i czy działają (Running) czy są zatrzymane (Stopped). -ComputerName – na innym komputerze.', 'Shows services and whether they are Running or Stopped. -ComputerName – on another computer.'),
  'start-service': t('Uruchamia zatrzymaną usługę.', 'Starts a stopped service.'),
  'restart-service': t('Zatrzymuje i ponownie uruchamia usługę – często pomaga przy „zawieszonej” usłudze.', 'Stops and starts a service again – often helps with a "hung" service.'),
  'test-computersecurechannel': t('Sprawdza relację zaufania komputera z domeną. -Repair – naprawia ją.', 'Checks the computer\'s trust with the domain. -Repair – fixes it.'),
  'get-volume': t('Pokazuje dyski i wolne miejsce.', 'Shows drives and free space.'),
  'get-psdrive': t('Pokazuje dyski (także sieciowe) i ich zajętość.', 'Shows drives (network ones too) and their usage.'),
  'get-printer': t('Lista drukarek i ich stan.', 'Lists printers and their state.'),
  'unlock-adaccount': t('Odblokowuje konto zablokowane po złych hasłach. Hasło zostaje bez zmian.', 'Unlocks an account locked by bad passwords. The password stays the same.'),
  'enable-adaccount': t('Włącza wyłączone konto.', 'Enables a disabled account.'),
  'disable-adaccount': t('Wyłącza konto (np. odejście pracownika). Dane zostają, logowanie nie działa.', 'Disables an account (e.g. a leaver). Data stays, sign-in stops.'),
  'remove-aduser': t('Usuwa konto – nieodwracalnie. Zwykle najpierw się wyłącza, a usuwa po czasie.', 'Deletes an account – irreversibly. Usually you disable first and delete later.'),
  'set-adaccountpassword': t('Ustawia nowe hasło (-Reset). Potem wymuś zmianę przy logowaniu.', 'Sets a new password (-Reset). Then require a change at logon.'),
  'set-aduser': t('Zmienia ustawienia konta, np. -ChangePasswordAtLogon $true (zmiana hasła przy logowaniu).', 'Changes account settings, e.g. -ChangePasswordAtLogon $true.'),
  'add-adgroupmember': t('Dodaje osobę do grupy – daje jej uprawnienia tej grupy.', 'Adds a person to a group – gives them the group\'s permissions.'),
  'remove-adgroupmember': t('Usuwa osobę z grupy.', 'Removes a person from a group.'),
  'move-adobject': t('Przenosi konto do innej jednostki (OU) – zmienia, jakie zasady GPO je obejmują.', 'Moves an account to another OU – changes which GPOs apply.'),
  'new-aduser': t('Tworzy nowe konto. -Path wskazuje OU działu.', 'Creates a new account. -Path points to the department OU.'),
  'set-dnsclientserveraddress': t('Ustawia serwery DNS karty sieciowej (-ResetServerAddresses = z DHCP).', 'Sets the network card\'s DNS servers (-ResetServerAddresses = from DHCP).'),
  netsh: t('Starsze, ale wciąż popularne polecenie do ustawień karty sieciowej: DNS (set dns … static IP | dhcp), adres (set address … dhcp) i podgląd (show config).', 'An older but still popular command for network card settings: DNS (set dns … static IP | dhcp), address (set address … dhcp) and a view (show config).'),
  'set-netipinterface': t('Zmienia ustawienia karty, np. -Dhcp Enabled = adres automatycznie.', 'Changes interface settings, e.g. -Dhcp Enabled = automatic address.'),
  'new-netipaddress': t('Ustawia ręczny (statyczny) adres IP.', 'Sets a manual (static) IP address.'),
  'restart-computer': t('Uruchamia komputer ponownie (zdalnie z -ComputerName).', 'Restarts a computer (remotely with -ComputerName).'),
  'remove-item': t('Usuwa pliki lub foldery. Ostrożnie – nie ma kosza.', 'Deletes files or folders. Careful – there is no recycle bin.'),
  robocopy: t('Kopiuje (albo z /MOVE przenosi) pliki – np. na serwer.', 'Copies (or with /MOVE moves) files – e.g. to a server.'),
  cleanmgr: t('Oczyszczanie dysku: pliki tymczasowe, kosz, stare aktualizacje.', 'Disk Cleanup: temp files, recycle bin, old updates.'),
  'add-localgroupmember': t('Dodaje osobę do grupy lokalnej komputera (np. Administratorzy).', 'Adds someone to a local group (e.g. Administrators).'),
  'grant-smbshareaccess': t('Nadaje uprawnienia do udziału sieciowego.', 'Grants permissions on a network share.'),
  'new-gplink': t('Podpina zasadę GPO do jednostki (OU). Od tej chwili działa na wszystkich użytkownikach albo komputerach w tej OU.', 'Links a GPO to an OU. From now on it applies to all users or computers in that OU.'),
  'remove-gplink': t('Odpina zasadę GPO od jednostki (OU). Sama zasada zostaje, przestaje tylko działać w tej OU.', 'Unlinks a GPO from an OU. The GPO stays, it just stops applying there.'),
  'get-gpinheritance': t('Pokazuje, które zasady GPO działają w danej OU: podpięte wprost (GpoLinks) i odziedziczone z domeny (InheritedGpoLinks).', 'Shows which GPOs apply in an OU: linked directly (GpoLinks) and inherited from the domain (InheritedGpoLinks).'),
  'get-gpo': t('Pokazuje zasady grupy w domenie (-All) albo jedną zasadę (-Name) i gdzie jest podpięta.', 'Shows the domain GPOs (-All) or one GPO (-Name) and where it is linked.'),
  'add-computer': t('Dołącza komputer do domeny.', 'Joins a computer to the domain.'),
  'remove-computer': t('Odłącza komputer od domeny.', 'Removes a computer from the domain.'),
  'get-addefaultdomainpasswordpolicy': t('Pokazuje zasady haseł całej domeny: minimalną długość, złożoność i po ilu błędnych hasłach konto się blokuje (LockoutThreshold, 0 = nigdy).', 'Shows the domain password policy: minimum length, complexity and after how many wrong passwords an account locks (LockoutThreshold, 0 = never).'),
  'net accounts': t('Starszy sposób, żeby zobaczyć zasady haseł i blokady kont (Lockout threshold: Never = konta nigdy się nie blokują).', 'An older way to see the password and lockout policy (Lockout threshold: Never = accounts never lock).'),
  'get-gporeport': t('Raport zasady grupy: gdzie jest podpięta i co dokładnie ustawia (część komputera i użytkownika).', 'A Group Policy report: where it is linked and exactly what it sets (computer and user part).'),
  'get-printjob': t('Pokazuje zadania w kolejce drukarki. Z -ComputerName FS01 – wspólną kolejkę na serwerze wydruku.', 'Shows jobs in a printer queue. With -ComputerName FS01 – the shared queue on the print server.'),
  'remove-printjob': t('Usuwa jedno zadanie z kolejki (numer z Get-PrintJob). Uwaga: usuwasz czyjś wydruk.', 'Deletes one job from the queue (number from Get-PrintJob). Careful: you delete someone\'s print.'),
  'set-addefaultdomainpasswordpolicy': t('Zmienia zasady haseł całej domeny, np. po ilu błędnych próbach konto się blokuje. Zmiana dotyczy wszystkich, więc robi ją administrator, nie Help Desk.', 'Changes the password policy of the whole domain, e.g. after how many bad attempts an account locks. It affects everyone, so an administrator does it, not the Help Desk.'),
  pnputil: t('Zarządza sterownikami urządzeń.', 'Manages device drivers.'),
  ssh: t('Łączy się z urządzeniem sieciowym (switch, router), żeby wydawać mu polecenia.', 'Connects to a network device (switch, router) to give it commands.'),
  'show ip interface brief': t('Interfejsy routera/switcha: adres IP i czy działają (up/down).', 'Router/switch interfaces: IP address and whether they are up or down.'),
  'show interfaces status': t('Porty switcha: podłączone czy nie, VLAN, prędkość, err-disabled.', 'Switch ports: connected or not, VLAN, speed, err-disabled.'),
  'show vlan brief': t('Lista VLAN-ów i portów, które do nich należą.', 'Lists VLANs and the ports in each.'),
  'show mac address-table': t('Które urządzenie (MAC) jest na którym porcie.', 'Which device (MAC) is on which port.'),
  'show running-config': t('Bieżąca konfiguracja urządzenia.', 'The device\'s current configuration.'),
  'show interfaces trunk': t('Porty trunk i VLAN-y, które przez nie przechodzą.', 'Trunk ports and the VLANs allowed across them.'),
  show: t('Polecenia „show” tylko wyświetlają stan urządzenia – niczego nie zmieniają.', '"show" commands only display device state – they change nothing.'),
  'configure terminal': t('Wejście w tryb konfiguracji. Od teraz polecenia zmieniają ustawienia.', 'Enters configuration mode. From now on commands change settings.'),
  interface: t('Wybiera port do konfiguracji, np. interface Gi1/0/2.', 'Selects a port to configure, e.g. interface Gi1/0/2.'),
  'switchport access vlan': t('Przypisuje port do VLAN-u (do sieci działu).', 'Puts the port in a VLAN (the department network).'),
  'no shutdown': t('Włącza port (także po err-disabled, razem z wcześniejszym shutdown).', 'Enables the port (also after err-disabled, together with a prior shutdown).'),
  shutdown: t('Wyłącza port.', 'Disables the port.'),
  'ip helper-address': t('Przekazuje prośby DHCP z sieci działu do serwera DHCP w innej sieci.', 'Relays DHCP requests from the department network to a DHCP server in another network.'),
  end: t('Wychodzi z trybu konfiguracji. Zostajesz na przełączniku.', 'Leaves configuration mode. You stay on the switch.'),
  exit: t('Zamyka połączenie z przełącznikiem i wraca do PowerShella.', 'Closes the switch connection and returns to PowerShell.'),
  write: t('Zapisuje konfigurację, żeby przetrwała restart.', 'Saves the configuration so it survives a reboot.'),
};

/** Objaśnienie polecenia: najpierw najdłuższe dopasowanie (np. „show ip interface brief”, potem „show”). */
export function helpFor(line: string): LocalizedText | undefined {
  const toks = line.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (toks[0] === 'do') toks.shift();
  for (let n = Math.min(4, toks.length); n >= 1; n--) {
    const key = toks.slice(0, n).join(' ');
    if (CMD_HELP[key]) return CMD_HELP[key];
  }
  // Skróty IOS: sh ip int br, conf t
  const ios: Record<string, string> = { 'sh ip int br': 'show ip interface brief', 'sh int status': 'show interfaces status', 'sh vlan br': 'show vlan brief', 'conf t': 'configure terminal', 'sh run': 'show running-config' };
  for (const [k, v] of Object.entries(ios)) if (toks.join(' ').startsWith(k)) return CMD_HELP[v];
  return undefined;
}
