import { AnimatePresence, motion } from 'framer-motion';
import { TopBar } from './components/layout/TopBar';
import { NetworkMap } from './components/map/NetworkMap';
import { SidePanel } from './components/panels/SidePanel';
import { ScenarioPlayer } from './components/scenarios/ScenarioPlayer';
import { LoadPanel } from './components/load/LoadPanel';
import { useSim } from './state/simStore';
import { useT } from './i18n/useT';
import { useScenario } from './state/scenarioStore';
import { useUi } from './state/uiStore';

export default function App() {
  const { t } = useT();
  const selection = useUi((s) => s.selection);
  const scenarioId = useScenario((s) => s.scenarioId);
  const loadOpen = useSim((s) => s.loadPanelOpen);

  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <main className="relative flex min-h-0 flex-1">
        <ScenarioPlayer />
        <LoadPanel />
        <div className="relative min-w-0 flex-1">
        <NetworkMap />
        <AnimatePresence>
          {!selection && !scenarioId && !loadOpen && (
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ delay: 0.6 }}
              className="pointer-events-none absolute inset-x-3 bottom-4 mx-auto w-fit max-w-[calc(100%-1.5rem)] rounded-full border border-ink-600 bg-ink-900/80 px-4 py-2 text-center text-xs text-slate-400 backdrop-blur"
            >
              {t('hint')}
            </motion.p>
          )}
        </AnimatePresence>
        </div>
        <SidePanel />
      </main>
    </div>
  );
}
