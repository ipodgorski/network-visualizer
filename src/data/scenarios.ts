/**
 * Scenariusze krok po kroku.
 * Każdy krok opisuje JEDEN komunikat: skąd → dokąd, porty, protokół i wyjaśnienie.
 * Trasę przez sieć, adresy MAC na każdym skoku i tagi 802.1Q liczy silnik (engine/packetBuilder.ts),
 * więc po podmianie topologii scenariusze nadal „jadą” właściwymi łączami.
 */
import type { Scenario } from '../types';
import { moreScenarios } from './scenariosMore';

const XID = '0x3903f326';
const CLIENT_MAC = '3c:52:82:1a:20:65';

const baseScenarios: Scenario[] = [
  {
    id: 'dhcp-dora',
    title: { pl: 'Komputer dostaje adres IP (DHCP)', en: 'A PC gets an IP address (DHCP)' },
    summary: { pl: 'Jak komputer dostaje adres IP, gdy się włącza.', en: 'How a PC gets an IP address when it starts.' },
    initialFaults: [{ type: 'noIp', device: 'PC-BIURO-01' }],
    steps: [
      {
        id: 'discover',
        title: { pl: '1. DHCP Discover (broadcast)', en: '1. DHCP Discover (broadcast)' },
        protocol: 'DHCP',
        from: 'PC-BIURO-01',
        to: 'SW-CORE',
        broadcast: true,
        src: { ip: '0.0.0.0', port: 68 },
        dst: { ip: '255.255.255.255', port: 67 },
        transport: 'UDP',
        app: {
          protocol: 'DHCP',
          summary: { pl: 'DHCP Discover – szukam serwera DHCP', en: 'DHCP Discover – looking for a DHCP server' },
          fields: { op: 'BOOTREQUEST (1)', xid: XID, ciaddr: '0.0.0.0', giaddr: '0.0.0.0', chaddr: CLIENT_MAC, 'Option 53': 'DHCPDISCOVER', 'Option 55': '1, 3, 6, 15, 51' },
        },
        simple: { pl: 'Komputer Joanny właśnie się włączył i nie ma adresu IP. Krzyczy więc do wszystkich w swoim dziale: „Czy jest tu ktoś, kto rozdaje adresy?”. Słyszą to wszystkie urządzenia w Biurze.', en: 'Joanna\'s PC has just booted and has no IP address. It shouts to everyone in its department: "Is anyone here handing out addresses?". Every device in the Office hears it.' },
        explanation: {
          pl: 'Komputer nie ma jeszcze adresu, więc nadaje z 0.0.0.0 na 255.255.255.255 (UDP 68 → 67). Ramka z docelowym MAC ff:ff:ff:ff:ff:ff zalewa cały VLAN 20 – dostają ją pozostałe komputery Biura, drukarka i interfejs Vlan20 na SW-CORE. Serwera DHCP w tym VLAN-ie nie ma.',
          en: 'The PC has no address yet, so it sends from 0.0.0.0 to 255.255.255.255 (UDP 68 → 67). A frame to ff:ff:ff:ff:ff:ff floods all of VLAN 20 – the other Office PCs, the printer and the Vlan20 interface on SW-CORE get it. There is no DHCP server in this VLAN.',
        },
      },
      {
        id: 'discover-relay',
        title: { pl: '2. Relay: Discover jako unicast do DC01', en: '2. Relay: Discover as unicast to DC01' },
        protocol: 'DHCP',
        from: 'SW-CORE',
        to: 'DC01',
        src: { ip: '10.10.20.1', port: 67 },
        dst: { ip: '10.10.10.10', port: 67 },
        transport: 'UDP',
        app: {
          protocol: 'DHCP',
          summary: { pl: 'DHCP Discover (relay, giaddr 10.10.20.1)', en: 'DHCP Discover (relayed, giaddr 10.10.20.1)' },
          fields: { op: 'BOOTREQUEST (1)', xid: XID, giaddr: '10.10.20.1', chaddr: CLIENT_MAC, hops: '1' },
        },
        simple: { pl: 'W Biurze nie ma serwera DHCP, ale przełącznik główny wie, gdzie jest: na DC01. Przekazuje mu pytanie i dopisuje, z którego działu ono przyszło.', en: 'There is no DHCP server in the Office, but the core switch knows where it is: on DC01. It passes the question on and notes which department it came from.' },
        explanation: {
          pl: 'Routery nie przekazują broadcastów, ale na interfejsie Vlan20 jest „ip helper-address 10.10.10.10”. SW-CORE wpisuje do pola giaddr adres bramy 10.10.20.1 i wysyła komunikat unicastem do DC01 (UDP 67 → 67). Po giaddr serwer pozna, z którego zakresu dać adres.',
          en: 'Routers do not forward broadcasts, but Vlan20 has "ip helper-address 10.10.10.10". SW-CORE puts the gateway 10.10.20.1 into giaddr and unicasts the message to DC01 (UDP 67 → 67). giaddr tells the server which scope to use.',
        },
        // Źródłowy IP przekazanego pakietu zależy od platformy; tu – adres SVI, na którym odebrano broadcast.
        simplification: {
          pl: 'Adres źródłowy pakietu relay pokazany jako 10.10.20.1 (SVI, na którym odebrano broadcast) – zależnie od platformy może to być adres interfejsu wyjściowego.',
          en: 'The relayed packet source is shown as 10.10.20.1 (the SVI that received the broadcast) – depending on platform it may be the egress interface address.',
        },
      },
      {
        id: 'offer',
        title: { pl: '3. DHCP Offer od DC01', en: '3. DHCP Offer from DC01' },
        protocol: 'DHCP',
        from: 'DC01',
        to: 'SW-CORE',
        src: { ip: '10.10.10.10', port: 67 },
        dst: { ip: '10.10.20.1', port: 67 },
        transport: 'UDP',
        app: {
          protocol: 'DHCP',
          summary: { pl: 'DHCP Offer – proponuję 10.10.20.101', en: 'DHCP Offer – offering 10.10.20.101' },
          fields: { op: 'BOOTREPLY (2)', xid: XID, yiaddr: '10.10.20.101', giaddr: '10.10.20.1', 'Option 1 (maska)': '255.255.255.0', 'Option 3 (router)': '10.10.20.1', 'Option 6 (DNS)': '10.10.10.10', 'Option 15 (domena)': 'firma.local', 'Option 51 (dzierżawa)': '691200 s (8 dni)', 'Option 54 (serwer)': '10.10.10.10' },
        },
        simple: { pl: 'DC01 widzi, że pytanie jest z Biura, więc wybiera wolny adres z puli Biura: 10.10.20.101. Do tego dokłada bramę i adres serwera DNS.', en: 'DC01 sees the question came from the Office, so it picks a free address from the Office pool: 10.10.20.101. It adds the gateway and the DNS server address.' },
        explanation: {
          pl: 'DC01 widzi giaddr 10.10.20.1, więc wybiera zakres „Biuro” (10.10.20.100–200) i proponuje wolny adres 10.10.20.101 razem z maską, bramą, DNS (sam DC01) i nazwą domeny. Odpowiedź wraca do relay, nie bezpośrednio do klienta.',
          en: 'DC01 sees giaddr 10.10.20.1, picks the "Office" scope (10.10.20.100–200) and offers 10.10.20.101 with mask, gateway, DNS (DC01 itself) and domain name. The reply goes back to the relay, not straight to the client.',
        },
      },
      {
        id: 'offer-relay',
        title: { pl: '4. Relay przekazuje Offer do klienta', en: '4. Relay forwards the Offer to the client' },
        protocol: 'DHCP',
        from: 'SW-CORE',
        to: 'PC-BIURO-01',
        src: { ip: '10.10.20.1', port: 67 },
        dst: { ip: '10.10.20.101', port: 68 },
        dstMacOverride: CLIENT_MAC,
        transport: 'UDP',
        app: {
          protocol: 'DHCP',
          summary: { pl: 'DHCP Offer → klient (unicast na MAC klienta)', en: 'DHCP Offer → client (unicast to client MAC)' },
          fields: { op: 'BOOTREPLY (2)', xid: XID, yiaddr: '10.10.20.101', flags: '0x0000 (unicast)' },
        },
        simple: { pl: 'Przełącznik główny odsyła propozycję do komputera Joanny.', en: 'The core switch sends the offer back to Joanna\'s PC.' },
        explanation: {
          pl: 'Windows nie ustawia flagi broadcast, więc SW-CORE wysyła Offer unicastem na MAC klienta (znany z pola chaddr), z docelowym IP równym proponowanemu adresowi. Na trunku do SW-BIURO ramka ma tag 802.1Q VLAN 20.',
          en: 'Windows clears the broadcast flag, so SW-CORE unicasts the Offer to the client MAC (from chaddr) with the offered address as destination IP. On the trunk to SW-BIURO the frame carries an 802.1Q VLAN 20 tag.',
        },
      },
      {
        id: 'request',
        title: { pl: '5. DHCP Request (broadcast)', en: '5. DHCP Request (broadcast)' },
        protocol: 'DHCP',
        from: 'PC-BIURO-01',
        to: 'SW-CORE',
        broadcast: true,
        src: { ip: '0.0.0.0', port: 68 },
        dst: { ip: '255.255.255.255', port: 67 },
        transport: 'UDP',
        app: {
          protocol: 'DHCP',
          summary: { pl: 'DHCP Request – biorę 10.10.20.101 od 10.10.10.10', en: 'DHCP Request – taking 10.10.20.101 from 10.10.10.10' },
          fields: { op: 'BOOTREQUEST (1)', xid: XID, 'Option 50 (żądany IP)': '10.10.20.101', 'Option 54 (serwer)': '10.10.10.10', 'Option 12 (hostname)': 'PC-BIURO-01' },
        },
        simple: { pl: 'Komputer odpowiada: „Biorę ten adres”. Znowu mówi to do wszystkich, bo nadal oficjalnie nie ma adresu.', en: 'The PC answers: "I\'ll take that address". It says it to everyone again, because officially it still has no address.' },
        explanation: {
          pl: 'Klient wciąż nie może używać adresu, więc Request znowu idzie broadcastem. Dzięki temu każdy serwer DHCP, który złożył ofertę, dowie się, którą wybrano (Option 54) – pozostali zwalniają swoje propozycje.',
          en: 'The client still cannot use the address, so the Request is broadcast again. This way every DHCP server that made an offer learns which one was chosen (Option 54) – the others release theirs.',
        },
      },
      {
        id: 'request-relay',
        title: { pl: '6. Relay: Request do DC01', en: '6. Relay: Request to DC01' },
        protocol: 'DHCP',
        from: 'SW-CORE',
        to: 'DC01',
        src: { ip: '10.10.20.1', port: 67 },
        dst: { ip: '10.10.10.10', port: 67 },
        transport: 'UDP',
        app: {
          protocol: 'DHCP',
          summary: { pl: 'DHCP Request (relay)', en: 'DHCP Request (relayed)' },
          fields: { op: 'BOOTREQUEST (1)', xid: XID, giaddr: '10.10.20.1', 'Option 50 (żądany IP)': '10.10.20.101' },
        },
        simple: { pl: 'Przełącznik znowu przekazuje wiadomość do DC01.', en: 'The switch forwards the message to DC01 again.' },
        explanation: {
          pl: 'Ten sam mechanizm co w kroku 2: helper-address zamienia broadcast na unicast do DC01.',
          en: 'Same mechanism as step 2: helper-address turns the broadcast into a unicast to DC01.',
        },
      },
      {
        id: 'ack',
        title: { pl: '7. DHCP Ack – dzierżawa potwierdzona', en: '7. DHCP Ack – lease confirmed' },
        protocol: 'DHCP',
        from: 'DC01',
        to: 'SW-CORE',
        src: { ip: '10.10.10.10', port: 67 },
        dst: { ip: '10.10.20.1', port: 67 },
        transport: 'UDP',
        app: {
          protocol: 'DHCP',
          summary: { pl: 'DHCP Ack – 10.10.20.101 na 8 dni', en: 'DHCP Ack – 10.10.20.101 for 8 days' },
          fields: { op: 'BOOTREPLY (2)', xid: XID, yiaddr: '10.10.20.101', 'Option 51 (dzierżawa)': '691200 s', 'Option 58 (T1)': '345600 s', 'Option 59 (T2)': '604800 s' },
        },
        simple: { pl: 'DC01 zapisuje: „10.10.20.101 należy do PC-BIURO-01 przez 8 dni” i potwierdza.', en: 'DC01 records: "10.10.20.101 belongs to PC-BIURO-01 for 8 days" and confirms.' },
        explanation: {
          pl: 'DC01 zapisuje dzierżawę w bazie DHCP i potwierdza ją. Dodatkowo (domyślnie w Windows) może zarejestrować rekord A/PTR w DNS dla PC-BIURO-01.',
          en: 'DC01 records the lease and confirms it. By default Windows DHCP can also register the A/PTR records for PC-BIURO-01 in DNS.',
        },
      },
      {
        id: 'ack-relay',
        title: { pl: '8. Ack trafia do klienta', en: '8. Ack reaches the client' },
        protocol: 'DHCP',
        from: 'SW-CORE',
        to: 'PC-BIURO-01',
        src: { ip: '10.10.20.1', port: 67 },
        dst: { ip: '10.10.20.101', port: 68 },
        dstMacOverride: CLIENT_MAC,
        transport: 'UDP',
        app: {
          protocol: 'DHCP',
          summary: { pl: 'DHCP Ack → klient', en: 'DHCP Ack → client' },
        },
        simple: { pl: 'Potwierdzenie dociera do komputera. Od teraz ma adres, bramę i DNS.', en: 'The confirmation reaches the PC. It now has an address, a gateway and DNS.' },
        explanation: {
          pl: 'Klient ustawia adres 10.10.20.101/24, bramę 10.10.20.1 i DNS 10.10.10.10. Od teraz może rozmawiać z domeną – ale najpierw sprawdzi, czy nikt inny nie używa tego adresu.',
          en: 'The client configures 10.10.20.101/24, gateway 10.10.20.1 and DNS 10.10.10.10. It can now talk to the domain – but first it checks nobody else uses the address.',
        },
        sideEffects: [
          {
            type: 'assignIp',
            device: 'PC-BIURO-01',
            ip: { address: '10.10.20.101', prefix: 24, gateway: '10.10.20.1', dns: ['10.10.10.10'], source: 'dhcp' },
          },
        ],
      },
      {
        id: 'arp-probe',
        title: { pl: '9. ARP – kontrola konfliktu adresu', en: '9. ARP – address conflict check' },
        protocol: 'ARP',
        from: 'PC-BIURO-01',
        to: 'SW-CORE',
        broadcast: true,
        src: { ip: '0.0.0.0' },
        dst: { ip: '10.10.20.101' },
        transport: 'ARP',
        app: {
          protocol: 'ARP',
          summary: { pl: 'ARP: kto ma 10.10.20.101? (sonda)', en: 'ARP: who has 10.10.20.101? (probe)' },
          fields: { 'Sender MAC': CLIENT_MAC, 'Sender IP': '0.0.0.0', 'Target IP': '10.10.20.101' },
        },
        simple: { pl: 'Na koniec komputer sprawdza, czy nikt inny nie używa tego adresu. Nikt nie odpowiada, więc wszystko gra i można się logować.', en: 'Finally the PC checks that nobody else is using the address. Nobody answers, so all is well and the user can log on.' },
        explanation: {
          pl: 'Sonda ARP (RFC 5227): jeśli ktoś odpowie, adres jest zajęty i klient odeśle DHCPDECLINE. Nikt nie odpowiada – adres jest wolny, komputer jest gotowy do logowania w domenie.',
          en: 'ARP probe (RFC 5227): if anyone replies, the address is taken and the client sends DHCPDECLINE. Nobody replies – the address is free and the PC is ready for domain logon.',
        },
      },
    ],
  },
  // ───────────────────────────────────────────────────────────────────────────
  {
    id: 'domain-logon',
    title: { pl: 'Logowanie do domeny', en: 'Logging on to the domain' },
    summary: { pl: 'Co się dzieje w sieci, gdy pracownik loguje się do Windows w firmie.', en: 'What happens on the network when an employee logs on to Windows at work.' },
    steps: [
      {
        id: 'dns-srv-q',
        title: { pl: '1. DNS: gdzie jest kontroler domeny?', en: '1. DNS: where is the domain controller?' },
        protocol: 'DNS', from: 'PC-BIURO-01', to: 'DC01', transport: 'UDP',
        src: { ip: '10.10.20.101', port: 61514 }, dst: { ip: '10.10.10.10', port: 53 },
        app: {
          protocol: 'DNS',
          summary: { pl: 'DNS Query SRV _ldap._tcp.dc._msdcs.firma.local', en: 'DNS Query SRV _ldap._tcp.dc._msdcs.firma.local' },
          fields: { 'Transaction ID': '0x7a1c', Type: 'SRV (33)', Name: '_ldap._tcp.dc._msdcs.firma.local' },
        },
        simple: { pl: 'Joanna wpisuje login i hasło. Komputer najpierw musi znaleźć serwer domeny, więc pyta DNS: „Gdzie jest kontroler domeny firma.local?”.', en: 'Joanna types her login and password. The PC first has to find the domain server, so it asks DNS: "Where is the domain controller for firma.local?".' },
        explanation: {
          pl: 'Usługa Netlogon (DC Locator) pyta skonfigurowany serwer DNS – 10.10.10.10 z DHCP – o rekord SRV kontrolerów domeny. To dlatego komputer w domenie MUSI używać DNS-a AD, a nie np. 8.8.8.8: publiczny DNS nie zna strefy firma.local.',
          en: 'The Netlogon service (DC Locator) asks the configured DNS server – 10.10.10.10 from DHCP – for the domain controllers SRV record. That is why a domain PC MUST use the AD DNS, not e.g. 8.8.8.8: public DNS does not know firma.local.',
        },
      },
      {
        id: 'dns-srv-r',
        title: { pl: '2. DNS: odpowiedź SRV', en: '2. DNS: SRV answer' },
        protocol: 'DNS', from: 'DC01', to: 'PC-BIURO-01', transport: 'UDP',
        src: { ip: '10.10.10.10', port: 53 }, dst: { ip: '10.10.20.101', port: 61514 },
        app: {
          protocol: 'DNS',
          summary: { pl: 'SRV 0 100 389 dc01.firma.local + A 10.10.10.10', en: 'SRV 0 100 389 dc01.firma.local + A 10.10.10.10' },
          fields: { Answer: 'SRV priority 0, weight 100, port 389, target dc01.firma.local', Additional: 'dc01.firma.local A 10.10.10.10' },
        },
        simple: { pl: 'DNS odpowiada: „To DC01, adres 10.10.10.10”.', en: 'DNS answers: "It\'s DC01, address 10.10.10.10".' },
        explanation: {
          pl: 'DC01 odpowiada: kontroler to dc01.firma.local, port 389, a w sekcji Additional od razu podaje jego adres A – klient nie musi pytać drugi raz.',
          en: 'DC01 answers: the controller is dc01.firma.local on port 389, and the Additional section already carries its A record – no second query needed.',
        },
      },
      {
        id: 'cldap',
        title: { pl: '3. LDAP ping (CLDAP)', en: '3. LDAP ping (CLDAP)' },
        protocol: 'LDAP', from: 'PC-BIURO-01', to: 'DC01', transport: 'UDP',
        src: { ip: '10.10.20.101', port: 61515 }, dst: { ip: '10.10.10.10', port: 389 },
        app: {
          protocol: 'LDAP',
          summary: { pl: 'CLDAP searchRequest (Netlogon, NtVer)', en: 'CLDAP searchRequest (Netlogon, NtVer)' },
          fields: { Filter: '(&(DnsDomain=firma.local)(NtVer=0x16))', Attribute: 'Netlogon' },
        },
        simple: { pl: 'Komputer sprawdza, czy DC01 żyje i odpowiada.', en: 'The PC checks that DC01 is alive and responding.' },
        explanation: {
          pl: 'Szybki „ping” po UDP 389: czy DC żyje i do jakiej lokacji AD należy klient. DC odsyła m.in. nazwę domeny, GUID i lokację. Dopiero teraz klient wybiera ten kontroler do logowania.',
          en: 'A quick "ping" over UDP 389: is the DC alive and which AD site the client is in. The DC returns domain name, GUID and site. Only now does the client pick this DC for logon.',
        },
      },
      {
        id: 'as-req',
        title: { pl: '4. Kerberos AS-REQ – prośba o TGT', en: '4. Kerberos AS-REQ – asking for a TGT' },
        protocol: 'KERBEROS', from: 'PC-BIURO-01', to: 'DC01', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.20.101', port: 50112 }, dst: { ip: '10.10.10.10', port: 88 },
        app: {
          protocol: 'KERBEROS',
          summary: { pl: 'AS-REQ jkowalska@FIRMA.LOCAL (PA-ENC-TIMESTAMP)', en: 'AS-REQ jkowalska@FIRMA.LOCAL (PA-ENC-TIMESTAMP)' },
          fields: { cname: 'jkowalska', realm: 'FIRMA.LOCAL', sname: 'krbtgt/FIRMA.LOCAL', padata: 'PA-ENC-TIMESTAMP (AES256)' },
        },
        simple: { pl: 'Komputer prosi DC01 o „przepustkę” na cały dzień pracy. Hasło nie leci przez sieć, tylko dowód, że się je zna.', en: 'The PC asks DC01 for a "pass" for the whole working day. The password itself is not sent, only proof that the user knows it.' },
        explanation: {
          pl: 'Klient prosi KDC na DC01 o bilet TGT. Hasło nie leci przez sieć – klient szyfruje bieżący znacznik czasu kluczem wyprowadzonym z hasła (pre-authentication). Dlatego różnica zegarów > 5 minut psuje logowanie.',
          en: 'The client asks the KDC on DC01 for a TGT. The password never crosses the wire – the client encrypts the current timestamp with a key derived from it (pre-authentication). That is why clock skew > 5 minutes breaks logon.',
        },
        simplification: {
          pl: 'Pominięto pierwszy AS-REQ bez pre-autentykacji i odpowiedź KDC_ERR_PREAUTH_REQUIRED oraz uzgadnianie TCP.',
          en: 'The initial AS-REQ without pre-auth, the KDC_ERR_PREAUTH_REQUIRED reply and the TCP handshake are skipped.',
        },
      },
      {
        id: 'as-rep',
        title: { pl: '5. Kerberos AS-REP – TGT', en: '5. Kerberos AS-REP – TGT' },
        protocol: 'KERBEROS', from: 'DC01', to: 'PC-BIURO-01', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.10.10', port: 88 }, dst: { ip: '10.10.20.101', port: 50112 },
        app: {
          protocol: 'KERBEROS',
          summary: { pl: 'AS-REP: TGT dla jkowalska (ważny 10 h)', en: 'AS-REP: TGT for jkowalska (valid 10 h)' },
          fields: { ticket: 'krbtgt/FIRMA.LOCAL (zaszyfrowany kluczem krbtgt)', 'enc-part': 'klucz sesji (zaszyfrowany kluczem użytkownika)', PAC: 'SID użytkownika + SID-y grup (GG_Biuro, Domain Users)' },
        },
        simple: { pl: 'Hasło jest dobre. DC01 wydaje przepustkę (bilet Kerberos), w której zapisane są też grupy Joanny.', en: 'The password is correct. DC01 issues the pass (a Kerberos ticket), which also lists Joanna\'s groups.' },
        explanation: {
          pl: 'DC sprawdził znacznik czasu – hasło poprawne. Odsyła TGT (którego klient nie umie odczytać, bo jest zaszyfrowany kluczem konta krbtgt) i klucz sesji. W bilecie jest PAC z listą grup – serwery będą z niego korzystać przy sprawdzaniu uprawnień.',
          en: 'The DC verified the timestamp – password OK. It returns the TGT (unreadable for the client, encrypted with the krbtgt key) and a session key. The ticket carries the PAC with group SIDs – servers use it for authorization.',
        },
      },
      {
        id: 'tgs-req',
        title: { pl: '6. TGS-REQ – bilet do usługi LDAP', en: '6. TGS-REQ – ticket for the LDAP service' },
        protocol: 'KERBEROS', from: 'PC-BIURO-01', to: 'DC01', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.20.101', port: 50113 }, dst: { ip: '10.10.10.10', port: 88 },
        app: {
          protocol: 'KERBEROS',
          summary: { pl: 'TGS-REQ sname ldap/dc01.firma.local', en: 'TGS-REQ sname ldap/dc01.firma.local' },
          fields: { sname: 'ldap/dc01.firma.local', padata: 'PA-TGS-REQ (TGT + authenticator)' },
        },
        simple: { pl: 'Z przepustką komputer prosi o bilet do konkretnej usługi: katalogu AD. Hasła już nie trzeba podawać.', en: 'With the pass, the PC asks for a ticket to a specific service: the AD directory. No password needed any more.' },
        explanation: {
          pl: 'Mając TGT, klient prosi o bilet do konkretnej usługi (SPN ldap/dc01.firma.local). Nie podaje już hasła – pokazuje TGT. Tak działa single sign-on w domenie.',
          en: 'With the TGT the client asks for a ticket to a specific service (SPN ldap/dc01.firma.local). No password again – it presents the TGT. This is single sign-on in a domain.',
        },
      },
      {
        id: 'tgs-rep',
        title: { pl: '7. TGS-REP – bilet usługi', en: '7. TGS-REP – service ticket' },
        protocol: 'KERBEROS', from: 'DC01', to: 'PC-BIURO-01', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.10.10', port: 88 }, dst: { ip: '10.10.20.101', port: 50113 },
        app: {
          protocol: 'KERBEROS',
          summary: { pl: 'TGS-REP: bilet dla ldap/dc01.firma.local', en: 'TGS-REP: ticket for ldap/dc01.firma.local' },
        },
        simple: { pl: 'DC01 wydaje bilet do katalogu.', en: 'DC01 issues the directory ticket.' },
        explanation: {
          pl: 'KDC wydaje bilet usługi zaszyfrowany kluczem konta, które tę usługę obsługuje (tu: konto komputera DC01). Klient pokaże go serwerowi LDAP.',
          en: 'The KDC issues a service ticket encrypted with the key of the account running the service (here: the DC01 computer account). The client will present it to the LDAP server.',
        },
      },
      {
        id: 'ldap-gpo',
        title: { pl: '8. LDAP: jakie GPO mnie dotyczą?', en: '8. LDAP: which GPOs apply to me?' },
        protocol: 'LDAP', from: 'PC-BIURO-01', to: 'DC01', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.20.101', port: 50114 }, dst: { ip: '10.10.10.10', port: 389 },
        app: {
          protocol: 'LDAP',
          summary: { pl: 'bindRequest (SASL GSS-SPNEGO/Kerberos) + searchRequest gPLink', en: 'bindRequest (SASL GSS-SPNEGO/Kerberos) + searchRequest gPLink' },
          fields: { bind: 'SASL GSS-SPNEGO (bilet Kerberos)', base: 'OU=Biuro,DC=firma,DC=local', attributes: 'gPLink, gPOptions' },
        },
        simple: { pl: 'Komputer pyta katalog: „Jakie zasady (GPO) obowiązują Joannę z Biura?”.', en: 'The PC asks the directory: "Which rules (GPOs) apply to Joanna from the Office?".' },
        explanation: {
          pl: 'Klient uwierzytelnia się do LDAP biletem Kerberos i czyta atrybut gPLink z OU użytkownika, domeny (i lokacji) – to lista podpiętych GPO. Potem odczytuje z obiektów GPO ścieżki gPCFileSysPath w SYSVOL.',
          en: 'The client binds to LDAP with its Kerberos ticket and reads gPLink on the user OU, the domain (and site) – the list of linked GPOs. It then reads each GPO gPCFileSysPath in SYSVOL.',
        },
      },
      {
        id: 'ldap-gpo-r',
        title: { pl: '9. LDAP: lista GPO', en: '9. LDAP: list of GPOs' },
        protocol: 'LDAP', from: 'DC01', to: 'PC-BIURO-01', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.10.10', port: 389 }, dst: { ip: '10.10.20.101', port: 50114 },
        app: {
          protocol: 'LDAP',
          summary: { pl: 'searchResEntry: Default Domain Policy, GPO_Tapeta', en: 'searchResEntry: Default Domain Policy, GPO_Tapeta' },
          fields: { gPCFileSysPath: '\\\\firma.local\\SysVol\\firma.local\\Policies\\{31B2F340-016D-11D2-945F-00C04FB984F9}' },
        },
        simple: { pl: 'Odpowiedź: zasady dla całej firmy, np. polityka haseł i firmowa tapeta.', en: 'Answer: the company-wide rules, e.g. the password policy and the company wallpaper.' },
        explanation: {
          pl: 'DC zwraca GPO połączone z domeną i OU=Biuro. GPO_Mapowanie_Dyskow jest podpięte tylko do OU=Ksiegowosc, więc tej użytkowniczki nie dotyczy.',
          en: 'The DC returns GPOs linked to the domain and OU=Biuro. GPO_Mapowanie_Dyskow is linked only to OU=Ksiegowosc, so it does not apply to this user.',
        },
      },
      {
        id: 'smb-sysvol',
        title: { pl: '10. SMB: połączenie z SYSVOL', en: '10. SMB: connecting to SYSVOL' },
        protocol: 'SMB', from: 'PC-BIURO-01', to: 'DC01', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.20.101', port: 50115 }, dst: { ip: '10.10.10.10', port: 445 },
        app: {
          protocol: 'SMB',
          summary: { pl: 'SMB2 Session Setup (Kerberos cifs/dc01) + Tree Connect \\\\firma.local\\SYSVOL', en: 'SMB2 Session Setup (Kerberos cifs/dc01) + Tree Connect \\\\firma.local\\SYSVOL' },
          fields: { Dialect: 'SMB 3.1.1', 'Session Setup': 'AP-REQ z biletem cifs/dc01.firma.local', 'Tree Connect': '\\\\firma.local\\SYSVOL' },
        },
        simple: { pl: 'Pliki z zasadami leżą w folderze SYSVOL na DC01. Komputer się z nim łączy.', en: 'The rule files live in the SYSVOL folder on DC01. The PC connects to it.' },
        explanation: {
          pl: 'Pliki zasad leżą w udziale SYSVOL. Klient (po kolejnym TGS-REQ o bilet cifs/dc01) zestawia sesję SMB na porcie 445 i podłącza się do udziału.',
          en: 'Policy files live in the SYSVOL share. The client (after another TGS-REQ for cifs/dc01) sets up an SMB session on port 445 and connects to the share.',
        },
        simplification: {
          pl: 'Pominięto TGS-REQ/REP dla cifs/dc01.firma.local i SMB Negotiate.',
          en: 'TGS-REQ/REP for cifs/dc01.firma.local and SMB Negotiate are skipped.',
        },
      },
      {
        id: 'smb-gpt',
        title: { pl: '11. SMB: odczyt GPT.INI i Registry.pol', en: '11. SMB: reading GPT.INI and Registry.pol' },
        protocol: 'SMB', from: 'DC01', to: 'PC-BIURO-01', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.10.10', port: 445 }, dst: { ip: '10.10.20.101', port: 50115 },
        app: {
          protocol: 'SMB',
          summary: { pl: 'SMB2 Read Response: GPT.INI, User\\Registry.pol', en: 'SMB2 Read Response: GPT.INI, User\\Registry.pol' },
        },
        simple: { pl: 'Komputer pobiera zasady i je stosuje. Pojawia się pulpit: Joanna jest zalogowana.', en: 'The PC downloads the rules and applies them. The desktop appears: Joanna is logged on.' },
        explanation: {
          pl: 'Klient porównuje wersję z GPT.INI z wersją zapisaną lokalnie i pobiera zmienione zasady (np. tapetę). Logowanie zakończone – pojawia się pulpit. Wynik sprawdzisz poleceniem gpresult /r.',
          en: 'The client compares the GPT.INI version with its cached one and downloads changed policies (e.g. wallpaper). Logon done – the desktop appears. Verify with gpresult /r.',
        },
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────────────────
  {
    id: 'smb-share',
    title: { pl: 'Otwarcie folderu działu na FS01', en: 'Opening a department folder on FS01' },
    summary: { pl: 'Jak serwer plików sprawdza, czy ktoś może otworzyć folder działu.', en: 'How the file server checks whether someone may open a department folder.' },
    steps: [
      {
        id: 'dns-q',
        title: { pl: '1. DNS: fs01.firma.local', en: '1. DNS: fs01.firma.local' },
        protocol: 'DNS', from: 'PC-KSIEG-01', to: 'DC01', transport: 'UDP',
        src: { ip: '10.10.30.101', port: 58201 }, dst: { ip: '10.10.10.10', port: 53 },
        app: { protocol: 'DNS', summary: { pl: 'DNS Query A fs01.firma.local', en: 'DNS Query A fs01.firma.local' }, fields: { Type: 'A (1)', Name: 'fs01.firma.local' } },
        simple: { pl: 'Anna z księgowości otwiera dysk K:. Komputer pyta DNS, jaki adres ma serwer plików FS01.', en: 'Anna from Accounting opens drive K:. The PC asks DNS for the address of the file server FS01.' },
        explanation: {
          pl: 'Ścieżka \\\\FS01\\Ksiegowosc zawiera krótką nazwę. Windows dokleja sufiks DNS z DHCP (firma.local) i pyta DC01 o rekord A. Ruch przechodzi z VLAN 30 do VLAN 10 przez SW-CORE.',
          en: 'The path \\\\FS01\\Ksiegowosc has a short name. Windows appends the DNS suffix from DHCP (firma.local) and asks DC01 for the A record. Traffic goes from VLAN 30 to VLAN 10 via SW-CORE.',
        },
      },
      {
        id: 'dns-r',
        title: { pl: '2. DNS: 10.10.10.20', en: '2. DNS: 10.10.10.20' },
        protocol: 'DNS', from: 'DC01', to: 'PC-KSIEG-01', transport: 'UDP',
        src: { ip: '10.10.10.10', port: 53 }, dst: { ip: '10.10.30.101', port: 58201 },
        app: { protocol: 'DNS', summary: { pl: 'A fs01.firma.local = 10.10.10.20', en: 'A fs01.firma.local = 10.10.10.20' } },
        simple: { pl: 'DNS na DC01 odpowiada: FS01 to 10.10.10.20.', en: 'DNS on DC01 answers: FS01 is 10.10.10.20.' },
        explanation: { pl: 'DC01 jest autorytatywny dla strefy firma.local i od razu odpowiada.', en: 'DC01 is authoritative for firma.local and answers right away.' },
      },
      {
        id: 'tgs-cifs',
        title: { pl: '3. TGS-REQ: bilet do cifs/fs01', en: '3. TGS-REQ: ticket for cifs/fs01' },
        protocol: 'KERBEROS', from: 'PC-KSIEG-01', to: 'DC01', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.30.101', port: 50320 }, dst: { ip: '10.10.10.10', port: 88 },
        app: { protocol: 'KERBEROS', summary: { pl: 'TGS-REQ sname cifs/fs01.firma.local', en: 'TGS-REQ sname cifs/fs01.firma.local' } },
        simple: { pl: 'Anna zalogowała się rano, więc ma przepustkę. Komputer prosi tylko o bilet do serwera plików.', en: 'Anna logged on in the morning, so she already has a pass. The PC only asks for a ticket to the file server.' },
        explanation: {
          pl: 'Użytkowniczka ma TGT z porannego logowania, więc prosi tylko o bilet do usługi plików na FS01 (SPN cifs/fs01.firma.local).',
          en: 'The user already has a TGT from logon, so she only asks for a ticket to the file service on FS01 (SPN cifs/fs01.firma.local).',
        },
      },
      {
        id: 'tgs-cifs-r',
        title: { pl: '4. TGS-REP z PAC', en: '4. TGS-REP with PAC' },
        protocol: 'KERBEROS', from: 'DC01', to: 'PC-KSIEG-01', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.10.10', port: 88 }, dst: { ip: '10.10.30.101', port: 50320 },
        app: { protocol: 'KERBEROS', summary: { pl: 'TGS-REP: bilet cifs/fs01 (PAC: GG_Ksiegowosc)', en: 'TGS-REP: cifs/fs01 ticket (PAC: GG_Ksiegowosc)' }, fields: { PAC: 'S-1-5-21-…-1105 (GG_Ksiegowosc), Domain Users' } },
        simple: { pl: 'DC01 wydaje bilet. Jest w nim zapisane, że Anna należy do grupy GG_Ksiegowosc.', en: 'DC01 issues the ticket. It says that Anna is a member of the GG_Ksiegowosc group.' },
        explanation: {
          pl: 'W bilecie (w PAC) są SID-y grup, do których należy użytkowniczka. Ważne przy diagnozie: po dodaniu kogoś do grupy trzeba się wylogować (albo klist purge), bo stary bilet ma starą listę grup!',
          en: 'The ticket PAC carries the SIDs of her groups. Key for troubleshooting: after adding someone to a group they must sign out (or klist purge), because the old ticket has the old group list!',
        },
      },
      {
        id: 'smb-negotiate',
        title: { pl: '5. SMB Negotiate', en: '5. SMB Negotiate' },
        protocol: 'SMB', from: 'PC-KSIEG-01', to: 'FS01', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.30.101', port: 50321 }, dst: { ip: '10.10.10.20', port: 445 },
        app: { protocol: 'SMB', summary: { pl: 'SMB2 Negotiate: dialekty 2.0.2 … 3.1.1', en: 'SMB2 Negotiate: dialects 2.0.2 … 3.1.1' } },
        simple: { pl: 'Komputer i FS01 ustalają, w jakiej wersji protokołu SMB będą rozmawiać.', en: 'The PC and FS01 agree on which SMB protocol version to use.' },
        explanation: {
          pl: 'Po uzgodnieniu TCP (SYN, SYN-ACK, ACK) na porcie 445 klient i serwer wybierają najwyższą wspólną wersję SMB – tu 3.1.1 z ochroną przed downgrade (pre-auth integrity).',
          en: 'After the TCP handshake (SYN, SYN-ACK, ACK) on port 445 client and server pick the highest common SMB dialect – here 3.1.1 with pre-auth integrity.',
        },
      },
      {
        id: 'smb-session',
        title: { pl: '6. Session Setup z biletem Kerberos', en: '6. Session Setup with Kerberos ticket' },
        protocol: 'SMB', from: 'PC-KSIEG-01', to: 'FS01', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.30.101', port: 50321 }, dst: { ip: '10.10.10.20', port: 445 },
        app: { protocol: 'SMB', summary: { pl: 'SMB2 Session Setup (SPNEGO → Kerberos AP-REQ)', en: 'SMB2 Session Setup (SPNEGO → Kerberos AP-REQ)' } },
        simple: { pl: 'Komputer pokazuje bilet. FS01 nie musi pytać DC01, bo wszystko widać w bilecie.', en: 'The PC shows the ticket. FS01 doesn\'t need to ask DC01, because everything is in the ticket.' },
        explanation: {
          pl: 'Klient przekazuje bilet cifs/fs01. FS01 odszyfrowuje go własnym kluczem konta komputera – nie musi pytać DC01 o hasło ani o grupy. Z PAC buduje token dostępu użytkowniczki.',
          en: 'The client hands over the cifs/fs01 ticket. FS01 decrypts it with its own computer account key – no need to ask DC01 for the password or groups. It builds the access token from the PAC.',
        },
      },
      {
        id: 'smb-tree',
        title: { pl: '7. Tree Connect \\\\FS01\\Ksiegowosc', en: '7. Tree Connect \\\\FS01\\Ksiegowosc' },
        protocol: 'SMB', from: 'PC-KSIEG-01', to: 'FS01', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.30.101', port: 50321 }, dst: { ip: '10.10.10.20', port: 445 },
        app: { protocol: 'SMB', summary: { pl: 'SMB2 Tree Connect Request \\\\FS01\\Ksiegowosc', en: 'SMB2 Tree Connect Request \\\\FS01\\Ksiegowosc' } },
        simple: { pl: 'FS01 sprawdza: czy grupa GG_Ksiegowosc może wejść do folderu Ksiegowosc? Może. Gdyby Anny nie było w tej grupie, dostałaby „odmowa dostępu”.', en: 'FS01 checks: is the GG_Ksiegowosc group allowed into the Ksiegowosc folder? Yes. If Anna were not in that group, she would get "access denied".' },
        explanation: {
          pl: 'Teraz serwer sprawdza uprawnienia udziału: GG_Ksiegowosc ma „Change”. Gdyby grupy nie było w tokenie, odpowiedzią byłoby STATUS_ACCESS_DENIED i użytkownik nie zobaczyłby dysku K: – to jedno ze zgłoszeń w trybie Help Desk.',
          en: 'The server now checks share permissions: GG_Ksiegowosc has "Change". Without that group in the token the reply would be STATUS_ACCESS_DENIED and drive K: would not appear – one of the Help Desk tickets.',
        },
      },
      {
        id: 'smb-tree-r',
        title: { pl: '8. NTFS: dostęp przyznany', en: '8. NTFS: access granted' },
        protocol: 'SMB', from: 'FS01', to: 'PC-KSIEG-01', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.10.20', port: 445 }, dst: { ip: '10.10.30.101', port: 50321 },
        app: { protocol: 'SMB', summary: { pl: 'Tree Connect Response STATUS_SUCCESS; Create: Modify', en: 'Tree Connect Response STATUS_SUCCESS; Create: Modify' } },
        simple: { pl: 'Dostęp przyznany. Anna widzi dysk K: i może pracować na plikach.', en: 'Access granted. Anna sees drive K: and can work on the files.' },
        explanation: {
          pl: 'Przy otwieraniu plików działa druga warstwa – NTFS: GG_Ksiegowosc ma „Modify”. Efektywne uprawnienie to część wspólna (najbardziej restrykcyjne z udziału i NTFS). Dysk K: jest gotowy.',
          en: 'Opening files triggers the second layer – NTFS: GG_Ksiegowosc has "Modify". Effective access is the most restrictive of share and NTFS permissions. Drive K: is ready.',
        },
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────────────────
  {
    id: 'internet-nat',
    title: { pl: 'Wyjście do internetu (NAT)', en: 'Going out to the internet (NAT)' },
    summary: { pl: 'Jak komputer z firmy wychodzi do internetu przez router.', en: 'How a company PC reaches the internet through the router.' },
    steps: [
      {
        id: 'dns-q',
        title: { pl: '1. DNS: pytanie do DC01', en: '1. DNS: query to DC01' },
        protocol: 'DNS', from: 'PC-BIURO-02', to: 'DC01', transport: 'UDP',
        src: { ip: '10.10.20.102', port: 62011 }, dst: { ip: '10.10.10.10', port: 53 },
        app: { protocol: 'DNS', summary: { pl: 'DNS Query A portal.example.com', en: 'DNS Query A portal.example.com' } },
        simple: { pl: 'Piotr wpisuje w przeglądarce portal.example.com. Komputer pyta DC01, jaki to adres.', en: 'Piotr types portal.example.com in the browser. The PC asks DC01 for the address.' },
        explanation: {
          pl: 'Komputer w domenie pyta zawsze DNS-a AD – także o nazwy internetowe.',
          en: 'A domain PC always asks the AD DNS – also for internet names.',
        },
      },
      {
        id: 'fwd-q',
        title: { pl: '2. Forwarder: DC01 pyta 9.9.9.9', en: '2. Forwarder: DC01 asks 9.9.9.9' },
        protocol: 'DNS', from: 'DC01', to: 'INTERNET', transport: 'UDP',
        src: { ip: '10.10.10.10', port: 53124 }, dst: { ip: '9.9.9.9', port: 53 },
        app: { protocol: 'DNS', summary: { pl: 'DNS Query A portal.example.com (rekursja przez forwarder)', en: 'DNS Query A portal.example.com (recursion via forwarder)' } },
        simple: { pl: 'DC01 nie zna adresów z internetu, więc pyta zewnętrzny DNS. Router R1 podmienia po drodze firmowy adres na publiczny adres firmy.', en: 'DC01 doesn\'t know internet addresses, so it asks an external DNS. On the way, router R1 swaps the company\'s internal address for its public address.' },
        explanation: {
          pl: 'DC01 nie jest autorytatywny dla example.com, więc przekazuje pytanie do skonfigurowanego forwardera. Na R1 działa PAT: na łączu WAN adres źródłowy 10.10.10.10 zamienia się na publiczny 203.0.113.10 (adresy 10.x nie są routowane w internecie).',
          en: 'DC01 is not authoritative for example.com, so it forwards the query to the configured forwarder. R1 performs PAT: on the WAN link the source 10.10.10.10 becomes the public 203.0.113.10 (10.x is not routable on the internet).',
        },
      },
      {
        id: 'fwd-r',
        title: { pl: '3. Odpowiedź wraca przez NAT', en: '3. The answer comes back through NAT' },
        protocol: 'DNS', from: 'INTERNET', to: 'DC01', transport: 'UDP',
        src: { ip: '9.9.9.9', port: 53 }, dst: { ip: '10.10.10.10', port: 53124 },
        app: { protocol: 'DNS', summary: { pl: 'A portal.example.com = 198.51.100.24', en: 'A portal.example.com = 198.51.100.24' } },
        simple: { pl: 'Odpowiedź wraca do R1. Router pamięta, kto pytał, i przekazuje ją do DC01.', en: 'The answer comes back to R1. The router remembers who asked and passes it to DC01.' },
        explanation: {
          pl: 'Odpowiedź przychodzi na 203.0.113.10:53124. R1 znajduje wpis w tabeli translacji i podmienia adres docelowy z powrotem na 10.10.10.10:53124. DC01 zapisuje wynik w cache.',
          en: 'The reply arrives at 203.0.113.10:53124. R1 finds the translation entry and rewrites the destination back to 10.10.10.10:53124. DC01 caches the result.',
        },
      },
      {
        id: 'dns-r',
        title: { pl: '4. DC01 odpowiada klientowi', en: '4. DC01 answers the client' },
        protocol: 'DNS', from: 'DC01', to: 'PC-BIURO-02', transport: 'UDP',
        src: { ip: '10.10.10.10', port: 53 }, dst: { ip: '10.10.20.102', port: 62011 },
        app: { protocol: 'DNS', summary: { pl: 'A portal.example.com = 198.51.100.24', en: 'A portal.example.com = 198.51.100.24' } },
        simple: { pl: 'DC01 podaje komputerowi adres strony.', en: 'DC01 gives the PC the website\'s address.' },
        explanation: { pl: 'Klient zna już adres serwera WWW.', en: 'The client now knows the web server address.' },
      },
      {
        id: 'syn',
        title: { pl: '5. TCP SYN na 443', en: '5. TCP SYN to 443' },
        protocol: 'HTTPS', from: 'PC-BIURO-02', to: 'INTERNET', transport: 'TCP', tcpFlags: 'SYN',
        src: { ip: '10.10.20.102', port: 51034 }, dst: { ip: '198.51.100.24', port: 443 },
        app: { protocol: 'HTTPS', summary: { pl: 'TCP SYN – początek uzgadniania', en: 'TCP SYN – handshake starts' } },
        simple: { pl: 'Komputer zaczyna połączenie ze stroną. R1 znowu podmienia adres i zapisuje to w swojej tabeli (NAT).', en: 'The PC starts the connection to the site. R1 swaps the address again and writes it down in its table (NAT).' },
        explanation: {
          pl: 'Cel jest poza siecią 10.10.20.0/24, więc ramka idzie do bramy (MAC SVI Vlan20). SW-CORE ma trasę domyślną do R1, R1 do ISP. Na R1 powstaje nowy wpis PAT: 10.10.20.102:51034 ↔ 203.0.113.10:51034. Zwróć uwagę w inspektorze: MAC zmienia się na każdym routerze, IP – tylko na NAT.',
          en: 'The target is outside 10.10.20.0/24, so the frame goes to the gateway (Vlan20 SVI MAC). SW-CORE has a default route to R1, R1 to the ISP. R1 creates a new PAT entry: 10.10.20.102:51034 ↔ 203.0.113.10:51034. In the inspector: MAC changes at every router, IP only at NAT.',
        },
      },
      {
        id: 'synack',
        title: { pl: '6. TCP SYN-ACK', en: '6. TCP SYN-ACK' },
        protocol: 'HTTPS', from: 'INTERNET', to: 'PC-BIURO-02', transport: 'TCP', tcpFlags: 'SYN, ACK',
        src: { ip: '198.51.100.24', port: 443 }, dst: { ip: '10.10.20.102', port: 51034 },
        app: { protocol: 'HTTPS', summary: { pl: 'TCP SYN-ACK', en: 'TCP SYN-ACK' } },
        simple: { pl: 'Strona odpowiada. R1 sprawdza tabelę i odsyła odpowiedź do komputera Piotra.', en: 'The site answers. R1 checks its table and sends the reply to Piotr\'s PC.' },
        explanation: {
          pl: 'Serwer odpowiada na adres publiczny; R1 odwraca translację. Klient odsyła ACK (pominięty) i połączenie TCP jest zestawione.',
          en: 'The server replies to the public address; R1 reverses the translation. The client sends ACK (skipped) and the TCP connection is up.',
        },
      },
      {
        id: 'tls',
        title: { pl: '7. TLS ClientHello (SNI)', en: '7. TLS ClientHello (SNI)' },
        protocol: 'HTTPS', from: 'PC-BIURO-02', to: 'INTERNET', transport: 'TCP', tcpFlags: 'PSH, ACK',
        src: { ip: '10.10.20.102', port: 51034 }, dst: { ip: '198.51.100.24', port: 443 },
        app: { protocol: 'HTTPS', summary: { pl: 'TLS 1.3 ClientHello, SNI portal.example.com', en: 'TLS 1.3 ClientHello, SNI portal.example.com' }, fields: { Version: 'TLS 1.3', SNI: 'portal.example.com', ALPN: 'h2, http/1.1' } },
        simple: { pl: 'Zaczyna się szyfrowane połączenie HTTPS. Strona się ładuje.', en: 'The encrypted HTTPS connection starts. The page loads.' },
        explanation: {
          pl: 'Ten sam wpis NAT obsługuje dalszą część połączenia. Od tego momentu treść jest szyfrowana – widać tylko nazwę serwera (SNI). Wpis PAT wygaśnie po zakończeniu sesji TCP (timeout).',
          en: 'The same NAT entry carries the rest of the connection. From here the content is encrypted – only the server name (SNI) is visible. The PAT entry expires after the TCP session ends (timeout).',
        },
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────────────────
  {
    id: 'guest-acl',
    title: { pl: 'Gość z Wi-Fi a firmowy serwer (ACL)', en: 'Wi-Fi guest vs company server (ACL)' },
    summary: { pl: 'Dlaczego gość z Wi-Fi ma internet, ale nie widzi firmowych serwerów.', en: 'Why a Wi-Fi guest gets internet but cannot see company servers.' },
    steps: [
      {
        id: 'dns',
        title: { pl: '1. DNS gościa: fs01.firma.local?', en: '1. Guest DNS: fs01.firma.local?' },
        protocol: 'DNS', from: 'GOSC-LAPTOP', to: 'INTERNET', transport: 'UDP',
        src: { ip: '10.10.40.117', port: 55120 }, dst: { ip: '9.9.9.9', port: 53 },
        app: { protocol: 'DNS', summary: { pl: 'DNS Query A fs01.firma.local', en: 'DNS Query A fs01.firma.local' } },
        simple: { pl: 'Gość na Wi-Fi próbuje znaleźć firmowy serwer plików po nazwie. Jego laptop pyta publiczny DNS, a nie firmowy.', en: 'A guest on Wi-Fi tries to find the company file server by name. The laptop asks a public DNS, not the company one.' },
        explanation: {
          pl: 'Gość dostał z DHCP publiczny DNS 9.9.9.9 – pytanie idzie do internetu (ACL przepuszcza, reguła 30), a nie do DC01.',
          en: 'The guest got public DNS 9.9.9.9 from DHCP – the query goes to the internet (ACL permits, rule 30), not to DC01.',
        },
      },
      {
        id: 'nx',
        title: { pl: '2. NXDOMAIN', en: '2. NXDOMAIN' },
        protocol: 'DNS', from: 'INTERNET', to: 'GOSC-LAPTOP', transport: 'UDP',
        src: { ip: '9.9.9.9', port: 53 }, dst: { ip: '10.10.40.117', port: 55120 },
        app: { protocol: 'DNS', summary: { pl: 'NXDOMAIN – taka nazwa nie istnieje', en: 'NXDOMAIN – no such name' } },
        simple: { pl: 'Publiczny DNS nie zna nazwy fs01.firma.local. Gość nawet nie wie, gdzie szukać.', en: 'The public DNS doesn\'t know fs01.firma.local. The guest doesn\'t even know where to look.' },
        explanation: {
          pl: 'Strefa firma.local istnieje tylko w AD – z zewnątrz jej nie widać. Pierwsza warstwa ochrony to brak wiedzy.',
          en: 'The firma.local zone exists only in AD – it is invisible from outside. The first layer of protection is not knowing.',
        },
      },
      {
        id: 'syn-blocked',
        title: { pl: '3. Próba po IP: TCP SYN na 10.10.10.20:445', en: '3. Trying by IP: TCP SYN to 10.10.10.20:445' },
        protocol: 'SMB', from: 'GOSC-LAPTOP', to: 'FS01', transport: 'TCP', tcpFlags: 'SYN',
        src: { ip: '10.10.40.117', port: 52211 }, dst: { ip: '10.10.10.20', port: 445 },
        app: { protocol: 'SMB', summary: { pl: 'TCP SYN → 10.10.10.20:445', en: 'TCP SYN → 10.10.10.20:445' } },
        simple: { pl: 'Gość próbuje wpisać adres IP serwera. Przełącznik główny ma regułę: „goście nie wchodzą do sieci firmowej” i blokuje pakiet. Serwer nawet go nie widzi.', en: 'The guest tries the server\'s IP address. The core switch has a rule: "guests don\'t enter the company network" and blocks the packet. The server never even sees it.' },
        explanation: {
          pl: 'Gość zna adres i wpisuje \\\\10.10.10.20. Ramka dociera do bramy – SVI Vlan40 na SW-CORE. Zanim przełącznik zroutuje pakiet, sprawdza ACL wejściową GOSCIE-IN: reguła 20 „deny ip 10.10.40.0 0.0.0.255 10.10.0.0 0.0.255.255” pasuje – pakiet jest odrzucany. FS01 nawet go nie widzi.',
          en: 'The guest knows the address and types \\\\10.10.10.20. The frame reaches the gateway – SVI Vlan40 on SW-CORE. Before routing, the switch checks inbound ACL GOSCIE-IN: rule 20 "deny ip 10.10.40.0 0.0.0.255 10.10.0.0 0.0.255.255" matches – the packet is dropped. FS01 never sees it.',
        },
        simplification: {
          pl: 'Domyślnie IOS odsyła wtedy ICMP „administratively prohibited” (typ 3, kod 13), o ile nie wyłączono tego poleceniem no ip unreachables – pomijamy tę odpowiedź.',
          en: 'By default IOS replies with ICMP "administratively prohibited" (type 3, code 13) unless no ip unreachables is set – we skip that reply.',
        },
      },
      {
        id: 'https-ok',
        title: { pl: '4. HTTPS do internetu – działa', en: '4. HTTPS to the internet – works' },
        protocol: 'HTTPS', from: 'GOSC-LAPTOP', to: 'INTERNET', transport: 'TCP', tcpFlags: 'SYN',
        src: { ip: '10.10.40.117', port: 52212 }, dst: { ip: '198.51.100.24', port: 443 },
        app: { protocol: 'HTTPS', summary: { pl: 'TCP SYN → 198.51.100.24:443', en: 'TCP SYN → 198.51.100.24:443' } },
        simple: { pl: 'Za to internet działa normalnie. Goście mają tylko internet, a firmowe dane są bezpieczne.', en: 'The internet works normally though. Guests only get internet, and company data stays safe.' },
        explanation: {
          pl: 'Cel jest poza 10.10.0.0/16, więc reguła 20 nie pasuje, a reguła 30 „permit ip 10.10.40.0 0.0.0.255 any” przepuszcza. Pakiet przechodzi przez R1 z PAT. Izolacja gości działa: internet tak, sieć firmowa nie.',
          en: 'The target is outside 10.10.0.0/16, so rule 20 does not match and rule 30 "permit ip 10.10.40.0 0.0.0.255 any" lets it through. The packet goes via R1 with PAT. Guest isolation works: internet yes, corporate network no.',
        },
      },
    ],
  },
];

export const scenarios: Scenario[] = [...baseScenarios, ...moreScenarios];
