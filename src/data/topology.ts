/**
 * ============================================================================
 *  TOPOLOGIA SIECI – jedyne źródło prawdy o urządzeniach, adresacji i łączach.
 * ============================================================================
 *  Podmień ten plik na odwzorowanie własnego projektu z Packet Tracera.
 *  Zasady:
 *   • każde łącze wskazuje urządzenie i NAZWĘ interfejsu po obu stronach,
 *   • VLAN łącza silnik wylicza z portów access (trunk przenosi VLAN segmentu),
 *   • `layout` to współrzędne na mapie (widok dopasowuje się sam); serwery i Wi-Fi gości stoją z boków rdzenia,
 *   • publiczne adresy pochodzą z puli dokumentacyjnej RFC 5737 (203.0.113.0/24).
 */
import type { Topology } from '../types';

/** Wspólny MAC wszystkich SVI na Catalyst – tak to wygląda w praktyce (`show interfaces vlan X`). */
const CORE_SVI_MAC = '00:d0:58:aa:01:00';

export const topology: Topology = {
  domain: 'firma.local',
  publicIp: '203.0.113.10',

  vlans: [
    {
      id: 10,
      name: { pl: 'Serwery', en: 'Servers' },
      subnet: '10.10.10.0/24',
      gateway: '10.10.10.1',
      color: '#818cf8',
    },
    {
      id: 20,
      name: { pl: 'Biuro', en: 'Office' },
      subnet: '10.10.20.0/24',
      gateway: '10.10.20.1',
      color: '#38bdf8',
      dhcpScope: { from: '10.10.20.100', to: '10.10.20.200', dns: ['10.10.10.10'], leaseHours: 8 * 24 },
    },
    {
      id: 30,
      name: { pl: 'Księgowość', en: 'Accounting' },
      subnet: '10.10.30.0/24',
      gateway: '10.10.30.1',
      color: '#34d399',
      dhcpScope: { from: '10.10.30.100', to: '10.10.30.200', dns: ['10.10.10.10'], leaseHours: 8 * 24 },
    },
    {
      id: 40,
      name: { pl: 'Goście Wi-Fi', en: 'Guest Wi-Fi' },
      subnet: '10.10.40.0/24',
      gateway: '10.10.40.1',
      color: '#fb7185',
      // Goście dostają publiczny DNS – nie powinni nawet znać nazw z domeny firma.local.
      dhcpScope: { from: '10.10.40.100', to: '10.10.40.250', dns: ['9.9.9.9'], leaseHours: 4 },
      isolated: true,
      zoneExtend: { side: 'right', by: 65 },
    },
    {
      id: 50,
      name: { pl: 'IT', en: 'IT' },
      subnet: '10.10.50.0/24',
      gateway: '10.10.50.1',
      color: '#fbbf24',
      dhcpScope: { from: '10.10.50.100', to: '10.10.50.200', dns: ['10.10.10.10'], leaseHours: 8 * 24 },
    },
    {
      id: 60,
      name: { pl: 'Sprzedaż', en: 'Sales' },
      subnet: '10.10.60.0/24',
      gateway: '10.10.60.1',
      color: '#c084fc',
      dhcpScope: { from: '10.10.60.100', to: '10.10.60.200', dns: ['10.10.10.10'], leaseHours: 8 * 24 },
    },
    {
      id: 70,
      name: { pl: 'Wi-Fi firmowe', en: 'Staff Wi-Fi' },
      subnet: '10.10.70.0/24',
      gateway: '10.10.70.1',
      color: '#2dd4bf',
      // Laptopy pracowników: ten sam DNS (DC01) co kable – w domenie działa wszystko, krótsza dzierżawa
      dhcpScope: { from: '10.10.70.100', to: '10.10.70.250', dns: ['10.10.10.10'], leaseHours: 24 },
      zoneExtend: { side: 'left', by: 65 },
    },
    {
      id: 99,
      name: { pl: 'Zarządzanie', en: 'Management' },
      subnet: '10.10.99.0/24',
      gateway: '10.10.99.1',
      color: '#a3a3a3',
    },
  ],

  devices: [
    // ─────────────── Warstwa 0: Internet ───────────────
    {
      id: 'INTERNET',
      hostname: 'Internet / ISP',
      kind: 'internet',
      role: { pl: 'Dostawca internetu', en: 'Internet service provider' },
      interfaces: [
        {
          name: 'ISP-GW',
          mac: '00:00:0c:9f:f0:01',
          mode: 'wan',
          ip: { address: '203.0.113.9', prefix: 29, source: 'static' },
          status: 'up',
        },
      ],
      layout: { x: 855, y: 50, layer: 0, portrait: { x: 325, y: 60 } },
    },

    // ─────────────── Warstwa 1: router brzegowy ───────────────
    {
      id: 'R1',
      hostname: 'R1',
      kind: 'router',
      role: { pl: 'Router brzegowy z firewallem: NAT/PAT, ochrona przed ruchem z internetu, VPN dla pracy zdalnej', en: 'Edge router with firewall: NAT/PAT, protection from internet traffic, VPN for remote work' },
      os: 'Cisco ISR 4331 – IOS XE',
      interfaces: [
        {
          name: 'Gi0/0/0',
          mac: '00:d0:58:aa:00:01',
          mode: 'routed',
          description: 'LAN – do SW-CORE',
          ip: { address: '10.10.255.1', prefix: 30, source: 'static' },
          nat: 'inside',
          status: 'up',
        },
        {
          name: 'Gi0/0/1',
          mac: '00:d0:58:aa:00:02',
          mode: 'wan',
          description: 'WAN – ISP 300/50 Mb/s',
          ip: { address: '203.0.113.10', prefix: 29, gateway: '203.0.113.9', source: 'static' },
          nat: 'outside',
          status: 'up',
        },
      ],
      services: [
        { name: 'SSH', port: 22, transport: 'TCP', running: true },
        { name: 'NAT/PAT', port: 0, transport: 'TCP/UDP', running: true },
        { name: 'Firewall (Zone-Based)', port: 0, transport: 'TCP/UDP', running: true, description: { pl: 'Z internetu do środka wpuszcza tylko odpowiedzi na ruch, który zaczął się w firmie', en: 'From the internet it only lets in replies to traffic started inside the company' } },
        { name: 'VPN IKEv2/IPsec', port: 500, transport: 'UDP', running: true, description: { pl: 'Tunel dla pracowników zdalnych (UDP 500 i 4500), logowanie kontem z AD + MFA', en: 'Tunnel for remote staff (UDP 500 and 4500), sign-in with an AD account + MFA' } },
      ],
      tags: [{ pl: 'NAT', en: 'NAT' }, { pl: 'Firewall', en: 'Firewall' }, { pl: 'VPN', en: 'VPN' }],
      layout: { x: 855, y: 170, layer: 1, tagSide: 'left', portrait: { x: 325, y: 180 } },
      configRefs: ['r1-nat', 'r1-firewall', 'r1-vpn', 'r1-routes'],
    },

    // ─────────────── Warstwa 2: przełącznik rdzeniowy L3 ───────────────
    {
      id: 'SW-CORE',
      hostname: 'SW-CORE',
      kind: 'l3switch',
      role: { pl: 'Przełącznik rdzeniowy L3 (routing między VLAN-ami)', en: 'L3 core switch (inter-VLAN routing)' },
      os: 'Cisco Catalyst 3650 – IOS XE',
      interfaces: [
        // Port routowany (no switchport) – sieć tranzytowa /30 do routera
        { name: 'Gi1/0/24', mac: '00:d0:58:aa:01:18', mode: 'routed', description: 'Do R1', ip: { address: '10.10.255.2', prefix: 30, source: 'static' }, status: 'up' },
        // Porty 10 Gb/s do serwerów
        { name: 'Te1/1/1', mac: '00:d0:58:aa:01:31', mode: 'access', accessVlan: 10, description: 'DC01', status: 'up' },
        { name: 'Te1/1/2', mac: '00:d0:58:aa:01:32', mode: 'access', accessVlan: 10, description: 'FS01', status: 'up' },
        // Trunki do przełączników dostępowych – tylko potrzebne VLAN-y (dobra praktyka)
        { name: 'Gi1/0/1', mac: '00:d0:58:aa:01:01', mode: 'trunk', allowedVlans: [20, 99], nativeVlan: 999, description: 'Trunk do SW-BIURO', status: 'up' },
        { name: 'Gi1/0/2', mac: '00:d0:58:aa:01:02', mode: 'trunk', allowedVlans: [30, 99], nativeVlan: 999, description: 'Trunk do SW-KSIEG', status: 'up' },
        // Jeden punkt dostępowy nadaje dwie sieci Wi-Fi (SSID) – każda w swoim VLAN-ie, więc port to trunk
        { name: 'Gi1/0/3', mac: '00:d0:58:aa:01:03', mode: 'trunk', allowedVlans: [40, 70, 99], nativeVlan: 99, description: 'Trunk do AP-01 (SSID Firma + Firma-Goscie, zarządzanie AP w natywnym VLAN 99)', status: 'up' },
        { name: 'Gi1/0/4', mac: '00:d0:58:aa:01:04', mode: 'trunk', allowedVlans: [50, 99], nativeVlan: 999, description: 'Trunk do SW-IT', status: 'up' },
        { name: 'Gi1/0/5', mac: '00:d0:58:aa:01:05', mode: 'trunk', allowedVlans: [60, 99], nativeVlan: 999, description: 'Trunk do SW-SPRZED', status: 'up' },
        // Interfejsy SVI – bramy domyślne VLAN-ów
        { name: 'Vlan10', mac: CORE_SVI_MAC, mode: 'svi', accessVlan: 10, ip: { address: '10.10.10.1', prefix: 24, source: 'static' }, status: 'up' },
        { name: 'Vlan20', mac: CORE_SVI_MAC, mode: 'svi', accessVlan: 20, ip: { address: '10.10.20.1', prefix: 24, source: 'static' }, helperAddress: '10.10.10.10', status: 'up' },
        { name: 'Vlan30', mac: CORE_SVI_MAC, mode: 'svi', accessVlan: 30, ip: { address: '10.10.30.1', prefix: 24, source: 'static' }, helperAddress: '10.10.10.10', status: 'up' },
        { name: 'Vlan40', mac: CORE_SVI_MAC, mode: 'svi', accessVlan: 40, ip: { address: '10.10.40.1', prefix: 24, source: 'static' }, helperAddress: '10.10.10.10', aclIn: 'GOSCIE-IN', status: 'up' },
        { name: 'Vlan50', mac: CORE_SVI_MAC, mode: 'svi', accessVlan: 50, ip: { address: '10.10.50.1', prefix: 24, source: 'static' }, helperAddress: '10.10.10.10', status: 'up' },
        { name: 'Vlan60', mac: CORE_SVI_MAC, mode: 'svi', accessVlan: 60, ip: { address: '10.10.60.1', prefix: 24, source: 'static' }, helperAddress: '10.10.10.10', status: 'up' },
        { name: 'Vlan70', mac: CORE_SVI_MAC, mode: 'svi', accessVlan: 70, ip: { address: '10.10.70.1', prefix: 24, source: 'static' }, helperAddress: '10.10.10.10', status: 'up' },
        { name: 'Vlan99', mac: CORE_SVI_MAC, mode: 'svi', accessVlan: 99, ip: { address: '10.10.99.1', prefix: 24, source: 'static' }, status: 'up' },
      ],
      services: [{ name: 'SSH', port: 22, transport: 'TCP', running: true }],
      layout: { x: 855, y: 300, layer: 2, portrait: { x: 325, y: 310 } },
      configRefs: ['core-vlans', 'core-svi-helper', 'core-trunk', 'core-acl-guest'],
    },

    // ─────────────── VLAN 10 – serwery ───────────────
    {
      id: 'DC01',
      hostname: 'DC01',
      kind: 'server',
      role: { pl: 'Kontroler domeny: AD DS, DNS, DHCP', en: 'Domain controller: AD DS, DNS, DHCP' },
      os: 'Windows Server 2022',
      vlan: 10,
      interfaces: [
        {
          name: 'Ethernet0',
          mac: '00:15:5d:0a:10:10',
          mode: 'host',
          // DC wskazuje na siebie jako DNS (najpierw własny adres, potem loopback)
          ip: { address: '10.10.10.10', prefix: 24, gateway: '10.10.10.1', dns: ['10.10.10.10', '127.0.0.1'], source: 'static' },
          status: 'up',
        },
      ],
      services: [
        { name: 'DNS', port: 53, transport: 'TCP/UDP', running: true, description: { pl: 'Strefa firma.local + rekordy SRV, forwarder do internetu', en: 'firma.local zone + SRV records, forwarder to the internet' } },
        { name: 'Kerberos', port: 88, transport: 'TCP/UDP', running: true, description: { pl: 'KDC – bilety TGT i TGS', en: 'KDC – TGT and service tickets' } },
        { name: 'LDAP', port: 389, transport: 'TCP/UDP', running: true, description: { pl: 'Katalog AD – użytkownicy, grupy, GPO', en: 'AD directory – users, groups, GPOs' } },
        { name: 'SMB', port: 445, transport: 'TCP', running: true, description: { pl: 'Udziały SYSVOL i NETLOGON (GPO, skrypty)', en: 'SYSVOL and NETLOGON shares (GPOs, scripts)' } },
        { name: 'DHCP', port: 67, transport: 'UDP', running: true, description: { pl: 'Zakresy dla VLAN 20, 30, 40, 50, 60, 70', en: 'Scopes for VLAN 20, 30, 40, 50, 60, 70' } },
        { name: 'Kerberos kpasswd', port: 464, transport: 'TCP/UDP', running: true },
        { name: 'Global Catalog', port: 3268, transport: 'TCP', running: true },
        { name: 'RPC Endpoint Mapper', port: 135, transport: 'TCP', running: true },
        { name: 'RADIUS (NPS)', port: 1812, transport: 'UDP', running: true, description: { pl: 'Sprawdza login do Wi-Fi „Firma” i do VPN (z rozszerzeniem MFA)', en: 'Checks sign-ins to the "Firma" Wi-Fi and the VPN (with the MFA extension)' } },
      ],
      tags: [{ pl: 'Active Directory', en: 'Active Directory' }, { pl: 'DNS', en: 'DNS' }, { pl: 'DHCP', en: 'DHCP' }],
      layout: { x: 330, y: 215, layer: 3, zone: 10, portrait: { x: 90, y: 235 } },
      configRefs: ['dc-install', 'dc-ous-users', 'dc-dhcp', 'dc-gpo'],
      adComputer: { ou: 'OU=Domain Controllers,DC=firma,DC=local' },
    },
    {
      id: 'FS01',
      hostname: 'FS01',
      kind: 'server',
      role: { pl: 'Serwer plików i wydruku', en: 'File and print server' },
      os: 'Windows Server 2022',
      vlan: 10,
      interfaces: [
        {
          name: 'Ethernet0',
          mac: '00:15:5d:0a:10:20',
          mode: 'host',
          ip: { address: '10.10.10.20', prefix: 24, gateway: '10.10.10.1', dns: ['10.10.10.10'], source: 'static' },
          status: 'up',
        },
      ],
      services: [
        { name: 'SMB', port: 445, transport: 'TCP', running: true, description: { pl: 'Udziały działów: \\\\FS01\\Biuro, Ksiegowosc, IT, Sprzedaz', en: 'Department shares: \\\\FS01\\Biuro, Ksiegowosc, IT, Sprzedaz' } },
        { name: 'Print Spooler (RPC)', port: 135, transport: 'TCP', running: true },
      ],
      tags: [{ pl: 'Dyski sieciowe', en: 'File shares' }, { pl: 'Drukarki', en: 'Printers' }],
      layout: { x: 330, y: 345, layer: 3, zone: 10, portrait: { x: 90, y: 368 } },
      configRefs: ['fs-shares'],
      adComputer: { ou: 'OU=Serwery,DC=firma,DC=local' },
    },

    // ─────────────── VLAN 20 – biuro ───────────────
    {
      id: 'SW-BIURO',
      hostname: 'SW-BIURO',
      kind: 'switch',
      role: { pl: 'Przełącznik dostępowy – biuro', en: 'Access switch – office' },
      os: 'Cisco Catalyst 2960-X',
      interfaces: [
        { name: 'Gi1/0/24', mac: '00:d0:58:bb:20:18', mode: 'trunk', allowedVlans: [20, 99], nativeVlan: 999, description: 'Uplink do SW-CORE', status: 'up' },
        { name: 'Gi1/0/1', mac: '00:d0:58:bb:20:01', mode: 'access', accessVlan: 20, description: 'PC-BIURO-01', status: 'up' },
        { name: 'Gi1/0/2', mac: '00:d0:58:bb:20:02', mode: 'access', accessVlan: 20, description: 'PC-BIURO-02', status: 'up' },
        { name: 'Gi1/0/3', mac: '00:d0:58:bb:20:03', mode: 'access', accessVlan: 20, description: 'Drukarka', status: 'up' },
        { name: 'Gi1/0/4', mac: '00:d0:58:bb:20:04', mode: 'access', accessVlan: 20, description: 'PC-BIURO-03', status: 'up' },
        { name: 'Vlan99', mac: '00:d0:58:bb:20:00', mode: 'svi', accessVlan: 99, ip: { address: '10.10.99.11', prefix: 24, gateway: '10.10.99.1', source: 'static' }, status: 'up' },
      ],
      layout: { x: 300, y: 520, layer: 3, zone: 20, portrait: { x: 170, y: 540 } },
      configRefs: ['access-ports'],
    },
    {
      id: 'PC-BIURO-01',
      hostname: 'PC-BIURO-01',
      kind: 'pc',
      role: { pl: 'Komputer – biuro', en: 'Workstation – office' },
      os: 'Windows 11 Pro',
      vlan: 20,
      interfaces: [
        {
          name: 'Ethernet',
          mac: '3c:52:82:1a:20:65',
          mode: 'host',
          ip: { address: '10.10.20.101', prefix: 24, gateway: '10.10.20.1', dns: ['10.10.10.10'], source: 'dhcp' },
          status: 'up',
        },
      ],
      layout: { x: 150, y: 690, layer: 4, zone: 20, portrait: { x: 105, y: 680 } },
      adComputer: { ou: 'OU=Komputery,DC=firma,DC=local' },
      loggedOnUser: 'jkowalska',
    },
    {
      id: 'PC-BIURO-02',
      hostname: 'PC-BIURO-02',
      kind: 'pc',
      role: { pl: 'Komputer – biuro', en: 'Workstation – office' },
      os: 'Windows 11 Pro',
      vlan: 20,
      interfaces: [
        {
          name: 'Ethernet',
          mac: '3c:52:82:1a:20:9b',
          mode: 'host',
          ip: { address: '10.10.20.102', prefix: 24, gateway: '10.10.20.1', dns: ['10.10.10.10'], source: 'dhcp' },
          status: 'up',
        },
      ],
      layout: { x: 250, y: 760, layer: 4, zone: 20, portrait: { x: 235, y: 680 } },
      adComputer: { ou: 'OU=Komputery,DC=firma,DC=local' },
      loggedOnUser: 'pnowak',
    },
    {
      id: 'PRN-BIURO',
      hostname: 'PRN-BIURO',
      kind: 'printer',
      role: { pl: 'Drukarka sieciowa', en: 'Network printer' },
      vlan: 20,
      interfaces: [
        {
          name: 'Ethernet',
          mac: '00:80:77:4e:20:fa',
          mode: 'host',
          // Adres stały spoza puli DHCP – drukarka nie może „wędrować”
          ip: { address: '10.10.20.250', prefix: 24, gateway: '10.10.20.1', dns: ['10.10.10.10'], source: 'static' },
          status: 'up',
        },
      ],
      services: [
        { name: 'RAW / JetDirect', port: 9100, transport: 'TCP', running: true },
        { name: 'IPP', port: 631, transport: 'TCP', running: true },
      ],
      layout: { x: 450, y: 760, layer: 4, zone: 20, portrait: { x: 215, y: 820 } },
    },

    {
      id: 'PC-BIURO-03',
      hostname: 'PC-BIURO-03',
      kind: 'pc',
      role: { pl: 'Komputer – biuro', en: 'Workstation – office' },
      os: 'Windows 11 Pro',
      vlan: 20,
      interfaces: [
        { name: 'Ethernet', mac: '3c:52:82:1a:20:c7', mode: 'host', ip: { address: '10.10.20.103', prefix: 24, gateway: '10.10.20.1', dns: ['10.10.10.10'], source: 'dhcp' }, status: 'up' },
      ],
      layout: { x: 350, y: 690, layer: 4, zone: 20, portrait: { x: 125, y: 820 } },
      adComputer: { ou: 'OU=Komputery,DC=firma,DC=local' },
      loggedOnUser: 'mzielinski',
    },

    // ─────────────── VLAN 30 – księgowość ───────────────
    {
      id: 'SW-KSIEG',
      hostname: 'SW-KSIEG',
      kind: 'switch',
      role: { pl: 'Przełącznik dostępowy – księgowość', en: 'Access switch – accounting' },
      os: 'Cisco Catalyst 2960-X',
      interfaces: [
        { name: 'Gi1/0/24', mac: '00:d0:58:bb:30:18', mode: 'trunk', allowedVlans: [30, 99], nativeVlan: 999, description: 'Uplink do SW-CORE', status: 'up' },
        { name: 'Gi1/0/1', mac: '00:d0:58:bb:30:01', mode: 'access', accessVlan: 30, description: 'PC-KSIEG-01', status: 'up' },
        { name: 'Gi1/0/2', mac: '00:d0:58:bb:30:02', mode: 'access', accessVlan: 30, description: 'PC-KSIEG-02', status: 'up' },
        { name: 'Gi1/0/3', mac: '00:d0:58:bb:30:03', mode: 'access', accessVlan: 30, description: 'PC-KSIEG-03', status: 'up' },
        { name: 'Vlan99', mac: '00:d0:58:bb:30:00', mode: 'svi', accessVlan: 99, ip: { address: '10.10.99.12', prefix: 24, gateway: '10.10.99.1', source: 'static' }, status: 'up' },
      ],
      layout: { x: 720, y: 520, layer: 3, zone: 30, portrait: { x: 480, y: 540 } },
      configRefs: ['access-ports'],
    },
    {
      id: 'PC-KSIEG-01',
      hostname: 'PC-KSIEG-01',
      kind: 'pc',
      role: { pl: 'Komputer – księgowość', en: 'Workstation – accounting' },
      os: 'Windows 11 Pro',
      vlan: 30,
      interfaces: [
        {
          name: 'Ethernet',
          mac: '3c:52:82:1a:30:41',
          mode: 'host',
          ip: { address: '10.10.30.101', prefix: 24, gateway: '10.10.30.1', dns: ['10.10.10.10'], source: 'dhcp' },
          status: 'up',
        },
      ],
      layout: { x: 620, y: 690, layer: 4, zone: 30, portrait: { x: 415, y: 680 } },
      adComputer: { ou: 'OU=Komputery,DC=firma,DC=local' },
      loggedOnUser: 'awisniewska',
    },

    {
      id: 'PC-KSIEG-02',
      hostname: 'PC-KSIEG-02',
      kind: 'pc',
      role: { pl: 'Komputer – księgowość', en: 'Workstation – accounting' },
      os: 'Windows 11 Pro',
      vlan: 30,
      interfaces: [
        { name: 'Ethernet', mac: '3c:52:82:1a:30:58', mode: 'host', ip: { address: '10.10.30.102', prefix: 24, gateway: '10.10.30.1', dns: ['10.10.10.10'], source: 'dhcp' }, status: 'up' },
      ],
      layout: { x: 720, y: 760, layer: 4, zone: 30, portrait: { x: 480, y: 820 } },
      adComputer: { ou: 'OU=Komputery,DC=firma,DC=local' },
      loggedOnUser: 'kwojcik',
    },
    {
      id: 'PC-KSIEG-03',
      hostname: 'PC-KSIEG-03',
      kind: 'pc',
      role: { pl: 'Komputer – księgowość', en: 'Workstation – accounting' },
      os: 'Windows 11 Pro',
      vlan: 30,
      interfaces: [
        { name: 'Ethernet', mac: '3c:52:82:1a:30:6e', mode: 'host', ip: { address: '10.10.30.103', prefix: 24, gateway: '10.10.30.1', dns: ['10.10.10.10'], source: 'dhcp' }, status: 'up' },
      ],
      layout: { x: 820, y: 690, layer: 4, zone: 30, portrait: { x: 545, y: 680 } },
      adComputer: { ou: 'OU=Komputery,DC=firma,DC=local' },
      loggedOnUser: 'tkaminska',
    },

    // ─────────────── VLAN 50 – IT ───────────────
    {
      id: 'SW-IT',
      hostname: 'SW-IT',
      kind: 'switch',
      role: { pl: 'Przełącznik dostępowy – IT', en: 'Access switch – IT' },
      os: 'Cisco Catalyst 2960-X',
      interfaces: [
        { name: 'Gi1/0/24', mac: '00:d0:58:bb:50:18', mode: 'trunk', allowedVlans: [50, 99], nativeVlan: 999, description: 'Uplink do SW-CORE', status: 'up' },
        { name: 'Gi1/0/1', mac: '00:d0:58:bb:50:01', mode: 'access', accessVlan: 50, description: 'PC-IT-01', status: 'up' },
        { name: 'Gi1/0/2', mac: '00:d0:58:bb:50:02', mode: 'access', accessVlan: 50, description: 'PC-IT-02', status: 'up' },
        { name: 'Gi1/0/3', mac: '00:d0:58:bb:50:03', mode: 'access', accessVlan: 50, description: 'PC-IT-03', status: 'up' },
        { name: 'Vlan99', mac: '00:d0:58:bb:50:00', mode: 'svi', accessVlan: 99, ip: { address: '10.10.99.13', prefix: 24, gateway: '10.10.99.1', source: 'static' }, status: 'up' },
      ],
      layout: { x: 1090, y: 520, layer: 3, zone: 50, portrait: { x: 170, y: 1060 } },
      configRefs: ['access-ports'],
    },
    {
      id: 'PC-IT-01',
      hostname: 'PC-IT-01',
      kind: 'pc',
      role: { pl: 'Komputer – IT', en: 'Workstation – IT' },
      os: 'Windows 11 Pro',
      vlan: 50,
      interfaces: [
        { name: 'Ethernet', mac: '3c:52:82:1a:50:11', mode: 'host', ip: { address: '10.10.50.101', prefix: 24, gateway: '10.10.50.1', dns: ['10.10.10.10'], source: 'dhcp' }, status: 'up' },
      ],
      layout: { x: 990, y: 690, layer: 4, zone: 50, portrait: { x: 105, y: 1200 } },
      adComputer: { ou: 'OU=Komputery,DC=firma,DC=local' },
      loggedOnUser: 'tlewandowski',
    },
    {
      id: 'PC-IT-02',
      hostname: 'PC-IT-02',
      kind: 'pc',
      role: { pl: 'Komputer – IT', en: 'Workstation – IT' },
      os: 'Windows 11 Pro',
      vlan: 50,
      interfaces: [
        { name: 'Ethernet', mac: '3c:52:82:1a:50:2a', mode: 'host', ip: { address: '10.10.50.102', prefix: 24, gateway: '10.10.50.1', dns: ['10.10.10.10'], source: 'dhcp' }, status: 'up' },
      ],
      layout: { x: 1090, y: 760, layer: 4, zone: 50, portrait: { x: 170, y: 1340 } },
      adComputer: { ou: 'OU=Komputery,DC=firma,DC=local' },
      loggedOnUser: 'kdabrowski',
    },
    {
      id: 'PC-IT-03',
      hostname: 'PC-IT-03',
      kind: 'pc',
      role: { pl: 'Komputer – IT', en: 'Workstation – IT' },
      os: 'Windows 11 Pro',
      vlan: 50,
      interfaces: [
        { name: 'Ethernet', mac: '3c:52:82:1a:50:3c', mode: 'host', ip: { address: '10.10.50.103', prefix: 24, gateway: '10.10.50.1', dns: ['10.10.10.10'], source: 'dhcp' }, status: 'up' },
      ],
      layout: { x: 1190, y: 690, layer: 4, zone: 50, portrait: { x: 235, y: 1200 } },
      adComputer: { ou: 'OU=Komputery,DC=firma,DC=local' },
      loggedOnUser: 'mszymanski',
    },

    // ─────────────── VLAN 60 – sprzedaż ───────────────
    {
      id: 'SW-SPRZED',
      hostname: 'SW-SPRZED',
      kind: 'switch',
      role: { pl: 'Przełącznik dostępowy – sprzedaż', en: 'Access switch – sales' },
      os: 'Cisco Catalyst 2960-X',
      interfaces: [
        { name: 'Gi1/0/24', mac: '00:d0:58:bb:60:18', mode: 'trunk', allowedVlans: [60, 99], nativeVlan: 999, description: 'Uplink do SW-CORE', status: 'up' },
        { name: 'Gi1/0/1', mac: '00:d0:58:bb:60:01', mode: 'access', accessVlan: 60, description: 'PC-SPRZED-01', status: 'up' },
        { name: 'Gi1/0/2', mac: '00:d0:58:bb:60:02', mode: 'access', accessVlan: 60, description: 'PC-SPRZED-02', status: 'up' },
        { name: 'Gi1/0/3', mac: '00:d0:58:bb:60:03', mode: 'access', accessVlan: 60, description: 'PC-SPRZED-03', status: 'up' },
        { name: 'Vlan99', mac: '00:d0:58:bb:60:00', mode: 'svi', accessVlan: 99, ip: { address: '10.10.99.14', prefix: 24, gateway: '10.10.99.1', source: 'static' }, status: 'up' },
      ],
      layout: { x: 1460, y: 520, layer: 3, zone: 60, portrait: { x: 480, y: 1060 } },
      configRefs: ['access-ports'],
    },
    {
      id: 'PC-SPRZED-01',
      hostname: 'PC-SPRZED-01',
      kind: 'pc',
      role: { pl: 'Komputer – sprzedaż', en: 'Workstation – sales' },
      os: 'Windows 11 Pro',
      vlan: 60,
      interfaces: [
        { name: 'Ethernet', mac: '3c:52:82:1a:60:15', mode: 'host', ip: { address: '10.10.60.101', prefix: 24, gateway: '10.10.60.1', dns: ['10.10.10.10'], source: 'dhcp' }, status: 'up' },
      ],
      layout: { x: 1360, y: 690, layer: 4, zone: 60, portrait: { x: 415, y: 1200 } },
      adComputer: { ou: 'OU=Komputery,DC=firma,DC=local' },
      loggedOnUser: 'awozniak',
    },
    {
      id: 'PC-SPRZED-02',
      hostname: 'PC-SPRZED-02',
      kind: 'pc',
      role: { pl: 'Komputer – sprzedaż', en: 'Workstation – sales' },
      os: 'Windows 11 Pro',
      vlan: 60,
      interfaces: [
        { name: 'Ethernet', mac: '3c:52:82:1a:60:27', mode: 'host', ip: { address: '10.10.60.102', prefix: 24, gateway: '10.10.60.1', dns: ['10.10.10.10'], source: 'dhcp' }, status: 'up' },
      ],
      layout: { x: 1460, y: 760, layer: 4, zone: 60, portrait: { x: 480, y: 1340 } },
      adComputer: { ou: 'OU=Komputery,DC=firma,DC=local' },
      loggedOnUser: 'jkozlowski',
    },
    {
      id: 'PC-SPRZED-03',
      hostname: 'PC-SPRZED-03',
      kind: 'pc',
      role: { pl: 'Komputer – sprzedaż', en: 'Workstation – sales' },
      os: 'Windows 11 Pro',
      vlan: 60,
      interfaces: [
        { name: 'Ethernet', mac: '3c:52:82:1a:60:4d', mode: 'host', ip: { address: '10.10.60.103', prefix: 24, gateway: '10.10.60.1', dns: ['10.10.10.10'], source: 'dhcp' }, status: 'up' },
      ],
      layout: { x: 1560, y: 690, layer: 4, zone: 60, portrait: { x: 545, y: 1200 } },
      adComputer: { ou: 'OU=Komputery,DC=firma,DC=local' },
      loggedOnUser: 'ejankowska',
    },

    // ─────────────── Wi-Fi: jeden AP, dwie sieci (VLAN 70 pracownicy, VLAN 40 goście) ───────────────
    {
      id: 'AP-01',
      hostname: 'AP-01',
      kind: 'ap',
      role: { pl: 'Punkt dostępowy Wi-Fi: sieć dla pracowników i osobna dla gości', en: 'Wi-Fi access point: a staff network and a separate guest network' },
      os: 'Autonomiczny AP (SSID: Firma, Firma-Goscie)',
      interfaces: [
        // AP działa jako most L2 (każdy SSID → swój VLAN). Sam ma tylko adres zarządzający (BVI1) w natywnym VLAN 99 –
        // z niego wysyła zapytania RADIUS do NPS na DC01. BVI dziedziczy MAC portu Gi0 (jak w Cisco).
        { name: 'Gi0', mac: '00:3a:7d:40:00:01', mode: 'trunk', allowedVlans: [40, 70, 99], nativeVlan: 99, description: 'Trunk do SW-CORE', status: 'up' },
        { name: 'Dot11Radio0.70', mac: '00:3a:7d:40:00:03', mode: 'access', accessVlan: 70, description: 'SSID Firma (WPA2-Enterprise, login z AD)', status: 'up' },
        { name: 'Dot11Radio0.40', mac: '00:3a:7d:40:00:02', mode: 'access', accessVlan: 40, description: 'SSID Firma-Goscie (WPA2-PSK)', status: 'up' },
        { name: 'BVI1', mac: '00:3a:7d:40:00:01', mode: 'svi', accessVlan: 99, ip: { address: '10.10.99.40', prefix: 24, gateway: '10.10.99.1', source: 'static' }, description: 'Adres zarządzający AP (klient RADIUS)', status: 'up' },
      ],
      ssids: ['Firma', 'Firma-Goscie'],
      configRefs: ['ap-ssid'],
      layout: { x: 1420, y: 175, layer: 3, portrait: { x: 670, y: 245 } },
    },
    {
      id: 'LT-BIURO-01',
      hostname: 'LT-BIURO-01',
      kind: 'laptop',
      role: { pl: 'Laptop firmowy na Wi-Fi (sala konferencyjna)', en: 'Company laptop on Wi-Fi (meeting room)' },
      os: 'Windows 11 Pro',
      vlan: 70,
      interfaces: [
        {
          name: 'Wi-Fi',
          mac: '8c:8d:28:4b:70:21',
          mode: 'host',
          ip: { address: '10.10.70.121', prefix: 24, gateway: '10.10.70.1', dns: ['10.10.10.10'], source: 'dhcp' },
          status: 'up',
        },
      ],
      layout: { x: 1320, y: 320, layer: 4, zone: 70, portrait: { x: 570, y: 345 } },
      adComputer: { ou: 'OU=Komputery,DC=firma,DC=local' },
    },
    {
      id: 'GOSC-LAPTOP',
      hostname: 'GOSC-LAPTOP',
      kind: 'laptop',
      role: { pl: 'Laptop gościa (poza domeną)', en: 'Guest laptop (not domain-joined)' },
      os: 'Windows 11 Home',
      vlan: 40,
      interfaces: [
        {
          name: 'Wi-Fi',
          mac: 'a4:c3:f0:85:40:17',
          mode: 'host',
          ip: { address: '10.10.40.117', prefix: 24, gateway: '10.10.40.1', dns: ['9.9.9.9'], source: 'dhcp' },
          status: 'up',
        },
      ],
      layout: { x: 1520, y: 320, layer: 4, zone: 40, portrait: { x: 770, y: 345 } },
    },
  ],

  links: [
    { id: 'WAN', a: { device: 'INTERNET', iface: 'ISP-GW' }, b: { device: 'R1', iface: 'Gi0/0/1' }, bandwidthMbps: { down: 300, up: 50 }, medium: 'wan', status: 'up' },
    { id: 'R1-CORE', a: { device: 'R1', iface: 'Gi0/0/0' }, b: { device: 'SW-CORE', iface: 'Gi1/0/24' }, bandwidthMbps: 1000, medium: 'copper', status: 'up' },
    { id: 'CORE-DC01', a: { device: 'SW-CORE', iface: 'Te1/1/1' }, b: { device: 'DC01', iface: 'Ethernet0' }, bandwidthMbps: 10000, medium: 'fiber', status: 'up' },
    { id: 'CORE-FS01', a: { device: 'SW-CORE', iface: 'Te1/1/2' }, b: { device: 'FS01', iface: 'Ethernet0' }, bandwidthMbps: 10000, medium: 'fiber', status: 'up' },
    { id: 'CORE-BIURO', a: { device: 'SW-CORE', iface: 'Gi1/0/1' }, b: { device: 'SW-BIURO', iface: 'Gi1/0/24' }, bandwidthMbps: 1000, medium: 'copper', status: 'up' },
    { id: 'CORE-KSIEG', a: { device: 'SW-CORE', iface: 'Gi1/0/2' }, b: { device: 'SW-KSIEG', iface: 'Gi1/0/24' }, bandwidthMbps: 1000, medium: 'copper', status: 'up' },
    { id: 'CORE-AP', a: { device: 'SW-CORE', iface: 'Gi1/0/3' }, b: { device: 'AP-01', iface: 'Gi0' }, bandwidthMbps: 1000, medium: 'copper', status: 'up' },
    { id: 'BIURO-PC01', a: { device: 'SW-BIURO', iface: 'Gi1/0/1' }, b: { device: 'PC-BIURO-01', iface: 'Ethernet' }, bandwidthMbps: 1000, medium: 'copper', status: 'up' },
    { id: 'BIURO-PC02', a: { device: 'SW-BIURO', iface: 'Gi1/0/2' }, b: { device: 'PC-BIURO-02', iface: 'Ethernet' }, bandwidthMbps: 1000, medium: 'copper', status: 'up' },
    { id: 'BIURO-PRN', a: { device: 'SW-BIURO', iface: 'Gi1/0/3' }, b: { device: 'PRN-BIURO', iface: 'Ethernet' }, bandwidthMbps: 1000, medium: 'copper', status: 'up' },
    { id: 'CORE-IT', a: { device: 'SW-CORE', iface: 'Gi1/0/4' }, b: { device: 'SW-IT', iface: 'Gi1/0/24' }, bandwidthMbps: 1000, medium: 'copper', status: 'up' },
    { id: 'CORE-SPRZED', a: { device: 'SW-CORE', iface: 'Gi1/0/5' }, b: { device: 'SW-SPRZED', iface: 'Gi1/0/24' }, bandwidthMbps: 1000, medium: 'copper', status: 'up' },
    { id: 'BIURO-PC03', a: { device: 'SW-BIURO', iface: 'Gi1/0/4' }, b: { device: 'PC-BIURO-03', iface: 'Ethernet' }, bandwidthMbps: 1000, medium: 'copper', status: 'up' },
    { id: 'KSIEG-PC01', a: { device: 'SW-KSIEG', iface: 'Gi1/0/1' }, b: { device: 'PC-KSIEG-01', iface: 'Ethernet' }, bandwidthMbps: 1000, medium: 'copper', status: 'up' },
    { id: 'KSIEG-PC02', a: { device: 'SW-KSIEG', iface: 'Gi1/0/2' }, b: { device: 'PC-KSIEG-02', iface: 'Ethernet' }, bandwidthMbps: 1000, medium: 'copper', status: 'up' },
    { id: 'KSIEG-PC03', a: { device: 'SW-KSIEG', iface: 'Gi1/0/3' }, b: { device: 'PC-KSIEG-03', iface: 'Ethernet' }, bandwidthMbps: 1000, medium: 'copper', status: 'up' },
    { id: 'IT-PC01', a: { device: 'SW-IT', iface: 'Gi1/0/1' }, b: { device: 'PC-IT-01', iface: 'Ethernet' }, bandwidthMbps: 1000, medium: 'copper', status: 'up' },
    { id: 'IT-PC02', a: { device: 'SW-IT', iface: 'Gi1/0/2' }, b: { device: 'PC-IT-02', iface: 'Ethernet' }, bandwidthMbps: 1000, medium: 'copper', status: 'up' },
    { id: 'IT-PC03', a: { device: 'SW-IT', iface: 'Gi1/0/3' }, b: { device: 'PC-IT-03', iface: 'Ethernet' }, bandwidthMbps: 1000, medium: 'copper', status: 'up' },
    { id: 'SPRZED-PC01', a: { device: 'SW-SPRZED', iface: 'Gi1/0/1' }, b: { device: 'PC-SPRZED-01', iface: 'Ethernet' }, bandwidthMbps: 1000, medium: 'copper', status: 'up' },
    { id: 'SPRZED-PC02', a: { device: 'SW-SPRZED', iface: 'Gi1/0/2' }, b: { device: 'PC-SPRZED-02', iface: 'Ethernet' }, bandwidthMbps: 1000, medium: 'copper', status: 'up' },
    { id: 'SPRZED-PC03', a: { device: 'SW-SPRZED', iface: 'Gi1/0/3' }, b: { device: 'PC-SPRZED-03', iface: 'Ethernet' }, bandwidthMbps: 1000, medium: 'copper', status: 'up' },
    // UPROSZCZENIE: łącze radiowe traktujemy jak kabel o przepustowości ~realnej dla Wi-Fi 5.
    { id: 'AP-LAPTOP', a: { device: 'AP-01', iface: 'Dot11Radio0.40' }, b: { device: 'GOSC-LAPTOP', iface: 'Wi-Fi' }, bandwidthMbps: 300, medium: 'wifi', status: 'up' },
    { id: 'AP-LT-BIURO', a: { device: 'AP-01', iface: 'Dot11Radio0.70' }, b: { device: 'LT-BIURO-01', iface: 'Wi-Fi' }, bandwidthMbps: 866, medium: 'wifi', status: 'up' },
  ],

  acls: [
    {
      // Rozszerzona ACL na SVI Vlan40 (kierunek in): goście tylko do internetu
      name: 'GOSCIE-IN',
      rules: [
        { seq: 10, action: 'permit', protocol: 'udp', src: 'any', dst: 'any', dstPort: 67, remark: { pl: 'DHCP (relay do DC01 robi sam przełącznik)', en: 'DHCP (relay to DC01 is done by the switch itself)' } },
        { seq: 20, action: 'deny', protocol: 'ip', src: '10.10.40.0/24', dst: '10.10.0.0/16', remark: { pl: 'Brak dostępu do sieci firmowej', en: 'No access to the corporate network' } },
        { seq: 30, action: 'permit', protocol: 'ip', src: '10.10.40.0/24', dst: 'any', remark: { pl: 'Tylko internet', en: 'Internet only' } },
      ],
    },
    {
      // Standardowa ACL wskazująca, które adresy wewnętrzne podlegają PAT
      name: 'NAT-INSIDE',
      rules: [{ seq: 10, action: 'permit', protocol: 'ip', src: '10.10.0.0/16', dst: 'any' }],
    },
  ],

  routes: [
    { device: 'R1', prefix: '0.0.0.0/0', nextHop: '203.0.113.9' },
    { device: 'R1', prefix: '10.10.0.0/16', nextHop: '10.10.255.2' },
    { device: 'SW-CORE', prefix: '0.0.0.0/0', nextHop: '10.10.255.1' },
  ],
};
