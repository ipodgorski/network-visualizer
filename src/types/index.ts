/**
 * Typy domenowe aplikacji.
 * Dane (src/data) opisują sieć, a silnik (src/engine) liczy z nich ścieżki, warstwy pakietów itd.
 * Komponenty Reacta tylko wyświetlają wynik – nie zawierają wiedzy o konkretnej topologii.
 */

// ---------- wspólne ----------
export type Lang = 'pl' | 'en';
export type LocalizedText = { pl: string; en: string };
export type DeviceId = string;
export type LinkId = string;
export type VlanId = number;

export type Protocol =
  | 'DHCP'
  | 'DNS'
  | 'KERBEROS'
  | 'LDAP'
  | 'SMB'
  | 'HTTPS'
  | 'ICMP'
  | 'ARP'
  | 'RADIUS'
  | 'EAPOL'
  | 'PRINT'
  | 'OTHER';

// ---------- topologia ----------
export type DeviceKind =
  | 'internet'
  | 'router'
  | 'l3switch'
  | 'switch'
  | 'server'
  | 'pc'
  | 'laptop'
  | 'printer'
  | 'ap';

export interface Vlan {
  id: VlanId;
  name: LocalizedText;
  /** Podsieć w notacji CIDR, np. '10.10.10.0/24'. */
  subnet: string;
  /** Adres SVI na przełączniku L3 – brama domyślna hostów. */
  gateway: string;
  /** Kolor strefy na mapie. */
  color: string;
  dhcpScope?: { from: string; to: string; dns: string[]; leaseHours: number };
  /** VLAN odizolowany ACL-em od reszty sieci (Goście). */
  isolated?: boolean;
  /**
   * Strefa na mapie poszerzona w jedną stronę – tam też stoi jej nazwa.
   * Łącze z punktu dostępowego wchodzi wtedy z drugiej strony i nie przecina napisu.
   */
  zoneExtend?: { side: 'left' | 'right'; by: number };
}

export interface IpConfig {
  address: string;
  prefix: number;
  gateway?: string;
  dns?: string[];
  source: 'static' | 'dhcp' | 'apipa';
}

export type InterfaceMode = 'access' | 'trunk' | 'routed' | 'svi' | 'host' | 'wan';
export type InterfaceStatus = 'up' | 'down' | 'err-disabled' | 'admin-down';

export interface NetInterface {
  name: string;
  mac: string;
  mode: InterfaceMode;
  description?: string;
  accessVlan?: VlanId;
  allowedVlans?: VlanId[];
  nativeVlan?: VlanId;
  ip?: IpConfig;
  status: InterfaceStatus;
  nat?: 'inside' | 'outside';
  /** ip helper-address – przekazywanie broadcastów DHCP do serwera w innej podsieci. */
  helperAddress?: string;
  aclIn?: string;
  aclOut?: string;
}

export interface Service {
  name: string;
  port: number;
  transport: 'TCP' | 'UDP' | 'TCP/UDP';
  description?: LocalizedText;
  running: boolean;
}

export interface Device {
  id: DeviceId;
  hostname: string;
  kind: DeviceKind;
  role: LocalizedText;
  os?: string;
  /** VLAN hosta (dla urządzeń końcowych i serwerów). */
  vlan?: VlanId;
  interfaces: NetInterface[];
  services?: Service[];
  /**
   * Pozycja na mapie (współrzędne w viewBox 1400×820) i warstwa logiczna:
   * 0 Internet → 1 router → 2 core → 3 dystrybucja/serwery → 4 hosty.
   * `zone` – strefa VLAN, w której rysujemy urządzenie (np. przełącznik dostępowy biura).
   */
  layout: {
    x: number;
    y: number;
    layer: 0 | 1 | 2 | 3 | 4;
    zone?: VlanId;
    /** Gdzie rysować etykiety `tags` (domyślnie pod podpisem). */
    tagSide?: 'below' | 'left' | 'right';
    /** Pozycja w układzie pionowym (telefon w orientacji portretowej). */
    portrait?: { x: number; y: number; tagSide?: 'below' | 'left' | 'right' };
  };
  /** Klucze do fragmentów konfiguracji z data/configs.ts. */
  configRefs?: string[];
  adComputer?: { ou: string };
  loggedOnUser?: string;
  /** Wolne miejsce na dysku C: (GB) – ustawiane przez awarię „pełny dysk”. */
  diskFreeGb?: number;
  /** Zepsuta relacja zaufania komputera z domeną (secure channel). */
  trustBroken?: boolean;
  /** Nazwy sieci Wi-Fi (SSID) nadawanych przez punkt dostępowy. */
  ssids?: string[];
  /** Krótkie etykiety „co robi” pokazywane na mapie pod urządzeniem (np. NAT · Firewall · VPN). */
  tags?: LocalizedText[];
}

