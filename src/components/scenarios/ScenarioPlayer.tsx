/**
 * Odtwarzacz scenariusza: Play / Pauza / Krok wstecz / Krok dalej / prędkość
 * oraz opis bieżącego kroku (źródło → cel, porty, protokół, wyjaśnienie, uproszczenia).
 */
import { AnimatePresence, motion } from 'framer-motion';
import { useT } from '../../i18n/useT';
import { getScenario, useScenario } from '../../state/scenarioStore';
import { PROTOCOL_COLORS, PROTOCOL_LABELS } from '../../styles/theme';
import type { Endpoint } from '../../types';
import { useUi } from '../../state/uiStore';
import { NatTable } from './NatTable';
import { useHelpdesk } from '../../state/helpdeskStore';

const SPEEDS = [0.5, 1, 2];
const fmt = (e: Endpoint) => (e.port !== undefined ? `${e.ip}:${e.port}` : e.ip);

export function ScenarioPlayer() {
  const { t, lt } = useT();
  const s = useScenario();
  const tech = useUi((u) => u.techDetails);
  const toggleTech = useUi((u) => u.toggleTechDetails);
  const scenario = getScenario(s.scenarioId);
  const inspect = useUi((u) => u.inspect);
  const verifying = useHelpdesk((h) => h.active && h.phase === 'verifying');
  const finishVerification = useHelpdesk((h) => h.finishVerification);

  return (
    <AnimatePresence>
      {scenario && (
        <motion.section
          key={scenario.id}
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 40, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
          className="absolute inset-x-3 bottom-3 z-20 mx-auto max-w-[680px] rounded-2xl border border-ink-600 bg-ink-900/92 shadow-2xl shadow-black/40 backdrop-blur-md lg:static lg:m-3 lg:mr-0 lg:w-[360px] lg:max-w-none lg:shrink-0 lg:self-start"
          aria-live="polite"
        >
          {renderInner()}
        </motion.section>
      )}
    </AnimatePresence>
  );

  function renderInner() {
    const sc = scenario!;
    const step = sc.steps[s.stepIndex];
    const color = PROTOCOL_COLORS[step.protocol];
    const atEnd = s.stepDone && s.stepIndex === sc.steps.length - 1;
    const btn = 'grid h-9 w-9 place-items-center rounded-lg text-slate-300 transition-colors hover:bg-ink-700 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent';

    return (
      <div className="p-4">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-white">{lt(sc.title)}</h2>
            <p className="text-xs text-slate-500">
              {t('step')} {s.stepIndex + 1} {t('of')} {sc.steps.length}
              {atEnd && <span className="ml-2 text-emerald-400">· {t('scenarioDone')}</span>}
            </p>
          </div>
          <button className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-ink-700 hover:text-white" onClick={verifying ? finishVerification : s.close} aria-label={t('close')}>
            <svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 3l8 8M11 3l-8 8" /></svg>
          </button>
        </div>

        {verifying && (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
            <span>{t('verifyingNote')}</span>
            <button className={`shrink-0 rounded-md px-2 py-1 font-semibold ${atEnd ? 'bg-emerald-400 text-ink-950' : 'border border-emerald-500/50'}`} onClick={finishVerification}>
              {t('showSummary')}
            </button>
          </div>
        )}

        {/* Pasek postępu – segmenty klikalne */}
        <div className="mb-3 flex gap-1">
          {sc.steps.map((st, i) => (
            <button
              key={st.id}
              onClick={() => s.goTo(i)}
              className="h-1.5 flex-1 rounded-full transition-colors"
              style={{ background: i < s.stepIndex || (i === s.stepIndex && s.stepDone) ? PROTOCOL_COLORS[st.protocol] : i === s.stepIndex ? `${PROTOCOL_COLORS[st.protocol]}88` : '#1a2540' }}
              aria-label={`${t('step')} ${i + 1}: ${lt(st.title)}`}
            />
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={step.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
            <h3 className="text-base font-semibold text-white">{lt(step.title)}</h3>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[11.5px]">
              <span className="rounded-md px-1.5 py-0.5 font-semibold" style={{ color, background: `${color}1f`, border: `1px solid ${color}55` }}>
                {PROTOCOL_LABELS[step.protocol]}
              </span>
              <span className="text-slate-300">{step.from}</span>
              <span className="text-slate-500">→</span>
              <span className="text-slate-300">{step.to}</span>
              {step.broadcast && <span className="rounded-md border border-amber-500/40 px-1.5 py-0.5 text-amber-300">{t('broadcast')}</span>}
            </div>
            {/* Najpierw prosto, szczegóły techniczne po rozwinięciu */}
            <p className="mt-2.5 max-h-32 overflow-y-auto text-[15px] leading-relaxed text-slate-200 scrollbar-thin md:max-h-none">{lt(step.simple ?? step.explanation)}</p>
            {step.simple && (
              <button onClick={toggleTech} aria-expanded={tech} className="mt-2 flex items-center gap-1 text-xs font-medium text-sky-300 hover:text-sky-200">
                <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" style={{ transform: tech ? 'rotate(90deg)' : undefined, transition: 'transform 150ms' }}><path d="M3 1.5 7.5 5 3 8.5z" /></svg>
                {t('techDetails')}
              </button>
            )}
            {(tech || !step.simple) && (
              <div className={step.simple ? 'mt-2 rounded-lg border border-ink-700 bg-ink-850/60 p-2.5' : 'mt-1'}>
                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                  <span className="rounded-md border border-ink-600 px-1.5 py-0.5 text-slate-400">{step.transport}</span>
                  <span className="text-slate-200">{fmt(step.src)}</span>
                  <span className="text-slate-500">→</span>
                  <span className="text-slate-200">{fmt(step.dst)}</span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-slate-500">{lt(step.app.summary)}</p>
                {step.simple && <p className="mt-2 max-h-28 overflow-y-auto text-[13px] leading-relaxed text-slate-400 scrollbar-thin md:max-h-none">{lt(step.explanation)}</p>}
                {step.simplification && (
                  <p className="mt-2 rounded-lg border border-ink-600 bg-ink-850 px-2.5 py-1.5 text-xs text-slate-400">
                    <span className="font-semibold text-slate-300">{t('simplification')}:</span> {lt(step.simplification)}
                  </p>
                )}
              </div>
            )}
            <NatTable scenario={sc} upTo={s.stepDone ? s.stepIndex : s.stepIndex - 1} />
          </motion.div>
        </AnimatePresence>

        <div className="mt-3 flex items-center justify-between gap-2 border-t border-ink-700 pt-3">
          <div className="flex items-center gap-1">
            <button className={btn} onClick={() => s.goTo(s.stepIndex - 1)} disabled={s.stepIndex === 0} aria-label={t('stepBack')} title={t('stepBack')}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M4 3h1.6v10H4zM13 3.5v9L6.5 8z" /></svg>
            </button>
            {s.playing ? (
              <button className="grid h-10 w-10 place-items-center rounded-full bg-accent text-ink-950 transition-transform hover:scale-105" onClick={s.pause} aria-label={t('pause')} title={t('pause')}>
                <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M4 3h3v10H4zM9 3h3v10H9z" /></svg>
              </button>
            ) : (
              <button className="grid h-10 w-10 place-items-center rounded-full bg-accent text-ink-950 transition-transform hover:scale-105" onClick={s.play} aria-label={atEnd ? t('replay') : t('play')} title={atEnd ? t('replay') : t('play')}>
                {atEnd ? (
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 8a5 5 0 1 0 1.5-3.6M3 2.5v2.5h2.5" /></svg>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M4.5 2.5v11L13 8z" /></svg>
                )}
              </button>
            )}
            <button className={btn} onClick={() => s.goTo(s.stepIndex + 1)} disabled={s.stepIndex >= sc.steps.length - 1} aria-label={t('stepForward')} title={t('stepForward')}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M10.4 3H12v10h-1.6zM3 3.5v9L9.5 8z" /></svg>
            </button>
          </div>
          <button
            className="whitespace-nowrap rounded-lg border border-ink-600 px-2.5 py-1.5 text-xs text-slate-300 transition-colors hover:border-accent hover:text-white disabled:opacity-40"
            disabled={!s.currentPacket}
            onClick={() => {
              if (!s.currentPacket) return;
              if (s.playing) s.pause();
              inspect(s.currentPacket, s.currentPacket.blockedAt ? s.currentPacket.hops.length - 1 : 0);
            }}
          >
            {t('inspectPacket')}
          </button>
          <label className="flex items-center gap-2 text-xs text-slate-400" title={t('speed')}>
            <span className="sr-only">{t('speed')}</span>
            <div className="flex overflow-hidden rounded-lg border border-ink-600">
              {SPEEDS.map((v) => (
                <button key={v} onClick={() => s.setSpeed(v)} className={`px-2 py-1 font-mono text-[11px] transition-colors ${s.speed === v ? 'bg-ink-600 text-white' : 'text-slate-400 hover:text-white'}`}>
                  {v}×
                </button>
              ))}
            </div>
          </label>
        </div>
      </div>
    );
  }
}
