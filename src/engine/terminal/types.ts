import type { ActiveDirectory, DeviceId, Fault, Lang, Topology } from '../../types';

export type Tone = 'out' | 'err' | 'ok' | 'muted' | 'warn';
export interface Line {
  text: string;
  tone?: Tone;
}

export interface TermSession {
  /** Aktywna sesja SSH na urządzeniu sieciowym (prompt „SW-BIURO#”). */
  ssh?: DeviceId;
  /** Dyski zmapowane ręcznie w tej sesji (net use). */
  mapped: Record<string, string>;
  /** Tryb konfiguracji IOS: global („(config)#”) albo interfejs („(config-if)#”). */
  cfg?: 'global' | 'if';
  cfgIface?: string;
  /** Konta utworzone w tej sesji (New-ADUser) – żeby Add-ADGroupMember je znalazł. */
  created?: string[];
  /** Komputery, którym w tej sesji ustawiono źródło czasu z domeny (w32tm /config /syncfromflags:domhier). */
  ntpDomain?: string[];
  /** Procesy zakończone w tej sesji (taskkill), jako „KOMPUTER:program.exe”. */
  killed?: string[];
}

export interface TermCtx {
  topo: Topology;
  ad: ActiveDirectory;
  /** Komputer zgłaszającego – na nim działa terminal. */
  host: DeviceId;
  /** Użytkownik zgłaszający (sAMAccountName). */
  user: string;
  session: TermSession;
  /** Język komunikatów samego symulatora (wyniki poleceń są po angielsku, jak w Windows/IOS). */
  lang?: Lang;
  /** Aktywne awarie – do dziennika zdarzeń (Get-EventLog). */
  faults?: Fault[];
}

export interface TermEffects {
  ssh?: DeviceId | null;
  map?: { drive: string; unc: string };
  release?: true;
  renewed?: true;
  clear?: true;
  /** Akcja naprawcza (np. 'ad.unlock:pnowak') – sprawdzana przez tryb Help Desk. */
  action?: string;
  /** Zmiany w sesji (tryb konfiguracji IOS, utworzone konta). */
  session?: Partial<TermSession>;
}

export interface TermResult {
  lines: Line[];
  effects?: TermEffects;
}

export interface Command {
  /** Nazwy (małymi literami), np. ['ipconfig']. */
  names: string[];
  /** Krótki opis do `help` i podpowiedzi. */
  usage: string;
  /** Gdzie działa: Windows (PC) czy IOS (po ssh). */
  scope: 'windows' | 'ios';
  run: (args: string[], ctx: TermCtx) => TermResult;
}
