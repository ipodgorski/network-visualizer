/**
 * Uproszczona konsola „Użytkownicy i komputery Active Directory” (ADUC).
 * Pokazuje bieżący stan AD z awariami zgłoszenia: konta zablokowane, wyłączone, z wygasłym hasłem,
 * przeniesione do innego OU. Tylko do odczytu – zmiany wybierasz w panelu „Naprawa”.
 * UPROSZCZENIE: prawdziwa konsola ma dziesiątki zakładek; tu są tylko pola przydatne w Help Desku.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { activeDirectory } from '../../data/activeDirectory';
import { topology } from '../../data/topology';
import { deriveAd } from '../../engine/ad';
import { useT } from '../../i18n/useT';
import { activeFaults, useHelpdesk } from '../../state/helpdeskStore';
import type { AdUser } from '../../types';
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
    readOnly: 'Podgląd tylko do odczytu. Zmiany (odblokowanie, reset hasła, grupy) wybierasz w panelu „Naprawa”.',
    all: 'Wszystkie OU',
    os: 'System',
    search: 'Szukaj…',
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
    readOnly: 'Read-only view. Choose changes (unlock, password reset, groups) in the "Fix" panel.',
    all: 'All OUs',
    os: 'OS',
    search: 'Search…',
  },
};

function statusOf(u: AdUser, x: (typeof TXT)['pl']) {
  if (!u.enabled) return { text: x.disabled, cls: 'text-red-300 border-red-500/40 bg-red-500/10' };
  if (u.lockedOut) return { text: x.locked, cls: 'text-red-300 border-red-500/40 bg-red-500/10' };
  if (u.passwordExpired) return { text: x.expired, cls: 'text-amber-300 border-amber-500/40 bg-amber-500/10' };
  return { text: x.ok, cls: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/5' };
}

export function AducConsole() {
  const { lang } = useT();
  const x = TXT[lang];
  const hd = useHelpdesk();
  const ad = useMemo(() => deriveAd(activeDirectory, activeFaults(hd)), [hd]);
  const [ou, setOu] = useState<string>('all');
  const [view, setView] = useState<'users' | 'computers'>('users');
  const [q, setQ] = useState('');

  const users = ad.users.filter((u) => (ou === 'all' || u.ou === ou) && (u.displayName + u.sam).toLowerCase().includes(q.toLowerCase()));
  const computers = topology.devices.filter((d) => d.adComputer && d.hostname.toLowerCase().includes(q.toLowerCase()));

  return (
    <section className="flex h-full flex-col overflow-hidden rounded-2xl border border-ink-600 bg-ink-900/95 shadow-2xl shadow-black/40" aria-label="Active Directory Users and Computers">
      <header className="flex flex-wrap items-center gap-2 border-b border-ink-700 bg-ink-850 px-3 py-2 text-xs">
        <span className="font-semibold text-indigo-200">firma.local</span>
        <div className="flex overflow-hidden rounded-md border border-ink-600">
          {(['users', 'computers'] as const).map((v) => (
            <button key={v} onClick={() => setView(v)} className={`px-2 py-1 ${view === v ? 'bg-ink-600 text-white' : 'text-slate-400 hover:text-white'}`}>
              {x[v]}
            </button>
          ))}
        </div>
        {view === 'users' && (
          <select value={ou} onChange={(e) => setOu(e.target.value)} className="rounded-md border border-ink-600 bg-ink-900 px-1.5 py-1 font-mono text-[11px] text-slate-300">
            <option value="all">{x.all}</option>
            {ad.ous.filter((o) => o !== 'OU=Komputery' && o !== 'OU=Serwery').map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
        )}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={x.search} className="ml-auto w-32 rounded-md border border-ink-600 bg-ink-900 px-2 py-1 text-[11px] text-slate-200 outline-none focus:border-accent" />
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
                <th className="px-2 py-1.5 font-medium">{x.groups}</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const st = statusOf(u, x);
                return (
                  <tr key={u.sam} className="border-t border-ink-700/70">
                    <td className="px-3 py-1.5 text-slate-200">{u.displayName}</td>
                    <td className="px-2 py-1.5 font-mono text-slate-400">{u.sam}</td>
                    <td className="px-2 py-1.5 font-mono text-slate-400">{u.ou.replace('OU=', '')}</td>
                    <td className="px-2 py-1.5">
                      <span className={`whitespace-nowrap rounded border px-1.5 py-px text-[10.5px] ${st.cls}`}>{st.text}</span>
                    </td>
                    <td className="px-2 py-1.5 font-mono text-[11px] text-emerald-300/90">{u.groups.filter((g) => g !== 'Domain Users').join(', ') || '—'}</td>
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
                <tr key={d.id} className="border-t border-ink-700/70">
                  <td className="px-3 py-1.5 font-mono text-slate-200">{d.hostname}</td>
                  <td className="px-2 py-1.5 font-mono text-slate-400">{d.adComputer!.ou.split(',')[0].replace('OU=', '')}</td>
                  <td className="px-2 py-1.5 text-slate-400">{d.os}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="border-t border-ink-700 px-3 py-1.5 text-[11px] text-slate-500">{x.readOnly}</p>
    </section>
  );
}

/** Dolny dok trybu Help Desk: zakładki „Terminal” i „Konsola AD”. */
export function ConsoleTabs({ children }: { children: ReactNode }) {
  const { lang } = useT();
  const tab = useHelpdesk((s) => s.consoleTab);
  const setTab = useHelpdesk((s) => s.setConsoleTab);
  const labels = { terminal: 'Terminal (PowerShell / ssh)', aduc: lang === 'en' ? 'AD Users and Computers' : 'Użytkownicy i komputery AD', desktop: lang === 'en' ? "User's desktop" : 'Pulpit użytkownika' };
  const deskKey = useHelpdesk((s) => `${s.ticketId}-${s.variantId}-${s.startedAt}`);
  return (
    <div className="flex h-full flex-col gap-1.5">
      <div className="flex gap-1" role="tablist">
        {(['terminal', 'desktop', 'aduc'] as const).map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${tab === k ? 'border-accent/60 bg-sky-400/10 text-white' : 'border-ink-600 text-slate-400 hover:text-white'}`}
          >
            {labels[k]}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1">{tab === 'terminal' ? children : tab === 'desktop' ? <WindowsDesktop key={deskKey} /> : <AducConsole />}</div>
    </div>
  );
}
