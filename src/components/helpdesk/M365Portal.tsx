/**
 * Portal administracyjny Microsoft 365 / Entra ID / Intune (uproszczony).
 * Użytkownicy (licencje, MFA, logowania, sesje, skrzynka), skrzynki współdzielone i urządzenia (zgodność, BitLocker).
 * Każdy przycisk to akcja sprawdzana przez tryb Help Desk – tak samo jak polecenia w terminalu.
 * UPROSZCZENIE: prawdziwe centra administracyjne to kilka osobnych portali; tu są w jednym oknie.
 */
import { AlertTriangle, Cloud, KeyRound, Laptop, LogOut, Mail, Search, ShieldCheck, ShieldOff, UserCog, Users } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { deriveCloud, LICENSES, recoveryKey } from '../../engine/m365';
import type { Line } from '../../engine/terminal';
import { useT } from '../../i18n/useT';
import { activeFaults, useHelpdesk } from '../../state/helpdeskStore';

const TXT = {
  pl: {
    title: 'Centrum administracyjne Microsoft 365',
    users: 'Użytkownicy',
    mailboxes: 'Skrzynki współdzielone',
    devices: 'Urządzenia (Intune)',
    search: 'Szukaj…',
    pick: 'Wybierz pozycję z listy.',
    active: 'Logowanie dozwolone',
    blocked: 'Logowanie zablokowane',
    block: 'Zablokuj logowanie',
    unblock: 'Odblokuj logowanie',
    revoke: 'Wyloguj wszystkie sesje',
    sessions: 'aktywne sesje',
    licenses: 'Licencje',
    noLicense: 'Brak licencji – brak skrzynki pocztowej, Teams i OneDrive.',
    mfa: 'Metody uwierzytelniania (MFA)',
    stale: 'nieużywana od 3 tygodni',
    mfaReset: 'Wymagaj ponownej rejestracji MFA',
    tap: 'Utwórz tymczasowy kod dostępu (TAP)',
    mfaOff: 'Wyłącz MFA',
    signIns: 'Ostatnie logowania',
    ok: 'Sukces',
    fail: 'Niepowodzenie',
    risky: 'ryzykowne',
    mailbox: 'Skrzynka pocztowa',
    rules: 'Reguły skrzynki',
    noRules: 'Brak reguł.',
    del: 'Usuń',
    convert: 'Zamień na skrzynkę współdzieloną',
    forward: 'Przekazuj pocztę do…',
    grant: 'Nadaj dostęp do skrzynki…',
    ok2: 'OK',
    owner: 'Właściciel (zatwierdza dostęp)',
    members: 'Mają dostęp',
    addMember: 'Dodaj osobę…',
    device: 'Urządzenie',
    user: 'Użytkownik',
    compliance: 'Zgodność',
    compliant: 'zgodne',
    nonCompliant: 'niezgodne',
    encryption: 'Szyfrowanie BitLocker',
    on: 'włączone',
    sync: 'Ostatnia synchronizacja',
    showKey: 'Pokaż klucz odzyskiwania',
    giveKey: 'Podyktuj klucz użytkownikowi',
    keyId: 'Identyfikator klucza',
    pending: 'Na ekranie odzyskiwania BitLocker',
    syncNow: 'Synchronizuj',
    wipe: 'Wyczyść urządzenie (wipe)',
    saved: '✓ Zapisano zmianę.',
    shared: 'skrzynka współdzielona',
  },
  en: {
    title: 'Microsoft 365 admin center',
    users: 'Users',
    mailboxes: 'Shared mailboxes',
    devices: 'Devices (Intune)',
    search: 'Search…',
    pick: 'Pick an item from the list.',
    active: 'Sign-in allowed',
    blocked: 'Sign-in blocked',
    block: 'Block sign-in',
    unblock: 'Unblock sign-in',
    revoke: 'Sign out all sessions',
    sessions: 'active sessions',
    licenses: 'Licences',
    noLicense: 'No licence – no mailbox, Teams or OneDrive.',
    mfa: 'Authentication methods (MFA)',
    stale: 'unused for 3 weeks',
    mfaReset: 'Require re-register MFA',
    tap: 'Create a Temporary Access Pass',
    mfaOff: 'Disable MFA',
    signIns: 'Recent sign-ins',
    ok: 'Success',
    fail: 'Failure',
    risky: 'risky',
    mailbox: 'Mailbox',
    rules: 'Mailbox rules',
    noRules: 'No rules.',
    del: 'Delete',
    convert: 'Convert to shared mailbox',
    forward: 'Forward mail to…',
    grant: 'Grant mailbox access…',
    ok2: 'OK',
    owner: 'Owner (approves access)',
    members: 'Have access',
    addMember: 'Add a person…',
    device: 'Device',
    user: 'User',
    compliance: 'Compliance',
    compliant: 'compliant',
    nonCompliant: 'not compliant',
    encryption: 'BitLocker encryption',
    on: 'on',
    sync: 'Last sync',
    showKey: 'Show recovery key',
    giveKey: 'Read the key to the user',
    keyId: 'Key ID',
    pending: 'On the BitLocker recovery screen',
    syncNow: 'Sync',
    wipe: 'Wipe device',
    saved: '✓ Change saved.',
    shared: 'shared mailbox',
  },
};

