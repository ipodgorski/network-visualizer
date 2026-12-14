/**
 * Bieżący stan sieci widziany przez UI:
 * topologia + awarie (ręczne z trybu awarii) + stan scenariusza (initialFaults i skutki wykonanych kroków).
 */
import { useMemo } from 'react';
import { topology } from '../data/topology';
import { deriveTopology } from '../engine/network';
import type { Fault, SideEffect, Topology } from '../types';
import { getScenario, useScenario } from './scenarioStore';
import { useSim } from './simStore';

export function useSimTopology(): Topology {
  const scenarioId = useScenario((s) => s.scenarioId);
  const stepIndex = useScenario((s) => s.stepIndex);
  const stepDone = useScenario((s) => s.stepDone);
  const simFaults = useSim((s) => s.faults);

  return useMemo(() => {
    const sc = getScenario(scenarioId);
    const faults: Fault[] = [...simFaults, ...(sc?.initialFaults ?? [])];
    let effects: SideEffect[] = [];
    if (sc) {
      const lastApplied = stepDone ? stepIndex : stepIndex - 1;
      effects = sc.steps.slice(0, lastApplied + 1).flatMap((s) => s.sideEffects ?? []);
    }
    if (faults.length === 0 && effects.length === 0) return topology;
    return deriveTopology(topology, faults, effects);
  }, [scenarioId, stepIndex, stepDone, simFaults]);
}
