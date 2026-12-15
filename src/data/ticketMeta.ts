/**
 * ============================================================================
 *  JAK NAPRAWIA SIĘ ZGŁOSZENIA W NARZĘDZIACH + poziomy trudności i błędne przyczyny do diagnozy
 * ============================================================================
 *  Dla każdej opcji naprawy: zestawy akcji (terminal, konsola AD, pulpit, portal M365), które ją wykonują,
 *  albo informacja, że to czynność przy biurku / w szafie / decyzja.
 *  '*' w akcji = dowolna wartość (np. dowolny adres IP wpisany ręcznie).
 */
import type { Fault, FixVia, LocalizedText, Ticket } from '../types';

const t = (pl: string, en: string): LocalizedText => ({ pl, en });

interface FixMeta {
  actions?: string[][];
  via?: FixVia;
  needsIdentity?: boolean;
}

interface TicketMeta {
  level: 1 | 2 | 3;
  fixes: Record<string, FixMeta>;
  wrongCauses?: LocalizedText[];
  cast?: Ticket['cast'];
  kb?: string[];
  /** Dodatkowe awarie dla wariantów (np. flagi Microsoft 365). */
  variantFaults?: Record<string, Fault[]>;
}

const one = (...a: string[]) => [a];
const desk: FixMeta = { via: 'desk' };
const rack: FixMeta = { via: 'rack' };
const decision: FixMeta = { via: 'decision' };

