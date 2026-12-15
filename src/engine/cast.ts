/**
 * Losowanie obsady zgłoszenia: ta sama sprawa może przydarzyć się innej osobie (z tego samego działu
 * albo z dowolnego), na innym komputerze. Podmieniamy w treści zgłoszenia osobę, jej komputer, adres IP,
 * a przy innym dziale także dział, OU, grupę, switch i podsieć.
 * Osoba jest tej samej płci co w oryginale, żeby zgadzały się polskie formy (Pani/Pan, zgłosiła/zgłosił).
 * UPROSZCZENIE: podmiana działa na tekście; zgłoszenia z losowaną obsadą pisane są tak, by imiona były w mianowniku.
 */
import { activeDirectory } from '../data/activeDirectory';
import { personaOf } from '../data/callers';
import { topology } from '../data/topology';
import type { Ticket } from '../types';

interface Dept {
  ou: string;
  names: [string, string][];
  group: string;
  sw: string;
  net: string;
  vlan: number;
  mailbox: string;
  pcPrefix: string;
  share: string;
  drive: string;
}

const DEPTS: Dept[] = [
  { ou: 'OU=Biuro', names: [['Biuro', 'Biura'], ['Office', 'Office']], group: 'GG_Biuro', sw: 'SW-BIURO', net: '10.10.20.', vlan: 20, mailbox: 'biuro@', pcPrefix: 'PC-BIURO', share: 'Biuro', drive: 'B:' },
  { ou: 'OU=Ksiegowosc', names: [['Księgowość', 'Księgowości'], ['Accounting', 'Accounting']], group: 'GG_Ksiegowosc', sw: 'SW-KSIEG', net: '10.10.30.', vlan: 30, mailbox: 'faktury@', pcPrefix: 'PC-KSIEG', share: 'Ksiegowosc', drive: 'K:' },
  { ou: 'OU=Sprzedaz', names: [['Sprzedaż', 'Sprzedaży'], ['Sales', 'Sales']], group: 'GG_Sprzedaz', sw: 'SW-SPRZED', net: '10.10.60.', vlan: 60, mailbox: 'sprzedaz@', pcPrefix: 'PC-SPRZED', share: 'Sprzedaz', drive: 'S:' },
  { ou: 'OU=IT', names: [['IT', 'IT'], ['IT', 'IT']], group: 'GG_IT', sw: 'SW-IT', net: '10.10.50.', vlan: 50, mailbox: 'it@', pcPrefix: 'PC-IT', share: 'IT', drive: 'I:' },
];

/** Technik Help Desku – nie dzwoni sam do siebie. */
const TECH_SAM = 'tlewandowski';

export interface CastPerson {
  sam: string;
  displayName: string;
  first: string;
  last: string;
  female: boolean;
  device: string;
  ip: string;
  dept: Dept;
}

export function castPerson(sam: string): CastPerson | null {
  const u = activeDirectory.users.find((x) => x.sam === sam);
  const pc = topology.devices.find((d) => d.loggedOnUser === sam);
  const dept = DEPTS.find((d) => d.ou === u?.ou);
  if (!u || !pc || !dept) return null;
  const [first, ...rest] = u.displayName.split(' ');
  return { sam, displayName: u.displayName, first, last: rest.join(' '), female: personaOf(sam).female, device: pc.id, ip: pc.interfaces[0]?.ip?.address ?? '', dept };
}

/** Kto może „zagrać” w zgłoszeniu (łącznie z oryginalną osobą). */
export function castCandidates(t: Ticket): string[] {
  const from = castPerson(t.reporter.user);
  if (!t.cast || !from) return [t.reporter.user];
  return activeDirectory.users
    .map((u) => castPerson(u.sam))
    .filter((p): p is CastPerson => !!p && p.female === from.female && p.sam !== TECH_SAM && (t.cast === 'any' || p.dept.ou === from.dept.ou))
    .map((p) => p.sam);
}

export function pickCast(t: Ticket, rnd: () => number = Math.random): string {
  const c = castCandidates(t);
  return c[Math.floor(rnd() * c.length)] ?? t.reporter.user;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Całe słowo: bez liter przed i po (cyfra po nazwie jest dozwolona, np. jkozlowski2). */
const word = (s: string) => new RegExp(`(?<![\\p{L}\\p{N}_])${esc(s)}(?![\\p{L}_])`, 'gu');

/** Pary do podmiany: [z, na]. Najdłuższe najpierw, żeby „Jan Kozłowski” nie rozpadł się na „Jan”. */
export function castPairs(from: CastPerson, to: CastPerson): [string, string][] {
  const pairs: [string, string][] = [
    [from.displayName, to.displayName],
    [from.sam, to.sam],
    [from.device, to.device],
    [from.ip, to.ip],
    [from.first, to.first],
    [from.last, to.last],
  ];
  if (from.dept !== to.dept) {
    const a = from.dept;
    const b = to.dept;
    // Ścieżka udziału w JSON-ie ma podwójne ukośniki (\\FS01\\Biuro)
    const unc = (d: Dept) => JSON.stringify(`FS01\\${d.share}`).slice(1, -1);
    pairs.push([a.ou, b.ou], [a.group, b.group], [a.sw, b.sw], [a.mailbox, b.mailbox], [`VLAN ${a.vlan}`, `VLAN ${b.vlan}`], [unc(a), unc(b)], [`dysk ${a.drive}`, `dysk ${b.drive}`], [`drive ${a.drive}`, `drive ${b.drive}`]);
    // Polskie nazwy działu (mianownik i dopełniacz); angielskie tylko w podpisie „, Sales”, bo „Office” to też pakiet biurowy
    a.names[0].forEach((nom, i) => pairs.push([nom, b.names[0][i]]));
    pairs.push([`, ${a.names[1][0]}`, `, ${b.names[1][0]}`]);
  }
  return pairs.filter(([x, y]) => x && x !== y).sort((p, q) => q[0].length - p[0].length);
}

const cache = new Map<string, Ticket>();

/** Zgłoszenie z podmienioną osobą. Ten sam wynik dla tej samej pary (stabilny dla Reacta). */
export function castTicket(t: Ticket, toSam: string | null | undefined): Ticket {
  if (!toSam || toSam === t.reporter.user) return t;
  const key = `${t.id}|${toSam}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const from = castPerson(t.reporter.user);
  const to = castPerson(toSam);
  if (!from || !to) return t;
  let json = JSON.stringify(t);
  const pairs = castPairs(from, to);
  // Dwa etapy (znaczniki), żeby podmiany nie nakładały się na siebie
  pairs.forEach(([x], i) => (json = json.replace(word(x), `\u0001${i}\u0001`)));
  // Podsieć działu (bez granic słowa – adresy IP)
  if (from.dept !== to.dept) json = json.split(from.dept.net).join(to.dept.net);
  pairs.forEach(([, y], i) => (json = json.split(`\u0001${i}\u0001`).join(y)));
  const out = JSON.parse(json) as Ticket;
  cache.set(key, out);
  return out;
}
