import { memo } from 'react';
import type { Link, Topology } from '../../types';
import { bandwidthLabel, linkLabelPoint, linkPathD } from './geometry';
import { linkKind } from '../../engine/routing';
import { loadColor } from '../../engine/load';

interface Props {
  topo: Topology;
  link: Link;
  selected: boolean;
  dimmed: boolean;
  /** Wykorzystanie łącza 0..1+ (tryb obciążenia) – undefined = zwykły widok. */
  utilization?: number;
  /** Tryb awarii: kursor „nożyczek”. */
  failureMode?: boolean;
  registerPath: (id: string, el: SVGPathElement | null) => void;
  onSelect: (id: string) => void;
}

/** Łącze na mapie: grubość wg przepustowości, styl wg medium, trunk oznaczony podwójną linią. */
export const LinkPath = memo(function LinkPath({ topo, link, selected, dimmed, utilization, failureMode, registerPath, onSelect }: Props) {
  const d = linkPathD(topo, link);
  const bw = typeof link.bandwidthMbps === 'object' ? link.bandwidthMbps.down : link.bandwidthMbps;
  const baseWidth = bw >= 10000 ? 4.5 : bw >= 1000 ? 2.6 : 2;
  const loaded = utilization !== undefined && link.status === 'up';
  // W trybie obciążenia łącze grubieje razem z wykorzystaniem
  const width = loaded ? baseWidth + Math.min(1, utilization) * 5 : baseWidth;
  const hot = loaded && utilization >= 0.9;
  const kind = linkKind(topo, link);
  const down = link.status === 'down';
  const color = down
    ? '#ef4444'
    : selected
      ? '#38bdf8'
      : loaded
        ? loadColor(utilization)
        : link.medium === 'fiber'
          ? '#8b9cf7'
          : link.medium === 'wan'
            ? '#94a3b8'
            : '#475569';
  const mid = linkLabelPoint(topo, link);
  const label = down
    ? '✕ ' + bandwidthLabel(link)
    : loaded
      ? `${Math.round(utilization * 100)}% · ${bandwidthLabel(link)}`
      : bandwidthLabel(link) + (kind.kind === 'trunk' ? ' · trunk' : '');

  // Łącza do komputerów są liczne i jednakowe (1 Gb/s) – ich etykiety pokazujemy tylko, gdy coś znaczą,
  // żeby mapa była czytelna
  const toEndpoint = [link.a.device, link.b.device].some((id) => topo.devices.find((d) => d.id === id)?.layout.layer === 4);
  const showLabel = !toEndpoint || selected || down || (loaded && utilization >= 0.5);

  return (
    <g opacity={dimmed ? 0.35 : 1} style={{ transition: 'opacity 300ms' }}>
      {/* Szeroka, niewidoczna ścieżka ułatwia kliknięcie (także palcem) */}
      <path
        d={d}
        stroke="transparent"
        strokeWidth={18}
        fill="none"
        style={{ cursor: failureMode ? 'crosshair' : 'pointer' }}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(link.id);
        }}
      />
      {kind.kind === 'trunk' && <path d={d} stroke={color} strokeOpacity={0.25} strokeWidth={width + 5} fill="none" pointerEvents="none" />}
      <path
        ref={(el) => registerPath(link.id, el)}
        d={d}
        stroke={color}
        strokeWidth={width}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={link.medium === 'wifi' ? '4 8' : down ? '3 6' : undefined}
        className={hot ? 'link-hot' : link.medium === 'wifi' && !down ? 'link-wifi' : undefined}
        style={{ transition: 'stroke 400ms, stroke-width 400ms' }}
        pointerEvents="none"
      />
      {showLabel && <g transform={`translate(${mid.x} ${mid.y})`} pointerEvents="none">
        <rect x={-label.length * 3.1 - 6} y={-9} width={label.length * 6.2 + 12} height={18} rx={9} fill="#0a1020" fillOpacity={0.92} stroke={color} strokeOpacity={0.45} />
        <text textAnchor="middle" y={4} fontSize={10} fill="#94a3b8" fontFamily="var(--font-mono)">
          {label}
        </text>
      </g>}
    </g>
  );
});