export const TICKET_META: Record<string, TicketMeta> = {
  'logon-dns': {
    level: 2,
    kb: ['dns-domain', 'network-first-steps', 'event-log'],
    fixes: {
      // Ręczne wpisanie DNS kontrolera domeny też naprawia (choć lepiej wrócić do DHCP)
      'dns-auto': { actions: [['net.dnsauto:PC-BIURO-01'], ['net.dns:PC-BIURO-01:10.10.10.10']], via: 'desktop' },
      'dns-secondary': { actions: one('net.dns:PC-BIURO-01:8.8.8.8,10.10.10.10'), via: 'desktop' },
      'reset-pass': { actions: one('ad.reset:jkowalska'), via: 'aduc' },
      rejoin: { actions: one('pc.rejoin:PC-BIURO-01'), via: 'terminal' },
    },
    wrongCauses: [t('Użytkowniczka zapomniała hasła.', 'The user forgot her password.'), t('Kontroler domeny DC01 jest wyłączony.', 'Domain controller DC01 is down.')],
  },
  'no-internet-apipa': {
    level: 3,
    kb: ['apipa', 'network-first-steps'],
    fixes: {
      'start-dhcp': { actions: one('svc.start:DC01:DHCP'), via: 'terminal' },
      'add-helper': { actions: one('sw.helper:SW-CORE:Vlan20:10.10.10.10'), via: 'ssh' },
      'static-ip': { actions: one('net.static:PC-BIURO-01:*'), via: 'desktop' },
      'reinstall-nic': { actions: one('pc.reinstallnic:PC-BIURO-01'), via: 'terminal' },
    },
    wrongCauses: [t('Uszkodzona karta sieciowa w komputerze.', 'A broken network card in the PC.')],
  },
  'missing-drive': {
    level: 2,
    kb: ['groups-ou', 'shares'],
    fixes: {
      'add-group': { actions: one('ad.addgroup:GG_Ksiegowosc:awisniewska'), via: 'aduc' },
      'everyone-full': { actions: one('share.everyone:*'), via: 'terminal' },
      'manual-map': { actions: one('pc.map:PC-KSIEG-01:*'), via: 'terminal' },
      'move-ou': { actions: one('ad.move:awisniewska:*'), via: 'aduc' },
    },
    wrongCauses: [t('Serwer plików FS01 nie działa.', 'File server FS01 is down.'), t('Konto jest w złym OU, więc GPO nie mapuje dysku.', 'The account is in the wrong OU, so the GPO does not map the drive.')],
  },
  'account-locked': {
    cast: 'any',
    level: 1,
    kb: ['password-reset', 'identity', 'event-log'],
    fixes: {
      unlock: { actions: one('ad.unlock:pnowak'), via: 'aduc', needsIdentity: true },
      reset: { actions: one('ad.reset:pnowak'), via: 'aduc' },
      wait: decision,
      // Wyłączenie blokady: dawne polecenie albo próg 0 / „Wyłączone” w Default Domain Policy (PowerShell lub GPMC)
      'disable-policy': { actions: [['ad.nolockout'], ['gpo.set:Default Domain Policy:lockoutThreshold:enabled:0'], ['gpo.set:Default Domain Policy:lockoutThreshold:disabled'], ['gpo.set:Default Domain Policy:lockoutThreshold:notConfigured']], via: 'terminal' },
    },
    wrongCauses: [t('Hasło wygasło i trzeba je zmienić.', 'The password expired and must be changed.'), t('Konto zostało wyłączone przez kadry.', 'HR disabled the account.')],
  },
  'one-desk-dead': {
    level: 3,
    kb: ['vlan-ports', 'network-first-steps'],
    fixes: {
      'set-vlan20': { actions: one('sw.vlan:SW-BIURO:Gi1/0/2:20'), via: 'ssh' },
      'shut-noshut': { actions: one('sw.noshut:SW-BIURO:Gi1/0/2'), via: 'ssh' },
      'trunk-add30': { actions: [['sw.trunkadd:SW-BIURO:*:30'], ['sw.trunkadd:SW-CORE:*:30']], via: 'ssh' },
      'replace-pc': decision,
    },
    wrongCauses: [t('Uszkodzony kabel sieciowy przy biurku.', 'A damaged network cable at the desk.')],
  },
  'password-expired': {
    cast: 'any',
    level: 1,
    kb: ['password-reset', 'identity'],
    fixes: {
      'verify-reset': { actions: one('ad.reset:kwojcik'), via: 'aduc', needsIdentity: true },
      'never-expires': { actions: one('ad.neverexpires:kwojcik'), via: 'aduc' },
      unlock: { actions: one('ad.unlock:kwojcik'), via: 'aduc' },
      'reset-blind': { actions: one('ad.reset:kwojcik'), via: 'aduc' },
    },
    wrongCauses: [t('Konto zostało zablokowane po złych hasłach.', 'The account was locked after wrong passwords.'), t('Komputer stracił połączenie z domeną.', 'The PC lost its connection to the domain.')],
  },
  'account-disabled': {
    cast: 'any',
    level: 1,
    kb: ['account-states'],
    fixes: {
      enable: { actions: one('ad.enable:jkozlowski'), via: 'aduc' },
      unlock: { actions: one('ad.unlock:jkozlowski'), via: 'aduc' },
      'new-account': { actions: one('ad.new:*:*'), via: 'aduc' },
      reset: { actions: one('ad.reset:jkozlowski'), via: 'aduc' },
    },
    wrongCauses: [t('Konto jest zablokowane po złych hasłach.', 'The account is locked after wrong passwords.'), t('Hasło wygasło podczas nieobecności.', 'The password expired during the absence.')],
  },
  'trust-broken': {
    level: 2,
    kb: ['trust', 'event-log'],
    fixes: {
      'repair-channel': { actions: [['pc.repairtrust:PC-SPRZED-03'], ['pc.rejoin:PC-SPRZED-03']], via: 'terminal' },
      'reset-user': { actions: one('ad.reset:ejankowska'), via: 'aduc' },
      reinstall: decision,
      unlock: { actions: one('ad.unlock:ejankowska'), via: 'aduc' },
    },
    wrongCauses: [t('Użytkowniczka wpisuje złe hasło.', 'The user types the wrong password.'), t('Konto użytkowniczki jest wyłączone.', "The user's account is disabled.")],
  },
  'new-employee': {
    level: 2,
    kb: ['onboarding', 'groups-ou'],
    fixes: {
      'create-proper': { actions: [['ad.new:*:OU=Sprzedaz', 'ad.addgroup:GG_Sprzedaz:*'], ['ad.copy:jkozlowski:*'], ['ad.copy:ejankowska:*']], via: 'aduc' },
      'copy-it': { actions: [['ad.copy:tlewandowski:*'], ['ad.copy:kdabrowski:*'], ['ad.copy:mszymanski:*'], ['ad.addgroup:GG_IT:*'], ['ad.addgroup:GG_HelpDesk:*']], via: 'aduc' },
      'domain-admins': { actions: one('ad.addgroup:Domain Admins:*'), via: 'aduc' },
      'default-container': { actions: one('ad.new:*:CN=Users'), via: 'aduc' },
    },
    wrongCauses: [t('To awaria – ktoś usunął konto nowej osoby.', "It is a failure – someone deleted the new person's account.")],
  },
  'wrong-ou': {
    level: 2,
    kb: ['groups-ou', 'shares'],
    fixes: {
      'move-back': { actions: one('ad.move:awisniewska:OU=Ksiegowosc'), via: 'aduc' },
      'add-group': { actions: one('ad.addgroup:GG_Ksiegowosc:awisniewska'), via: 'aduc' },
      'manual-map': { actions: one('pc.map:PC-KSIEG-01:*'), via: 'terminal' },
      'link-gpo': { actions: one('gpo.link:*:OU=Biuro'), via: 'terminal' },
    },
    wrongCauses: [t('Użytkowniczka nie ma uprawnień do folderu (brak w grupie).', 'The user has no folder permission (not in the group).'), t('Serwer plików FS01 nie działa.', 'File server FS01 is down.')],
  },
  'cable-unplugged': {
    level: 1,
    kb: ['network-first-steps'],
    fixes: { replug: desk, 'replace-cable': desk, renew: { actions: one('pc.renew:PC-BIURO-03'), via: 'terminal' }, 'reload-switch': { actions: one('sw.reload:SW-BIURO'), via: 'ssh' } },
    wrongCauses: [t('Serwer DHCP nie rozdaje adresów.', 'The DHCP server is not giving out addresses.')],
  },
  'static-ip': {
    level: 2,
    kb: ['ip-basics', 'network-first-steps'],
    fixes: {
      dhcp: { actions: one('net.dhcp:PC-KSIEG-02'), via: 'desktop' },
      'dns-only': { actions: [['net.dns:PC-KSIEG-02:*'], ['net.dnsauto:PC-KSIEG-02']], via: 'desktop' },
      'manual-correct': { actions: one('net.static:PC-KSIEG-02:*'), via: 'desktop' },
      restart: { actions: one('pc.restart:PC-KSIEG-02'), via: 'terminal' },
    },
    wrongCauses: [t('Program księgowy blokuje internet.', 'The accounting program blocks the internet.'), t('Kabel sieciowy jest odłączony.', 'The network cable is unplugged.')],
  },
  'dns-down': {
    level: 2,
    kb: ['dns-domain', 'many-users'],
    fixes: {
      'start-dns': { actions: one('svc.start:DC01:DNS'), via: 'terminal' },
      'set-google': { actions: one('net.dns:*:8.8.8.8'), via: 'desktop' },
      flush: { actions: one('pc.flushdns:*'), via: 'terminal' },
      'reboot-router': { actions: one('sw.reload:R1'), via: 'ssh' },
    },
    wrongCauses: [t('Awaria internetu u dostawcy.', 'An internet outage at the provider.'), t('Router R1 się zawiesił.', 'Router R1 froze.')],
  },
  'guest-wifi': {
    level: 1,
    kb: ['guest-wifi'],
    fixes: { 'new-password': decision, 'corp-cable': desk, 'restart-ap': rack, 'domain-acc': decision },
    wrongCauses: [t('Punkt dostępowy dla gości jest zepsuty.', 'The guest access point is broken.')],
  },
  'dept-offline': {
    level: 3,
    kb: ['many-users', 'network-first-steps'],
    fixes: { 'power-on': rack, 'reconnect-uplink': rack, 'renew-all': { actions: one('pc.renew:*'), via: 'terminal' }, 'reload-core': { actions: one('sw.reload:SW-CORE'), via: 'ssh' } },
    wrongCauses: [t('Serwer DHCP przestał działać.', 'The DHCP server stopped working.')],
  },
  'monitor-black': {
    cast: 'any',
    level: 1,
    kb: ['hardware-first-steps'],
    fixes: { reseat: desk, input: desk, 'power-button': desk, driver: decision, 'replace-pc': decision },
    wrongCauses: [t('Komputer się zepsuł i nie startuje.', 'The PC is broken and does not start.')],
  },
  'mouse-dead': {
    cast: 'any',
    level: 1,
    kb: ['hardware-first-steps'],
    fixes: { battery: desk, receiver: desk, 'disable-gpo': decision, driver: decision },
    wrongCauses: [t('Zasada GPO_Blokada_USB blokuje myszkę.', 'GPO_Blokada_USB blocks the mouse.')],
  },
  'pc-no-power': {
    level: 1,
    kb: ['hardware-first-steps'],
    fixes: { strip: desk, 'power-cable': desk, 'psu-replace': decision, wol: decision },
    wrongCauses: [t('Spalony zasilacz w komputerze.', 'A burnt power supply in the PC.')],
  },
  'second-monitor': {
    level: 1,
    kb: ['hardware-first-steps'],
    fixes: { extend: { actions: one('pc.display:extend'), via: 'desktop' }, 'second-only': { actions: one('pc.display:second'), via: 'desktop' }, driver: decision },
    wrongCauses: [t('Drugi monitor jest uszkodzony.', 'The second monitor is broken.')],
  },
  'printer-not-printing': {
    level: 1,
    kb: ['printer'],
    fixes: { 'power-on': desk, 'clear-jam': desk, 'restart-spooler': { actions: one('svc.start:PC-BIURO-03:Spooler'), via: 'desktop' }, 'reinstall-driver': decision, 'new-printer': decision },
    wrongCauses: [t('Zepsuty sterownik drukarki.', 'A broken printer driver.')],
  },
  'disk-full': {
    cast: 'any',
    level: 2,
    kb: ['disk-space'],
    fixes: { cleanup: { actions: one('pc.movevideos:PC-BIURO-02'), via: 'desktop' }, 'cleanmgr-only': { actions: one('pc.cleanmgr:PC-BIURO-02'), via: 'desktop' }, ram: decision, reinstall: decision, winsxs: { actions: one('pc.delwinsxs:PC-BIURO-02'), via: 'terminal' } },
    wrongCauses: [t('Za mało pamięci RAM.', 'Not enough RAM.'), t('Wirus spowalnia komputer.', 'A virus slows the PC down.')],
  },
  'install-software': {
    cast: 'any',
    level: 1,
    kb: ['software-requests'],
    fixes: { approved: decision, 'give-password': decision, 'local-admin': { actions: one('pc.localadmin:PC-BIURO-01:*'), via: 'terminal' }, 'install-unknown': decision },
    wrongCauses: [t('Komputer ma uszkodzony instalator Windows.', 'The PC has a broken Windows installer.')],
  },
  phishing: {
    level: 2,
    kb: ['phishing', 'm365-admin'],
    variantFaults: { phish: [{ type: 'flag', key: 'inboxRule', target: 'jkozlowski' }, { type: 'flag', key: 'riskySignIn', target: 'jkozlowski' }] },
    fixes: {
      contain: { actions: one('ad.reset:jkozlowski', 'm365.revoke:jkozlowski', 'm365.delrule:jkozlowski'), via: 'portal' },
      'delete-mail': decision,
      'av-scan': decision,
      'disable-forever': { actions: one('ad.disable:jkozlowski'), via: 'aduc' },
    },
    wrongCauses: [t('Skrzynka pocztowa naprawdę jest pełna.', 'The mailbox really is full.'), t('Komputer ma wirusa z załącznika.', 'The PC got a virus from an attachment.')],
  },
};

