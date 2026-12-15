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
