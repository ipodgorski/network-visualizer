/** Tabela translacji PAT na R1 – budowana z kroków scenariusza, które już przeszły przez NAT. */
import { useMemo } from 'react';
import { topology } from '../../data/topology';
import { buildStepPackets } from '../../engine/packetBuilder';
import { useT } from '../../i18n/useT';
import type { NatEntry, Scenario } from '../../types';

export function NatTable({ scenario, upTo }: { scenario: Scenario; upTo: number }) {
  const { t } = useT();
  const entries = useMemo(() => {
    const map = new Map<string, NatEntry>();
    scenario.steps.slice(0, upTo + 1).forEach((st) => {
      const nat = buildStepPackets(topology, st)[0]?.nat;
      if (nat) map.set(`${nat.proto}|${nat.insideLocal}|${nat.outsideGlobal}`, nat);
    });
    return [...map.values()];
  }, [scenario, upTo]);

  if (entries.length === 0) return null;
  return (
    <div className="mt-3 overflow-x-auto rounded-lg border border-pink-500/30 bg-ink-950">
      <div className="border-b border-ink-700 px-3 py-1.5 font-mono text-[10.5px] text-pink-300">{t('natTable')}</div>
      <table className="w-full font-mono text-[10.5px] text-slate-300">
        <thead className="text-slate-500">
          <tr>
            {['Pro', 'Inside global', 'Inside local', 'Outside global'].map((h) => (
              <th key={h} className="px-2 py-1 text-left font-normal">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {entries.map((e) => (
            <tr key={e.insideLocal + e.outsideGlobal} className="border-t border-ink-800">
              <td className="px-2 py-1">{e.proto}</td>
              <td className="px-2 py-1 text-pink-200">{e.insideGlobal}</td>
              <td className="px-2 py-1">{e.insideLocal}</td>
              <td className="px-2 py-1">{e.outsideGlobal}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
