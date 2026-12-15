/**
 * Warstwa „poza firmą”: chmura Microsoft 365 i laptop pracownika w domu z tunelem VPN do R1.
 * UPROSZCZENIE: to warstwa poglądowa – pakiety silnika kończą się na „Internet / ISP”,
 * a ruch do chmury i w tunelu pokazujemy animacją na liniach.
 */
import { memo } from 'react';
import { Cloud, House, Laptop, Lock } from 'lucide-react';
import { outsideLinks, outsideNodes, type OutsideId, type OutsideNode } from '../../data/outside';
import { getDevice } from '../../engine/network';
import { useT } from '../../i18n/useT';
import { PROTOCOL_COLORS } from '../../styles/theme';
import type { Topology } from '../../types';
import { curveD, curvePoint, TILE } from './geometry';

const ZONE_W = 300;
const HALF = TILE / 2;
const VPN_COLOR = '#4ade80';

const posOf = (n: OutsideNode, portrait: boolean) => (portrait ? n.layout.portrait : n.layout);

/** Punkty, które widok mapy musi objąć (kafelki i ich strefy). */
export function outsidePoints(portrait: boolean) {
  return outsideNodes.flatMap((n) => {
    const p = posOf(n, portrait);
    return [
      { x: p.x - (ZONE_W / 2 - 110), y: p.y },
      { x: p.x + (ZONE_W / 2 - 110), y: p.y },
    ];
  });
}

