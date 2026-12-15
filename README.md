# Wizualizator sieci firmowej z Active Directory

Interaktywna, animowana mapa sieci małej firmy: cztery działy (Biuro, Księgowość, IT, Sprzedaż) po trzy komputery, serwer **Active Directory** (DC01), serwer plików (FS01), router z wyjściem do internetu i Wi-Fi dla gości. Animacje pokazują prostym językiem, co dzieje się w sieci, gdy pracownik włącza komputer, loguje się do domeny, otwiera folder działu albo wchodzi na stronę. Szczegóły techniczne (DHCP, DNS, Kerberos, LDAP, SMB, NAT, ACL) są pod ręką po rozwinięciu. W trybie **Help Desk** można rozwiązywać realistyczne zgłoszenia w symulowanym terminalu.

Projekt portfolio na stanowisko **Help Desk / IT Support**. Topologia i konfiguracje odwzorowują moje laboratorium: sieć z Cisco Packet Tracer oraz Windows Server 2022 z AD DS, DNS, DHCP, GPO i udziałami plików.

> 🇬🇧 *Interactive, animated map of a small corporate network with Active Directory: step-by-step packet flows, a packet inspector, load and failure simulation, and a Help Desk mode with 23 randomly drawn tickets, a simulated terminal and an AD console. The UI has a PL/EN switch. A short English summary is at the end.*

**Demo:** `https://ipodgorski.github.io/network-visualizer/` *(po włączeniu GitHub Pages)*

![Scenariusz DHCP DORA](docs/dhcp-dora.gif)

## Funkcje

| | |
|---|---|
| **Mapa sieci** | Internet → router → przełącznik główny (L3) → przełączniki działów → komputery. Każdy dział w swoim VLAN-ie, pod każdym komputerem login zalogowanej osoby z AD. Ruch w tle, zoom i przesuwanie (także pinch). Na telefonie w pionie mapa przechodzi w układ pionowy. |
| **Active Directory** | Okno, które prostym językiem tłumaczy, czym jest AD i gdzie jest na mapie. Działy (OU), pracownicy z ich komputerami (klik pokazuje komputer na mapie), grupy, foldery na FS01 i zasady GPO. Panel każdego komputera pokazuje też jego stronę AD. |
| **Panel urządzenia** | Interfejsy, VLAN-y, adresy, usługi, użytkownicy i GPO z AD. Fragmenty konfiguracji (Cisco IOS, PowerShell) z przyciskiem „Kopiuj”. |
| **Scenariusze** | Przydział adresu (DHCP DORA z relay i sondą ARP), logowanie do domeny (DNS SRV → Kerberos → LDAP → GPO przez SMB), otwarcie `\\FS01\Ksiegowosc`, internet przez NAT/PAT, blokada gościa przez ACL. Każdy krok ma prosty opis, a pod nim rozwijane „Szczegóły techniczne”. Play / Pauza / Krok / Wstecz / prędkość 0,5–2×. |
| **Inspektor pakietów** | „Mini Wireshark”: Ethernet (MAC zmienia się na każdym skoku L3), 802.1Q tylko na trunkach, IP z TTL, TCP/UDP, pola protokołu, tabela translacji NAT. |
| **Obciążenie i awarie** | Suwaki ruchu (użytkownicy, backup, aktualizacje, wideo), kolorowanie łączy wg wykorzystania, wykrywanie wąskich gardeł. Tryb awarii: wyłącz łącze lub urządzenie i zobacz, kto traci dostęp do czego. |
| **Tryb Help Desk** | 23 zgłoszenia w 6 kategoriach: konta i AD, sieć, sprzęt przy biurku (np. kabel monitora, myszka, zasilanie), drukarki, oprogramowanie i bezpieczeństwo (phishing). Losowanie zgłoszeń: te już rozwiązane trafiają się rzadziej. Wiele zgłoszeń ma kilka możliwych przyczyn. Można zadawać pytania zgłaszającemu, sprawdzać sprzęt przy biurku i w szafie, pracować w konsoli (PowerShell, `ssh` na switche) i w podglądzie „Użytkownicy i komputery AD”. Na końcu: wynik, idealna ścieżka diagnozy i krótka lekcja. |
| **Symulator dnia pracy** | Dwa tryby: **Nauka** (bez zegara i presji czasu) i **Dzień pracy** (zegar 8:00–16:00, zgłoszenia przychodzą same, terminy SLA zależne od priorytetu, pauza). **Rozmowa** z użytkownikiem: powitanie, pytania, ponaglenia, pasek cierpliwości i zakończenie rozmowy, a na końcu ocena zadowolenia (1–5★). Każdy pracownik ma swój charakter, a jego „teorie” o przyczynie bywają mylące. **Pulpit Windows** komputera zgłaszającego (zdalnie albo „przy biurku”): Ten komputer, Menedżer zadań, Ustawienia sieci i ekranu, Drukarki, Poczta, ekran logowania z komunikatem błędu. **Moje postępy**: historia zgłoszeń i dni pracy, średnie, trend i wyniki według kategorii (localStorage). |
| **O projekcie** | Opis, technologie, linki do repozytorium, CV i kontaktu. |