const Btn = ({ children, onClick, danger }: { children: ReactNode; onClick: () => void; danger?: boolean }) => (
  <button onClick={onClick} className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] transition-colors ${danger ? 'border-red-300 text-red-700 hover:bg-red-50' : 'border-slate-300 bg-white text-slate-700 hover:border-[#0f6cbd] hover:text-[#0f6cbd]'}`}>
    {children}
  </button>
);
const H = ({ children }: { children: ReactNode }) => <h4 className="mb-1 mt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500 first:mt-0">{children}</h4>;
const sel = 'rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px]';

export function M365Portal() {
  const { lt, lang } = useT();
  const x = TXT[lang];
  const hd = useHelpdesk();
  const cloud = useMemo(() => deriveCloud(activeFaults(hd)), [hd]);
  const [tab, setTab] = useState<'users' | 'mailboxes' | 'devices'>('users');
  const [q, setQ] = useState('');
  const [pick, setPick] = useState<string | null>(null);
  const [form, setForm] = useState<null | 'forward' | 'grant' | 'member'>(null);
  const [target, setTarget] = useState('');
  const [keyShown, setKeyShown] = useState(false);
  const [result, setResult] = useState<Line[] | null>(null);
  const needle = q.toLowerCase();

  const act = (...actions: string[]) => {
    let out: Line[] = [];
    for (const a of actions) out = [...out, ...hd.doAction(a)];
    setResult(out.length ? out : [{ text: x.saved, tone: 'ok' }]);
    setForm(null);
  };
  const choose = (id: string) => {
    setPick(id);
    setForm(null);
    setKeyShown(false);
    setResult(null);
  };
  const others = (exclude: string) => cloud.users.filter((u) => u.sam !== exclude && u.sam !== 'gosc');
  const openForm = (f: 'forward' | 'grant' | 'member', exclude: string) => {
    setForm(f);
    setTarget(others(exclude)[0]?.sam ?? '');
  };

  const u = tab === 'users' ? cloud.users.find((v) => v.sam === pick) : undefined;
  const m = tab === 'mailboxes' ? cloud.mailboxes.find((v) => v.id === pick) : undefined;
  const d = tab === 'devices' ? cloud.devices.find((v) => v.id === pick) : undefined;
  const name = (sam: string) => cloud.users.find((v) => v.sam === sam)?.displayName ?? sam;

  const list =
    tab === 'users'
      ? cloud.users.filter((v) => v.sam !== 'gosc' && (v.displayName + v.upn).toLowerCase().includes(needle)).map((v) => ({ id: v.sam, title: v.displayName, sub: v.upn, warn: v.blocked || !v.licenses.length || v.mfa.some((k) => k.stale) || v.rules.some((r) => r.suspicious) || v.signIns.some((s) => s.risky) }))
      : tab === 'mailboxes'
        ? cloud.mailboxes.filter((v) => (v.name + v.address).toLowerCase().includes(needle)).map((v) => ({ id: v.id, title: v.name, sub: v.address, warn: false }))
        : cloud.devices.filter((v) => (v.id + v.user).toLowerCase().includes(needle)).map((v) => ({ id: v.id, title: v.id, sub: `${name(v.user)} · ${v.model}`, warn: !v.compliant || !!v.recoveryPending }));

  const userSelect = (exclude: string) => (
    <select value={target} onChange={(e) => setTarget(e.target.value)} className={sel}>
      {others(exclude).map((o) => (
        <option key={o.sam} value={o.sam}>
          {o.displayName}
        </option>
      ))}
    </select>
  );

  return (
    <section className="flex h-full flex-col overflow-hidden rounded-xl border border-slate-300 bg-slate-50 text-slate-800 shadow-2xl shadow-black/40" aria-label={x.title}>
      <header className="flex flex-wrap items-center gap-2 bg-[#0f6cbd] px-3 py-1.5 text-xs text-white">
        <Cloud size={14} />
        <span className="font-semibold">{x.title}</span>
        <label className="ml-auto flex items-center gap-1 rounded bg-white/15 px-2 py-0.5">
          <Search size={11} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={x.search} className="w-28 bg-transparent text-[11px] text-white outline-none placeholder:text-white/60" />
        </label>
      </header>
      <div className="flex min-h-0 flex-1">
        <nav className="flex w-40 shrink-0 flex-col border-r border-slate-200 bg-white sm:w-52">
          <div className="flex border-b border-slate-200 text-[11px]">
            {(
              [
                ['users', Users, x.users],
                ['mailboxes', Mail, x.mailboxes],
                ['devices', Laptop, x.devices],
              ] as const
            ).map(([k, Icon, label]) => (
              <button
                key={k}
                title={label}
                onClick={() => {
                  setTab(k);
                  choose('');
                }}
                className={`flex flex-1 items-center justify-center gap-1 py-1.5 ${tab === k ? 'border-b-2 border-[#0f6cbd] font-semibold text-[#0f6cbd]' : 'text-slate-500 hover:text-slate-800'}`}
              >
                <Icon size={13} />
              </button>
            ))}
          </div>
          <p className="px-2 pt-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{tab === 'users' ? x.users : tab === 'mailboxes' ? x.mailboxes : x.devices}</p>
          <ul className="scrollbar-thin min-h-0 flex-1 overflow-auto p-1">
            {list.map((it) => (
              <li key={it.id}>
                <button onClick={() => choose(it.id)} className={`flex w-full items-start gap-1 rounded px-2 py-1 text-left ${pick === it.id ? 'bg-[#0f6cbd]/10' : 'hover:bg-slate-100'}`}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[11.5px] font-medium">{it.title}</span>
                    <span className="block truncate text-[10px] text-slate-500">{it.sub}</span>
                  </span>
                  {it.warn && <AlertTriangle size={12} className="mt-0.5 shrink-0 text-amber-500" />}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="scrollbar-thin min-w-0 flex-1 overflow-auto p-3 text-[12px]">
          {u ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <UserCog size={16} className="text-[#0f6cbd]" />
                <span className="text-sm font-semibold">{u.displayName}</span>
                <span className="text-slate-500">{u.upn}</span>
                {u.mailboxType === 'shared' && <span className="rounded bg-slate-200 px-1.5 text-[10px]">{x.shared}</span>}
                <span className={`rounded px-1.5 py-px text-[10px] ${u.blocked ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}>{u.blocked ? x.blocked : x.active}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Btn onClick={() => act(`${u.blocked ? 'm365.unblock' : 'm365.block'}:${u.sam}`)}>{u.blocked ? <ShieldCheck size={12} /> : <ShieldOff size={12} />} {u.blocked ? x.unblock : x.block}</Btn>
                <Btn onClick={() => act(`m365.revoke:${u.sam}`)}>
                  <LogOut size={12} /> {x.revoke} ({u.sessions} {x.sessions})
                </Btn>
              </div>

              <H>{x.licenses}</H>
              {!u.licenses.length && <p className="mb-1 text-[11px] font-medium text-red-700">{x.noLicense}</p>}
              {LICENSES.map((l) => (
                <label key={l} className="flex items-center gap-1.5 py-0.5">
                  <input type="checkbox" checked={u.licenses.includes(l)} onChange={() => !u.licenses.includes(l) && act(`m365.license:${u.sam}:${l}`)} className="accent-[#0f6cbd]" /> {l}
                </label>
              ))}

              <H>{x.mfa}</H>
              {u.mfa.map((k) => (
                <p key={k.device} className={k.stale ? 'text-amber-700' : ''}>
                  {k.method} – {k.device}
                  {k.stale && <span className="text-[11px]"> ({x.stale})</span>}
                </p>
              ))}
              <div className="mt-1 flex flex-wrap gap-1.5">
                <Btn onClick={() => act(`m365.mfareset:${u.sam}`)}>
                  <KeyRound size={12} /> {x.mfaReset}
                </Btn>
                <Btn onClick={() => act(`m365.tap:${u.sam}`)}>{x.tap}</Btn>
                <Btn danger onClick={() => act(`m365.mfadisable:${u.sam}`)}>
                  {x.mfaOff}
                </Btn>
              </div>

              <H>{x.signIns}</H>
              <table className="w-full text-[11px]">
                <tbody>
                  {u.signIns.map((s, i) => (
                    <tr key={i} className={`border-t border-slate-200 align-top ${s.risky ? 'bg-red-50' : ''}`}>
                      <td className="py-0.5 pr-2 font-mono">{s.time}</td>
                      <td className="pr-2">{s.app}</td>
                      <td className="pr-2">
                        {s.where} <span className="font-mono text-slate-400">{s.ip}</span>
                      </td>
                      <td className={s.ok ? (s.risky ? 'font-semibold text-red-700' : 'text-emerald-700') : 'text-red-700'}>
                        {s.ok ? x.ok : x.fail}
                        {s.risky && ` (${x.risky})`}
                        {s.detail && <span className="block text-slate-600">{lt(s.detail)}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <H>{x.mailbox}</H>
              <p className="text-[11px] text-slate-500">{x.rules}:</p>
              {!u.rules.length && <p className="text-[11px] text-slate-400">{x.noRules}</p>}
              {u.rules.map((r) => (
                <div key={r.name} className={`mt-0.5 flex items-center justify-between gap-2 rounded border px-2 py-1 ${r.suspicious ? 'border-red-300 bg-red-50' : 'border-slate-200'}`}>
                  <span>
                    <b>„{r.name}”</b> – {lt(r.action)}
                  </span>
                  <Btn danger onClick={() => act(`m365.delrule:${u.sam}`)}>
                    {x.del}
                  </Btn>
                </div>
              ))}
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Btn onClick={() => act(`mbx.convert:${u.sam}`)}>{x.convert}</Btn>
                <Btn onClick={() => openForm('forward', u.sam)}>{x.forward}</Btn>
                <Btn onClick={() => openForm('grant', u.sam)}>{x.grant}</Btn>
              </div>
              {(form === 'forward' || form === 'grant') && (
                <div className="mt-1.5 flex items-center gap-1.5">
                  {userSelect(u.sam)}
                  <Btn onClick={() => target && act(form === 'forward' ? `mbx.forward:${u.sam}:${target}` : `mbx.grant:${u.sam}:${target}`)}>{x.ok2}</Btn>
                </div>
              )}
            </>
          ) : m ? (
            <>
              <div className="flex items-center gap-2">
                <Mail size={16} className="text-[#0f6cbd]" />
                <span className="text-sm font-semibold">{m.name}</span>
                <span className="text-slate-500">{m.address}</span>
              </div>
              <H>{x.owner}</H>
              <p>{name(m.owner)}</p>
              <H>{x.members}</H>
              <ul className="space-y-0.5">
                {m.members.map((s) => (
                  <li key={s}>{name(s)}</li>
                ))}
              </ul>
              <div className="mt-1.5 flex items-center gap-1.5">
                <Btn onClick={() => openForm('member', '')}>{x.addMember}</Btn>
                {form === 'member' && (
                  <>
                    {userSelect('')}
                    <Btn onClick={() => target && act(`mbx.grant:${m.id}:${target}`)}>{x.ok2}</Btn>
                  </>
                )}
              </div>
            </>
          ) : d ? (
            <>
              <div className="flex items-center gap-2">
                <Laptop size={16} className="text-[#0f6cbd]" />
                <span className="text-sm font-semibold">{d.id}</span>
                <span className="text-slate-500">{d.model}</span>
              </div>
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
                <dt className="text-slate-500">{x.user}</dt>
                <dd>{name(d.user)}</dd>
                <dt className="text-slate-500">System</dt>
                <dd>{d.os}</dd>
                <dt className="text-slate-500">{x.compliance}</dt>
                <dd className={d.compliant ? 'text-emerald-700' : 'font-semibold text-red-700'}>
                  {d.compliant ? x.compliant : x.nonCompliant}
                  {d.complianceNote && <span className="block text-[11px] font-normal">{lt(d.complianceNote)}</span>}
                </dd>
                <dt className="text-slate-500">{x.encryption}</dt>
                <dd>
                  {x.on}
                  {d.recoveryPending && <span className="ml-1 rounded bg-amber-100 px-1 text-[10.5px] text-amber-800">{x.pending}</span>}
                </dd>
                <dt className="text-slate-500">{x.sync}</dt>
                <dd>{d.lastSync}</dd>
              </dl>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Btn onClick={() => setKeyShown(true)}>
                  <KeyRound size={12} /> {x.showKey}
                </Btn>
                <Btn onClick={() => act(`dev.sync:${d.id}`)}>{x.syncNow}</Btn>
                <Btn danger onClick={() => act(`dev.wipe:${d.id}`)}>
                  {x.wipe}
                </Btn>
              </div>
              {keyShown && (
                <div className="mt-2 rounded border border-amber-300 bg-amber-50 p-2">
                  <p className="text-[11px] text-slate-600">
                    {x.keyId}: <span className="font-mono">{d.recoveryKeyId}</span>
                  </p>
                  <p className="font-mono text-[12.5px] tracking-wide">{recoveryKey(d.id)}</p>
                  <div className="mt-1.5">
                    <Btn onClick={() => act(`dev.givekey:${d.id}`)}>{x.giveKey}</Btn>
                  </div>
                </div>
              )}
            </>
          ) : (
            <p className="text-slate-500">{x.pick}</p>
          )}
          {result && (
            <div className="mt-3 space-y-0.5 rounded border border-slate-200 bg-white p-2" role="status">
              {result.map((l, i) => (
                <p key={i} className={l.tone === 'err' ? 'text-red-700' : l.tone === 'warn' ? 'text-amber-700' : l.tone === 'ok' ? 'text-emerald-700' : 'text-slate-500'}>
                  {l.text}
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
