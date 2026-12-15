/**
 * „Użytkownicy i komputery Active Directory” (dsa.msc) – drzewo jednostek (OU), lista obiektów,
 * menu pod prawym przyciskiem, okna właściwości z zakładkami i typowe kreatory.
 * Każda zmiana to akcja (np. 'ad.unlock:pnowak') – ta sama, którą daje polecenie w terminalu.
 * UPROSZCZENIE: prawdziwa konsola ma więcej zakładek (Profil, Telefony, Organizacja…); tu są te, których używa Help Desk.
 */
import { Building2, Copy, Folder, FolderOpen, KeyRound, Lock, Monitor, MoveRight, Power, Search, Server, ShieldCheck, Trash2, User, UserPlus, Users, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { topology } from '../../../data/topology';
import type { AducX } from '../../../i18n/ui/aduc';
import type { ActiveDirectory, AdUser, Device } from '../../../types';
import { Btn, Check, ContextMenu, Field, Tabs, TreeRow, Win, inputCls, menuPos, type MenuItem } from './parts';

type Act = (...actions: string[]) => void;
type Obj = { key: string; kind: 'user'; u: AdUser } | { key: string; kind: 'computer'; d: Device } | { key: string; kind: 'group'; name: string; desc: string } | { key: string; kind: 'cont'; id: string };
type Dlg = null | { k: 'props'; key: string } | { k: 'reset' | 'move' | 'addgroup' | 'copy' | 'delete'; sam: string } | { k: 'new'; ou: string } | { k: 'resetpc'; id: string };

const DOMAIN_DN = 'DC=firma,DC=local';
const BUILTIN_GROUPS = [
  { name: 'Domain Admins', pl: 'Administratorzy domeny – pełna władza nad całą domeną', en: 'Designated administrators of the domain' },
  { name: 'Domain Users', pl: 'Wszyscy użytkownicy domeny', en: 'All domain users' },
];
const contLabel = (id: string) => id.replace(/^(OU|CN)=/, '');
const cleanLogin = (v: string) => v.toLowerCase().replace(/[^a-z0-9._-]/g, '');
const ROLE_ICON = (d: Device): LucideIcon => (d.kind === 'pc' || d.kind === 'laptop' ? Monitor : Server);

function statusOf(u: AdUser, x: AducX) {
  if (!u.enabled) return { text: x.stDisabled, cls: 'text-red-300 border-red-500/40 bg-red-500/10' };
  if (u.lockedOut) return { text: x.stLocked, cls: 'text-red-300 border-red-500/40 bg-red-500/10' };
  if (u.passwordExpired) return { text: x.stExpired, cls: 'text-amber-300 border-amber-500/40 bg-amber-500/10' };
  return { text: x.stOk, cls: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/5' };
}

/** Wymagania hasła z Default Domain Policy (jeśli ktoś je zmienił w GPO – działa nowa wartość). */
function pwdPolicy(ad: ActiveDirectory) {
  const ddp = ad.gpos.find((g) => g.name === 'Default Domain Policy' && g.linkedTo.includes(DOMAIN_DN));
  const min = ddp?.policies?.minPwdLength?.state === 'enabled' ? Number(ddp.policies.minPwdLength.value ?? 0) : 0;
  const complex = ddp?.policies?.pwdComplexity?.state === 'enabled';
  return { min, complex };
}

export function AducView({ ad, act, x, lang, box }: { ad: ActiveDirectory; act: Act; x: AducX; lang: 'pl' | 'en'; box: React.RefObject<HTMLElement | null> }) {
  const containers = [...ad.ous.filter((o) => !['OU=Komputery', 'OU=Serwery'].includes(o)), 'OU=Komputery', 'OU=Serwery', 'OU=Domain Controllers', 'CN=Users', 'groups'];
  const [cont, setCont] = useState<string>('root');
  const [sel, setSel] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const [dlg, setDlg] = useState<Dlg>(null);
  const [open, setOpen] = useState(true);

  const groups = [...ad.groups.map((g) => ({ name: g.name, desc: g.description[lang] })), ...BUILTIN_GROUPS.map((g) => ({ name: g.name, desc: g[lang] }))];
  const computers = topology.devices.filter((d) => d.adComputer);
  const userObj = (u: AdUser): Obj => ({ key: `u:${u.sam}`, kind: 'user', u });
  const pcObj = (d: Device): Obj => ({ key: `c:${d.id}`, kind: 'computer', d });
  const groupObj = (g: { name: string; desc: string }): Obj => ({ key: `g:${g.name}`, kind: 'group', ...g });

  const objectsIn = (c: string): Obj[] => {
    if (c === 'root') return containers.map((id) => ({ key: `k:${id}`, kind: 'cont', id }));
    if (c === 'groups') return groups.map(groupObj);
    return [...ad.users.filter((u) => u.ou === c).map(userObj), ...computers.filter((d) => d.adComputer!.ou.split(',')[0] === c).map(pcObj)];
  };
  const needle = q.trim().toLowerCase();
  const list: Obj[] = needle
    ? [...ad.users.filter((u) => (u.sam + ' ' + u.displayName).toLowerCase().includes(needle)).map(userObj), ...computers.filter((d) => d.hostname.toLowerCase().includes(needle)).map(pcObj), ...groups.filter((g) => g.name.toLowerCase().includes(needle)).map(groupObj)]
    : objectsIn(cont);

  const byKey = (key: string): Obj | undefined => {
    const [k, id] = [key.slice(0, 1), key.slice(2)];
    if (k === 'u') return ad.users.some((u) => u.sam === id) ? userObj(ad.users.find((u) => u.sam === id)!) : undefined;
    if (k === 'c') return computers.some((d) => d.id === id) ? pcObj(computers.find((d) => d.id === id)!) : undefined;
    if (k === 'g') return groups.some((g) => g.name === id) ? groupObj(groups.find((g) => g.name === id)!) : undefined;
    return { key, kind: 'cont', id };
  };

  const enter = (c: string) => {
    setCont(c);
    setSel(null);
    setQ('');
  };
  const nameOf = (c: string) => (c === 'root' ? 'firma.local' : c === 'groups' ? x.groupsNode : contLabel(c));
  const contMenu = (c: string): MenuItem[] => [
    { label: x.mOpen, icon: FolderOpen, bold: true, onClick: () => enter(c) },
    ...(c.startsWith('OU=') && !['OU=Komputery', 'OU=Serwery', 'OU=Domain Controllers'].includes(c) ? [{ label: x.mNewUser, icon: UserPlus, onClick: () => setDlg({ k: 'new', ou: c }) }] : []),
    ...(c === 'CN=Users' ? [{ label: x.mNewUser, icon: UserPlus, onClick: () => setDlg({ k: 'new', ou: c }) }] : []),
  ];
  const objMenu = (o: Obj): MenuItem[] => {
    if (o.kind === 'cont') return contMenu(o.id);
    if (o.kind === 'user')
      return [
        { label: x.mCopy, icon: Copy, onClick: () => setDlg({ k: 'copy', sam: o.u.sam }) },
        { label: x.mAddGroup, icon: Users, onClick: () => setDlg({ k: 'addgroup', sam: o.u.sam }) },
        { label: o.u.enabled ? x.mDisable : x.mEnable, icon: Power, onClick: () => act(`${o.u.enabled ? 'ad.disable' : 'ad.enable'}:${o.u.sam}`) },
        { label: x.mReset, icon: KeyRound, onClick: () => setDlg({ k: 'reset', sam: o.u.sam }) },
        { label: x.mMove, icon: MoveRight, onClick: () => setDlg({ k: 'move', sam: o.u.sam }) },
        { label: x.mDelete, icon: Trash2, danger: true, onClick: () => setDlg({ k: 'delete', sam: o.u.sam }) },
        { label: '', sep: true },
        { label: x.mProps, bold: true, onClick: () => setDlg({ k: 'props', key: o.key }) },
      ];
    if (o.kind === 'computer')
      return [
        { label: x.mResetPc, icon: ShieldCheck, disabled: o.d.kind !== 'pc' && o.d.kind !== 'laptop', onClick: () => setDlg({ k: 'resetpc', id: o.d.id }) },
        { label: '', sep: true },
        { label: x.mProps, bold: true, onClick: () => setDlg({ k: 'props', key: o.key }) },
      ];
    return [{ label: x.mProps, bold: true, onClick: () => setDlg({ k: 'props', key: o.key }) }];
  };
  const openObj = (o: Obj) => (o.kind === 'cont' ? enter(o.id) : setDlg({ k: 'props', key: o.key }));

  const iconOf = (o: Obj): [LucideIcon, string] =>
    o.kind === 'user' ? [User, 'text-sky-300'] : o.kind === 'computer' ? [ROLE_ICON(o.d), 'text-slate-300'] : o.kind === 'group' ? [Users, 'text-emerald-300'] : [o.id.startsWith('OU=') ? FolderOpen : Folder, 'text-amber-200/80'];
  const typeOf = (o: Obj) => (o.kind === 'user' ? x.tUser : o.kind === 'computer' ? x.tComputer : o.kind === 'group' ? x.tGroup : o.id.startsWith('OU=') ? x.tOu : x.tContainer);

  return (
    <div className="flex min-h-0 flex-1">
      {/* drzewo */}
      <nav role="tree" aria-label={x.aducTitle} className="scrollbar-thin w-40 shrink-0 overflow-auto border-r border-ink-700 bg-ink-900/60 p-1 sm:w-48">
        <TreeRow depth={0} icon={Building2} iconCls="text-indigo-300" label="firma.local" selected={cont === 'root' && !needle} open={open} hasChildren onToggle={() => setOpen(!open)} onClick={() => enter('root')} onContextMenu={(e) => { e.preventDefault(); setMenu({ ...menuPos(e, box.current), items: contMenu('root') }); }} />
        {open &&
          containers.map((c) => (
            <TreeRow
              key={c}
              depth={1}
              icon={c === 'groups' ? Users : c.startsWith('OU=') ? (cont === c ? FolderOpen : Folder) : Folder}
              iconCls={c === 'groups' ? 'text-emerald-300' : c.startsWith('OU=') ? 'text-amber-200/90' : 'text-slate-400'}
              label={nameOf(c)}
              selected={cont === c && !needle}
              onClick={() => enter(c)}
              onContextMenu={(e) => {
                e.preventDefault();
                setMenu({ ...menuPos(e, box.current), items: contMenu(c) });
              }}
            />
          ))}
      </nav>

      {/* lista obiektów */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 border-b border-ink-700 bg-ink-850/60 px-2 py-1">
          <span className="truncate text-[11.5px] text-slate-300">{needle ? x.searchResults(q.trim()) : `firma.local${cont === 'root' ? '' : ` / ${nameOf(cont)}`}`}</span>
          <span className="text-[10.5px] text-slate-500">({list.length})</span>
          <label className="ml-auto flex items-center gap-1 rounded border border-ink-600 bg-ink-950 px-1.5">
            <Search size={11} className="text-slate-500" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={x.search} aria-label={x.search} className="w-24 bg-transparent py-0.5 text-[11px] text-slate-200 outline-none sm:w-32" />
          </label>
        </div>
        <div
          className="scrollbar-thin min-h-0 flex-1 overflow-auto"
          onContextMenu={(e) => {
            if (e.target !== e.currentTarget || needle) return;
            e.preventDefault();
            setMenu({ ...menuPos(e, box.current), items: contMenu(cont) });
          }}
        >
          {list.length ? (
            <table className="w-full text-left text-[12px]">
              <thead className="sticky top-0 bg-ink-900 text-[10px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-2 py-1 font-medium">{x.name}</th>
                  <th className="hidden px-2 py-1 font-medium md:table-cell">{x.type}</th>
                  <th className="px-2 py-1 font-medium">{cont === 'groups' || cont === 'root' ? x.desc : x.status}</th>
                </tr>
              </thead>
              <tbody>
                {list.map((o) => {
                  const [I, cls] = iconOf(o);
                  const st = o.kind === 'user' ? statusOf(o.u, x) : null;
                  return (
                    <tr
                      key={o.key}
                      tabIndex={0}
                      aria-selected={sel === o.key}
                      onClick={() => setSel(o.key)}
                      onDoubleClick={() => openObj(o)}
                      onKeyDown={(e) => e.key === 'Enter' && openObj(o)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setSel(o.key);
                        setMenu({ ...menuPos(e, box.current), items: objMenu(o) });
                      }}
                      className={`cursor-default select-none border-t border-ink-700/60 outline-none ${sel === o.key ? 'bg-sky-500/20' : 'hover:bg-white/5 focus:bg-white/5'}`}
                    >
                      <td className="px-2 py-1">
                        <span className="flex items-center gap-1.5 whitespace-nowrap text-slate-200">
                          <I size={13} className={`shrink-0 ${cls}`} />
                          {o.kind === 'user' ? o.u.displayName : o.kind === 'computer' ? o.d.hostname : o.kind === 'group' ? o.name : nameOf(o.id)}
                          {o.kind === 'user' && <span className="font-mono text-[10.5px] text-slate-500">{o.u.sam}</span>}
                        </span>
                      </td>
                      <td className="hidden whitespace-nowrap px-2 py-1 text-[11px] text-slate-400 md:table-cell">{typeOf(o)}</td>
                      <td className="px-2 py-1 text-[11px] text-slate-400">
                        {st ? <span className={`whitespace-nowrap rounded border px-1.5 py-px text-[10.5px] ${st.cls}`}>{st.text}</span> : o.kind === 'group' ? o.desc : o.kind === 'computer' ? o.d.os : o.kind === 'cont' && o.id === 'groups' ? x.groupsNote : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className="p-3 text-[11.5px] text-slate-500">{x.empty}</p>
          )}
        </div>
        <p className="border-t border-ink-700 px-2 py-1 text-[10.5px] text-slate-500">{x.hintTree}</p>
      </div>

      {menu && <ContextMenu {...menu} onClose={() => setMenu(null)} />}
      {dlg?.k === 'props' && (() => {
        const o = byKey(dlg.key);
        if (!o || o.kind === 'cont') return null;
        const close = () => setDlg(null);
        if (o.kind === 'user') return <UserProps u={o.u} ad={ad} act={act} x={x} onClose={close} groups={groups.map((g) => g.name)} />;
        if (o.kind === 'group') return <GroupProps name={o.name} desc={o.desc} ad={ad} act={act} x={x} onClose={close} />;
        return <ComputerProps d={o.d} x={x} onClose={close} onReset={() => setDlg({ k: 'resetpc', id: o.d.id })} />;
      })()}
      {dlg?.k === 'reset' && <ResetPwd u={ad.users.find((u) => u.sam === dlg.sam)} ad={ad} act={act} x={x} onClose={() => setDlg(null)} />}
      {dlg?.k === 'move' && <MoveDlg sam={dlg.sam} current={ad.users.find((u) => u.sam === dlg.sam)?.ou} targets={[...ad.ous.filter((o) => !['OU=Komputery', 'OU=Serwery'].includes(o)), 'CN=Users']} act={act} x={x} onClose={() => setDlg(null)} />}
      {dlg?.k === 'addgroup' && (
        <SelectGroup
          x={x}
          groups={groups.map((g) => g.name)}
          onClose={() => setDlg(null)}
          onPick={(g) => {
            act(`ad.addgroup:${g}:${dlg.sam}`);
            setDlg(null);
          }}
        />
      )}
      {(dlg?.k === 'new' || dlg?.k === 'copy') && <NewUser mode={dlg.k} ou={dlg.k === 'new' ? dlg.ou : (ad.users.find((u) => u.sam === dlg.sam)?.ou ?? '')} from={dlg.k === 'copy' ? dlg.sam : undefined} ad={ad} act={act} x={x} onClose={() => setDlg(null)} />}
      {dlg?.k === 'delete' && (
        <Win title={x.dDelete} icon={Trash2} onClose={() => setDlg(null)} footer={<><Btn danger onClick={() => { act(`ad.delete:${dlg.sam}`); setDlg(null); }}>{x.yes}</Btn><Btn primary onClick={() => setDlg(null)}>{x.no}</Btn></>}>
          <p>{x.confirmDelete(ad.users.find((u) => u.sam === dlg.sam)?.displayName ?? dlg.sam)}</p>
        </Win>
      )}
      {dlg?.k === 'resetpc' && (
        <Win title={x.mResetPc} icon={ShieldCheck} onClose={() => setDlg(null)} footer={<><Btn primary onClick={() => { act(`pc.repairtrust:${dlg.id}`); setDlg(null); }}>{x.yes}</Btn><Btn onClick={() => setDlg(null)}>{x.no}</Btn></>}>
          <p>{x.resetPcHint}</p>
        </Win>
      )}
    </div>
  );
}

function UserProps({ u, ad, act, x, onClose, groups }: { u: AdUser; ad: ActiveDirectory; act: Act; x: AducX; onClose: () => void; groups: string[] }) {
  const [tab, setTab] = useState<'general' | 'account' | 'member' | 'object'>('general');
  const [unlock, setUnlock] = useState(false);
  const [disabled, setDisabled] = useState(!u.enabled);
  const [mustChange, setMustChange] = useState(false);
  const [neverExpires, setNeverExpires] = useState(false);
  const [adds, setAdds] = useState<string[]>([]);
  const [removes, setRemoves] = useState<string[]>([]);
  const [selGroup, setSelGroup] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [initial, setInitial] = useState({ mustChange: false, neverExpires: false });

  const apply = () => {
    const a: string[] = [];
    if (unlock && u.lockedOut) a.push(`ad.unlock:${u.sam}`);
    if (disabled !== !u.enabled) a.push(`${disabled ? 'ad.disable' : 'ad.enable'}:${u.sam}`);
    if (mustChange && !initial.mustChange) a.push(`ad.mustchange:${u.sam}`);
    if (neverExpires && !initial.neverExpires) a.push(`ad.neverexpires:${u.sam}`);
    for (const g of adds) a.push(`ad.addgroup:${g}:${u.sam}`);
    for (const g of removes) a.push(`ad.removegroup:${g}:${u.sam}`);
    if (a.length) act(...a);
    setUnlock(false);
    setAdds([]);
    setRemoves([]);
    setInitial({ mustChange, neverExpires });
  };
  const ouPath = u.ou === 'CN=Users' ? 'Users' : contLabel(u.ou);
  const memberOf = [...u.groups.filter((g) => !removes.includes(g)), ...adds];

  return (
    <Win
      title={x.propsOf(u.displayName)}
      icon={User}
      onClose={onClose}
      footer={
        <>
          <Btn primary onClick={() => { apply(); onClose(); }}>{x.ok}</Btn>
          <Btn onClick={onClose}>{x.cancel}</Btn>
          <Btn onClick={apply}>{x.apply}</Btn>
        </>
      }
    >
      <Tabs tabs={[['general', x.pGeneral], ['account', x.pAccount], ['member', x.pMemberOf], ['object', x.pObject]]} value={tab} onChange={setTab} />
      {tab === 'general' && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 pb-1">
            <User size={22} className="text-sky-300" />
            <span className="text-[13px] font-medium text-white">{u.displayName}</span>
          </div>
          <Field label={x.displayName}><input readOnly value={u.displayName} className={inputCls} /></Field>
          <Field label="E-mail"><input readOnly value={`${u.sam}@firma.local`} className={inputCls} /></Field>
          <Field label={x.status}><span className={`inline-block rounded border px-1.5 py-px text-[11px] ${statusOf(u, x).cls}`}>{statusOf(u, x).text}</span></Field>
        </div>
      )}
      {tab === 'account' && (
        <div className="space-y-2.5">
          <Field label={x.upn}><input readOnly value={`${u.sam}@firma.local`} className={inputCls} /></Field>
          <Field label={x.preWin}><input readOnly value={`FIRMA\\${u.sam}`} className={inputCls} /></Field>
          {u.lockedOut ? (
            <div className="rounded border border-red-500/40 bg-red-500/10 p-2">
              <Check checked={unlock} onChange={setUnlock}>
                <span className="text-red-100">{x.unlockBox}</span>
              </Check>
            </div>
          ) : (
            <p className="flex items-center gap-1.5 text-[11.5px] text-slate-500"><Lock size={12} /> {x.notLocked}</p>
          )}
          <fieldset className="space-y-1.5 rounded border border-ink-600 p-2">
            <legend className="px-1 text-[11px] text-slate-400">{x.options}</legend>
            <Check checked={mustChange} onChange={setMustChange}>{x.optMustChange}</Check>
            <Check checked={neverExpires} onChange={setNeverExpires}>{x.optNeverExpires}</Check>
            <Check checked={disabled} onChange={setDisabled}>{x.optDisabled}</Check>
          </fieldset>
          <p className="text-[11px] text-slate-500">{x.badPwd}: <span className="font-mono text-slate-300">{u.badPwdCount}</span></p>
          {u.passwordExpired && <p className="text-[11px] text-amber-300">{x.pwdExpired}</p>}
        </div>
      )}
      {tab === 'member' && (
        <div className="space-y-2">
          <div className="max-h-40 overflow-auto rounded border border-ink-600">
            <table className="w-full text-[12px]">
              <thead className="bg-ink-900 text-[10px] uppercase tracking-wider text-slate-500">
                <tr><th className="px-2 py-1 text-left font-medium">{x.name}</th><th className="px-2 py-1 text-left font-medium">{x.desc}</th></tr>
              </thead>
              <tbody>
                {memberOf.map((g) => (
                  <tr key={g} onClick={() => setSelGroup(g)} className={`cursor-default border-t border-ink-700/60 ${selGroup === g ? 'bg-sky-500/20' : 'hover:bg-white/5'}`}>
                    <td className="px-2 py-1 font-mono text-slate-200">{g}</td>
                    <td className="px-2 py-1 text-[11px] text-slate-500">{adds.includes(g) ? x.pendingAdd : ad.groups.find((x2) => x2.name === g)?.description.pl ?? ''}</td>
                  </tr>
                ))}
                {removes.map((g) => (
                  <tr key={`r-${g}`} className="border-t border-ink-700/60 text-slate-500 line-through">
                    <td className="px-2 py-1 font-mono">{g}</td>
                    <td className="px-2 py-1 text-[11px] no-underline">{x.pendingRemove}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex gap-1.5">
            <Btn onClick={() => setPicking(true)}>{x.add}</Btn>
            <Btn
              disabled={!selGroup || selGroup === 'Domain Users'}
              onClick={() => {
                if (!selGroup) return;
                if (adds.includes(selGroup)) setAdds(adds.filter((g) => g !== selGroup));
                else setRemoves([...removes, selGroup]);
                setSelGroup(null);
              }}
            >
              {x.remove}
            </Btn>
          </div>
          <p className="text-[11px] text-slate-500">{x.memberOfHint}</p>
          {picking && (
            <SelectGroup
              x={x}
              groups={groups.filter((g) => !memberOf.includes(g))}
              onClose={() => setPicking(false)}
              onPick={(g) => {
                if (removes.includes(g)) setRemoves(removes.filter((r) => r !== g));
                else if (!u.groups.includes(g)) setAdds([...adds, g]);
                setPicking(false);
              }}
            />
          )}
        </div>
      )}
      {tab === 'object' && (
        <div className="space-y-2">
          <Field label={x.canonical}><input readOnly value={`firma.local/${ouPath}/${u.displayName}`} className={inputCls} /></Field>
          <Field label={x.dn}><input readOnly value={`CN=${u.displayName},${u.ou},${DOMAIN_DN}`} className={inputCls} /></Field>
          <Field label={x.created}><input readOnly value="2024-03-04 08:12:31" className={inputCls} /></Field>
        </div>
      )}
    </Win>
  );
}

function GroupProps({ name, desc, ad, act, x, onClose }: { name: string; desc: string; ad: ActiveDirectory; act: Act; x: AducX; onClose: () => void }) {
  const [tab, setTab] = useState<'general' | 'members'>('members');
  const [adds, setAdds] = useState<string[]>([]);
  const [removes, setRemoves] = useState<string[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const members = ad.users.filter((u) => u.groups.includes(name)).map((u) => u.sam);
  const shown = [...members.filter((m) => !removes.includes(m)), ...adds];
  const apply = () => {
    const a = [...adds.map((m) => `ad.addgroup:${name}:${m}`), ...removes.map((m) => `ad.removegroup:${name}:${m}`)];
    if (a.length) act(...a);
    setAdds([]);
    setRemoves([]);
  };
  return (
    <Win title={x.propsOf(name)} icon={Users} onClose={onClose} footer={<><Btn primary onClick={() => { apply(); onClose(); }}>{x.ok}</Btn><Btn onClick={onClose}>{x.cancel}</Btn><Btn onClick={apply}>{x.apply}</Btn></>}>
      <Tabs tabs={[['general', x.pGeneral], ['members', x.pMembers]]} value={tab} onChange={setTab} />
      {tab === 'general' ? (
        <div className="space-y-2">
          <Field label={x.name}><input readOnly value={name} className={inputCls} /></Field>
          <Field label={x.desc}><input readOnly value={desc} className={inputCls} /></Field>
          <div className="flex gap-6 text-[11.5px]"><span>{x.scope}: <b className="text-slate-200">Global</b></span><span>{x.gType}: <b className="text-slate-200">{x.security}</b></span></div>
        </div>
      ) : (
        <div className="space-y-2">
          {name === 'Domain Users' ? (
            <p className="text-[11.5px] text-slate-400">{ad.users.length} ✓</p>
          ) : (
            <>
              <div className="max-h-40 overflow-auto rounded border border-ink-600">
                {shown.map((m) => (
                  <div key={m} onClick={() => setSel(m)} className={`flex cursor-default items-center gap-1.5 border-b border-ink-700/60 px-2 py-1 ${sel === m ? 'bg-sky-500/20' : 'hover:bg-white/5'}`}>
                    <User size={12} className="text-sky-300" /> <span className="text-slate-200">{ad.users.find((u) => u.sam === m)?.displayName ?? m}</span> <span className="font-mono text-[10.5px] text-slate-500">{m}</span>
                    {adds.includes(m) && <span className="ml-auto text-[10.5px] text-emerald-300">{x.pendingAdd}</span>}
                  </div>
                ))}
                {removes.map((m) => (
                  <div key={`r-${m}`} className="border-b border-ink-700/60 px-2 py-1 text-slate-500 line-through">{m}</div>
                ))}
                {!shown.length && !removes.length && <p className="p-2 text-[11px] text-slate-500">—</p>}
              </div>
              <div className="flex gap-1.5">
                <Btn onClick={() => setPicking(true)}>{x.add}</Btn>
                <Btn disabled={!sel} onClick={() => { if (!sel) return; if (adds.includes(sel)) setAdds(adds.filter((a) => a !== sel)); else setRemoves([...removes, sel]); setSel(null); }}>{x.remove}</Btn>
              </div>
            </>
          )}
          {picking && (
            <SelectUser x={x} ad={ad} onClose={() => setPicking(false)} onPick={(m) => { if (removes.includes(m)) setRemoves(removes.filter((r) => r !== m)); else if (!members.includes(m) && !adds.includes(m)) setAdds([...adds, m]); setPicking(false); }} />
          )}
        </div>
      )}
    </Win>
  );
}

function ComputerProps({ d, x, onClose, onReset }: { d: Device; x: AducX; onClose: () => void; onReset: () => void }) {
  const role = d.adComputer!.ou.startsWith('OU=Domain Controllers') ? x.roleDc : d.kind === 'pc' || d.kind === 'laptop' ? x.roleWs : x.roleSrv;
  return (
    <Win title={x.propsOf(d.hostname)} icon={ROLE_ICON(d)} onClose={onClose} footer={<><Btn primary onClick={onClose}>{x.ok}</Btn>{role === x.roleWs && <Btn onClick={onReset}>{x.mResetPc}</Btn>}</>}>
      <div className="space-y-2">
        <Field label={x.name}><input readOnly value={d.hostname} className={inputCls} /></Field>
        <Field label={x.dnsName}><input readOnly value={`${d.hostname.toLowerCase()}.firma.local`} className={inputCls} /></Field>
        <Field label={x.role}><input readOnly value={role} className={inputCls} /></Field>
        <Field label={x.os}><input readOnly value={d.os ?? ''} className={inputCls} /></Field>
        <Field label={x.dn}><input readOnly value={`CN=${d.hostname},${d.adComputer!.ou}`} className={inputCls} /></Field>
      </div>
    </Win>
  );
}

function ResetPwd({ u, ad, act, x, onClose }: { u?: AdUser; ad: ActiveDirectory; act: Act; x: AducX; onClose: () => void }) {
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [must, setMust] = useState(true);
  const [unlock, setUnlock] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!u) return null;
  const pol = pwdPolicy(ad);
  const ok = () => {
    if (p1 !== p2) return setErr(x.pwdMismatch);
    if (p1.length < pol.min) return setErr(x.pwdShort(pol.min));
    const classes = [/[A-Z]/, /[a-z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(p1)).length;
    if (pol.complex && classes < 3) return setErr(x.pwdComplex);
    act(`ad.reset:${u.sam}`, ...(unlock && u.lockedOut ? [`ad.unlock:${u.sam}`] : []));
    onClose();
  };
  return (
    <Win title={x.dReset} icon={KeyRound} onClose={onClose} footer={<><Btn primary onClick={ok}>{x.ok}</Btn><Btn onClick={onClose}>{x.cancel}</Btn></>}>
      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); ok(); }}>
        <Field label={x.newPwd}><input type="password" value={p1} onChange={(e) => { setP1(e.target.value); setErr(null); }} className={inputCls} autoFocus /></Field>
        <Field label={x.confirmPwd}><input type="password" value={p2} onChange={(e) => { setP2(e.target.value); setErr(null); }} className={inputCls} /></Field>
        <Check checked={must} onChange={setMust}>{x.optMustChange}</Check>
        {!must && <p className="text-[11px] text-amber-300">{x.mustChangeWarn}</p>}
        <p className="pt-1 text-[11.5px]">{x.lockState} <b className={u.lockedOut ? 'text-red-300' : 'text-emerald-300'}>{u.lockedOut ? x.locked : x.unlocked}</b></p>
        <Check checked={unlock} onChange={setUnlock} disabled={!u.lockedOut}>{x.unlockToo}</Check>
        {err && <p role="alert" className="rounded border border-red-500/40 bg-red-500/10 px-2 py-1 text-[11.5px] text-red-200">{err}</p>}
        <button type="submit" className="hidden" />
      </form>
    </Win>
  );
}

function MoveDlg({ sam, current, targets, act, x, onClose }: { sam: string; current?: string; targets: string[]; act: Act; x: AducX; onClose: () => void }) {
  const [to, setTo] = useState<string | null>(null);
  return (
    <Win title={x.dMove} icon={MoveRight} onClose={onClose} footer={<><Btn primary disabled={!to} onClick={() => { if (to) act(`ad.move:${sam}:${to}`); onClose(); }}>{x.ok}</Btn><Btn onClick={onClose}>{x.cancel}</Btn></>}>
      <p className="mb-2">{x.moveTo}</p>
      <div className="rounded border border-ink-600 bg-ink-950/50 p-1">
        <TreeRow depth={0} icon={Building2} iconCls="text-indigo-300" label="firma.local" onClick={() => {}} hasChildren open />
        {targets.map((t) => (
          <TreeRow key={t} depth={1} icon={t.startsWith('OU=') ? FolderOpen : Folder} label={`${contLabel(t)}${t === current ? ' ✓' : ''}`} selected={to === t} onClick={() => setTo(t)} />
        ))}
      </div>
    </Win>
  );
}

/** „Wybieranie: Grupy” – wpisz nazwę i „Sprawdź nazwy”, jak w prawdziwym oknie. */
function SelectGroup({ x, groups, onClose, onPick }: { x: AducX; groups: string[]; onClose: () => void; onPick: (g: string) => void }) {
  const [text, setText] = useState('');
  const [resolved, setResolved] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const check = () => {
    const v = text.trim().toLowerCase();
    const hit = groups.find((g) => g.toLowerCase() === v) ?? groups.filter((g) => g.toLowerCase().startsWith(v)).at(0);
    if (!v || !hit) {
      setErr(x.notFound(text.trim()));
      setResolved(null);
      return null;
    }
    setText(hit);
    setResolved(hit);
    setErr(null);
    return hit;
  };
  return (
    <Win title={x.dGroups} icon={Users} onClose={onClose} footer={<><Btn primary onClick={() => { const g = resolved ?? check(); if (g) onPick(g); }}>{x.ok}</Btn><Btn onClick={onClose}>{x.cancel}</Btn></>}>
      <p className="mb-1 text-[11.5px]">{x.enterNames}</p>
      <div className="flex gap-1.5">
        <input value={text} onChange={(e) => { setText(e.target.value); setResolved(null); setErr(null); }} onKeyDown={(e) => e.key === 'Enter' && check()} aria-label={x.enterNames} className={`${inputCls} ${resolved ? 'underline decoration-sky-400' : ''}`} autoFocus />
        <Btn onClick={check}>{x.checkNames}</Btn>
      </div>
      {err && <p role="alert" className="mt-1.5 text-[11.5px] text-red-300">{err}</p>}
      <p className="mb-1 mt-3 text-[10.5px] uppercase tracking-wider text-slate-500">{x.available}</p>
      <div className="flex flex-wrap gap-1">
        {groups.map((g) => (
          <button key={g} onClick={() => { setText(g); setResolved(g); setErr(null); }} className="rounded border border-ink-600 px-1.5 py-0.5 font-mono text-[11px] text-slate-300 hover:border-sky-400/50 hover:text-white">
            {g}
          </button>
        ))}
      </div>
    </Win>
  );
}

function SelectUser({ x, ad, onClose, onPick }: { x: AducX; ad: ActiveDirectory; onClose: () => void; onPick: (sam: string) => void }) {
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const check = () => {
    const v = text.trim().toLowerCase();
    const hit = ad.users.find((u) => u.sam === v || u.displayName.toLowerCase() === v) ?? ad.users.find((u) => v && (u.sam.startsWith(v) || u.displayName.toLowerCase().startsWith(v)));
    if (!hit) {
      setErr(x.notFound(text.trim()));
      return;
    }
    onPick(hit.sam);
  };
  return (
    <Win title={x.dUsers} icon={User} onClose={onClose} footer={<><Btn primary onClick={check}>{x.ok}</Btn><Btn onClick={onClose}>{x.cancel}</Btn></>}>
      <p className="mb-1 text-[11.5px]">{x.enterUser}</p>
      <input value={text} onChange={(e) => { setText(e.target.value); setErr(null); }} onKeyDown={(e) => e.key === 'Enter' && check()} aria-label={x.enterUser} className={inputCls} autoFocus />
      {err && <p role="alert" className="mt-1.5 text-[11.5px] text-red-300">{err}</p>}
    </Win>
  );
}

function NewUser({ mode, ou, from, ad, act, x, onClose }: { mode: 'new' | 'copy'; ou: string; from?: string; ad: ActiveDirectory; act: Act; x: AducX; onClose: () => void }) {
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [login, setLogin] = useState('');
  const [touched, setTouched] = useState(false);
  const auto = cleanLogin(`${first.slice(0, 1)}${last}`.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l'));
  const sam = touched ? login : auto;
  const taken = !!sam && ad.users.some((u) => u.sam === sam);
  const ok = () => {
    if (!sam || taken) return;
    act(mode === 'new' ? `ad.new:${sam}:${ou}` : `ad.copy:${from}:${sam}`);
    onClose();
  };
  return (
    <Win title={mode === 'new' ? x.dNewUser : x.dCopy} icon={UserPlus} onClose={onClose} footer={<><Btn primary disabled={!sam || taken} onClick={ok}>{x.ok}</Btn><Btn onClick={onClose}>{x.cancel}</Btn></>}>
      <p className="mb-2 text-[11.5px]">{x.createIn} <span className="font-mono text-slate-200">firma.local/{contLabel(ou)}</span></p>
      <div className="grid grid-cols-2 gap-2">
        <Field label={x.first}><input value={first} onChange={(e) => setFirst(e.target.value)} className={inputCls} autoFocus /></Field>
        <Field label={x.last}><input value={last} onChange={(e) => setLast(e.target.value)} className={inputCls} /></Field>
      </div>
      <div className="mt-2 space-y-2">
        <Field label={x.full}><input readOnly value={`${first} ${last}`.trim()} className={inputCls} /></Field>
        <Field label={x.logonName}>
          <div className="flex items-center gap-1">
            <input value={sam} onChange={(e) => { setTouched(true); setLogin(cleanLogin(e.target.value)); }} aria-label={x.logonName} className={inputCls} />
            <span className="font-mono text-[11px] text-slate-500">@firma.local</span>
          </div>
        </Field>
        {taken && <p role="alert" className="text-[11.5px] text-red-300">{x.loginTaken}</p>}
        <p className="text-[11px] text-sky-200/80">{mode === 'new' ? x.newUserNext : x.copyHint}</p>
      </div>
    </Win>
  );
}
