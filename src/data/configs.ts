/**
 * Fragmenty konfiguracji pokazywane w zakładce „Jak to skonfigurowałem”.
 * Urządzenie odwołuje się do nich przez `configRefs` w topology.ts.
 * Kod jest celowo krótki – pokazuje kluczowe polecenia, nie pełny running-config.
 */
import type { ConfigSnippet } from '../types';

export const configSnippets: Record<string, ConfigSnippet> = {
  'r1-nat': {
    id: 'r1-nat',
    language: 'cisco',
    title: { pl: 'NAT/PAT (overload) na interfejsie WAN', en: 'NAT/PAT (overload) on the WAN interface' },
    description: {
      pl: 'Wszystkie adresy 10.10.0.0/16 wychodzą do internetu pod jednym publicznym IP – rozróżniane po porcie źródłowym.',
      en: 'All 10.10.0.0/16 addresses go out under one public IP – told apart by source port.',
    },
    code: `interface GigabitEthernet0/0/0
 description LAN - do SW-CORE
 ip address 10.10.255.1 255.255.255.252
 ip nat inside
!
interface GigabitEthernet0/0/1
 description WAN - ISP 300/50
 ip address 203.0.113.10 255.255.255.248
 ip nat outside
!
ip access-list standard NAT-INSIDE
 permit 10.10.0.0 0.0.255.255
!
ip nat inside source list NAT-INSIDE interface GigabitEthernet0/0/1 overload`,
  },
  'r1-firewall': {
    id: 'r1-firewall',
    language: 'cisco',
    title: { pl: 'Firewall strefowy (Zone-Based Firewall)', en: 'Zone-Based Firewall' },
    description: {
      pl: 'Dwie strefy: WEWNATRZ (firma) i ZEWNATRZ (internet). Ruch z firmy do internetu jest sprawdzany i przepuszczany, a odpowiedzi wracają same. Połączenie zaczęte z internetu nie ma reguły, więc firewall je odrzuca.',
      en: 'Two zones: WEWNATRZ (company) and ZEWNATRZ (internet). Traffic from the company to the internet is inspected and allowed, and replies come back on their own. A connection started from the internet has no rule, so the firewall drops it.',
    },
    code: `zone security WEWNATRZ
zone security ZEWNATRZ
!
class-map type inspect match-any CM-DO-INTERNETU
 match protocol tcp
 match protocol udp
 match protocol icmp
!
policy-map type inspect PM-DO-INTERNETU
 class type inspect CM-DO-INTERNETU
  inspect
 class class-default
  drop log
!
zone-pair security ZP-FIRMA-INTERNET source WEWNATRZ destination ZEWNATRZ
 service-policy type inspect PM-DO-INTERNETU
! Brak pary ZEWNATRZ -> WEWNATRZ = nowe połączenia z internetu są odrzucane
!
interface GigabitEthernet0/0/0
 zone-member security WEWNATRZ
interface GigabitEthernet0/0/1
 zone-member security ZEWNATRZ
interface Virtual-Template1 type tunnel
 zone-member security WEWNATRZ`,
  },
  'r1-vpn': {
    id: 'r1-vpn',
    language: 'cisco',
    title: { pl: 'VPN dla pracy zdalnej (FlexVPN, IKEv2)', en: 'Remote-work VPN (FlexVPN, IKEv2)' },
    description: {
      pl: 'Laptop z domu łączy się z R1 szyfrowanym tunelem. Login i hasło z AD sprawdza NPS na DC01, a rozszerzenie MFA wysyła powiadomienie do Authenticatora. Tunelem idzie tylko ruch do sieci firmy (split tunneling), a Teams i Outlook idą prosto do internetu.',
      en: 'The laptop at home connects to R1 through an encrypted tunnel. NPS on DC01 checks the AD user name and password, and the MFA extension sends a prompt to Authenticator. Only traffic for the company network goes through the tunnel (split tunneling); Teams and Outlook go straight to the internet.',
    },
    code: `! UPROSZCZENIE: skrót konfiguracji – bez propozycji IKEv2/IPsec i certyfikatów
aaa new-model
aaa authentication login VPN-AD group RADIUS-AD
aaa authorization network VPN-AD local
!
ip local pool VPN-POOL 10.10.80.10 10.10.80.200
ip access-list standard SPLIT-TUNNEL
 permit 10.10.0.0 0.0.255.255
!
crypto ikev2 authorization policy VPN-POL
 pool VPN-POOL
 dns 10.10.10.10
 def-domain firma.local
 route set access-list SPLIT-TUNNEL
!
crypto ikev2 profile VPN-PRACOWNICY
 match identity remote any
 authentication local rsa-sig
 authentication remote eap query-identity
 pki trustpoint VPN-CERT
 aaa authentication eap VPN-AD
 aaa authorization group eap list VPN-AD VPN-POL
 virtual-template 1
!
crypto ipsec profile VPN-IPSEC
 set ikev2-profile VPN-PRACOWNICY
!
interface Virtual-Template1 type tunnel
 ip unnumbered GigabitEthernet0/0/0
 tunnel mode ipsec ipv4
 tunnel protection ipsec profile VPN-IPSEC`,
  },
  'r1-routes': {
    id: 'r1-routes',
    language: 'cisco',
    title: { pl: 'Routing statyczny', en: 'Static routing' },
    code: `! Domyślna trasa do ISP
ip route 0.0.0.0 0.0.0.0 203.0.113.9
! Cała sieć firmowa jest za przełącznikiem L3
ip route 10.10.0.0 255.255.0.0 10.10.255.2`,
  },
  'core-vlans': {
    id: 'core-vlans',
    language: 'cisco',
    title: { pl: 'VLAN-y i routing między nimi', en: 'VLANs and inter-VLAN routing' },
    code: `vlan 10
 name SERWERY
vlan 20
 name BIURO
vlan 30
 name KSIEGOWOSC
vlan 40
 name GOSCIE
vlan 50
 name IT
vlan 60
 name SPRZEDAZ
vlan 70
 name WIFI-FIRMA
vlan 99
 name ZARZADZANIE
vlan 999
 name NATIVE-NIEUZYWANY
!
ip routing
!
interface GigabitEthernet1/0/24
 description Do R1
 no switchport
 ip address 10.10.255.2 255.255.255.252
!
ip route 0.0.0.0 0.0.0.0 10.10.255.1`,
  },
  'core-svi-helper': {
    id: 'core-svi-helper',
    language: 'cisco',
    title: { pl: 'SVI jako bramy + ip helper-address (relay DHCP)', en: 'SVIs as gateways + ip helper-address (DHCP relay)' },
    description: {
      pl: 'Router nie przepuszcza broadcastów. helper-address zamienia DHCP Discover w unicast do DC01 i wpisuje adres bramy (giaddr), po którym serwer wybiera zakres.',
      en: 'Routers drop broadcasts. helper-address turns DHCP Discover into a unicast to DC01 and sets giaddr, which the server uses to pick the scope.',
    },
    code: `interface Vlan10
 ip address 10.10.10.1 255.255.255.0
!
interface Vlan20
 ip address 10.10.20.1 255.255.255.0
 ip helper-address 10.10.10.10
!
interface Vlan30
 ip address 10.10.30.1 255.255.255.0
 ip helper-address 10.10.10.10
!
interface Vlan40
 ip address 10.10.40.1 255.255.255.0
 ip helper-address 10.10.10.10
 ip access-group GOSCIE-IN in
!
interface Vlan50
 ip address 10.10.50.1 255.255.255.0
 ip helper-address 10.10.10.10
!
interface Vlan60
 ip address 10.10.60.1 255.255.255.0
 ip helper-address 10.10.10.10
!
interface Vlan70
 ip address 10.10.70.1 255.255.255.0
 ip helper-address 10.10.10.10
!
interface Vlan99
 ip address 10.10.99.1 255.255.255.0`,
  },
  'core-trunk': {
    id: 'core-trunk',
    language: 'cisco',
    title: { pl: 'Trunki 802.1Q do przełączników dostępowych', en: '802.1Q trunks to access switches' },
    code: `interface GigabitEthernet1/0/1
 description Trunk do SW-BIURO
 switchport trunk encapsulation dot1q
 switchport mode trunk
 switchport trunk native vlan 999
 switchport trunk allowed vlan 20,99
!
interface GigabitEthernet1/0/2
 description Trunk do SW-KSIEG
 switchport trunk encapsulation dot1q
 switchport mode trunk
 switchport trunk native vlan 999
 switchport trunk allowed vlan 30,99
!
! Gi1/0/4 → SW-IT (vlan 50,99), Gi1/0/5 → SW-SPRZED (vlan 60,99) – analogicznie
!
! Punkt dostępowy: dwie sieci Wi-Fi = dwa VLAN-y w jednym kablu
interface GigabitEthernet1/0/3
 description Trunk do AP-01 (SSID Firma + Firma-Goscie)
 switchport trunk encapsulation dot1q
 switchport mode trunk
 ! AP autonomiczny: zarządzanie (BVI1) w natywnym VLAN 99, bez tagu
 switchport trunk native vlan 99
 switchport trunk allowed vlan 40,70,99
!
interface range TenGigabitEthernet1/1/1 - 2
 description Serwery
 switchport mode access
 switchport access vlan 10`,
  },
  'core-acl-guest': {
    id: 'core-acl-guest',
    language: 'cisco',
    title: { pl: 'ACL izolująca gości Wi-Fi', en: 'ACL isolating guest Wi-Fi' },
    description: {
      pl: 'ACL działa od góry do dołu, pierwsze dopasowanie wygrywa, na końcu jest niejawne deny any.',
      en: 'ACLs are evaluated top-down, first match wins, with an implicit deny any at the end.',
    },
    code: `ip access-list extended GOSCIE-IN
 10 permit udp any any eq bootps
 20 deny   ip 10.10.40.0 0.0.0.255 10.10.0.0 0.0.255.255
 30 permit ip 10.10.40.0 0.0.0.255 any
!
interface Vlan40
 ip access-group GOSCIE-IN in`,
  },
  'access-ports': {
    id: 'access-ports',
    language: 'cisco',
    title: { pl: 'Porty dostępowe, PortFast, BPDU Guard', en: 'Access ports, PortFast, BPDU Guard' },
    description: {
      pl: 'Przykład z SW-BIURO. Pozostałe przełączniki działów wyglądają tak samo, zmienia się tylko numer VLAN-u i adres w VLAN 99.',
      en: 'Example from SW-BIURO. The other department switches are the same, only the VLAN number and the VLAN 99 address change.',
    },
    code: `interface range GigabitEthernet1/0/1 - 4
 switchport mode access
 switchport access vlan 20
 spanning-tree portfast
 spanning-tree bpduguard enable
!
interface GigabitEthernet1/0/24
 description Uplink do SW-CORE
 switchport mode trunk
 switchport trunk native vlan 999
 switchport trunk allowed vlan 20,99
!
interface Vlan99
 ip address 10.10.99.11 255.255.255.0
ip default-gateway 10.10.99.1`,
  },
  'ap-ssid': {
    id: 'ap-ssid',
    language: 'cisco',
    title: { pl: 'Dwie sieci Wi-Fi na jednym punkcie dostępowym', en: 'Two Wi-Fi networks on one access point' },
    description: {
      pl: 'SSID „Firma” wpuszcza tylko konta z AD (sprawdza je serwer RADIUS/NPS na DC01) i trafia do VLAN 70. „Firma-Goscie” to wspólne hasło i VLAN 40, który ACL odcina od sieci firmy.',
      en: 'The "Firma" SSID only admits AD accounts (checked by the RADIUS/NPS server on DC01) and lands in VLAN 70. "Firma-Goscie" uses a shared password and VLAN 40, which an ACL cuts off from the company network.',
    },
    code: `! UPROSZCZENIE: pominięto kanały i moc nadawania
aaa new-model
radius server NPS-DC01
 address ipv4 10.10.10.10 auth-port 1812 acct-port 1813
 key <wspolny-sekret>
aaa group server radius RADIUS-AD
 server name NPS-DC01
aaa authentication login EAP-AD group RADIUS-AD
!
dot11 ssid Firma
 vlan 70
 authentication open eap EAP-AD
 authentication network-eap EAP-AD
 authentication key-management wpa version 2
 mbssid guest-mode
!
dot11 ssid Firma-Goscie
 vlan 40
 authentication open
 authentication key-management wpa version 2
 wpa-psk ascii 0 <haslo-zmieniane-co-miesiac>
 mbssid guest-mode
!
interface Dot11Radio0
 encryption vlan 70 mode ciphers aes-ccm
 encryption vlan 40 mode ciphers aes-ccm
 ssid Firma
 ssid Firma-Goscie
 mbssid
!
interface Dot11Radio0.70
 encapsulation dot1Q 70
 bridge-group 70
interface GigabitEthernet0.70
 encapsulation dot1Q 70
 bridge-group 70
! …i tak samo .40 dla gości
!
! Zarządzanie AP: natywny VLAN 99 (bez tagu) i adres, z którego idą zapytania RADIUS
interface GigabitEthernet0.99
 encapsulation dot1Q 99 native
 bridge-group 1
interface BVI1
 ip address 10.10.99.40 255.255.255.0
ip default-gateway 10.10.99.1`,
  },
  'dc-install': {
    id: 'dc-install',
    language: 'powershell',
    title: { pl: 'Instalacja AD DS i promocja na kontroler domeny', en: 'Install AD DS and promote to domain controller' },
    code: `# Statyczny adres i DNS wskazujący na siebie
New-NetIPAddress -InterfaceAlias "Ethernet0" -IPAddress 10.10.10.10 -PrefixLength 24 -DefaultGateway 10.10.10.1
Set-DnsClientServerAddress -InterfaceAlias "Ethernet0" -ServerAddresses 10.10.10.10,127.0.0.1

Install-WindowsFeature AD-Domain-Services, DNS, DHCP -IncludeManagementTools

Install-ADDSForest -DomainName "firma.local" -DomainNetbiosName "FIRMA" \`
  -InstallDns -SafeModeAdministratorPassword (Read-Host -AsSecureString "DSRM")`,
  },
  'dc-ous-users': {
    id: 'dc-ous-users',
    language: 'powershell',
    title: { pl: 'Jednostki organizacyjne, grupy i użytkownicy', en: 'OUs, groups and users' },
    code: `$base = "DC=firma,DC=local"
"Biuro","Ksiegowosc","IT","Sprzedaz","Komputery","Serwery" | ForEach-Object {
  New-ADOrganizationalUnit -Name $_ -Path $base -ProtectedFromAccidentalDeletion $true
}

New-ADGroup -Name "GG_Biuro"      -GroupScope Global -Path "OU=Biuro,$base"
New-ADGroup -Name "GG_Ksiegowosc" -GroupScope Global -Path "OU=Ksiegowosc,$base"
New-ADGroup -Name "GG_IT"         -GroupScope Global -Path "OU=IT,$base"
New-ADGroup -Name "GG_Sprzedaz"   -GroupScope Global -Path "OU=Sprzedaz,$base"

New-ADUser -Name "Joanna Kowalska" -SamAccountName jkowalska \`
  -UserPrincipalName jkowalska@firma.local -Path "OU=Biuro,$base" \`
  -AccountPassword (Read-Host -AsSecureString) -Enabled $true
Add-ADGroupMember -Identity GG_Biuro -Members jkowalska`,
  },
  'dc-dhcp': {
    id: 'dc-dhcp',
    language: 'powershell',
    title: { pl: 'DHCP: autoryzacja w AD i zakresy', en: 'DHCP: AD authorization and scopes' },
    code: `Add-DhcpServerInDC -DnsName dc01.firma.local -IPAddress 10.10.10.10

Add-DhcpServerv4Scope -Name "Biuro" -StartRange 10.10.20.100 -EndRange 10.10.20.200 \`
  -SubnetMask 255.255.255.0 -LeaseDuration 8.00:00:00
Set-DhcpServerv4OptionValue -ScopeId 10.10.20.0 -Router 10.10.20.1 \`
  -DnsServer 10.10.10.10 -DnsDomain firma.local
# Tak samo dla Ksiegowosc (10.10.30.0), IT (10.10.50.0) i Sprzedaz (10.10.60.0)
# Wi-Fi firmowe (10.10.70.0): ten sam DNS, krótsza dzierżawa (1 dzień) – laptopy przychodzą i wychodzą

# Zakres gości: krótka dzierżawa, publiczny DNS
Add-DhcpServerv4Scope -Name "Goscie" -StartRange 10.10.40.100 -EndRange 10.10.40.250 \`
  -SubnetMask 255.255.255.0 -LeaseDuration 04:00:00
Set-DhcpServerv4OptionValue -ScopeId 10.10.40.0 -Router 10.10.40.1 -DnsServer 9.9.9.9`,
  },
  'dc-gpo': {
    id: 'dc-gpo',
    language: 'powershell',
    title: { pl: 'GPO: mapowanie dysków, tapeta, blokada USB', en: 'GPO: drive mapping, wallpaper, USB block' },
    code: `New-GPO -Name "GPO_Mapowanie_Dyskow" | New-GPLink -Target "OU=Ksiegowosc,DC=firma,DC=local"
New-GPO -Name "GPO_Tapeta"           | New-GPLink -Target "DC=firma,DC=local"
New-GPO -Name "GPO_Blokada_USB"      | New-GPLink -Target "OU=Komputery,DC=firma,DC=local"

# Blokada pamięci USB (Removable Storage Access: All Removable Storage classes: Deny all access)
Set-GPRegistryValue -Name "GPO_Blokada_USB" \`
  -Key "HKLM\\Software\\Policies\\Microsoft\\Windows\\RemovableStorageDevices" \`
  -ValueName "Deny_All" -Type DWord -Value 1

# Polityka haseł domeny
Set-ADDefaultDomainPasswordPolicy -Identity firma.local -MinPasswordLength 12 \`
  -ComplexityEnabled $true -LockoutThreshold 5 -LockoutDuration 00:15:00`,
  },
  'fs-shares': {
    id: 'fs-shares',
    language: 'powershell',
    title: { pl: 'Udziały SMB i uprawnienia NTFS', en: 'SMB shares and NTFS permissions' },
    code: `New-Item -Path D:\\Udzialy\\Ksiegowosc -ItemType Directory
New-SmbShare -Name "Ksiegowosc" -Path "D:\\Udzialy\\Ksiegowosc" \`
  -FullAccess "FIRMA\\Domain Admins" -ChangeAccess "FIRMA\\GG_Ksiegowosc"

# NTFS: wyłącz dziedziczenie i nadaj prawa tylko grupie księgowości
$acl = Get-Acl D:\\Udzialy\\Ksiegowosc
$acl.SetAccessRuleProtection($true, $false)
$rule = New-Object System.Security.AccessControl.FileSystemAccessRule(
  "FIRMA\\GG_Ksiegowosc", "Modify", "ContainerInherit,ObjectInherit", "None", "Allow")
$acl.AddAccessRule($rule)
Set-Acl D:\\Udzialy\\Ksiegowosc $acl`,
  },
};
