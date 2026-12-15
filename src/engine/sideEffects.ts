/**
 * Skutki zmian, które nie są właściwą naprawą.
 *
 * Gdy technik zrobi coś „obok” (wyłączy konto, ustawi zły DNS, przestawi port w inny VLAN),
 * ta zmiana naprawdę zostaje w systemie: widać ją w terminalu, konsoli AD i na mapie,
 * a użytkownik przy próbie mówi, co się stało. Dzięki temu uczysz się na błędach, a nie z komunikatu „źle”.
 */
import { activeDirectory as baseAd } from '../data/activeDirectory';
import { policyByKey } from '../data/gpoCatalog';
import { topology as baseTopology } from '../data/topology';
import type { DeviceId, Fault, LocalizedText, VlanId } from '../types';

/**
 * Zmiany, które są częścią właściwej naprawy (np. dodanie do grupy, która była potrzebna).
 * Widać je w narzędziach, ale nie psują niczego i nie trafiają do „zostawionych zmian”.
 */
const INTENDED = new WeakSet<Fault>();
export const markIntended = (f: Fault) => INTENDED.add(f);
export const isIntended = (f: Fault) => INTENDED.has(f);

const t = (pl: string, en: string): LocalizedText => ({ pl, en });

/** DNS kontrolera domeny – ustawienie go ręcznie niczego nie psuje. */
const DC_DNS = '10.10.10.10';

const sameUser = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export interface EffectResult {
  faults: Fault[];
  /** Zmiana cofnęła wcześniejszą własną zmianę (np. włączenie konta wyłączonego przez pomyłkę). */
  reverted: boolean;
}

