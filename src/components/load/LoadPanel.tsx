/**
 * Panel „Obciążenie i awarie”:
 *  • suwaki profili ruchu → kolory łączy na mapie,
 *  • automatyczne wykrycie wąskiego gardła z wyjaśnieniem i rekomendacją,
 *  • tryb awarii: klik w łącze/urządzenie na mapie = przecięcie/wyłączenie + lista skutków.
 */
import { AnimatePresence, motion } from 'framer-motion';
import { useMemo } from 'react';
import { clientGroups, loadProfiles } from '../../data/loadProfiles';
import { topology } from '../../data/topology';
import { computeLoad, findBottlenecks, loadColor } from '../../engine/load';
import { getDevice } from '../../engine/network';
import { reachability, type ServiceKey } from '../../engine/reachability';
import { useT } from '../../i18n/useT';
import { useSim } from '../../state/simStore';
import { useSimTopology } from '../../state/useSimTopology';

const SERVICE_LABEL: Record<ServiceKey, { pl: string; en: string }> = {
  gateway: { pl: 'Brama', en: 'Gateway' },
  dns: { pl: 'DNS / AD', en: 'DNS / AD' },
  files: { pl: 'Pliki FS01', en: 'Files FS01' },
  internet: { pl: 'Internet', en: 'Internet' },
};