Dodatkowo: ciemny motyw, przełącznik PL/EN, obsługa `prefers-reduced-motion`, nawigacja klawiaturą po urządzeniach.

## Zrzuty ekranu

| Mapa | Active Directory |
|---|---|
| ![Mapa](docs/mapa.jpg) | ![Active Directory](docs/active-directory.jpg) |
| **Komputer i jego konto w AD** | **Inspektor pakietów (NAT)** |
| ![Panel komputera](docs/panel-komputera.jpg) | ![Inspektor](docs/inspektor-pakietow.jpg) |
| **Blokada ACL dla gości** | **Panel urządzenia** |
| ![ACL](docs/acl-goscie.jpg) | ![Panel](docs/panel-urzadzenia.jpg) |
| **Obciążenie łączy** | **Tryb awarii** |
| ![Obciążenie](docs/obciazenie.jpg) | ![Awaria](docs/tryb-awarii.jpg) |
| **Dzień pracy: kolejka i terminy** | **Pulpit Windows użytkownika** |
| ![Dzień pracy](docs/helpdesk-dzien-pracy.jpg) | ![Pulpit](docs/helpdesk-pulpit.jpg) |
| **Help Desk: zgłoszenia** | **Help Desk: konsola AD** |
| ![Zgłoszenia](docs/helpdesk-zgloszenia.jpg) | ![Konsola AD](docs/helpdesk-konsola-ad.jpg) |
| **Help Desk: terminal** | **Help Desk: podsumowanie** |
| ![Terminal](docs/helpdesk-terminal.jpg) | ![Podsumowanie](docs/helpdesk-podsumowanie.jpg) |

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
| 99 | Zarządzanie | 10.10.99.0/24 | 10.10.99.1 |

- **R1**: NAT/PAT (overload) na `203.0.113.10` (adres z puli dokumentacyjnej), trasa domyślna do ISP.
- **SW-CORE**: switch L3, routing między VLAN-ami, `ip helper-address 10.10.10.10` dla VLAN-ów klienckich.
- **DC01**: AD DS, DNS, DHCP. Każdy dział to osobne OU z własną grupą (`GG_Biuro`, `GG_Ksiegowosc`, `GG_IT`, `GG_Sprzedaz`).
- **FS01**: folder każdego działu, dostęp tylko dla grupy tego działu.
- Goście mają tylko DHCP i Internet: ACL blokuje ruch do `10.10.0.0/16`.

## Uruchomienie

Wymagany Node.js 20.19+ lub 22.12+ (testowane na 22).

```bash
npm install
npm run dev        # serwer deweloperski: http://localhost:5173
npm test           # testy silnika (Vitest)
npm run build      # typecheck + build produkcyjny do dist/
npm run preview    # podgląd buildu
```

### Publikacja na GitHub Pages

