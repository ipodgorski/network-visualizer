/** Panel łącza: końce, przepustowość, typ (access/trunk/routed) i VLAN-y na trunku. */
import { getDevice, getIface } from '../../engine/network';
import { linkKind } from '../../engine/routing';
import { useT } from '../../i18n/useT';
import type { Link, Topology } from '../../types';
import { Badge, KV, Section } from './ui';
import { computeLoad, loadColor } from '../../engine/load';
import { loadProfiles } from '../../data/loadProfiles';
import { useSim } from '../../state/simStore';

export function LinkPanel({ topo, link }: { topo: Topology; link: Link }) {
  const { t } = useT();
  const kind = linkKind(topo, link);
  const a = getDevice(topo, link.a.device);
  const b = getDevice(topo, link.b.device);
  const ia = getIface(a, link.a.iface);
  const bw = link.bandwidthMbps;
  const fmt = (n: number) => (n >= 1000 ? `${n / 1000} Gb/s` : `${n} Mb/s`);
  const levels = useSim((s) => s.levels);
  const load = computeLoad(topo, loadProfiles, levels).get(link.id)!;

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-ink-700 p-4 pr-12">
        <p className="text-xs uppercase tracking-wider text-slate-500">{t('link')}</p>
        <h2 className="text-lg font-semibold text-white">
          {a.hostname} ↔ {b.hostname}
        </h2>
      </header>
      <div className="scrollbar-thin flex-1 space-y-6 overflow-y-auto p-4">
        <Section title={t('endpoints')}>
          <KV
            rows={[
              [a.hostname, link.a.iface],
              [b.hostname, link.b.iface],
            ]}
          />
        </Section>
        <Section title={t('bandwidth')}>
          <KV
            rows={[
              [t('bandwidth'), typeof bw === 'object' ? `${fmt(bw.down)} ${t('download')} / ${fmt(bw.up)} ${t('upload')}` : fmt(bw)],
              [t('medium'), link.medium],
              [t('status'), link.status],
              [t('linkType'), kind.kind === 'trunk' ? t('trunkLink') : kind.kind === 'access' ? `${t('accessLink')} – VLAN ${kind.vlan}` : t('routedLink')],
            ]}
          />
        </Section>
        <Section title={t('currentLoad')}>
          {(['ab', 'ba'] as const).map((d) => {
            const u = load.mbps[d] / load.capacity[d];
            return (
              <div key={d} className="text-xs">
                <div className="mb-0.5 flex justify-between text-slate-300">
                  <span>
                    {d === 'ab' ? a.hostname : b.hostname} → {d === 'ab' ? b.hostname : a.hostname}
                  </span>
                  <span className="font-mono" style={{ color: loadColor(u) }}>
                    {load.mbps[d].toFixed(1)} / {load.capacity[d]} Mb/s
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-ink-700">
                  <div className="h-full rounded-full" style={{ width: `${Math.min(100, u * 100)}%`, background: loadColor(u) }} />
                </div>
              </div>
            );
          })}
        </Section>
        {kind.kind === 'trunk' && (
          <Section title={t('vlansOnTrunk')}>
            <div className="flex flex-wrap gap-1.5">
              {kind.allowed.map((v) => {
                const vl = topo.vlans.find((x) => x.id === v);
                return (
                  <Badge key={v} color={vl?.color}>
                    VLAN {v}
                  </Badge>
                );
              })}
              {ia.nativeVlan && <Badge>{t('nativeVlan')} {ia.nativeVlan}</Badge>}
            </div>
            <p className="text-xs leading-relaxed text-slate-500">
              {t('nativeVlan')} {ia.nativeVlan}: {t('nativeVlanNote')}
            </p>
          </Section>
        )}
      </div>
    </div>
  );
}
