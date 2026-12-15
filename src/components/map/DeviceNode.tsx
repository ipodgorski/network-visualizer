import { memo } from 'react';
import type { Device, Topology } from '../../types';
import { DeviceIcon } from '../icons/DeviceIcon';
import { useT } from '../../i18n/useT';
import { DEVICE_ACCENT } from '../../styles/theme';
import { deviceSublabel, TILE } from './geometry';

interface Props {
  topo: Topology;
  device: Device;
  selected: boolean;
  highlighted: boolean;
  dimmed: boolean;
  /** Urządzenie traci dostęp do jakiejś usługi (tryb awarii). */
  alert?: boolean;
  onSelect: (id: string) => void;
}

const TONE = { normal: '#94a3b8', warn: '#fbbf24', error: '#f87171' };

/** Urządzenie na mapie: kafelek z ikoną, nazwa hosta i najważniejszy adres. */
export const DeviceNode = memo(function DeviceNode({ topo, device, selected, highlighted, dimmed, alert, onSelect }: Props) {
  const { lt } = useT();
  const { x, y } = device.layout;
  const accent = DEVICE_ACCENT[device.kind];
  const sub = deviceSublabel(topo, device);
  const down = device.interfaces.every((i) => i.status === 'down');
  const half = TILE / 2;

  return (
    <g
      transform={`translate(${x} ${y})`}
      data-device-id={device.id}
      role="button"
      tabIndex={0}
      aria-label={`${device.hostname}: ${sub.text}`}
      style={{ cursor: 'pointer', opacity: dimmed ? 0.4 : 1, transition: 'opacity 300ms' }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(device.id);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(device.id);
        }
      }}
    >
      {/* Pierścień „pulsu” – animowany przez animator, gdy dociera pakiet */}
      <rect data-pulse={device.id} x={-half} y={-half} width={TILE} height={TILE} rx={14} fill="none" stroke={accent} strokeWidth={2} opacity={0} style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />
      {(selected || highlighted) && (
        <rect x={-half - 6} y={-half - 6} width={TILE + 12} height={TILE + 12} rx={18} fill="none" stroke={selected ? '#38bdf8' : '#fbbf24'} strokeWidth={2} strokeOpacity={0.9}>
          {highlighted && !selected && <animate attributeName="stroke-opacity" values="0.9;0.35;0.9" dur="1.6s" repeatCount="indefinite" />}
        </rect>
      )}
      <rect x={-half} y={-half} width={TILE} height={TILE} rx={14} fill="url(#tile-bg)" stroke={down ? '#ef4444' : accent} strokeOpacity={down ? 0.9 : 0.55} strokeWidth={1.4} />
      <g color={down ? '#64748b' : accent}>
        <DeviceIcon kind={device.kind} size={30} x={-15} y={-15} />
      </g>
      {down && <path d="M -9 -9 L 9 9 M 9 -9 L -9 9" stroke="#ef4444" strokeWidth={3} strokeLinecap="round" />}
      {alert && !down && (
        <g transform={`translate(${half - 4} ${-half + 4})`}>
          <circle r={9} fill="#ef4444" stroke="#060a13" strokeWidth={2} />
          <text y={4} textAnchor="middle" fontSize={12} fontWeight={700} fill="#fff">!</text>
        </g>
      )}
      <text y={half + 18} textAnchor="middle" fontSize={13} fontWeight={600} fill="#e2e8f0" stroke="#060a13" strokeWidth={4} strokeLinejoin="round" paintOrder="stroke">
        {device.hostname}
      </text>
      <text y={half + 33} textAnchor="middle" fontSize={11} fill={TONE[sub.tone]} stroke="#060a13" strokeWidth={4} strokeLinejoin="round" paintOrder="stroke" fontFamily="var(--font-mono)">
        {sub.text}
      </text>
      {device.tags && <Tags labels={device.tags.map(lt)} side={device.layout.tagSide ?? 'below'} color={accent} />}
      {/* Kto jest zalogowany (konto z Active Directory) */}
      {device.loggedOnUser && (
        <g transform={`translate(0 ${half + 47})`} fill="#a5b4fc">
          <text textAnchor="middle" x={6} fontSize={10.5} stroke="#060a13" strokeWidth={4} strokeLinejoin="round" paintOrder="stroke" fontFamily="var(--font-mono)">
            {device.loggedOnUser}
          </text>
          <g transform={`translate(${-device.loggedOnUser.length * 3.2 - 8} -8)`} stroke="#060a13" strokeWidth={0}>
            <circle cx={3.5} cy={2.5} r={2.2} />
            <path d="M0 9c0-2.2 1.6-3.6 3.5-3.6S7 6.8 7 9z" />
          </g>
        </g>
      )}
    </g>
  );
});

/** Szerokość etykiety w px (przybliżenie dla fontu 9.5 px – SVG nie mierzy tekstu przed renderem). */
const chipW = (s: string) => s.length * 5.7 + 12;

/** „Co robi to urządzenie” w kilku słowach – małe etykiety obok kafelka (np. NAT · Firewall · VPN). */
function Tags({ labels, side, color }: { labels: string[]; side: 'below' | 'left' | 'right'; color: string }) {
  const half = TILE / 2;
  const widths = labels.map(chipW);
  const gap = 4;
  const total = widths.reduce((a, b) => a + b, 0) + gap * (labels.length - 1);
  // Pod podpisem: rząd wyśrodkowany; z boku: kolumna przy krawędzi kafelka
  const pos = labels.map((_, i) => {
    if (side === 'below') {
      const x0 = -total / 2 + widths.slice(0, i).reduce((a, b) => a + b + gap, 0);
      return { x: x0, y: half + 40 };
    }
    const y0 = -((labels.length * 18 + (labels.length - 1) * 3) / 2) + i * 21;
    return { x: side === 'left' ? -half - 10 - widths[i] : half + 10, y: y0 };
  });
  return (
    <g pointerEvents="none">
      {labels.map((l, i) => (
        <g key={l} transform={`translate(${pos[i].x} ${pos[i].y})`}>
          <rect width={widths[i]} height={18} rx={9} fill="#0a1020" stroke={color} strokeOpacity={0.5} />
          <rect width={widths[i]} height={18} rx={9} fill={color} fillOpacity={0.1} />
          <text x={widths[i] / 2} y={12.5} textAnchor="middle" fontSize={9.5} fontWeight={600} fill={color}>
            {l}
          </text>
        </g>
      ))}
    </g>
  );
}
