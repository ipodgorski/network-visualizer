import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { AboutModal } from './components/layout/AboutModal';
import { AdPanel } from './components/layout/AdPanel';
import { TopBar } from './components/layout/TopBar';
import { NetworkMap } from './components/map/NetworkMap';
import { SidePanel } from './components/panels/SidePanel';
import { ScenarioPlayer } from './components/scenarios/ScenarioPlayer';
import { LoadPanel } from './components/load/LoadPanel';
import { useSim } from './state/simStore';
import { HelpdeskPanel } from './components/helpdesk/HelpdeskPanel';
import { Terminal } from './components/helpdesk/Terminal';
import { ConsoleTabs } from './components/helpdesk/AducConsole';
import { SummaryModal } from './components/helpdesk/SummaryModal';
import { DaySummary, InterruptCall, ShiftTicker, StatsModal } from './components/helpdesk/ShiftUi';
import { TutorialCoach } from './components/helpdesk/Tutorial';
import { useHelpdesk } from './state/helpdeskStore';
import { useT } from './i18n/useT';
import { useScenario } from './state/scenarioStore';
import { useUi } from './state/uiStore';

export default function App() {
  const { t } = useT();
  const selection = useUi((s) => s.selection);
  const scenarioId = useScenario((s) => s.scenarioId);
  const loadOpen = useSim((s) => s.loadPanelOpen);
  const hdActive = useHelpdesk((s) => s.active);
  const diagnosing = useHelpdesk((s) => s.active && s.phase === 'diagnosing');

  return (
    // reducedMotion="user": framer-motion respektuje prefers-reduced-motion (pakiety SVG obsługuje useReducedMotion)
    <MotionConfig reducedMotion="user">
    <div className="flex h-full flex-col">
      <TopBar />
      <main className="relative flex min-h-0 flex-1">
        <ScenarioPlayer />
        <LoadPanel />
        <HelpdeskPanel />
        <div className="flex min-w-0 flex-1 flex-col">
        <div className="relative min-h-0 flex-1">
        <NetworkMap />
        <AnimatePresence>
          {!selection && !scenarioId && !loadOpen && !hdActive && (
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
        {diagnosing && (
          <div className="h-[48%] min-h-[220px] shrink-0 px-3 pb-3 lg:h-[46%] lg:pl-3 lg:pr-0">
            <ConsoleTabs>
              <Terminal />
            </ConsoleTabs>
          </div>
        )}
        </div>
        <SidePanel />
        <SummaryModal />
        <DaySummary />
        <StatsModal />
        <ShiftTicker />
        <InterruptCall />
        <TutorialCoach />
        <AboutModal />
        <AdPanel />
      </main>
    </div>
    </MotionConfig>
  );
}
