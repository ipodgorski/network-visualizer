/**
 * „Zarządzanie zasadami grupy” (gpmc.msc) – gdzie podpięte są zasady GPO, co ustawiają, edytor ustawień.
 * Podpięcie / odpięcie / zmiana ustawienia to akcje 'gpo.link', 'gpo.unlink', 'gpo.set' – zmieniają stan domeny
 * (widać to np. w gpresult /r i Get-GPInheritance) i działają na wszystkich w danej OU, nie tylko na zgłaszającego.
 */
import { Building2, FileCog, Folder, FolderOpen, Link2, Link2Off, Pencil, ScrollText, Settings2, Trees } from 'lucide-react';
import { useMemo, useState } from 'react';
import { POLICIES, POLICY_FOLDERS, policyByKey, type PolicyDef } from '../../../data/gpoCatalog';
import type { AducX } from '../../../i18n/ui/aduc';
import type { ActiveDirectory, Gpo, LocalizedText } from '../../../types';
import { Btn, ContextMenu, Tabs, TreeRow, Win, inputCls, menuPos, type MenuItem } from './parts';

type Act = (...actions: string[]) => void;
const DOMAIN_DN = 'DC=firma,DC=local';
const label = (target: string) => (target === DOMAIN_DN ? 'firma.local' : target.replace(/^OU=/, ''));
const linksOf = (ad: ActiveDirectory, target: string) => ad.gpos.filter((g) => g.linkedTo.some((t) => t.toLowerCase() === target.toLowerCase()));

