/**
 * Konsola „Użytkownicy i komputery Active Directory” (ADUC).
 * Pokazuje bieżący stan AD z awariami zgłoszenia i pozwala wykonać typowe czynności Help Desku:
 * odblokowanie, włączenie/wyłączenie, reset hasła, przeniesienie do OU, grupy, nowe konto, kopia konta,
 * reset konta komputera. Każda czynność to „akcja”, którą tryb Help Desk sprawdza tak samo jak polecenie w terminalu.
 * UPROSZCZENIE: prawdziwa konsola ma dziesiątki zakładek; tu są tylko pola przydatne w Help Desku.
 */
import { BookOpen, Cloud, Copy, KeyRound, LockOpen, Monitor, MonitorCog, Move, Power, SquareTerminal, Trash2, UserPlus, Users, type LucideIcon } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { activeDirectory } from '../../data/activeDirectory';
import { topology } from '../../data/topology';
import { deriveAd } from '../../engine/ad';
import type { Line } from '../../engine/terminal';
import { useT } from '../../i18n/useT';
import { activeFaults, useHelpdesk, type ConsoleTab } from '../../state/helpdeskStore';
import type { AdUser } from '../../types';
import { KnowledgeBase } from './KnowledgeBase';
import { M365Portal } from './M365Portal';
import { WindowsDesktop } from './WindowsDesktop';

const TXT = {
  pl: {
    users: 'Użytkownicy',
    computers: 'Komputery',
    name: 'Nazwa',
    login: 'Login',
    status: 'Stan',
    groups: 'Członek grup',
    ok: 'aktywne',
    locked: 'zablokowane',
    disabled: 'wyłączone',
    expired: 'hasło wygasło',
    all: 'Wszystkie OU',
    os: 'System',
    search: 'Szukaj…',
    pick: 'Kliknij użytkownika albo komputer na liście, żeby wykonać czynność.',
    unlock: 'Odblokuj',
    enable: 'Włącz konto',
    disable: 'Wyłącz konto',
    reset: 'Resetuj hasło…',
    mustChange: 'Użytkownik musi zmienić hasło przy logowaniu',
    mustChangeWarn: 'Dobra praktyka: zostaw zaznaczone – technik nie powinien znać stałego hasła użytkownika.',
    neverExpires: 'Hasło nigdy nie wygasa',
    move: 'Przenieś do…',
    addGroup: 'Dodaj do grupy…',
    copy: 'Kopiuj konto…',
    del: 'Usuń',
    newUser: 'Nowy użytkownik',
    newLogin: 'login (np. enowicka)',
    ou: 'Jednostka (OU)',
    group: 'Grupa',
    noGroup: '(bez grupy)',
    ok2: 'OK',
    cancel: 'Anuluj',
    resetPc: 'Resetuj konto komputera (naprawa relacji zaufania)',
    confirmDel: 'Usunąć konto? Tego nie da się cofnąć.',
    saved: '✓ Zapisano zmianę w domenie.',
  },
  en: {
    users: 'Users',
    computers: 'Computers',
    name: 'Name',
    login: 'Login',
    status: 'Status',
    groups: 'Member of',
    ok: 'active',
    locked: 'locked out',
    disabled: 'disabled',
    expired: 'password expired',
    all: 'All OUs',
    os: 'OS',
    search: 'Search…',
    pick: 'Click a user or computer in the list to act on it.',
    unlock: 'Unlock',
    enable: 'Enable account',
    disable: 'Disable account',
    reset: 'Reset password…',
    mustChange: 'User must change password at next logon',
    mustChangeWarn: 'Good practice: keep it ticked – the technician should not know the user\'s permanent password.',
    neverExpires: 'Password never expires',
    move: 'Move to…',
    addGroup: 'Add to group…',
    copy: 'Copy account…',
    del: 'Delete',
    newUser: 'New user',
    newLogin: 'login (e.g. enowicka)',
    ou: 'Unit (OU)',
    group: 'Group',
    noGroup: '(no group)',
    ok2: 'OK',
    cancel: 'Cancel',
    resetPc: 'Reset computer account (repair trust)',
    confirmDel: 'Delete this account? This cannot be undone.',
    saved: '✓ Change saved in the domain.',
  },
};
type X = (typeof TXT)['pl'];

