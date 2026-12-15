import type { Topology, Vlan } from '../../types';
import { useT } from '../../i18n/useT';
import { zoneBounds, zoneLabelAtBottom } from './geometry';

interface Props {
  topo: Topology;
  vlan: Vlan;
  padTop?: number;
  portrait?: boolean;
  /** Tło strefy rysujemy pod łączami, a nazwę nad nimi – łącza przechodzą „pod” napisem. */
  part: 'area' | 'label';
}

/** Kolorowa strefa w tle mapy, oznaczająca VLAN i jego podsieć. */
export function VlanZone({ topo, vlan, padTop, portrait = false, part }: Props) {
  const { lt } = useT();
  const b = zoneBounds(topo, vlan, padTop, portrait);
  if (!b) return null;
  if (part === 'area') {
    return <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={22} fill={vlan.color} fillOpacity={0.055} stroke={vlan.color} strokeOpacity={0.35} strokeDasharray="6 6" />;
  }
  const label = `VLAN ${vlan.id} · ${lt(vlan.name)}`;
  const chipW = Math.max(label.length * 6.3, vlan.subnet.length * 6.7) + 14;
  // Nazwa stoi po stronie poszerzenia strefy (domyślnie z lewej)
  const right = vlan.zoneExtend?.side === 'right' && !portrait;
  const chipX = right ? b.x + b.w - 9 - chipW : b.x + 9;
  const tx = right ? b.x + b.w - 16 : b.x + 16;
  const anchor = right ? 'end' : 'start';
  // Nazwa u dołu strefy (strefy Wi-Fi na telefonie) albo u góry (wszystkie pozostałe)
  const top = zoneLabelAtBottom(vlan, portrait) ? b.y + b.h - 44 : b.y + 8;
  return (
    <g pointerEvents="none">
      <rect x={chipX} y={top} width={chipW} height={36} rx={8} fill="#080d19" />
      <rect x={chipX} y={top} width={chipW} height={36} rx={8} fill={vlan.color} fillOpacity={0.055} />
      <text x={tx} y={top + 14} textAnchor={anchor} fill={vlan.color} fontSize={12} fontWeight={600} letterSpacing={0.4} stroke="#060a13" strokeWidth={4} strokeLinejoin="round" paintOrder="stroke">
        {label}
      </text>
      <text x={tx} y={top + 30} textAnchor={anchor} fill={vlan.color} fillOpacity={0.65} fontSize={11} fontFamily="var(--font-mono)" stroke="#060a13" strokeWidth={4} strokeLinejoin="round" paintOrder="stroke">
        {vlan.subnet}
      </text>
    </g>
  );
}
