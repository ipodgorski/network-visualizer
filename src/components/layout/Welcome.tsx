/**
 * Ekran powitalny: w kilka sekund mówi, co to za aplikacja, i daje dwie drogi –
 * obejrzeć sieć albo zacząć dzień na Help Desku. Pokazuje się przy pierwszej wizycie.
 */
import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Check, Headset, Network, Play, X } from 'lucide-react';
import { tickets } from '../../data/tickets';
import { useT } from '../../i18n/useT';
import { welcomeTxt } from '../../i18n/ui/welcome';
import { useHelpdesk } from '../../state/helpdeskStore';
import { useScenario } from '../../state/scenarioStore';
import { useUi } from '../../state/uiStore';

const CATEGORIES = new Set(tickets.map((t) => t.category)).size;

export function Welcome() {
  const { lang } = useT();
  const x = welcomeTxt[lang];
  const open = useUi((s) => s.welcomeOpen);
  const close = () => useUi.getState().setWelcomeOpen(false);
  // Wejście w Help Desk, scenariusz albo okno AD z górnego paska też zamyka powitanie
  const hdActive = useHelpdesk((s) => s.active);
  const playing = useScenario((s) => !!s.scenarioId);
  const adOpen = useUi((s) => s.adOpen);
  const busy = hdActive || playing || adOpen;
  useEffect(() => {
    if (busy && useUi.getState().welcomeOpen) useUi.getState().setWelcomeOpen(false);
  }, [busy]);

  const showMap = () => close();
  const demo = () => {
    close();
    useScenario.getState().open('domain-logon');
  };
  const helpdesk = () => {
    close();
    useUi.getState().select(null);
    useUi.getState().setLegendOpen(false);
    useHelpdesk.getState().enter();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="welcome"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="scrollbar-thin absolute inset-0 z-40 overflow-y-auto bg-ink-950/75 backdrop-blur-sm"
          onClick={close}
        >
          <div className="flex min-h-full items-center justify-center p-3 sm:p-6">
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-labelledby="welcome-title"
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 8, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 28 }}
            className="relative w-full max-w-4xl rounded-2xl border border-ink-600 bg-ink-900/95 p-5 shadow-2xl shadow-black/60 sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <button onClick={close} aria-label={x.close} className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-ink-700 hover:text-white">
              <X size={16} />
            </button>

            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sky-300/80">{x.eyebrow}</p>
            <h2 id="welcome-title" className="mt-2 text-2xl font-semibold leading-tight text-white sm:text-3xl">
              {x.title}
            </h2>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-300 sm:text-base">{x.lead}</p>

            <div className="mt-6 grid gap-4 md:grid-cols-2">
              <article className="flex flex-col rounded-xl border border-sky-400/25 bg-sky-400/[0.04] p-4 sm:p-5">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl border border-sky-400/30 bg-sky-400/10 text-sky-300">
                    <Network size={20} />
                  </span>
                  <h3 className="text-lg font-semibold text-white">{x.mapTitle}</h3>
                </div>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-slate-300">{x.mapText}</p>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button onClick={showMap} className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-ink-950 transition-colors hover:bg-sky-400">
                    {x.mapGo}
                    <ArrowRight size={16} />
                  </button>
                  <button onClick={demo} className="inline-flex items-center gap-2 rounded-lg border border-sky-400/40 px-3 py-2 text-sm font-medium text-sky-200 transition-colors hover:bg-sky-400/10">
                    <Play size={14} />
                    {x.mapDemo}
                  </button>
                </div>
              </article>

              <article className="flex flex-col rounded-xl border border-emerald-400/25 bg-emerald-400/[0.04] p-4 sm:p-5">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl border border-emerald-400/30 bg-emerald-400/10 text-emerald-300">
                    <Headset size={20} />
                  </span>
                  <h3 className="text-lg font-semibold text-white">{x.hdTitle}</h3>
                </div>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-slate-300">{x.hdText(tickets.length)}</p>
                <div className="mt-4">
                  <button onClick={helpdesk} className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-ink-950 transition-colors hover:bg-emerald-400">
                    {x.hdGo}
                    <ArrowRight size={16} />
                  </button>
                </div>
              </article>
            </div>

            <ul className="mt-6 grid gap-2 text-sm text-slate-300 sm:grid-cols-2 lg:grid-cols-4">
              {x.facts(tickets.length, CATEGORIES).map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <Check size={16} className="mt-0.5 shrink-0 text-emerald-400" />
                  {f}
                </li>
              ))}
            </ul>
            <p className="mt-5 text-xs text-slate-500">{x.reopen}</p>
          </motion.section>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
