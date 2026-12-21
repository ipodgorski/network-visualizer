# Wizualizator sieci firmowej z Active Directory

Interaktywna, animowana mapa sieci małej firmy: cztery działy (Biuro, Księgowość, IT, Sprzedaż) po trzy komputery, serwer **Active Directory** (DC01), serwer plików (FS01), router z firewallem i VPN, Wi-Fi dla pracowników i osobne dla gości, a nad tym chmura Microsoft 365 i pracownik zdalny łączący się z domu przez VPN. Animacje pokazują prostym językiem, co dzieje się w sieci, gdy pracownik włącza komputer, loguje się do domeny, otwiera folder działu albo wchodzi na stronę. Szczegóły techniczne (DHCP, DNS, Kerberos, LDAP, SMB, NAT, ACL, ARP, 802.1X/RADIUS) są pod ręką po rozwinięciu. W trybie **Help Desk** rozwiązujesz realistyczne zgłoszenia jak na prawdziwym stanowisku: rozmowa z użytkownikiem, diagnoza, naprawa w terminalu, na pulpicie Windows, w konsoli AD albo w portalu Microsoft 365, notatka i zamknięcie sprawy.

Projekt portfolio na stanowisko **Help Desk / IT Support**. Topologia i konfiguracje odwzorowują moje laboratorium: sieć z Cisco Packet Tracer oraz Windows Server 2022 z AD DS, DNS, DHCP, GPO i udziałami plików.

> 🇬🇧 *Interactive, animated map of a small corporate network with Active Directory: step-by-step packet flows, a packet inspector, load and failure simulation, and a Help Desk simulator with 58 randomly drawn tickets, a simulated terminal, a Windows desktop, an AD console and a Microsoft 365 admin portal. The UI has a PL/EN switch. A short English summary is at the end.*

**Demo:** `https://ipodgorski.github.io/network-visualizer/` *(po włączeniu GitHub Pages)*

![Scenariusz DHCP DORA](docs/dhcp-dora.gif)

## Funkcje