export interface LinkEnd {
  device: DeviceId;
  iface: string;
}

export interface Link {
  id: LinkId;
  a: LinkEnd;
  b: LinkEnd;
  /** Przepustowość w Mb/s; dla łącza asymetrycznego (WAN) – osobno pobieranie i wysyłanie. */
  bandwidthMbps: number | { down: number; up: number };
  medium: 'copper' | 'fiber' | 'wifi' | 'wan';
  status: 'up' | 'down';
}

export interface AclRule {
  seq: number;
  action: 'permit' | 'deny';
  protocol: 'ip' | 'tcp' | 'udp' | 'icmp';
  src: string;
  dst: string;
  dstPort?: number;
  remark?: LocalizedText;
}

export interface Acl {
  name: string;
  /** Na końcu każdej ACL jest niejawne „deny any” – dopisuje je silnik (engine/acl.ts). */
  rules: AclRule[];
}

export interface StaticRoute {
  device: DeviceId;
  prefix: string;
  nextHop: string;
}

export interface Topology {
  domain: string;
  publicIp: string;
  vlans: Vlan[];
  devices: Device[];
  links: Link[];
  acls: Acl[];
  routes: StaticRoute[];
}

// ---------- Active Directory ----------
export interface AdUser {
  sam: string;
  displayName: string;
  ou: string;
  groups: string[];
  enabled: boolean;
  lockedOut: boolean;
  badPwdCount: number;
  passwordExpired?: boolean;
}

export type PolicyStateName = 'enabled' | 'disabled';
export interface PolicyState {
  state: PolicyStateName;
  value?: string;
}

export interface Gpo {
  name: string;
  linkedTo: string[];
  settings: LocalizedText[];
  /** Skonfigurowane ustawienia z katalogu (data/gpoCatalog.ts); brak klucza = „Nie skonfigurowano”. */
  policies?: Record<string, PolicyState>;
}

export interface Share {
  unc: string;
  server: DeviceId;
  driveLetter?: string;
  ntfs: { principal: string; rights: 'Read' | 'Modify' | 'FullControl' }[];
}

export interface ActiveDirectory {
  domain: string;
  netbios: string;
  ous: string[];
  users: AdUser[];
  groups: { name: string; scope: 'Global' | 'DomainLocal'; description: LocalizedText }[];
  gpos: Gpo[];
  shares: Share[];
}

// ---------- konfiguracje („Jak to skonfigurowałem”) ----------
export interface ConfigSnippet {
  id: string;
  title: LocalizedText;
  language: 'cisco' | 'powershell';
  description?: LocalizedText;
  code: string;
}

// ---------- pakiety ----------
export interface PacketLayers {
  ethernet: { srcMac: string; dstMac: string; etherType: 'IPv4' | 'ARP' | 'EAPOL' };
  /** Tag 802.1Q występuje tylko na łączu trunk. */
  dot1q?: { vlan: VlanId };
  ip?: { src: string; dst: string; ttl: number; protocol: 'TCP' | 'UDP' | 'ICMP' };
  transport?: { kind: 'TCP' | 'UDP'; srcPort: number; dstPort: number; flags?: string };
  app?: AppLayer;
  natNote?: LocalizedText;
}

export interface AppLayer {
  protocol: Protocol;
  summary: LocalizedText;
  fields?: Record<string, string>;
}

/** Jeden skok = przejazd pakietu po jednym łączu. */
export interface PacketHop {
  link: LinkId;
  from: DeviceId;
  to: DeviceId;
  layers: PacketLayers;
}

/** Wpis tabeli translacji PAT (jak w `show ip nat translations`). */
export interface NatEntry {
  proto: 'tcp' | 'udp' | 'icmp';
  insideGlobal: string;
  insideLocal: string;
  outsideLocal: string;
  outsideGlobal: string;
}

export interface Packet {
  id: string;
  protocol: Protocol;
  hops: PacketHop[];
  broadcast?: boolean;
  /** Pakiet „główny” w kroku scenariusza (kopie z rozgłoszenia są przygaszone). */
  primary?: boolean;
  /** Pakiet zatrzymany przez ACL – animacja kończy się blokadą na tym urządzeniu. */
  blockedAt?: { device: DeviceId; acl: string; rule: string };
  /** Translacja wykonana po drodze (wychodzący ruch przez R1). */
  nat?: NatEntry;
}

// ---------- scenariusze ----------
export type SideEffect =
  | { type: 'assignIp'; device: DeviceId; ip: IpConfig }
  | { type: 'highlight'; devices: DeviceId[] };

export interface Endpoint {
  ip: string;
  port?: number;
}

