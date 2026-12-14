/**
 * Stan odtwarzacza scenariuszy.
 *  • stepIndex – krok aktualnie pokazywany, stepDone – czy jego animacja się skończyła,
 *  • playing   – automatyczne przechodzenie do kolejnych kroków,
 *  • frozen    – animacja zatrzymana w połowie (przycisk Pauza),
 *  • runToken  – rośnie przy każdym (ponownym) uruchomieniu kroku; sygnał dla animatora.
 */
import { create } from 'zustand';
import { scenarios } from '../data/scenarios';
import type { Packet, Scenario } from '../types';

interface ScenarioState {
  scenarioId: string | null;
  stepIndex: number;
  stepDone: boolean;
  playing: boolean;
  frozen: boolean;
  speed: number;
  runToken: number;
  /** Główny pakiet bieżącego kroku – do przycisku „Zbadaj pakiet”. */
  currentPacket: Packet | null;
  setInlineScenario: (s: Scenario | null) => void;
  setCurrentPacket: (p: Packet | null) => void;
  open: (id: string) => void;
  close: () => void;
  play: () => void;
  pause: () => void;
  /** Ręczne przejście (przyciski) – odtwarza jeden krok i zatrzymuje się. */
  goTo: (index: number) => void;
  /** Automatyczne przejście w trybie odtwarzania. */
  advance: () => void;
  markStepDone: () => void;
  setSpeed: (s: number) => void;
}

/** Scenariusz „w miejscu” (np. weryfikacja po naprawie zgłoszenia) – nie ma go na liście w data/scenarios.ts. */
let inline: Scenario | null = null;

export const getScenario = (id: string | null): Scenario | undefined =>
  scenarios.find((s) => s.id === id) ?? (inline && inline.id === id ? inline : undefined);

export const useScenario = create<ScenarioState>((set, get) => ({
  scenarioId: null,
  stepIndex: 0,
  stepDone: false,
  playing: false,
  frozen: false,
  speed: 1,
  runToken: 0,
  currentPacket: null,
  setInlineScenario: (s) => {
    inline = s;
  },
  setCurrentPacket: (currentPacket) => set({ currentPacket }),
  open: (id) => set((s) => ({ scenarioId: id, stepIndex: 0, stepDone: false, playing: true, frozen: false, runToken: s.runToken + 1 })),
  close: () => set({ scenarioId: null, playing: false, frozen: false, stepIndex: 0, stepDone: false }),
  play: () => {
    const { stepDone, stepIndex, scenarioId } = get();
    const sc = getScenario(scenarioId);
    if (!sc) return;
    if (stepDone && stepIndex >= sc.steps.length - 1) {
      // Koniec scenariusza – „Odtwórz” zaczyna od początku
      set((s) => ({ stepIndex: 0, stepDone: false, playing: true, frozen: false, runToken: s.runToken + 1 }));
    } else if (stepDone) {
      set((s) => ({ stepIndex: s.stepIndex + 1, stepDone: false, playing: true, frozen: false, runToken: s.runToken + 1 }));
    } else {
      set({ playing: true, frozen: false });
    }
  },
  pause: () => set({ playing: false, frozen: true }),
  goTo: (index) => {
    const sc = getScenario(get().scenarioId);
    if (!sc) return;
    const i = Math.max(0, Math.min(index, sc.steps.length - 1));
    set((s) => ({ stepIndex: i, stepDone: false, playing: false, frozen: false, runToken: s.runToken + 1 }));
  },
  advance: () => {
    const sc = getScenario(get().scenarioId);
    if (!sc) return;
    if (get().stepIndex >= sc.steps.length - 1) {
      set({ playing: false });
      return;
    }
    set((s) => ({ stepIndex: s.stepIndex + 1, stepDone: false, runToken: s.runToken + 1 }));
  },
  markStepDone: () => set({ stepDone: true }),
  setSpeed: (speed) => set({ speed }),
}));