function statusOf(u: AdUser, x: X) {
  if (!u.enabled) return { text: x.disabled, cls: 'text-red-300 border-red-500/40 bg-red-500/10' };
  if (u.lockedOut) return { text: x.locked, cls: 'text-red-300 border-red-500/40 bg-red-500/10' };
  if (u.passwordExpired) return { text: x.expired, cls: 'text-amber-300 border-amber-500/40 bg-amber-500/10' };
  return { text: x.ok, cls: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/5' };
}

const Btn = ({ children, onClick, danger }: { children: ReactNode; onClick: () => void; danger?: boolean }) => (
  <button
    onClick={onClick}
    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] transition-colors ${danger ? 'border-red-500/40 text-red-200 hover:bg-red-500/10' : 'border-ink-600 text-slate-200 hover:border-sky-400/60 hover:bg-sky-400/10'}`}
  >
    {children}
  </button>
);

const selectCls = 'rounded-md border border-ink-600 bg-ink-900 px-1.5 py-1 font-mono text-[11px] text-slate-300';
const inputCls = 'w-36 rounded-md border border-ink-600 bg-ink-900 px-2 py-1 font-mono text-[11px] text-slate-200 outline-none focus:border-accent';
const cleanLogin = (v: string) => v.toLowerCase().replace(/[^a-z0-9._-]/g, '');

type Dialog = null | 'reset' | 'move' | 'group' | 'copy' | 'new' | 'delete';

export function AducConsole() {
  const { lang } = useT();
  const x = TXT[lang];
  const hd = useHelpdesk();
  const ad = useMemo(() => deriveAd(activeDirectory, activeFaults(hd)), [hd]);
  const [ou, setOu] = useState<string>('all');
  const [view, setView] = useState<'users' | 'computers'>('users');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [mustChange, setMustChange] = useState(true);
  const [targetOu, setTargetOu] = useState('');
  const [group, setGroup] = useState('');
  const [login, setLogin] = useState('');
  const [result, setResult] = useState<Line[] | null>(null);

  const users = ad.users.filter((u) => (ou === 'all' || u.ou === ou) && (u.displayName + u.sam).toLowerCase().includes(q.toLowerCase()));
  const computers = topology.devices.filter((d) => d.adComputer && d.hostname.toLowerCase().includes(q.toLowerCase()));
  const userOus = ad.ous.filter((o) => o !== 'OU=Komputery' && o !== 'OU=Serwery');
  const targetOus = [...userOus, 'CN=Users'];
  const groups = [...ad.groups.map((g) => g.name), 'Domain Admins'];
  const selUser = view === 'users' ? ad.users.find((u) => u.sam === sel) : undefined;
  const selPc = view === 'computers' ? topology.devices.find((d) => d.id === sel) : undefined;

  const act = (...actions: string[]) => {
    let out: Line[] = [];
    for (const a of actions) out = [...out, ...hd.doAction(a)];
    setResult(out.length ? out : [{ text: x.saved, tone: 'ok' }]);
    setDialog(null);
  };
  const open = (d: Dialog) => {
    setDialog(d);
    setResult(null);
    setLogin('');
    setMustChange(true);
    setGroup(d === 'new' ? '' : groups[0]);
    setTargetOu(selUser && d === 'move' ? (targetOus.find((o) => o !== selUser.ou) ?? targetOus[0]) : userOus[0]);
  };

  return (
    <section className="flex h-full flex-col overflow-hidden rounded-xl border border-ink-600 bg-ink-900/95 shadow-2xl shadow-black/40" aria-label="Active Directory Users and Computers">
      <header className="flex flex-wrap items-center gap-2 border-b border-ink-700 bg-ink-850 px-3 py-2 text-xs">
        <span className="font-semibold text-indigo-200">firma.local</span>
        <div className="flex overflow-hidden rounded-md border border-ink-600">
          {(['users', 'computers'] as const).map((v) => (
            <button
              key={v}
              onClick={() => {
                setView(v);
                setSel(null);
                setDialog(null);
                setResult(null);
              }}
              className={`flex items-center gap-1 px-2 py-1 ${view === v ? 'bg-ink-600 text-white' : 'text-slate-400 hover:text-white'}`}
            >
              {v === 'users' ? <Users size={12} /> : <MonitorCog size={12} />} {x[v]}
            </button>
          ))}
        </div>
        {view === 'users' && (
          <select value={ou} onChange={(e) => setOu(e.target.value)} className={selectCls} aria-label={x.ou}>
            <option value="all">{x.all}</option>
            {userOus.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        )}
        {view === 'users' && (
          <Btn onClick={() => open('new')}>
            <UserPlus size={12} /> {x.newUser}
          </Btn>
        )}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={x.search} className="ml-auto w-28 rounded-md border border-ink-600 bg-ink-900 px-2 py-1 text-[11px] text-slate-200 outline-none focus:border-accent" />
      </header>
      <div className="scrollbar-thin min-h-0 flex-1 overflow-auto">
        {view === 'users' ? (
          <table className="w-full text-left text-[12px]">
            <thead className="sticky top-0 bg-ink-900 text-[10px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-3 py-1.5 font-medium">{x.name}</th>
                <th className="px-2 py-1.5 font-medium">{x.login}</th>
                <th className="px-2 py-1.5 font-medium">OU</th>
                <th className="px-2 py-1.5 font-medium">{x.status}</th>
                <th className="hidden px-2 py-1.5 font-medium sm:table-cell">{x.groups}</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const st = statusOf(u, x);
                return (
                  <tr
                    key={u.sam}
                    onClick={() => {
                      setSel(u.sam);
                      setDialog(null);
                      setResult(null);
                    }}
                    className={`cursor-pointer border-t border-ink-700/70 ${sel === u.sam ? 'bg-sky-400/10' : 'hover:bg-white/5'}`}
                  >
                    <td className="px-3 py-1.5 text-slate-200">{u.displayName}</td>
                    <td className="px-2 py-1.5 font-mono text-slate-400">{u.sam}</td>
                    <td className="px-2 py-1.5 font-mono text-slate-400">{u.ou.replace('OU=', '')}</td>
                    <td className="px-2 py-1.5">
                      <span className={`whitespace-nowrap rounded border px-1.5 py-px text-[10.5px] ${st.cls}`}>{st.text}</span>
                    </td>
                    <td className="hidden px-2 py-1.5 font-mono text-[11px] text-emerald-300/90 sm:table-cell">{u.groups.filter((g) => g !== 'Domain Users').join(', ') || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left text-[12px]">
            <thead className="sticky top-0 bg-ink-900 text-[10px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-3 py-1.5 font-medium">{x.name}</th>
                <th className="px-2 py-1.5 font-medium">OU</th>
                <th className="px-2 py-1.5 font-medium">{x.os}</th>
              </tr>
            </thead>
            <tbody>
              {computers.map((d) => (
                <tr
                  key={d.id}
                  onClick={() => {
                    setSel(d.id);
                    setResult(null);
                  }}
                  className={`cursor-pointer border-t border-ink-700/70 ${sel === d.id ? 'bg-sky-400/10' : 'hover:bg-white/5'}`}
                >
                  <td className="px-3 py-1.5 font-mono text-slate-200">{d.hostname}</td>
                  <td className="px-2 py-1.5 font-mono text-slate-400">{d.adComputer!.ou.split(',')[0].replace('OU=', '')}</td>
                  <td className="px-2 py-1.5 text-slate-400">{d.os}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pasek czynności: działa jak menu kontekstowe prawdziwej konsoli */}
      <footer className="space-y-2 border-t border-ink-700 bg-ink-850 px-3 py-2 text-[11px]">
        {dialog === 'new' ? (
          <div className="flex flex-wrap items-center gap-2">
            <input value={login} onChange={(e) => setLogin(cleanLogin(e.target.value))} placeholder={x.newLogin} className={inputCls} aria-label={x.login} />
            <select value={targetOu} onChange={(e) => setTargetOu(e.target.value)} className={selectCls} aria-label={x.ou}>
              {targetOus.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
            <select value={group} onChange={(e) => setGroup(e.target.value)} className={selectCls} aria-label={x.group}>
              <option value="">{x.noGroup}</option>
              {groups.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
            <Btn onClick={() => login && act(`ad.new:${login}:${targetOu}`, ...(group ? [`ad.addgroup:${group}:${login}`] : []))}>{x.ok2}</Btn>
            <Btn onClick={() => setDialog(null)}>{x.cancel}</Btn>
          </div>
        ) : selUser ? (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 font-semibold text-slate-200">{selUser.displayName}</span>
              <Btn onClick={() => act(`ad.unlock:${selUser.sam}`)}>
                <LockOpen size={12} /> {x.unlock}
              </Btn>
              <Btn onClick={() => act(`${selUser.enabled ? 'ad.disable' : 'ad.enable'}:${selUser.sam}`)}>
                <Power size={12} /> {selUser.enabled ? x.disable : x.enable}
              </Btn>
              <Btn onClick={() => open('reset')}>
                <KeyRound size={12} /> {x.reset}
              </Btn>
              <Btn onClick={() => open('move')}>
                <Move size={12} /> {x.move}
              </Btn>
              <Btn onClick={() => open('group')}>
                <Users size={12} /> {x.addGroup}
              </Btn>
              <Btn onClick={() => open('copy')}>
                <Copy size={12} /> {x.copy}
              </Btn>
              <Btn danger onClick={() => open('delete')}>
                <Trash2 size={12} /> {x.del}
              </Btn>
            </div>
            {dialog === 'reset' && (
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1 text-slate-300">
                  <input type="checkbox" checked={mustChange} onChange={(e) => setMustChange(e.target.checked)} className="accent-sky-400" /> {x.mustChange}
                </label>
                <Btn onClick={() => act(`ad.reset:${selUser.sam}`)}>{x.ok2}</Btn>
                <Btn onClick={() => act(`ad.neverexpires:${selUser.sam}`)}>{x.neverExpires}</Btn>
                {!mustChange && <span className="text-amber-300">{x.mustChangeWarn}</span>}
              </div>
            )}
            {dialog === 'move' && (
              <div className="flex items-center gap-2">
                <select value={targetOu} onChange={(e) => setTargetOu(e.target.value)} className={selectCls} aria-label={x.ou}>
                  {targetOus.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
                <Btn onClick={() => act(`ad.move:${selUser.sam}:${targetOu}`)}>{x.ok2}</Btn>
              </div>
            )}
            {dialog === 'group' && (
              <div className="flex items-center gap-2">
                <select value={group} onChange={(e) => setGroup(e.target.value)} className={selectCls} aria-label={x.group}>
                  {groups.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
                <Btn onClick={() => act(`ad.addgroup:${group}:${selUser.sam}`)}>{x.ok2}</Btn>
              </div>
            )}
            {dialog === 'copy' && (
              <div className="flex items-center gap-2">
                <input value={login} onChange={(e) => setLogin(cleanLogin(e.target.value))} placeholder={x.newLogin} className={inputCls} aria-label={x.login} />
                <Btn onClick={() => login && act(`ad.copy:${selUser.sam}:${login}`)}>{x.ok2}</Btn>
              </div>
            )}
            {dialog === 'delete' && (
              <div className="flex flex-wrap items-center gap-2 text-red-200">
                {x.confirmDel}
                <Btn danger onClick={() => act(`ad.delete:${selUser.sam}`)}>
                  {x.del}
                </Btn>
                <Btn onClick={() => setDialog(null)}>{x.cancel}</Btn>
              </div>
            )}
          </>
        ) : selPc ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono font-semibold text-slate-200">{selPc.hostname}</span>
            <Btn onClick={() => act(`pc.repairtrust:${selPc.id}`)}>
              <MonitorCog size={12} /> {x.resetPc}
            </Btn>
          </div>
        ) : (
          <p className="text-slate-500">{x.pick}</p>
        )}
        {result && (
          <div className="space-y-0.5" role="status">
            {result.map((l, i) => (
              <p key={i} className={l.tone === 'err' ? 'text-red-300' : l.tone === 'warn' ? 'text-amber-300' : l.tone === 'ok' ? 'text-emerald-300' : 'text-slate-400'}>
                {l.text}
              </p>
            ))}
          </div>
        )}
      </footer>
    </section>
  );
}

/** Dolny dok trybu Help Desk: terminal, pulpit użytkownika, konsola AD, portal Microsoft 365, baza wiedzy. */
export function ConsoleTabs({ children }: { children: ReactNode }) {
  const { lang } = useT();
  const tab = useHelpdesk((s) => s.consoleTab);
  const setTab = useHelpdesk((s) => s.setConsoleTab);
  const en = lang === 'en';
  const tabs: [ConsoleTab, string, LucideIcon][] = [
    ['terminal', 'Terminal', SquareTerminal],
    ['desktop', en ? "User's desktop" : 'Pulpit użytkownika', Monitor],
    ['aduc', en ? 'AD Users and Computers' : 'Konsola AD', Users],
    ['portal', en ? 'Microsoft 365 portal' : 'Portal Microsoft 365', Cloud],
    ['kb', en ? 'Knowledge base' : 'Baza wiedzy', BookOpen],
  ];
  const deskKey = useHelpdesk((s) => `${s.ticketId}-${s.variantId}-${s.startedAt}`);
  return (
    <div className="flex h-full flex-col gap-1.5">
      <div className="scrollbar-thin flex gap-1 overflow-x-auto" role="tablist">
        {tabs.map(([k, label, Icon]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-colors ${tab === k ? 'border-accent/60 bg-sky-400/10 text-white' : 'border-ink-600 text-slate-400 hover:text-white'}`}
          >
            <Icon size={13} /> {label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1">
        {tab === 'terminal' ? children : tab === 'desktop' ? <WindowsDesktop key={deskKey} /> : tab === 'aduc' ? <AducConsole /> : tab === 'portal' ? <M365Portal /> : <KnowledgeBase />}
      </div>
    </div>
  );
}