export function GpmcView({ ad, act, x, lang, box }: { ad: ActiveDirectory; act: Act; x: AducX; lang: 'pl' | 'en'; box: React.RefObject<HTMLElement | null> }) {
  const ous = [...ad.ous, 'OU=Domain Controllers'];
  const [sel, setSel] = useState<string>('dom');
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const [linkTo, setLinkTo] = useState<string | null>(null);
  const [unlink, setUnlink] = useState<{ gpo: string; target: string } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [openGpos, setOpenGpos] = useState(true);

  const targetMenu = (target: string): MenuItem[] => [{ label: x.linkExisting, icon: Link2, onClick: () => setLinkTo(target) }];
  const linkMenu = (target: string, gpo: string): MenuItem[] => [
    { label: x.edit, icon: Pencil, bold: true, onClick: () => setEditing(gpo) },
    { label: x.deleteLink, icon: Link2Off, danger: true, onClick: () => setUnlink({ gpo, target }) },
  ];
  const ctx = (items: MenuItem[]) => (e: React.MouseEvent) => {
    e.preventDefault();
    setMenu({ ...menuPos(e, box.current), items });
  };

  const [kind, rest] = [sel.slice(0, 2), sel.slice(2)];
  const selTarget = sel === 'dom' ? DOMAIN_DN : kind === 'o:' ? rest : null;
  const selLink = kind === 'l:' ? { target: rest.split('|')[0], gpo: rest.split('|')[1] } : null;
  const selGpo = kind === 'g:' ? rest : selLink?.gpo;

  return (
    <div className="flex min-h-0 flex-1">
      <nav role="tree" aria-label={x.gpmcTitle} className="scrollbar-thin w-44 shrink-0 overflow-auto border-r border-ink-700 bg-ink-900/60 p-1 sm:w-56">
        <TreeRow depth={0} icon={Trees} iconCls="text-emerald-300" label={x.forest} hasChildren open onClick={() => setSel('dom')} />
        <TreeRow depth={1} icon={Folder} iconCls="text-slate-400" label={x.domains} hasChildren open onClick={() => setSel('dom')} />
        <TreeRow depth={2} icon={Building2} iconCls="text-indigo-300" label="firma.local" hasChildren open selected={sel === 'dom'} onClick={() => setSel('dom')} onContextMenu={ctx(targetMenu(DOMAIN_DN))} />
        {linksOf(ad, DOMAIN_DN).map((g) => (
          <TreeRow key={g.name} depth={3} icon={Link2} iconCls="text-sky-300" label={g.name} selected={sel === `l:${DOMAIN_DN}|${g.name}`} onClick={() => setSel(`l:${DOMAIN_DN}|${g.name}`)} onContextMenu={ctx(linkMenu(DOMAIN_DN, g.name))} />
        ))}
        {ous.map((o) => (
          <div key={o}>
            <TreeRow depth={3} icon={sel === `o:${o}` ? FolderOpen : Folder} iconCls="text-amber-200/90" label={label(o)} hasChildren={linksOf(ad, o).length > 0} open selected={sel === `o:${o}`} onClick={() => setSel(`o:${o}`)} onContextMenu={ctx(targetMenu(o))} />
            {linksOf(ad, o).map((g) => (
              <TreeRow key={g.name} depth={4} icon={Link2} iconCls="text-sky-300" label={g.name} selected={sel === `l:${o}|${g.name}`} onClick={() => setSel(`l:${o}|${g.name}`)} onContextMenu={ctx(linkMenu(o, g.name))} />
            ))}
          </div>
        ))}
        <TreeRow depth={3} icon={Folder} iconCls="text-slate-400" label={x.gpoContainer} hasChildren open={openGpos} onToggle={() => setOpenGpos(!openGpos)} selected={sel === 'gpos'} onClick={() => setSel('gpos')} />
        {openGpos &&
          ad.gpos.map((g) => (
            <TreeRow key={g.name} depth={4} icon={ScrollText} iconCls="text-slate-300" label={g.name} selected={sel === `g:${g.name}`} onClick={() => setSel(`g:${g.name}`)} onContextMenu={ctx([{ label: x.edit, icon: Pencil, bold: true, onClick: () => setEditing(g.name) }])} />
          ))}
      </nav>

      <div className="scrollbar-thin min-w-0 flex-1 overflow-auto p-3">
        {selTarget && <TargetPane ad={ad} target={selTarget} x={x} onLink={() => setLinkTo(selTarget)} onRowMenu={(e, g) => ctx(linkMenu(selTarget, g))(e)} onOpen={(g) => setSel(`l:${selTarget}|${g}`)} />}
        {sel === 'gpos' && (
          <table className="w-full text-left text-[12px]">
            <thead className="text-[10px] uppercase tracking-wider text-slate-500">
              <tr><th className="py-1 font-medium">{x.name}</th><th className="py-1 font-medium">{x.location}</th></tr>
            </thead>
            <tbody>
              {ad.gpos.map((g) => (
                <tr key={g.name} onDoubleClick={() => setSel(`g:${g.name}`)} onClick={() => setSel(`g:${g.name}`)} className="cursor-default border-t border-ink-700/60 hover:bg-white/5">
                  <td className="py-1 font-mono text-slate-200">{g.name}</td>
                  <td className={`py-1 text-[11px] ${g.linkedTo.length ? 'text-slate-400' : 'text-amber-300'}`}>{g.linkedTo.map(label).join(', ') || x.noLinks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {selGpo && (() => {
          const g = ad.gpos.find((x2) => x2.name === selGpo);
          return g ? <GpoPane g={g} x={x} lang={lang} onEdit={() => setEditing(g.name)} onUnlink={selLink ? () => setUnlink(selLink) : undefined} /> : null;
        })()}
      </div>

      {menu && <ContextMenu {...menu} onClose={() => setMenu(null)} />}
      {linkTo && (
        <LinkDlg
          ad={ad}
          target={linkTo}
          x={x}
          onClose={() => setLinkTo(null)}
          onPick={(g) => {
            act(`gpo.link:${g}:${linkTo}`);
            setLinkTo(null);
          }}
        />
      )}
      {unlink && (
        <Win title={x.gpmcTitle} icon={Link2Off} onClose={() => setUnlink(null)} footer={<><Btn danger onClick={() => { act(`gpo.unlink:${unlink.gpo}:${unlink.target}`); setSel(unlink.target === DOMAIN_DN ? 'dom' : `o:${unlink.target}`); setUnlink(null); }}>{x.yes}</Btn><Btn primary onClick={() => setUnlink(null)}>{x.no}</Btn></>}>
          <p>{x.confirmUnlink(unlink.gpo, label(unlink.target))}</p>
        </Win>
      )}
      {editing && <Editor gpo={ad.gpos.find((g) => g.name === editing)!} act={act} x={x} lang={lang} onClose={() => setEditing(null)} />}
    </div>
  );
}

function TargetPane({ ad, target, x, onLink, onRowMenu, onOpen }: { ad: ActiveDirectory; target: string; x: AducX; onLink: () => void; onRowMenu: (e: React.MouseEvent, g: string) => void; onOpen: (g: string) => void }) {
  const [tab, setTab] = useState<'linked' | 'inherit'>('linked');
  const own = linksOf(ad, target);
  const inherited = target === DOMAIN_DN ? own.map((g) => ({ g, from: DOMAIN_DN })) : [...own.map((g) => ({ g, from: target })), ...linksOf(ad, DOMAIN_DN).filter((g) => !own.includes(g)).map((g) => ({ g, from: DOMAIN_DN }))];
  return (
    <div>
      <h4 className="mb-2 flex items-center gap-1.5 text-[13px] font-medium text-white">
        {target === DOMAIN_DN ? <Building2 size={14} className="text-indigo-300" /> : <FolderOpen size={14} className="text-amber-200" />} {label(target)}
      </h4>
      <Tabs tabs={[['linked', x.linkedTab], ['inherit', x.inheritTab]]} value={tab} onChange={setTab} />
      {tab === 'linked' ? (
        <>
          {own.length ? (
            <table className="w-full text-left text-[12px]">
              <thead className="text-[10px] uppercase tracking-wider text-slate-500">
                <tr><th className="py-1 pr-2 font-medium">{x.linkOrder}</th><th className="py-1 pr-2 font-medium">{x.gpo}</th><th className="py-1 pr-2 font-medium">{x.enforced}</th><th className="py-1 font-medium">{x.linkEnabled}</th></tr>
              </thead>
              <tbody>
                {own.map((g, i) => (
                  <tr key={g.name} onDoubleClick={() => onOpen(g.name)} onContextMenu={(e) => onRowMenu(e, g.name)} className="cursor-default border-t border-ink-700/60 hover:bg-white/5">
                    <td className="py-1 pr-2 font-mono text-slate-400">{i + 1}</td>
                    <td className="py-1 pr-2"><span className="flex items-center gap-1 font-mono text-slate-200"><Link2 size={12} className="text-sky-300" /> {g.name}</span></td>
                    <td className="py-1 pr-2 text-slate-400">{x.no}</td>
                    <td className="py-1 text-slate-400">{x.yes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-[11.5px] text-slate-500">{x.empty}</p>
          )}
          <div className="mt-2.5">
            <Btn onClick={onLink}>{x.linkExisting}</Btn>
          </div>
        </>
      ) : (
        <table className="w-full text-left text-[12px]">
          <thead className="text-[10px] uppercase tracking-wider text-slate-500">
            <tr><th className="py-1 pr-2 font-medium">#</th><th className="py-1 pr-2 font-medium">{x.gpo}</th><th className="py-1 font-medium">{x.location}</th></tr>
          </thead>
          <tbody>
            {inherited.map(({ g, from }, i) => (
              <tr key={g.name} className="border-t border-ink-700/60">
                <td className="py-1 pr-2 font-mono text-slate-400">{i + 1}</td>
                <td className="py-1 pr-2 font-mono text-slate-200">{g.name}</td>
                <td className="py-1 text-slate-400">{label(from)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-3 text-[11px] leading-relaxed text-slate-500">{x.gpoHint}</p>
    </div>
  );
}

const stateText = (x: AducX, s?: string) => (s === 'enabled' ? x.enabled : s === 'disabled' ? x.disabled : x.notConfigured);

function GpoPane({ g, x, lang, onEdit, onUnlink }: { g: Gpo; x: AducX; lang: 'pl' | 'en'; onEdit: () => void; onUnlink?: () => void }) {
  const [tab, setTab] = useState<'scope' | 'settings'>('scope');
  const configured = POLICIES.filter((p) => g.policies?.[p.key]);
  const byScope = (scope: 'computer' | 'user') => configured.filter((p) => POLICY_FOLDERS.find((f) => f.id === p.folder)?.scope === scope);
  return (
    <div>
      <h4 className="mb-2 flex items-center gap-1.5 text-[13px] font-medium text-white">
        <ScrollText size={14} className="text-slate-300" /> {g.name}
      </h4>
      <Tabs tabs={[['scope', x.scopeTab], ['settings', x.settingsTab]]} value={tab} onChange={setTab} />
      {tab === 'scope' ? (
        <div className="space-y-3 text-[12px]">
          <div>
            <p className="mb-1 text-[11px] text-slate-400">{x.links}</p>
            {g.linkedTo.length ? (
              <ul className="space-y-0.5">
                {g.linkedTo.map((t) => (
                  <li key={t} className="flex items-center gap-1.5 font-mono text-slate-200"><Link2 size={12} className="text-sky-300" /> {label(t)}</li>
                ))}
              </ul>
            ) : (
              <p className="text-amber-300">{x.noLinks}</p>
            )}
          </div>
          <div>
            <p className="mb-1 text-[11px] text-slate-400">{x.secFilter}</p>
            <p className="font-mono text-slate-200">NT AUTHORITY\Authenticated Users</p>
          </div>
        </div>
      ) : (
        <div className="space-y-3 text-[12px]">
          {(['computer', 'user'] as const).map((sc) => (
            <div key={sc}>
              <p className="mb-1 text-[11px] font-semibold text-slate-300">{sc === 'computer' ? x.computerCfg : x.userCfg}</p>
              {byScope(sc).length ? (
                <ul className="space-y-0.5">
                  {byScope(sc).map((p) => (
                    <li key={p.key} className="flex flex-wrap gap-x-2">
                      <span className="text-slate-200">{p.name[lang]}</span>
                      <span className={g.policies![p.key].state === 'enabled' ? 'text-emerald-300' : 'text-red-300'}>{stateText(x, g.policies![p.key].state)}</span>
                      {g.policies![p.key].value && <span className="font-mono text-slate-400">{g.policies![p.key].value}</span>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-slate-500">{x.noSettings}</p>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="mt-3 flex gap-1.5">
        <Btn primary onClick={onEdit}>{x.edit}</Btn>
        {onUnlink && <Btn danger onClick={onUnlink}>{x.deleteLink}</Btn>}
      </div>
    </div>
  );
}

function LinkDlg({ ad, target, x, onClose, onPick }: { ad: ActiveDirectory; target: string; x: AducX; onClose: () => void; onPick: (g: string) => void }) {
  const free = ad.gpos.filter((g) => !g.linkedTo.some((t) => t.toLowerCase() === target.toLowerCase()));
  const [pick, setPick] = useState<string | null>(null);
  return (
    <Win title={x.linkExisting.replace('…', '')} icon={Link2} onClose={onClose} footer={<><Btn primary disabled={!pick} onClick={() => pick && onPick(pick)}>{x.ok}</Btn><Btn onClick={onClose}>{x.cancel}</Btn></>}>
      <p className="mb-1.5">{x.pickGpo} <span className="font-mono text-slate-200">{label(target)}</span></p>
      {free.length ? (
        <div className="rounded border border-ink-600">
          {free.map((g) => (
            <div key={g.name} onClick={() => setPick(g.name)} onDoubleClick={() => onPick(g.name)} className={`flex cursor-default items-center gap-1.5 border-b border-ink-700/60 px-2 py-1 font-mono text-[12px] ${pick === g.name ? 'bg-sky-500/20 text-white' : 'text-slate-300 hover:bg-white/5'}`}>
              <ScrollText size={12} /> {g.name}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-slate-500">{x.allLinked}</p>
      )}
      <p className="mt-2 text-[11px] text-amber-200/80">{x.companyWide}</p>
    </Win>
  );
}

interface FolderNode {
  key: string;
  name: LocalizedText;
  folder?: string;
  children: FolderNode[];
}

/** Drzewo edytora z katalogu ustawień (ścieżki jak w prawdziwym edytorze). */
function buildTree(scope: 'computer' | 'user'): FolderNode[] {
  const root: FolderNode[] = [];
  for (const f of POLICY_FOLDERS.filter((x) => x.scope === scope)) {
    let level = root;
    f.path.forEach((seg, i) => {
      const key = `${scope}/${f.path.slice(0, i + 1).map((s) => s.en).join('/')}`;
      let node = level.find((n) => n.key === key);
      if (!node) {
        node = { key, name: seg, children: [] };
        level.push(node);
      }
      if (i === f.path.length - 1) node.folder = f.id;
      level = node.children;
    });
  }
  return root;
}

function Editor({ gpo, act, x, lang, onClose }: { gpo: Gpo; act: Act; x: AducX; lang: 'pl' | 'en'; onClose: () => void }) {
  const trees = useMemo(() => ({ computer: buildTree('computer'), user: buildTree('user') }), []);
  const [folder, setFolder] = useState<string | null>(null);
  const [policy, setPolicy] = useState<PolicyDef | null>(null);
  const rows = (nodes: FolderNode[], depth: number): React.ReactNode =>
    nodes.map((n) => (
      <div key={n.key}>
        <TreeRow depth={depth} icon={n.folder && folder === n.folder ? FolderOpen : Folder} iconCls="text-amber-200/80" label={n.name[lang]} hasChildren={n.children.length > 0} open selected={!!n.folder && folder === n.folder} onClick={() => setFolder(n.folder ?? null)} />
        {rows(n.children, depth + 1)}
      </div>
    ));
  const list = POLICIES.filter((p) => p.folder === folder);
  return (
    <Win title={x.editorTitle(gpo.name)} icon={FileCog} onClose={onClose} wide footer={<Btn primary onClick={onClose}>{x.close}</Btn>}>
      <div className="flex min-h-[220px] gap-2">
        <nav role="tree" className="scrollbar-thin w-1/2 shrink-0 overflow-auto rounded border border-ink-600 bg-ink-950/40 p-1 sm:w-64">
          <TreeRow depth={0} icon={Settings2} iconCls="text-sky-300" label={x.computerCfg} hasChildren open onClick={() => setFolder(null)} />
          {rows(trees.computer, 1)}
          <TreeRow depth={0} icon={Settings2} iconCls="text-sky-300" label={x.userCfg} hasChildren open onClick={() => setFolder(null)} />
          {rows(trees.user, 1)}
        </nav>
        <div className="min-w-0 flex-1">
          {folder ? (
            <table className="w-full text-left text-[12px]">
              <thead className="text-[10px] uppercase tracking-wider text-slate-500">
                <tr><th className="py-1 pr-2 font-medium">{x.setting}</th><th className="py-1 font-medium">{x.state}</th></tr>
              </thead>
              <tbody>
                {list.map((p) => {
                  const st = gpo.policies?.[p.key];
                  return (
                    <tr key={p.key} tabIndex={0} onDoubleClick={() => setPolicy(p)} onKeyDown={(e) => e.key === 'Enter' && setPolicy(p)} onClick={() => setPolicy(p)} className="cursor-default border-t border-ink-700/60 outline-none hover:bg-white/5 focus:bg-white/5">
                      <td className="py-1 pr-2 text-slate-200">{p.name[lang]}</td>
                      <td className={`whitespace-nowrap py-1 ${st?.state === 'enabled' ? 'text-emerald-300' : st?.state === 'disabled' ? 'text-red-300' : 'text-slate-500'}`}>
                        {stateText(x, st?.state)}
                        {st?.value && p.number ? ` (${st.value})` : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className="p-2 text-[11.5px] text-slate-500">{x.pickFolder}</p>
          )}
          <p className="mt-3 text-[11px] text-amber-200/80">{x.companyWide}</p>
        </div>
      </div>
      {policy && <PolicyDlg gpo={gpo} p={policy} act={act} x={x} lang={lang} onClose={() => setPolicy(null)} />}
    </Win>
  );
}

function PolicyDlg({ gpo, p, act, x, lang, onClose }: { gpo: Gpo; p: PolicyDef; act: Act; x: AducX; lang: 'pl' | 'en'; onClose: () => void }) {
  const cur = gpo.policies?.[p.key];
  const [state, setState] = useState<'notConfigured' | 'enabled' | 'disabled'>(cur?.state ?? 'notConfigured');
  const [num, setNum] = useState(cur?.value ?? String(p.number?.min ?? 0));
  const apply = () => {
    const value = state === 'enabled' && p.number ? String(Math.max(p.number.min, Math.min(p.number.max, Number(num) || 0))) : undefined;
    const same = state === (cur?.state ?? 'notConfigured') && (value === undefined || value === cur?.value);
    if (!same) act(`gpo.set:${gpo.name}:${p.key}:${state}${value !== undefined ? `:${value}` : ''}`);
  };
  const isPref = POLICY_FOLDERS.find((f) => f.id === p.folder)?.path[0].en === 'Preferences';
  return (
    <Win title={policyByKey(p.key)!.name[lang]} icon={Settings2} onClose={onClose} footer={<><Btn primary onClick={() => { apply(); onClose(); }}>{x.ok}</Btn><Btn onClick={onClose}>{x.cancel}</Btn><Btn onClick={apply}>{x.apply}</Btn></>}>
      <div className="space-y-1.5">
        {(['notConfigured', 'enabled', 'disabled'] as const).map((s) => (
          <label key={s} className="flex cursor-pointer items-center gap-2">
            <input type="radio" name="policy-state" checked={state === s} onChange={() => setState(s)} className="accent-sky-400" />
            {stateText(x, s)}
          </label>
        ))}
      </div>
      {p.number && (
        <label className="mt-3 flex items-center gap-2">
          <span className="text-[11.5px] text-slate-400">{x.value}:</span>
          <input type="number" min={p.number.min} max={p.number.max} value={num} disabled={state !== 'enabled'} onChange={(e) => setNum(e.target.value)} className={`${inputCls} w-24`} aria-label={x.value} />
          <span className="text-[11.5px] text-slate-400">{p.number.label[lang]}</span>
        </label>
      )}
      {p.text && cur?.value && (
        <p className="mt-3 text-[11px] text-slate-400">
          {x.readOnlyValue}: <span className="font-mono text-slate-200">{cur.value}</span>
        </p>
      )}
      <div className="mt-3 rounded border border-ink-600 bg-ink-950/50 p-2">
        <p className="mb-0.5 text-[10.5px] uppercase tracking-wider text-slate-500">{x.policyHelp}</p>
        <p className="text-[11.5px] leading-relaxed text-slate-300">{p.help[lang]}</p>
      </div>
      {isPref && <p className="mt-2 text-[10.5px] text-slate-500">{x.prefNote}</p>}
      <p className="mt-2 text-[11px] text-amber-200/80">{x.companyWide}</p>
    </Win>
  );
}