export function LoadPanel() {
  const { t, lt } = useT();
  const sim = useSim();
  const topo = useSimTopology();

  const loads = useMemo(() => computeLoad(topo, loadProfiles, sim.levels), [topo, sim.levels]);
  const bottlenecks = useMemo(() => findBottlenecks(topo, loads, loadProfiles), [topo, loads]);
  const top = useMemo(() => [...loads.values()].filter((l) => l.link.status === 'up').sort((a, b) => b.utilization - a.utilization).slice(0, 4), [loads]);
  const reach = useMemo(
    () => (sim.faults.length ? reachability(topology, topo, clientGroups.all.map((c) => c.device)) : []),
    [sim.faults, topo],
  );
  const name = (id: string) => getDevice(topo, id).hostname;
  const linkName = (id: string) => {
    const l = topo.links.find((x) => x.id === id)!;
    return `${name(l.a.device)} ↔ ${name(l.b.device)}`;
  };

  return (
    <AnimatePresence>
      {sim.loadPanelOpen && (
        <motion.section
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 40, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
          className="scrollbar-thin absolute inset-x-3 bottom-3 z-20 mx-auto max-h-[60%] max-w-[680px] overflow-y-auto rounded-2xl border border-ink-600 bg-ink-900/95 shadow-2xl shadow-black/40 backdrop-blur-md lg:static lg:m-3 lg:mr-0 lg:max-h-none lg:w-[360px] lg:max-w-none lg:shrink-0 lg:self-stretch"
        >
          <div className="space-y-5 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-white">{t('loadTitle')}</h2>
                <p className="text-xs text-slate-500">{t('loadSubtitle')}</p>
              </div>
              <button className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-ink-700 hover:text-white" onClick={() => sim.setLoadPanelOpen(false)} aria-label={t('close')}>
                <svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 3l8 8M11 3l-8 8" /></svg>
              </button>
            </div>

            {/* Suwaki */}
            <div className="space-y-3">
              {loadProfiles.map((p) => (
                <label key={p.id} className="block">
                  <div className="mb-1 flex items-baseline justify-between text-xs">
                    <span className="text-slate-300">{lt(p.label)}</span>
                    <span className="font-mono text-slate-400">
                      {sim.levels[p.id]} {lt(p.unit)}
                    </span>
                  </div>
                  <input
                    type="range"
                    className="slider w-full"
                    min={p.min}
                    max={p.max}
                    step={p.step}
                    value={sim.levels[p.id]}
                    onChange={(e) => sim.setLevel(p.id, Number(e.target.value))}
                  />
                </label>
              ))}
              <button className="text-xs text-slate-400 underline-offset-2 hover:text-white hover:underline" onClick={sim.resetLevels}>
                {t('resetLoad')}
              </button>
            </div>

            {/* Najbardziej obciążone łącza */}
            <div>
              <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{t('topLinks')}</h3>
              <ul className="space-y-1.5">
                {top.map((l) => (
                  <li key={l.link.id} className="text-xs">
                    <div className="mb-0.5 flex justify-between text-slate-300">
                      <span>{linkName(l.link.id)}</span>
                      <span className="font-mono" style={{ color: loadColor(l.utilization) }}>{Math.round(l.utilization * 100)}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-ink-700">
                      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.min(100, l.utilization * 100)}%`, background: loadColor(l.utilization) }} />
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            {/* Wąskie gardła */}
            <div>
              <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{t('bottlenecks')}</h3>
              {bottlenecks.length === 0 ? (
                <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">{t('noBottleneck')}</p>
              ) : (
                <ul className="space-y-2">
                  {bottlenecks.map((b) => (
                    <li key={b.load.link.id + b.dir} className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs">
                      <div className="font-semibold text-red-200">
                        {linkName(b.load.link.id)} · {Math.round(b.load.utilization * 100)}%
                      </div>
                      <div className="mt-0.5 text-red-300/80">
                        {lt(b.directionLabel)}: {Math.round(b.load.mbps[b.dir])} / {b.load.capacity[b.dir]} Mb/s
                      </div>
                      <p className="mt-2 text-slate-300">
                        {t('mainCause')}: <span className="font-semibold text-white">{lt(b.cause.label)}</span> ({Math.round(b.causeMbps)} Mb/s)
                      </p>
                      <p className="mt-1.5 text-slate-400">
                        <span className="font-semibold text-slate-300">{t('recommendation')}:</span> {lt(b.cause.recommendation)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Tryb awarii */}
            <div className="space-y-2 border-t border-ink-700 pt-4">
              <label className="flex cursor-pointer items-center justify-between gap-3">
                <span>
                  <span className="block text-sm font-semibold text-white">{t('failureMode')}</span>
                  <span className="block text-xs text-slate-500">{t('failureHint')}</span>
                </span>
                <input type="checkbox" className="peer sr-only" checked={sim.failureMode} onChange={(e) => sim.setFailureMode(e.target.checked)} />
                <span className="relative h-6 w-11 shrink-0 rounded-full bg-ink-600 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-red-500 peer-checked:after:translate-x-5 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-accent" />
              </label>

              {sim.faults.length > 0 && (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {sim.faults.map((f, i) => (
                      <span key={i} className="rounded-md border border-red-500/40 bg-red-500/10 px-1.5 py-0.5 font-mono text-[11px] text-red-300">
                        {f.type === 'linkDown' ? `✕ ${linkName(f.link)}` : f.type === 'deviceDown' ? `⏻ ${name(f.device)}` : f.type}
                      </span>
                    ))}
                    <button className="text-[11px] text-slate-400 hover:text-white" onClick={sim.clearFaults}>
                      {t('repairAll')}
                    </button>
                  </div>
                  <ul className="space-y-2">
                    {reach.map((h) => {
                      const broken = h.services.filter((s) => !s.ok);
                      return (
                        <li key={h.device} className={`rounded-lg border p-2.5 text-xs ${broken.length ? 'border-red-500/30 bg-ink-850' : 'border-ink-700 bg-ink-850'}`}>
                          <div className="mb-1 flex items-center justify-between">
                            <span className="font-semibold text-slate-200">{name(h.device)}</span>
                            <span className="flex gap-1">
                              {h.services.map((s) => (
                                <span
                                  key={s.key}
                                  title={lt(SERVICE_LABEL[s.key])}
                                  className={`rounded px-1 py-px text-[10px] ${s.ok ? 'bg-emerald-500/15 text-emerald-300' : s.degraded ? 'bg-amber-500/15 text-amber-300' : 'bg-red-500/15 text-red-300'}`}
                                >
                                  {lt(SERVICE_LABEL[s.key])}
                                </span>
                              ))}
                            </span>
                          </div>
                          {broken.map((s) => (
                            <p key={s.key} className="text-slate-400">
                              <span className={s.degraded ? 'text-amber-300' : 'text-red-300'}>{lt(SERVICE_LABEL[s.key])}:</span> {lt(s.reason)}
                            </p>
                          ))}
                          {broken.length === 0 && <p className="text-emerald-400/80">{t('allOk')}</p>}
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </div>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