/** Nowa lista zmian w sesji po akcji (tylko dla akcji, które nie są częścią właściwej naprawy). */
export function applySideEffect(action: string, faults: Fault[]): EffectResult {
  const [kind, ...p] = action.split(':');
  const without = (pred: (f: Fault) => boolean) => {
    const rest = faults.filter((f) => !pred(f));
    return { rest, removed: rest.length !== faults.length };
  };
  switch (kind) {
    case 'ad.disable': {
      const { rest } = without((f) => f.type === 'accountDisabled' && sameUser(f.user, p[0]));
      return { faults: [...rest, { type: 'accountDisabled', user: p[0] }], reverted: false };
    }
    case 'ad.enable': {
      const { rest, removed } = without((f) => f.type === 'accountDisabled' && sameUser(f.user, p[0]));
      return { faults: rest, reverted: removed };
    }
    case 'ad.removegroup': {
      const [group, user] = p;
      const added = without((f) => f.type === 'addToGroup' && sameUser(f.user, user) && f.group === group);
      if (added.removed) return { faults: added.rest, reverted: true };
      return { faults: [...faults, { type: 'removeFromGroup', user, group }], reverted: false };
    }
    case 'ad.addgroup': {
      const [group, user] = p;
      const back = without((f) => f.type === 'removeFromGroup' && sameUser(f.user, user) && f.group === group);
      if (back.removed) return { faults: back.rest, reverted: true };
      return { faults: [...faults, { type: 'addToGroup', user, group }], reverted: false };
    }
    case 'ad.move': {
      const [user, ou] = p;
      const { rest, removed } = without((f) => f.type === 'moveUser' && sameUser(f.user, user));
      // UPROSZCZENIE: powrót do OU z danych startowych traktujemy jako cofnięcie (bez sprawdzania, gdzie konto było)
      if (removed && /^OU=/i.test(ou)) return { faults: rest, reverted: true };
      return { faults: [...rest, { type: 'moveUser', user, ou }], reverted: false };
    }
    case 'net.dns': {
      const device = p[0] as DeviceId;
      const dns = (p[1] ?? '').split(',').filter(Boolean);
      const { rest, removed } = without((f) => f.type === 'setDns' && f.device === device);
      if (!dns.length || dns[0] === DC_DNS) return { faults: rest, reverted: removed };
      return { faults: [...rest, { type: 'setDns', device, dns }], reverted: false };
    }
    case 'net.dnsauto': {
      const { rest, removed } = without((f) => f.type === 'setDns' && f.device === p[0]);
      return { faults: rest, reverted: removed };
    }
    case 'sw.vlan': {
      const [device, iface, vlan] = p as [DeviceId, string, string];
      const { rest, removed } = without((f) => f.type === 'wrongAccessVlan' && f.device === device && f.iface === iface);
      const base = baseTopology.devices.find((d) => d.id === device)?.interfaces.find((i) => i.name === iface)?.accessVlan;
      if (base !== undefined && String(base) === vlan) return { faults: rest, reverted: removed };
      return { faults: [...rest, { type: 'wrongAccessVlan', device, iface, vlan: Number(vlan) as VlanId }], reverted: false };
    }
    case 'ad.new':
    case 'ad.copy': {
      const [a, b] = p;
      const user = kind === 'ad.new' ? a : b;
      const back = without((f) => f.type === 'adDeleteUser' && sameUser(f.user, user));
      if (back.removed) return { faults: back.rest, reverted: true };
      return { faults: [...faults, kind === 'ad.new' ? { type: 'adNewUser', user, ou: b } : { type: 'adNewUser', user, ou: '', copyOf: a }], reverted: false };
    }
    case 'ad.delete': {
      const created = without((f) => f.type === 'adNewUser' && sameUser(f.user, p[0]));
      if (created.removed) return { faults: created.rest, reverted: true };
      return { faults: [...faults, { type: 'adDeleteUser', user: p[0] }], reverted: false };
    }
    case 'gpo.link':
    case 'gpo.unlink': {
      const [gpo, target] = p;
      const linked = kind === 'gpo.link';
      const { rest, removed } = without((f) => f.type === 'gpoLink' && f.gpo.toLowerCase() === gpo.toLowerCase() && f.target.toLowerCase() === (target ?? '').toLowerCase());
      const base = baseAd.gpos.find((g) => g.name.toLowerCase() === gpo.toLowerCase());
      if (!base || !target) return { faults, reverted: false };
      const inBase = base.linkedTo.some((x) => x.toLowerCase() === target.toLowerCase());
      if (inBase === linked) return { faults: rest, reverted: removed };
      return { faults: [...rest, { type: 'gpoLink', gpo: base.name, target, linked }], reverted: false };
    }
    case 'gpo.set': {
      const [gpo, key, state, value] = p;
      const base = baseAd.gpos.find((g) => g.name.toLowerCase() === gpo.toLowerCase());
      if (!base || !policyByKey(key) || !['enabled', 'disabled', 'notConfigured'].includes(state)) return { faults, reverted: false };
      const { rest, removed } = without((f) => f.type === 'gpoSet' && f.gpo === base.name && f.key === key);
      const was = base.policies?.[key];
      const same = state === 'notConfigured' ? !was : was?.state === state && (value === undefined || was.value === value);
      if (same) return { faults: rest, reverted: removed };
      return { faults: [...rest, { type: 'gpoSet', gpo: base.name, key, state: state as 'enabled' | 'disabled' | 'notConfigured', ...(value !== undefined ? { value } : {}) }], reverted: false };
    }
    case 'svc.stop': {
      const [device, service] = p as [DeviceId, string];
      const { rest } = without((f) => f.type === 'serviceStopped' && f.device === device && f.service === service);
      return { faults: [...rest, { type: 'serviceStopped', device, service }], reverted: false };
    }
    case 'svc.start': {
      const { rest, removed } = without((f) => f.type === 'serviceStopped' && f.device === p[0] && f.service === p[1]);
      return { faults: rest, reverted: removed };
    }
    case 'prn.cancel': {
      const target = `${p[0]}:${p[1]}`;
      const { rest } = without((f) => f.type === 'flag' && f.key === 'printJobCancelled' && f.target === target);
      return { faults: [...rest, { type: 'flag', key: 'printJobCancelled', target }], reverted: false };
    }
    case 'prn.purge': {
      const { rest } = without((f) => f.type === 'flag' && f.key === 'printQueuePurged' && f.target === p[0]);
      return { faults: [...rest, { type: 'flag', key: 'printQueuePurged', target: p[0] }], reverted: false };
    }
    case 'prn.offline': {
      const { rest } = without((f) => f.type === 'flag' && f.key === 'printerOfflineMode' && f.target === p[0]);
      return { faults: [...rest, { type: 'flag', key: 'printerOfflineMode', target: p[0] }], reverted: false };
    }
    case 'prn.online': {
      const { rest, removed } = without((f) => f.type === 'flag' && f.key === 'printerOfflineMode' && f.target === p[0]);
      return { faults: rest, reverted: removed };
    }
    default:
      return { faults, reverted: false };
  }
}

