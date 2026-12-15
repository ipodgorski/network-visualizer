import { memo } from 'react';
import type { Device, Topology } from '../../types';
import { DeviceIcon } from '../icons/DeviceIcon';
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