Workflow `.github/workflows/deploy.yml` buduje i publikuje stronę przy każdym pushu do `main`.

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
| `src/data/scenarios.ts` | Scenariusze: kroki `from → to`, protokół, porty, pola, opis PL/EN, skutki (np. przydzielenie IP). Silnik sam wyznacza trasę, VLAN-y, MAC, TTL, NAT i ACL. |
| `src/data/loadProfiles.ts` | Profile ruchu do symulacji obciążenia. |
| `src/data/tickets.ts`, `ticketsMore.ts` | Zgłoszenia Help Desk (pytania, sprawdzenia, lekcje): warianty przyczyny (lista „awarii”), podpowiedzi, możliwe naprawy z informacją zwrotną, scenariusz weryfikacji. |
| `src/i18n/pl.ts`, `en.ts` | Teksty interfejsu. |

Awarie (`Fault` w `src/types`) są nakładane na bazową topologię przez `deriveTopology`, więc ten sam mechanizm obsługuje tryb awarii, zgłoszenia Help Desk i scenariusze.

## Struktura

```
src/
  data/        topologia, AD, konfiguracje, scenariusze, zgłoszenia (tylko dane)
  engine/      czysty TypeScript, bez Reacta: trasy, VLAN-y, budowa pakietów,
               NAT, ACL, obciążenie, osiągalność, diagnostyka, terminal (Windows + IOS)
  state/       stan aplikacji (Zustand): UI, scenariusze, symulacja, Help Desk
  anim/        animator pakietów na SVG (requestAnimationFrame), ruch w tle
  components/  mapa, panele, odtwarzacz scenariuszy, inspektor, Help Desk
  i18n/        słowniki PL/EN
```

## Technologie

React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, SVG + `requestAnimationFrame`, Zustand, Vitest. Bez backendu: to statyczna strona.

## Uproszczenia

Merytoryka sieciowa ma być poprawna, ale to wizualizacja, nie emulator. Świadome uproszczenia są oznaczone w kodzie komentarzem `// UPROSZCZENIE:`. Najważniejsze:

- Trasa to jedyna ścieżka w drzewie; bez STP i tablic routingu hop po hopie.
- Model obciążenia pokazuje ruch żądany, bez TCP i kolejkowania.
- PAT zawsze zachowuje port źródłowy; adres APIPA jest wyliczany z MAC, a nie losowany.
- AP działa jako most L2; łącze Wi-Fi jest traktowane jak kabel o realnej przepustowości.
- Terminal działa w kontekście użytkownika z doinstalowanym RSAT; `ssh` i polecenia `Get-AD…` uruchamiane są „ze stacji technika”.
- Na telefonie tryb Help Desk pokazuje zgłoszenie i terminal zamiast mapy (mapa jest dostępna po wyjściu z trybu).

---

## English summary

An interactive, animated visualizer of a small company network with Active Directory (`firma.local`): four departments with three PCs each, a domain controller, a file server, a router and guest Wi-Fi. Built as a Help Desk / IT Support portfolio project. Every step is explained in plain language first, with technical details one click away. Features: a layered SVG network map with VLAN zones and animated packets; an Active Directory window (departments, people, PCs, groups, folders, GPOs); device panels with Cisco IOS and PowerShell snippets; step-by-step scenarios (DHCP DORA, domain logon with Kerberos, SMB share access, Internet via NAT/PAT, guest ACL block); a packet inspector; link load and failure simulation; and a Help Desk mode with 23 tickets in 6 categories (AD, network, hardware, printers, software, security), weighted random drawing (solved tickets appear less often), questions to the caller, on-site checks, a simulated Windows/IOS terminal, a read-only AD Users and Computers console, fix selection, scoring and a lesson per ticket. A work-day simulator adds a learning mode (no clock) and a timed day with an incoming queue and SLA deadlines, a phone conversation with patience and user satisfaction, a Windows-like desktop of the caller's PC (Explorer, Task Manager, network and display settings, printers, mail, logon errors) and a progress screen with history and stats. All network data lives in `src/data/`. The engine in `src/engine/` is plain TypeScript with unit tests. Run it with `npm install && npm run dev`.

## Licencja

MIT