export interface ScenarioStep {
  id: string;
  title: LocalizedText;
  protocol: Protocol;
  from: DeviceId;
  to: DeviceId;
  src: Endpoint;
  dst: Endpoint;
  /** EAPOL (802.1X) i ARP to ramki bez nagłówka IP – żyją tylko w jednym segmencie L2. */
  transport: 'TCP' | 'UDP' | 'ICMP' | 'ARP' | 'EAPOL';
  /** Rozgłoszenie L2 – ramka trafia do wszystkich w domenie rozgłoszeniowej (VLAN-ie). */
  broadcast?: boolean;
  /** Wymuszony docelowy MAC (np. odpowiedź do klienta, który nie ma jeszcze IP). */
  dstMacOverride?: string;
  /** Flagi TCP pokazywane w inspektorze, np. 'SYN', 'ACK, PSH'. */
  tcpFlags?: string;
  app: AppLayer;
  /** Opis „po ludzku” – widoczny zawsze. */
  simple?: LocalizedText;
  /** Opis techniczny – w rozwijanych „Szczegółach technicznych”. */
  explanation: LocalizedText;
  sideEffects?: SideEffect[];
  /** Jawnie opisane uproszczenie względem rzeczywistości. */
  simplification?: LocalizedText;
}

export interface Scenario {
  id: string;
  title: LocalizedText;
  summary: LocalizedText;
  /** Stan sieci przed pierwszym krokiem (np. PC bez adresu IP przed DHCP). */
  initialFaults?: Fault[];
  steps: ScenarioStep[];
}

// ---------- awarie (używane przez scenariusze, tryb awarii i Help Desk) ----------
export type Fault =
  | { type: 'noIp'; device: DeviceId }
  | { type: 'setDns'; device: DeviceId; dns: string[] }
  | { type: 'apipa'; device: DeviceId }
  | { type: 'serviceStopped'; device: DeviceId; service: string }
  | { type: 'removeHelper'; device: DeviceId; iface: string }
  | { type: 'removeFromGroup'; user: string; group: string }
  | { type: 'addToGroup'; user: string; group: string }
  // --- zmiany w zasadach grupy (GPMC) ---
  | { type: 'gpoLink'; gpo: string; target: string; linked: boolean }
  | { type: 'gpoSet'; gpo: string; key: string; state: PolicyStateName | 'notConfigured'; value?: string }
  // --- obiekty utworzone / usunięte w AD ---
  | { type: 'adNewUser'; user: string; ou: string; copyOf?: string }
  | { type: 'adDeleteUser'; user: string }
  | { type: 'lockout'; user: string }
  | { type: 'wrongAccessVlan'; device: DeviceId; iface: string; vlan: VlanId }
  | { type: 'errDisabled'; device: DeviceId; iface: string }
  | { type: 'linkDown'; link: LinkId }
  | { type: 'deviceDown'; device: DeviceId }
  // --- awarie kont w AD ---
  | { type: 'passwordExpired'; user: string }
  | { type: 'accountDisabled'; user: string }
  | { type: 'moveUser'; user: string; ou: string }
  // --- awarie stacji roboczej ---
  | { type: 'trustBroken'; device: DeviceId }
  | { type: 'setIp'; device: DeviceId; ip: { address: string; prefix: number; gateway?: string; dns?: string[] } }
  | { type: 'diskFull'; device: DeviceId }
  /**
   * Flaga stanu poza siecią (Microsoft 365, Intune, ustawienia Windows, poczta…).
   * key np. 'mfaLost', 'noLicense', 'cameraPrivacy'; target – login albo komputer.
   */
  | { type: 'flag'; key: string; target: string; value?: string };

// ---------- obciążenie ----------
/** Grupa klientów, między których dzielony jest ruch z suwaka (każdy PC na mapie reprezentuje grupę osób). */
export type ClientGroup = 'all' | 'domain';

export interface LoadFlow {
  /** Skąd płynie ruch „w górę” (upload) – grupa klientów albo konkretne urządzenie. */
  from: ClientGroup | DeviceId;
  to: DeviceId;
  /** Mb/s na jednostkę suwaka w kierunku from → to. */
  upMbps: number;
  /** Mb/s na jednostkę suwaka w kierunku to → from. */
  downMbps: number;
}

export interface LoadProfile {
  id: 'users' | 'backup' | 'updates' | 'video';
  label: LocalizedText;
  unit: LocalizedText;
  min: number;
  max: number;
  step: number;
  default: number;
  flows: LoadFlow[];
  /** Co zrobić, gdy ten rodzaj ruchu zapcha łącze. */
  recommendation: LocalizedText;
}