| | |
|---|---|
| **Ekran startowy** | Przy pierwszej wizycie mówi w kilka sekund, co to za aplikacja, i daje dwie drogi: obejrzeć sieć albo zacząć dzień na Help Desku. Wraca po kliknięciu logo. |
| **Mapa sieci** | Internet → router z firewallem → przełącznik główny (L3) → przełączniki działów → komputery. Każdy dział w swoim VLAN-ie, pod każdym komputerem login zalogowanej osoby z AD. Jeden punkt dostępowy nadaje dwie sieci Wi-Fi (pracownicy i goście, każda w swoim VLAN-ie). Nad siecią firmy: chmura Microsoft 365 i laptop w domu z tunelem VPN do R1 (po kliknięciu opis prostym językiem i typowe zgłoszenia). Ruch w tle, zoom i przesuwanie (także pinch). Na telefonie w pionie mapa przechodzi w układ pionowy. |
| **Active Directory** | Okno, które prostym językiem tłumaczy, czym jest AD i gdzie jest na mapie. Działy (OU), pracownicy z ich komputerami (klik pokazuje komputer na mapie), grupy, foldery na FS01 i zasady GPO. Panel każdego komputera pokazuje też jego stronę AD. |
| **Panel urządzenia** | Interfejsy, VLAN-y, adresy, usługi, użytkownicy i GPO z AD. Fragmenty konfiguracji (Cisco IOS, PowerShell) z przyciskiem „Kopiuj”. |
| **Scenariusze** | Przydział adresu (DHCP DORA z relay i sondą ARP), logowanie do domeny (DNS SRV → Kerberos → LDAP → GPO przez SMB), otwarcie `\\FS01\Ksiegowosc`, internet przez NAT/PAT, blokada gościa przez ACL, wydruk przez serwer wydruku (RPC → kolejka → RAW 9100, SNMP), blokada konta po 5 złych hasłach i odblokowanie w ADUC, logowanie do Wi-Fi firmowego (802.1X: EAPOL, RADIUS do NPS, 4-way handshake) i ARP (brama, „pierwszy ping ginie”, TTL). Każdy krok ma prosty opis, a pod nim rozwijane „Szczegóły techniczne”. Play / Pauza / Krok / Wstecz / prędkość 0,5–2×. |
| **Inspektor pakietów** | „Mini Wireshark”: Ethernet (MAC zmienia się na każdym skoku L3), 802.1Q tylko na trunkach, IP z TTL, TCP/UDP, pola protokołu, tabela translacji NAT. |
| **Obciążenie i awarie** | Suwaki ruchu (użytkownicy, backup, aktualizacje, wideo), kolorowanie łączy wg wykorzystania, wykrywanie wąskich gardeł. Tryb awarii: wyłącz łącze lub urządzenie i zobacz, kto traci dostęp do czego. |
| **Tryb Help Desk** | 58 zgłoszeń w 8 kategoriach: konta i AD, sieć, sprzęt, drukarki, oprogramowanie, bezpieczeństwo, Microsoft 365 (MFA, licencje, skrzynki współdzielone, Teams, OneDrive) i praca zdalna (VPN, BitLocker). Są też incydenty bezpieczeństwa (ransomware, zgubiony laptop, „bombardowanie” MFA, znaleziony pendrive) i problemy z czasem w domenie. Wiele zgłoszeń ma kilka możliwych przyczyn, a osoba i dział zgłaszającego są losowane. Zgłoszenia już rozwiązane trafiają się rzadziej, a te kończące się samą decyzją – rzadziej niż praca w narzędziach. Zgłoszenia administracyjne (drukarka z GPO, audyt Domain Admins, blokada kont, uprawnienia Help Desku, blokada USB) rozwiązuje się tylko w PowerShellu, konsoli AD i zasadach grupy. |
| **Prawdziwe narzędzia** | Naprawiasz tam, gdzie w pracy: **terminal** (PowerShell/CMD/RSAT i `ssh` na switche Cisco, m.in. `Get-ADUser`, `Unlock-ADAccount`, `Test-NetConnection -Port`, `net user /domain`, `arp -a`, `netstat`, `Get-EventLog`, `nltest`, `w32tm`, `dsregcmd`, `manage-bde`, `tasklist`/`taskkill`, `gpresult`, `Get-GPInheritance`, `Get-GPOReport`, `New-GPLink`, `Get-ADDefaultDomainPasswordPolicy`, `net accounts`, `Get-PrintJob`), **pulpit Windows** użytkownika (ustawienia IP i DNS, ekran, prywatność kamery, Windows Update, Menedżer zadań, Teams, OneDrive, **Podgląd zdarzeń**, **Połączenia sieciowe** z klasycznym oknem IPv4, **Usługi**, **Menedżer urządzeń**, kolejka wydruku, okno „Uruchom” z `ncpa.cpl`/`services.msc`/`devmgmt.msc`), **Użytkownicy i komputery AD** (drzewo OU, właściwości konta, menu kontekstowe, odblokowanie, reset hasła, grupy, nowe konto) z **zarządzaniem zasadami grupy** (podpinanie GPO, dziedziczenie, edytor ustawień) i **portal Microsoft 365** (blokada logowania, licencje, MFA, reguły skrzynki, urządzenia Intune i klucze BitLocker). Każda zmiana jest sprawdzana przez symulator. |
| **Jak w prawdziwej pracy** | Najpierw diagnoza, potem naprawa. Weryfikacja tożsamości przed resetem hasła (zdarzają się oszuści). Eskalacja do II linii, dostawcy, bezpieczeństwa albo właściciela danych, gdy sprawa nie jest dla I linii. Notatka w zgłoszeniu (objaw, co sprawdziłem, przyczyna, rozwiązanie) wchodzi do oceny. Baza wiedzy z 37 artykułami i słowniczkiem. |
| **Symulator dnia pracy** | Dwa tryby: **Nauka** (bez zegara i presji czasu) i **Dzień pracy** (zegar 8:00–16:00, zgłoszenia przychodzą same, terminy SLA zależne od priorytetu, telefony w trakcie pracy, pauza). **Rozmowa** z użytkownikiem: powitanie, pytania, ponaglenia, pasek cierpliwości i ocena zadowolenia (1–5★). Każdy pracownik ma swój charakter, a jego „teorie” o przyczynie bywają mylące. |
| **Nauka** | Tryb **Przewodnik** prowadzi krok po kroku: mówi, co teraz sprawdzić i po co, podaje komendę do wpisania, objaśnia każdą jej część i podpowiada, na co patrzeć w wyniku. Podpowiedzi są darmowe. Komendę użytą już w kilku zgłoszeniach najpierw każe sobie przypomnieć. **Nauka na błędach**: zła zmiana naprawdę zostaje w systemie, użytkownik mówi, co się popsuło, a ocena przychodzi dopiero po jego próbie. Samouczek krok po kroku, trzy poziomy trudności (kolejny odblokowuje się po 5 rozwiązanych zgłoszeniach), objaśnienia poleceń po polsku w terminalu (`wyjaśnij ipconfig`), wzorcowa ścieżka diagnozy i lekcja po każdym zgłoszeniu. **Moje postępy**: historia, średnie, trend i wyniki według kategorii, z zapisem do pliku JSON i wczytaniem na innym komputerze. |
| **O projekcie** | Opis, technologie, linki do repozytorium, CV i kontaktu. |