/** Urządzenie podłączone do portu przełącznika (żeby wiedzieć, kogo dotknęła zmiana VLAN-u). */
function deviceOnPort(device: DeviceId, iface: string): DeviceId | undefined {
  const l = baseTopology.links.find((x) => (x.a.device === device && x.a.iface === iface) || (x.b.device === device && x.b.iface === iface));
  if (!l) return undefined;
  return l.a.device === device ? l.b.device : l.a.device;
}

/** Usługi stacji, bez których użytkownik od razu zauważy problem (druk, dyski sieciowe, logowanie). */
const USER_SERVICES = ['Spooler', 'Dnscache', 'LanmanWorkstation', 'Netlogon'];

/** Czy zmiana w sesji psuje coś zgłaszającemu (wtedy przy próbie dalej nie działa). */
export function blocksReporter(f: Fault, reporter: { user: string; device: DeviceId }): boolean {
  if (isIntended(f)) return false;
  switch (f.type) {
    case 'adDeleteUser':
    case 'accountDisabled':
    case 'removeFromGroup':
    case 'moveUser':
      return sameUser(f.user, reporter.user);
    case 'noIp':
    case 'setDns':
    case 'setIp':
      return f.device === reporter.device;
    case 'wrongAccessVlan':
      return deviceOnPort(f.device, f.iface) === reporter.device;
    case 'serviceStopped':
      return f.device === reporter.device && USER_SERVICES.includes(f.service);
    case 'flag':
      return f.key === 'printerOfflineMode' && f.target === reporter.device;
    default:
      return false;
  }
}

/** Co mówi użytkownik, gdy Twoja zmiana coś mu zepsuła. */
export function userReaction(f: Fault): LocalizedText | null {
  switch (f.type) {
    case 'adDeleteUser':
      return t('Teraz pisze, że takie konto w ogóle nie istnieje!', 'Now it says the account does not exist at all!');
    case 'accountDisabled':
      return t('Teraz wyskakuje, że moje konto jest wyłączone!', 'Now it says my account is disabled!');
    case 'removeFromGroup':
      return t('Dalej nie działa, a do tego zniknął mi dostęp do folderu działu!', 'Still broken, and now I lost access to my department folder too!');
    case 'moveUser':
      return t('Po ponownym logowaniu zniknęły mi dyski sieciowe i drukarka!', 'After signing in again my network drives and printer are gone!');
    case 'noIp':
    case 'setIp':
    case 'wrongAccessVlan':
      return t('Teraz w ogóle nie mam sieci – nic się nie otwiera!', 'Now I have no network at all – nothing opens!');
    case 'setDns':
      return t('Dalej nie działa, a teraz nie otwierają się nawet strony firmowe.', 'Still broken, and now even company pages do not open.');
    case 'serviceStopped':
      return f.service === 'Spooler'
        ? t('Teraz w ogóle nie mogę drukować – pisze, że usługa bufora wydruku nie działa!', 'Now I cannot print at all – it says the print spooler service is not running!')
        : t('Dalej nie działa, a do tego nie otwierają mi się dyski sieciowe!', 'Still broken, and now my network drives do not open either!');
    case 'flag':
      return f.key === 'printerOfflineMode' ? t('Teraz wydruki w ogóle nie wychodzą z komputera – stoją w kolejce!', 'Now prints do not leave my PC at all – they sit in the queue!') : null;
    default:
      return null;
  }
}