export function OutsideZones({ portrait }: { portrait: boolean }) {
  const { lt } = useT();
  return (
    <g>
      {outsideNodes.map((n) => {
        const p = posOf(n, portrait);
        const x = p.x - ZONE_W / 2;
        const y = p.y - 62;
        const right = n.zone.align === 'right';
        const tx = right ? x + ZONE_W - 16 : x + 16;
        const anchor = right ? 'end' : 'start';
        return (
          <g key={n.id}>
            <rect x={x} y={y} width={ZONE_W} height={62 + 92} rx={22} fill={n.zone.color} fillOpacity={0.05} stroke={n.zone.color} strokeOpacity={0.4} strokeDasharray="2 6" strokeLinecap="round" />
            <text x={tx} y={y + 22} textAnchor={anchor} fill={n.zone.color} fontSize={12} fontWeight={600} letterSpacing={0.4} stroke="#060a13" strokeWidth={4} strokeLinejoin="round" paintOrder="stroke">
              {lt(n.zone.label)}
            </text>
            <text x={tx} y={y + 38} textAnchor={anchor} fill={n.zone.color} fillOpacity={0.65} fontSize={11} stroke="#060a13" strokeWidth={4} strokeLinejoin="round" paintOrder="stroke">
              {lt(n.zone.hint)}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/** Końce linii: wychodzimy z boku kafelka, żeby dwie linie z laptopa (internet i tunel) się nie nakładały. */
function ends(topo: Topology, id: string, portrait: boolean) {
  const l = outsideLinks.find((x) => x.id === id)!;
  const n = outsideNodes.find((x) => x.id === l.from)!;
  const a = posOf(n, portrait);
  const b = getDevice(topo, l.to).layout;
  const dir = Math.sign(b.x - a.x) || 1;
  const fromHome = n.kind === 'remote';
  const ay = fromHome ? a.y + (l.kind === 'vpn' ? 10 : -10) : a.y;
  return { l, a: { x: a.x + dir * HALF, y: ay }, b: { x: b.x - dir * HALF, y: b.y } };
}

export const OutsideLinks = memo(function OutsideLinks({ topo, portrait, animate }: { topo: Topology; portrait: boolean; animate: boolean }) {
  const { lt } = useT();
  return (
    <g pointerEvents="none">
      {outsideLinks.map(({ id }) => {
        const { l, a, b } = ends(topo, id, portrait);
        const d = curveD(a, b);
        const vpn = l.kind === 'vpn';
        const mid = curvePoint(a, b, 0.5);
        const label = lt(l.label);
        const lw = label.length * 6.2 + 12 + (vpn ? 14 : 0);
        return (
          <g key={id}>
            {vpn && <path d={d} stroke={VPN_COLOR} strokeOpacity={0.14} strokeWidth={9} fill="none" strokeLinecap="round" />}
            <path
              id={`out-${id}`}
              d={d}
              stroke={vpn ? VPN_COLOR : '#94a3b8'}
              strokeOpacity={vpn ? 0.9 : 0.75}
              strokeWidth={vpn ? 2.2 : 2}
              strokeDasharray={vpn ? '7 5' : undefined}
              fill="none"
              strokeLinecap="round"
              className={vpn && animate ? 'link-wifi' : undefined}
            />
            {/* Ruch HTTPS między firmą a chmurą (i z domu do internetu) */}
            {animate && !vpn &&
              [0, 1, 2].map((i) => (
                <circle key={i} r={3.2} fill={PROTOCOL_COLORS.HTTPS} opacity={0.9}>
                  <animateMotion dur="2.8s" begin={`${i * 0.93}s`} repeatCount="indefinite" keyPoints={i % 2 ? '1;0' : '0;1'} keyTimes="0;1" calcMode="linear">
                    <mpath href={`#out-${id}`} />
                  </animateMotion>
                </circle>
              ))}
            <g transform={`translate(${mid.x} ${mid.y})`}>
              <rect x={-lw / 2} y={-9} width={lw} height={18} rx={9} fill="#0a1020" fillOpacity={0.94} stroke={vpn ? VPN_COLOR : '#94a3b8'} strokeOpacity={0.5} />
              {vpn && <Lock x={-lw / 2 + 5} y={-5.5} width={11} height={11} color={VPN_COLOR} strokeWidth={2.4} />}
              <text x={vpn ? 7 : 0} y={4} textAnchor="middle" fontSize={10} fill={vpn ? '#bbf7d0' : '#94a3b8'} fontFamily="var(--font-mono)">
                {label}
              </text>
            </g>
          </g>
        );
      })}
    </g>
  );
});

export function OutsideNodes({ portrait, selected, onSelect }: { portrait: boolean; selected?: OutsideId; onSelect: (id: OutsideId) => void }) {
  const { lt } = useT();
  return (
    <g>
      {outsideNodes.map((n) => {
        const p = posOf(n, portrait);
        const accent = n.kind === 'cloud' ? '#60a5fa' : '#fdba74';
        const Icon = n.kind === 'cloud' ? Cloud : Laptop;
        const sel = selected === n.id;
        return (
          <g
            key={n.id}
            transform={`translate(${p.x} ${p.y})`}
            role="button"
            tabIndex={0}
            data-outside-id={n.id}
            aria-label={`${n.hostname}: ${lt(n.sub)}`}
            style={{ cursor: 'pointer' }}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(n.id);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(n.id);
              }
            }}
          >
            {sel && <rect x={-HALF - 6} y={-HALF - 6} width={TILE + 12} height={TILE + 12} rx={18} fill="none" stroke="#38bdf8" strokeWidth={2} strokeOpacity={0.9} />}
            <rect x={-HALF} y={-HALF} width={TILE} height={TILE} rx={14} fill="url(#tile-bg)" stroke={accent} strokeOpacity={0.6} strokeWidth={1.4} />
            <Icon x={-14} y={-14} width={28} height={28} color={accent} strokeWidth={1.6} />
            {n.kind === 'remote' && (
              <g transform={`translate(${HALF - 4} ${-HALF + 4})`}>
                <circle r={10} fill="#0c1324" stroke={accent} strokeOpacity={0.7} />
                <House x={-6} y={-6} width={12} height={12} color={accent} strokeWidth={2} />
              </g>
            )}
            <text y={HALF + 18} textAnchor="middle" fontSize={13} fontWeight={600} fill="#e2e8f0" stroke="#060a13" strokeWidth={4} strokeLinejoin="round" paintOrder="stroke">
              {n.hostname}
            </text>
            <text y={HALF + 33} textAnchor="middle" fontSize={11} fill="#94a3b8" stroke="#060a13" strokeWidth={4} strokeLinejoin="round" paintOrder="stroke">
              {lt(n.sub)}
            </text>
            {n.sub2 && (
              <text y={HALF + 47} textAnchor="middle" fontSize={10.5} fill={n.kind === 'remote' ? '#a5b4fc' : '#94a3b8'} stroke="#060a13" strokeWidth={4} strokeLinejoin="round" paintOrder="stroke" fontFamily={n.kind === 'remote' ? 'var(--font-mono)' : undefined}>
                {lt(n.sub2)}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}