/** Ogólne błędne przyczyny wg kategorii – dokładane, gdy zgłoszenie ma ich mało. */
export const GENERIC_CAUSES: Record<Ticket['category'], LocalizedText[]> = {
  ad: [t('Awaria serwera Active Directory.', 'Active Directory server failure.')],
  network: [t('Awaria internetu u dostawcy.', 'An internet outage at the provider.')],
  hardware: [t('Uszkodzona płyta główna.', 'A broken motherboard.')],
  printer: [t('Drukarka jest za stara i trzeba ją wymienić.', 'The printer is too old and must be replaced.')],
  software: [t('Uszkodzony system Windows.', 'A corrupted Windows installation.')],
  security: [t('Fałszywy alarm – nic się nie stało.', 'A false alarm – nothing happened.')],
  m365: [t('Awaria usług Microsoft 365.', 'A Microsoft 365 outage.')],
  remote: [t('Awaria firmowego serwera VPN.', 'The company VPN server is down.')],
};

/** Łączy treść zgłoszeń z informacjami o naprawach. */
export function applyMeta(list: Ticket[]): Ticket[] {
  return list.map((tk) => {
    const m = TICKET_META[tk.id];
    if (!m) return tk;
    return {
      ...tk,
      level: tk.level ?? m.level,
      wrongCauses: tk.wrongCauses ?? m.wrongCauses,
      cast: tk.cast ?? m.cast,
      kb: tk.kb ?? m.kb,
      variants: tk.variants.map((v) => ({ ...v, faults: [...v.faults, ...(m.variantFaults?.[v.id] ?? [])] })),
      fixes: tk.fixes.map((f) => ({ ...f, ...m.fixes[f.id], ...(f.actions ? { actions: f.actions } : {}), ...(f.via ? { via: f.via } : {}) })),
    };
  });
}
