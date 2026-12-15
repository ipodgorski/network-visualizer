/** Panel urządzenia: adresacja, interfejsy, usługi oraz zakładka „Jak to skonfigurowałem”. */
import { useState } from 'react';
import { activeDirectory } from '../../data/activeDirectory';
import { configSnippets } from '../../data/configs';
import { prefixToMask } from '../../engine/ip';
import { getDevice, linkEnds, linksOf, primaryIface } from '../../engine/network';
import { useT } from '../../i18n/useT';
import { DEVICE_ACCENT } from '../../styles/theme';
import { findUser, gposFor } from '../../engine/ad';
import { useHelpdesk } from '../../state/helpdeskStore';
import type { Device, NetInterface, Topology } from '../../types';
import { DeviceIcon } from '../icons/DeviceIcon';
import { CodeBlock } from './CodeBlock';
import { Badge, KV, Section } from './ui';

const STATUS_COLOR: Record<NetInterface['status'], string> = {
  up: '#34d399',
  down: '#f87171',
  'err-disabled': '#f87171',
  'admin-down': '#94a3b8',
};

const isHost = (d: Device) => ['server', 'pc', 'laptop', 'printer'].includes(d.kind);

export function DevicePanel({ topo, device }: { topo: Topology; device: Device }) {
  const { t, lt } = useT();
  const [tab, setTab] = useState<'details' | 'config'>('details');
  const accent = DEVICE_ACCENT[device.kind];
  const vlan = topo.vlans.find((v) => v.id === device.vlan);

  /** Do czego podłączony jest dany interfejs (z listy łączy). */
  const peerOf = (ifaceName: string) => {
    const l = linksOf(topo, device.id).find((x) => linkEnds(x, device.id).self.iface === ifaceName);
    if (!l) return null;
    const p = linkEnds(l, device.id).peer;
    return `${getDevice(topo, p.device).hostname} ${p.iface}`;
  };

  const snippets = (device.configRefs ?? []).map((id) => configSnippets[id]).filter(Boolean);

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-start gap-3 border-b border-ink-700 p-4 pr-12">
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border bg-ink-800" style={{ borderColor: `${accent}88`, color: accent }}>
          <DeviceIcon kind={device.kind} size={28} />
        </div>
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold text-white">{device.hostname}</h2>
          <p className="text-sm text-slate-400">{lt(device.role)}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {device.os && <Badge>{device.os}</Badge>}
            {device.tags?.map((g) => (
              <Badge key={g.pl} color={accent}>
                {lt(g)}
              </Badge>
            ))}
            {vlan && <Badge color={vlan.color}>VLAN {vlan.id} · {lt(vlan.name)}</Badge>}
          </div>
        </div>
      </header>

      <div className="flex gap-1 border-b border-ink-700 px-3" role="tablist">
        {(['details', 'config'] as const).map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${tab === k ? 'border-accent text-white' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
          >
            {k === 'details' ? t('tabDetails') : t('tabConfig')}
          </button>
        ))}
      </div>

      <div className="scrollbar-thin flex-1 space-y-6 overflow-y-auto p-4">
        {tab === 'details' ? (
          <>
            {isHost(device) && <HostAddressing device={device} />}
            {device.loggedOnUser && <PcAdSection device={device} />}

            <Section title={t('interfaces')}>
              <ul className="space-y-2">
                {device.interfaces.map((i) => (
                  <li key={i.name} className="rounded-lg border border-ink-700 bg-ink-850 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[13px] font-semibold text-slate-100">{i.name}</span>
                      <span className="flex items-center gap-1.5 text-[11px]" style={{ color: STATUS_COLOR[i.status] }}>
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: STATUS_COLOR[i.status] }} />
                        {i.status}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <Badge>{i.mode}</Badge>
                      {i.accessVlan !== undefined && i.mode !== 'host' && <Badge color={topo.vlans.find((v) => v.id === i.accessVlan)?.color}>VLAN {i.accessVlan}</Badge>}
                      {i.allowedVlans && <Badge>allowed {i.allowedVlans.join(',')}</Badge>}
                      {i.nativeVlan && <Badge>native {i.nativeVlan}</Badge>}
                      {i.ip && <Badge color="#fbbf24">{i.ip.address}/{i.ip.prefix}</Badge>}
                      {i.nat && <Badge color="#f472b6">nat {i.nat}</Badge>}
                      {i.helperAddress && <Badge color="#fbbf24">helper {i.helperAddress}</Badge>}
                      {i.aclIn && <Badge color="#fb7185">ACL in {i.aclIn}</Badge>}
                    </div>
                    <div className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 text-[11.5px]">
                      <span className="text-slate-500">MAC</span>
                      <span className="font-mono text-slate-300">{i.mac}</span>
                      {peerOf(i.name) && (
                        <>
                          <span className="text-slate-500">{t('connectedTo')}</span>
                          <span className="font-mono text-slate-300">{peerOf(i.name)}</span>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </Section>

            {device.services && device.services.length > 0 && (
              <Section title={t('services')}>
                <ul className="divide-y divide-ink-700 overflow-hidden rounded-lg border border-ink-700">
                  {device.services.map((s) => (
                    <li key={s.name} className="flex items-start gap-3 bg-ink-850 px-3 py-2">
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${s.running ? 'bg-emerald-400' : 'bg-red-400'}`} />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm text-slate-200">{s.name}</div>
                        {s.description && <div className="text-xs text-slate-500">{lt(s.description)}</div>}
                      </div>
                      {s.port > 0 && <span className="font-mono text-xs text-amber-300">{s.transport} {s.port}</span>}
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {device.id === 'DC01' && <AdSummary />}
          </>
        ) : snippets.length ? (
          snippets.map((s) => (
            <Section key={s.id} title={lt(s.title)}>
              {s.description && <p className="text-sm text-slate-400">{lt(s.description)}</p>}
              <CodeBlock snippet={s} />
            </Section>
          ))
        ) : (
          <p className="text-sm text-slate-400">{t('noConfig')}</p>
        )}
      </div>
    </div>
  );
}

function HostAddressing({ device }: { device: Device }) {
  const { t } = useT();
  const nic = primaryIface(device);
  const ip = nic.ip;
  return (
    <Section title="IPv4">
      {ip ? (
        <KV
          rows={[
            [t('ipAddress'), <span key="ip" className={ip.source === 'apipa' ? 'text-amber-300' : 'text-amber-200'}>{ip.address}</span>],
            [t('mask'), `${prefixToMask(ip.prefix)} (/${ip.prefix})`],
            [t('gateway'), ip.gateway ?? '—'],
            [t('dns'), ip.dns?.join(', ') ?? '—'],
            [t('mac'), nic.mac],
            [t('addrSource'), ip.source.toUpperCase()],
          ]}
        />
      ) : (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{t('noAddress')} – 0.0.0.0</p>
      )}
    </Section>
  );
}

function AdSummary() {
  const { lt } = useT();
  const ad = activeDirectory;
  return (
    <Section title={`Active Directory · ${ad.domain}`}>
      <div className="space-y-3 text-sm">
        <div className="flex flex-wrap gap-1.5">
          {ad.ous.map((o) => (
            <Badge key={o} color="#818cf8">{o}</Badge>
          ))}
        </div>
        <ul className="space-y-1">
          {ad.groups.map((g) => (
            <li key={g.name} className="text-slate-300">
              <span className="font-mono text-emerald-300">{g.name}</span> <span className="text-slate-500">– {lt(g.description)}</span>
            </li>
          ))}
        </ul>
        <ul className="space-y-1">
          {ad.gpos.map((g) => (
            <li key={g.name} className="text-slate-300">
              <span className="font-mono text-sky-300">{g.name}</span> <span className="text-slate-500">– {g.settings.map(lt).join('; ')}</span>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}

/** Strona AD komputera: kto pracuje, w jakim dziale (OU), w jakich grupach i co z tego wynika. */
function PcAdSection({ device }: { device: Device }) {
  const { t } = useT();
  const diagnosing = useHelpdesk((s) => s.active && s.phase === 'diagnosing');
  const ad = activeDirectory;
  const u = findUser(ad, device.loggedOnUser!);
  if (!u) return null;
  if (diagnosing)
    return (
      <Section title={t('adSection')}>
        <p className="text-sm text-slate-400">{t('adHiddenInHelpdesk')}</p>
      </Section>
    );
  const groups = u.groups.filter((g) => g !== 'Domain Users');
  const folders = ad.shares.filter((s) => s.ntfs.some((n) => u.groups.includes(n.principal)));
  const gpos = [...new Set([...gposFor(ad, u.ou), ...gposFor(ad, 'OU=Komputery')])];
  return (
    <Section title={t('adSection')}>
      <KV
        rows={[
          [t('adUser'), <span key="user" className="text-indigo-200">{u.displayName} <span className="font-mono text-slate-500">({'FIRMA\\'}{u.sam})</span></span>],
          [t('adDept'), <span key="dept" className="font-mono">{u.ou}</span>],
          [t('adGroups'), <span key="groups" className="font-mono text-emerald-300">{groups.join(', ')}</span>],
          [t('adFolders'), <span key="folders" className="font-mono">{folders.map((f) => `${f.driveLetter ?? ''} ${f.unc}`).join(', ') || '—'}</span>],
          ['GPO', <span key="gpo" className="font-mono text-sky-300">{gpos.join(', ')}</span>],
        ]}
      />
    </Section>
  );
}