Dodatkowo: ciemny motyw, przełącznik PL/EN, obsługa `prefers-reduced-motion`, nawigacja klawiaturą po urządzeniach.

## Zrzuty ekranu

| Ekran startowy | Mapa |
|---|---|
| ![Ekran startowy](docs/ekran-startowy.jpg) | ![Mapa](docs/mapa.jpg) |
| **Praca zdalna przez VPN** | **Active Directory** |
| ![Praca zdalna](docs/praca-zdalna-vpn.jpg) | ![Active Directory](docs/active-directory.jpg) |
| **Komputer i jego konto w AD** | **Inspektor pakietów (NAT)** |
| ![Panel komputera](docs/panel-komputera.jpg) | ![Inspektor](docs/inspektor-pakietow.jpg) |
| **Logowanie do Wi-Fi: RADIUS do NPS (802.1X)** | |
| ![Wi-Fi 802.1X](docs/wifi-8021x.jpg) | |
| **Blokada ACL dla gości** | **Router: firewall i VPN** |
| ![ACL](docs/acl-goscie.jpg) | ![Panel](docs/panel-urzadzenia.jpg) |
| **Obciążenie łączy** | **Tryb awarii** |
| ![Obciążenie](docs/obciazenie.jpg) | ![Awaria](docs/tryb-awarii.jpg) |
| **Help Desk: zgłoszenia i poziomy** | **Help Desk: samouczek** |
| ![Zgłoszenia](docs/helpdesk-zgloszenia.jpg) | ![Samouczek](docs/helpdesk-samouczek.jpg) |
| **Terminal: konto zablokowane** | **Konsola AD z akcjami** |
| ![Terminal](docs/helpdesk-terminal.jpg) | ![Konsola AD](docs/helpdesk-konsola-ad.jpg) |
| **Portal Microsoft 365 (MFA)** | **Podgląd zdarzeń: awaria RAID na FS01** |
| ![Portal M365](docs/helpdesk-portal-m365.jpg) | ![Podgląd zdarzeń](docs/helpdesk-podglad-zdarzen.jpg) |
| **Pulpit użytkownika: Windows Update** | **Dzień pracy: kolejka i terminy** |
| ![Pulpit](docs/helpdesk-pulpit.jpg) | ![Dzień pracy](docs/helpdesk-dzien-pracy.jpg) |
| **Podsumowanie z notatką** | |
| ![Podsumowanie](docs/helpdesk-podsumowanie.jpg) | |

<img src="docs/telefon.jpg" alt="Widok na telefonie" width="260">

## Sieć w skrócie

| VLAN | Nazwa | Podsieć | Brama (SVI na SW-CORE) |
|---|---|---|---|
| 10 | Serwery | 10.10.10.0/24 | 10.10.10.1 |
| 20 | Biuro | 10.10.20.0/24 | 10.10.20.1 |
| 30 | Księgowość | 10.10.30.0/24 | 10.10.30.1 |
| 40 | Goście Wi-Fi | 10.10.40.0/24 | 10.10.40.1 (ACL `GOSCIE-IN`) |
| 50 | IT | 10.10.50.0/24 | 10.10.50.1 |
| 60 | Sprzedaż | 10.10.60.0/24 | 10.10.60.1 |
| 70 | Wi-Fi firmowe | 10.10.70.0/24 | 10.10.70.1 |
| 99 | Zarządzanie | 10.10.99.0/24 | 10.10.99.1 |