/** Opis zmiany zostawionej w systemie – do podsumowania. */
export function describeChange(f: Fault): LocalizedText {
  switch (f.type) {
    case 'accountDisabled':
      return t(`konto ${f.user} jest wyłączone`, `account ${f.user} is disabled`);
    case 'removeFromGroup':
      return t(`${f.user} usunięty z grupy ${f.group}`, `${f.user} removed from group ${f.group}`);
    case 'addToGroup':
      return t(`${f.user} dodany do grupy ${f.group} – sprawdź, czy na pewno powinien tam być`, `${f.user} added to group ${f.group} – check that it really belongs there`);
    case 'moveUser':
      return t(`konto ${f.user} przeniesione do ${f.ou}`, `account ${f.user} moved to ${f.ou}`);
    case 'setDns':
      return t(`${f.device}: DNS ustawiony ręcznie na ${f.dns.join(', ')} – komputer w domenie powinien pytać kontroler domeny`, `${f.device}: DNS set manually to ${f.dns.join(', ')} – a domain PC should ask the domain controller`);
    case 'wrongAccessVlan':
      return t(`${f.device} ${f.iface}: port przestawiony do VLAN ${f.vlan}`, `${f.device} ${f.iface}: port moved to VLAN ${f.vlan}`);
    case 'noIp':
      return t(`${f.device}: bez adresu IP (ipconfig /release bez /renew)`, `${f.device}: no IP address (ipconfig /release without /renew)`);
    case 'adNewUser':
      return t(`utworzono konto ${f.user} – niepotrzebne konto to furtka dla atakującego`, `created account ${f.user} – an unneeded account is a door for attackers`);
    case 'adDeleteUser':
      return t(`usunięto konto ${f.user} – tego nie da się cofnąć zwykłym „Włącz”`, `deleted account ${f.user} – a simple "Enable" cannot undo this`);
    case 'gpoLink':
      return f.linked
        ? t(`zasada ${f.gpo} podpięta do ${f.target} – działa teraz na wszystkich w tej jednostce`, `policy ${f.gpo} linked to ${f.target} – it now applies to everyone there`)
        : t(`zasada ${f.gpo} odpięta od ${f.target} – przestała działać na wszystkich w tej jednostce`, `policy ${f.gpo} unlinked from ${f.target} – it stopped applying to everyone there`);
    case 'gpoSet': {
      const name = policyByKey(f.key)?.name ?? t(f.key, f.key);
      const st = { enabled: t('Włączone', 'Enabled'), disabled: t('Wyłączone', 'Disabled'), notConfigured: t('Nie skonfigurowano', 'Not configured') }[f.state];
      const v = f.value !== undefined ? ` (${f.value})` : '';
      return t(`${f.gpo}: „${name.pl}” → ${st.pl}${v} – zmiana dla całej firmy przy jednym zgłoszeniu`, `${f.gpo}: "${name.en}" → ${st.en}${v} – a company-wide change for one ticket`);
    }
    case 'serviceStopped':
      return t(`${f.device}: zatrzymana usługa ${f.service} – uruchom ją z powrotem`, `${f.device}: service ${f.service} stopped – start it again`);
    case 'flag':
      if (f.key === 'printJobCancelled') return t(`usunięto zadanie ${f.target} z kolejki wydruku – jego właściciel musi drukować jeszcze raz`, `deleted print job ${f.target} – its owner has to print again`);
      if (f.key === 'printQueuePurged') return t(`usunięto wszystkie zadania z kolejki ${f.target} – ich właściciele muszą drukować jeszcze raz`, `cancelled every job in queue ${f.target} – their owners have to print again`);
      if (f.key === 'printerOfflineMode') return t(`${f.target}: drukarka zostawiona w trybie offline`, `${f.target}: printer left in offline mode`);
      return t(f.key, f.key);
    default:
      return t(f.type, f.type);
  }
}
