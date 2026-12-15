/** Rozwijana lista scenariuszy w górnym pasku. */
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { scenarios } from '../../data/scenarios';
import { useT } from '../../i18n/useT';
import { useScenario } from '../../state/scenarioStore';
import { useUi } from '../../state/uiStore';
import { useSim } from '../../state/simStore';
import { useHelpdesk } from '../../state/helpdeskStore';

export function ScenarioPicker() {
  const { t, lt } = useT();
  const [open, setOpen] = useState(false);
  const openScenario = useScenario((s) => s.open);
  const current = useScenario((s) => s.scenarioId);
  const select = useUi((s) => s.select);
  const setLegendOpen = useUi((s) => s.setLegendOpen);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        title={t('scenarios')}
        className="flex items-center gap-2 rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-ink-950 shadow-lg shadow-sky-500/20 transition-transform hover:scale-[1.03]"
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><path d="M4.5 2.5v11L13 8z" /></svg>
        <span className="max-[440px]:sr-only">{t('scenarios')}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 z-30 mt-2 max-h-[min(72vh,620px)] w-[min(360px,calc(100vw-1.5rem))] space-y-1 overflow-y-auto scrollbar-thin rounded-xl border border-ink-600 bg-ink-900/95 p-1.5 shadow-2xl backdrop-blur-md"
          >
            {scenarios.map((sc) => (
              <li key={sc.id}>
                <button
                  className={`w-full rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-ink-700 ${current === sc.id ? 'bg-ink-800' : ''}`}
                  onClick={() => {
                    useSim.getState().setLoadPanelOpen(false);
                    useHelpdesk.getState().exit();
                    openScenario(sc.id);
                    select(null);
                    setLegendOpen(false); // legenda nie zasłania mapy podczas scenariusza
                    setOpen(false);
                  }}
                >
                  <div className="text-sm font-medium text-white">{lt(sc.title)}</div>
                  <div className="mt-0.5 line-clamp-2 text-xs text-slate-400">{lt(sc.summary)}</div>
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
