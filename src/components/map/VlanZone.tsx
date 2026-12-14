import type { Topology, Vlan } from '../../types';
import { useT } from '../../i18n/useT';
import { zoneBounds } from './geometry';

/** Kolorowa strefa w tle mapy, oznaczająca VLAN i jego podsieć. */
export function VlanZone({ topo, vlan, padTop }: { topo: Topology; vlan: Vlan; padTop?: number }) {
  const { lt } = useT();
  const b = zoneBounds(topo, vlan, padTop);
  if (!b) return null;
  return (
    <g>
      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={22} fill={vlan.color} fillOpacity={0.055} stroke={vlan.color} strokeOpacity={0.35} strokeDasharray="6 6" />
      <text x={b.x + 16} y={b.y + 22} fill={vlan.color} fontSize={12} fontWeight={600} letterSpacing={0.4} stroke="#060a13" strokeWidth={4} strokeLinejoin="round" paintOrder="stroke">
        VLAN {vlan.id} · {lt(vlan.name)}
      </text>
      <text x={b.x + 16} y={b.y + 38} fill={vlan.color} fillOpacity={0.65} fontSize={11} fontFamily="var(--font-mono)" stroke="#060a13" strokeWidth={4} strokeLinejoin="round" paintOrder="stroke">
        {vlan.subnet}
      </text>
    </g>
  );
}