- **R1**: NAT/PAT (overload) na `203.0.113.10` (adres z puli dokumentacyjnej), trasa domyślna do ISP, firewall strefowy (z internetu wchodzą tylko odpowiedzi) i VPN IKEv2 dla pracy zdalnej (pula `10.10.80.0/24`, split tunneling, logowanie kontem z AD przez NPS + MFA).
- **SW-CORE**: switch L3, routing między VLAN-ami, `ip helper-address 10.10.10.10` dla VLAN-ów klienckich.
- **AP-01**: dwa SSID na jednym punkcie dostępowym: `Firma` (WPA2-Enterprise, login z AD przez RADIUS/NPS na DC01) → VLAN 70 i `Firma-Goscie` (hasło) → VLAN 40. Do SW-CORE idzie trunkiem z VLAN-ami 40 i 70.
- **DC01**: AD DS, DNS, DHCP, NPS (RADIUS). Każdy dział to osobne OU z własną grupą (`GG_Biuro`, `GG_Ksiegowosc`, `GG_IT`, `GG_Sprzedaz`).
- **FS01**: folder każdego działu, dostęp tylko dla grupy tego działu.
- Goście mają tylko DHCP i Internet: ACL blokuje ruch do `10.10.0.0/16`.

## Uruchomienie

Wymagany Node.js 20.19+ lub 22.12+ (testowane na 22).

```bash
npm install
npm run dev        # serwer deweloperski: http://localhost:5173
npm test           # testy silnika, danych i interfejsu (Vitest + Testing Library)
npm run lint       # oxlint
npm run build      # typecheck + build produkcyjny do dist/
npm run preview    # podgląd buildu
```

### Publikacja na GitHub Pages

Workflow `.github/workflows/deploy.yml` przy każdym pushu do `main` uruchamia linter i testy, buduje i publikuje stronę.

1. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
2. Na darmowym planie GitHub Pages działa tylko dla repozytoriów publicznych.
3. Build dla Pages ustawia `GITHUB_PAGES=1`, a `vite.config.ts` przełącza `base` na `/network-visualizer/`. Jeśli zmienisz nazwę repozytorium, zmień też `base`.

## Jak podmienić dane

Cała logika jest oddzielona od danych, więc sieć, scenariusze i zgłoszenia zmieniasz bez dotykania komponentów.

| Plik | Co zawiera |
|---|---|
| `src/data/topology.ts` | Urządzenia, interfejsy (access/trunk/routed/SVI), adresacja, łącza, VLAN-y, ACL, trasy. `layout` to pozycja na mapie, `layout.portrait` – pozycja w układzie pionowym. |
| `src/data/activeDirectory.ts` | OU, użytkownicy, grupy, GPO, udziały. |
| `src/data/configs.ts` | Fragmenty konfiguracji pokazywane w panelach. |
| `src/data/scenarios.ts`, `scenariosMore.ts` | Scenariusze: kroki `from → to`, protokół, porty, pola, opis PL/EN, skutki (np. przydzielenie IP). Silnik sam wyznacza trasę, VLAN-y, MAC, TTL, NAT i ACL. |
| `src/data/loadProfiles.ts` | Profile ruchu do symulacji obciążenia. |
| `src/data/tickets.ts`, `ticketsMore.ts`, `ticketsCloud.ts`, `ticketsExtra.ts`, `ticketsSecurity.ts` | Zgłoszenia Help Desk (pytania, sprawdzenia, lekcje): warianty przyczyny (lista „awarii”), podpowiedzi, możliwe naprawy (akcje w narzędziach) z informacją zwrotną, eskalacja, scenariusz weryfikacji. `ticketMeta.ts`: poziom, losowanie osoby, artykuły z bazy wiedzy. |
| `src/data/kb.ts`, `cmdHelp.ts` | Baza wiedzy, słowniczek i objaśnienia poleceń. |
| `src/data/callers.ts`, `quickCalls.ts` | Charaktery rozmówców i krótkie telefony w trakcie dnia pracy. |
| `src/i18n/pl.ts`, `en.ts`, `src/i18n/ui/*` | Teksty interfejsu (test pilnuje, żeby PL i EN miały te same klucze). |

Awarie (`Fault` w `src/types`) są nakładane na bazową topologię przez `deriveTopology`, więc ten sam mechanizm obsługuje tryb awarii, zgłoszenia Help Desk i scenariusze.

## Struktura

