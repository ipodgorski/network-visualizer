/** Bieżący stan sieci widziany przez UI: topologia + awarie + skutki wykonanych kroków scenariusza. */
import { useMemo } from 'react';
import { topology } from '../data/topology';
import { deriveTopology } from '../engine/network';
import type { SideEffect, Topology } from '../types';
import { getScenario, useScenario } from './scenarioStore';

export function useSimTopology(): Topology {
  const scenarioId = useScenario((s) => s.scenarioId);
  const stepIndex = useScenario((s) => s.stepIndex);
  const stepDone = useScenario((s) => s.stepDone);

  return useMemo(() => {
    const sc = getScenario(scenarioId);
    if (!sc) return topology;
    const lastApplied = stepDone ? stepIndex : stepIndex - 1;
    const effects: SideEffect[] = sc.steps.slice(0, lastApplied + 1).flatMap((s) => s.sideEffects ?? []);
    return deriveTopology(topology, sc.initialFaults, effects);
  }, [scenarioId, stepIndex, stepDone]);
}