// ---------- Help Desk ----------
export interface FixOption {
  id: string;
  label: LocalizedText;
  /** Polecenie / czynność, którą technik by wykonał (pokazywane przy opcji). */
  command?: string;
  /** Wyjaśnienie, gdy ta opcja jest błędna (może zależeć od wariantu awarii). */
  feedback: LocalizedText;
  feedbackByVariant?: Record<string, LocalizedText>;
  /**
   * Jak wykonać tę naprawę w narzędziach: lista zestawów akcji (wystarczy jeden zestaw, w nim wszystkie akcje,
   * kolejność dowolna). Np. [['ad.unlock:pnowak']]. Brak = decyzja albo czynność fizyczna (przycisk w panelu).
   */
  actions?: string[][];
  /** Gdzie się to robi – do podpowiedzi i grupowania w panelu. */
  via?: FixVia;
  /** Wymaga wcześniejszego potwierdzenia tożsamości rozmówcy (reset hasła, odblokowanie, klucz BitLocker). */
  needsIdentity?: boolean;
  /** Dla naprawy 'escalate': do kogo przekazać zgłoszenie. */
  escalateTo?: EscalationTarget;
}

export type EscalationTarget = 'l2' | 'vendor' | 'security' | 'owner';

export type FixVia = 'terminal' | 'ssh' | 'aduc' | 'desktop' | 'portal' | 'desk' | 'rack' | 'decision';

/** Wariant awarii – to samo zgłoszenie może mieć różne przyczyny (losowane przy starcie). */
export interface TicketVariant {
  id: string;
  faults: Fault[];
  correctFix: string;
  /** Przyczyna jednym-dwoma zdaniami, bez żargonu. */
  inShort: LocalizedText;
  rootCause: LocalizedText;
  /** Idealna ścieżka diagnozy – pokazywana w podsumowaniu. */
  idealPath: string[];
  /** Dzwoni ktoś, kto się podszywa – weryfikacja tożsamości się nie uda. */
  impostor?: boolean;
}

export type TicketCategory = 'ad' | 'network' | 'hardware' | 'printer' | 'software' | 'security' | 'm365' | 'remote';

/** Pytanie do zgłaszającego (rozmowa telefoniczna / czat) – odpowiedź może zależeć od wariantu. */
export interface TicketQuestion {
  q: LocalizedText;
  a: LocalizedText;
  aByVariant?: Record<string, LocalizedText>;
}

/** Czynność „na miejscu” albo w narzędziu (obejrzenie kabla, panelu drukarki, menu monitora…). */
export interface TicketCheck {
  id: string;
  /** Gdzie: przy biurku, w szafie serwerowej, w zdalnej sesji. */
  where: 'desk' | 'rack' | 'remote';
  label: LocalizedText;
  result: LocalizedText;
  resultByVariant?: Record<string, LocalizedText>;
}

export interface Ticket {
  id: string;
  category: TicketCategory;
  priority: 'low' | 'medium' | 'high';
  reporter: { user: string; device: DeviceId };
  subject: LocalizedText;
  body: LocalizedText;
  variants: TicketVariant[];
  /** Podpowiedzi odsłaniane stopniowo (każda kosztuje punkty). */
  hints: LocalizedText[];
  fixes: FixOption[];
  /** Skąd technik pracuje w terminalu, gdy nie da się połączyć z komputerem zgłaszającego (np. wyłączony, laptop gościa). */
  terminalFrom?: { user: string; device: DeviceId };
  questions?: TicketQuestion[];
  checks?: TicketCheck[];
  /** Scenariusz odtwarzany po naprawie: id istniejącego albo krótki scenariusz w miejscu. Brak = od razu podsumowanie. */
  verify?: string | Scenario;
  /** Czego uczy to zgłoszenie – pokazywane w podsumowaniu. */
  lesson?: LocalizedText;
  /** Poziom trudności: 1 – podstawy, 2 – średni, 3 – trudny. */
  level?: 1 | 2 | 3;
  /** Dodatkowe (błędne) przyczyny do wyboru w diagnozie – obok przyczyn z wariantów. */
  wrongCauses?: LocalizedText[];
  /**
   * Losowanie obsady: 'person' – inna osoba z tego samego działu, 'any' – osoba z dowolnego działu (tej samej płci,
   * żeby zgadzała się polska gramatyka). Brak – zgłoszenie zawsze dotyczy tej samej osoby.
   */
  cast?: 'person' | 'any';
  /** Powiązane artykuły z bazy wiedzy. */
  kb?: string[];
}

/** Aplikacje na symulowanym pulpicie Windows. */
export type DesktopApp = 'explorer' | 'taskmgr' | 'settings' | 'printers' | 'mail' | 'recycle' | 'teams' | 'onedrive' | 'events' | 'ncpa' | 'services' | 'devmgmt';