```
src/
  data/        topologia, AD, konfiguracje, scenariusze, zgłoszenia (tylko dane)
  engine/      czysty TypeScript, bez Reacta: trasy, VLAN-y, budowa pakietów,
               NAT, ACL, obciążenie, osiągalność, diagnostyka, terminal (Windows + IOS),
               stan pulpitu Windows i Microsoft 365, dziennik zdarzeń, akcje naprawcze
  state/       stan aplikacji (Zustand): UI, scenariusze, symulacja, Help Desk
  anim/        animator pakietów na SVG (requestAnimationFrame), ruch w tle
  components/  mapa, panele, odtwarzacz scenariuszy, inspektor, Help Desk
  i18n/        słowniki PL/EN (ui/ – teksty komponentów)
```

## Technologie

React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, lucide-react, SVG + `requestAnimationFrame`, Zustand, Vitest + Testing Library (jsdom), oxlint. Bez backendu: to statyczna strona. Help Desk ładuje się osobno (React.lazy) przy pierwszym wejściu w ten tryb.

## Uproszczenia

Merytoryka sieciowa ma być poprawna, ale to wizualizacja, nie emulator. Świadome uproszczenia są oznaczone w kodzie komentarzem `// UPROSZCZENIE:`. Najważniejsze:

- Trasa to jedyna ścieżka w drzewie; bez STP i tablic routingu hop po hopie.
- Model obciążenia pokazuje ruch żądany, bez TCP i kolejkowania.
- PAT zawsze zachowuje port źródłowy; adres APIPA jest wyliczany z MAC, a nie losowany.
- AP działa jako most L2; łącze Wi-Fi jest traktowane jak kabel o realnej przepustowości.
- Chmura Microsoft 365 i laptop w domu są na mapie poglądowo: pakiety silnika kończą trasę na „Internet / ISP”, a ruch do chmury i w tunelu VPN pokazuje animacja linii.
- Terminal działa w kontekście użytkownika z doinstalowanym RSAT; `ssh` i polecenia `Get-AD…` uruchamiane są „ze stacji technika”.
- Na telefonie tryb Help Desk pokazuje jedną rzecz naraz: zgłoszenie, narzędzia albo mapę (dolny pasek).
- Dziennik zdarzeń ma tylko kilka wpisów wyliczonych z bieżącej awarii; identyfikatory i treści odpowiadają prawdziwym (np. 4740, 5719, 3210).
- Portal Microsoft 365 i Intune to uproszczony model stanu kont i urządzeń, bez prawdziwej chmury.
- Zmiana w narzędziu, która nie naprawia zgłoszenia, jest tylko zapisywana (i liczona w ocenie), ale nie zmienia stanu sieci.

---

## English summary

An interactive, animated visualizer of a small company network with Active Directory (`firma.local`): four departments with three PCs each, a domain controller, a file server, a router with a firewall and VPN, staff and guest Wi-Fi on one access point, and above it the Microsoft 365 cloud and a remote worker connecting over VPN. Built as a Help Desk / IT Support portfolio project. Every step is explained in plain language first, with technical details one click away. Features: a layered SVG network map with VLAN zones and animated packets; an Active Directory window (departments, people, PCs, groups, folders, GPOs); device panels with Cisco IOS and PowerShell snippets; step-by-step scenarios (DHCP DORA, domain logon with Kerberos, SMB share access, Internet via NAT/PAT, guest ACL block, printing via a print server, account lockout and unlock, 802.1X Wi-Fi sign-in with RADIUS, ARP and the default gateway); a packet inspector; link load and failure simulation; and a Help Desk simulator with 58 tickets in 8 categories (AD, network, hardware, printers, software, security, Microsoft 365, remote work). You fix problems where you would at work: a simulated Windows/IOS terminal (including `Test-NetConnection`, `net user /domain`, `arp`, `netstat`, `Get-EventLog`), the caller's Windows desktop (network settings, Network Connections with the classic IPv4 dialog, Services, Device Manager, print queue, Run box, Windows Update, Teams, OneDrive, Event Viewer), an AD Users and Computers console with Group Policy Management and a Microsoft 365 admin portal (sign-in block, licences, MFA, mailboxes, Intune devices and BitLocker keys). The workflow mirrors real first-line support: diagnosis before any change, identity verification (with impostor calls), escalation to the right team, a scored ticket note and a knowledge base. A work-day mode adds a clock, an incoming queue with SLA deadlines and interrupting phone calls; a learning mode has no clock, plus a tutorial, three unlockable levels and plain-language explanations of every command. Progress can be exported to and imported from a JSON file. All network data lives in `src/data/`. The engine in `src/engine/` is plain TypeScript with unit tests. Run it with `npm install && npm run dev`.

## Licencja

MIT
