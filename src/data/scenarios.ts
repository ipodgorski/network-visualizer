/**
 * Scenariusze krok po kroku.
 * Każdy krok opisuje JEDEN komunikat: skąd → dokąd, porty, protokół i wyjaśnienie.
 * Trasę przez sieć, adresy MAC na każdym skoku i tagi 802.1Q liczy silnik (engine/packetBuilder.ts),
 * więc po podmianie topologii scenariusze nadal „jadą” właściwymi łączami.
 */
import type { Scenario } from '../types';

const XID = '0x3903f326';
const CLIENT_MAC = '3c:52:82:1a:20:65';

export const scenarios: Scenario[] = [
  {
    id: 'dhcp-dora',
    title: { pl: 'DHCP DORA – komputer dostaje adres', en: 'DHCP DORA – a PC gets an address' },
    summary: {
      pl: 'PC-BIURO-01 startuje bez adresu IP. Discover, Offer, Request, Ack – przez relay (ip helper-address) na SW-CORE, bo serwer DHCP jest w innym VLAN-ie.',
      en: 'PC-BIURO-01 boots with no IP address. Discover, Offer, Request, Ack – via the relay (ip helper-address) on SW-CORE, because the DHCP server is in another VLAN.',
    },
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
        explanation: {
          pl: 'Komputer nie ma jeszcze adresu, więc nadaje z 0.0.0.0 na 255.255.255.255 (UDP 68 → 67). Ramka z docelowym MAC ff:ff:ff:ff:ff:ff zalewa cały VLAN 20 – dostaje ją drugi PC, drukarka i interfejs Vlan20 na SW-CORE. Serwera DHCP w tym VLAN-ie nie ma.',
          en: 'The PC has no address yet, so it sends from 0.0.0.0 to 255.255.255.255 (UDP 68 → 67). A frame to ff:ff:ff:ff:ff:ff floods all of VLAN 20 – the other PC, the printer and the Vlan20 interface on SW-CORE get it. There is no DHCP server in this VLAN.',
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
        explanation: {
          pl: 'Sonda ARP (RFC 5227): jeśli ktoś odpowie, adres jest zajęty i klient odeśle DHCPDECLINE. Nikt nie odpowiada – adres jest wolny, komputer jest gotowy do logowania w domenie.',
          en: 'ARP probe (RFC 5227): if anyone replies, the address is taken and the client sends DHCPDECLINE. Nobody replies – the address is free and the PC is ready for domain logon.',
        },
      },
    ],
  },
];
