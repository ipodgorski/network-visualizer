/**
 * Własne ikony urządzeń (styl liniowy, 32×32). Bez emoji i bez zewnętrznych paczek –
 * symbole nawiązują do klasycznych ikon Cisco (router = koło ze strzałkami, switch = prostokąt ze strzałkami).
 */
import type { ReactElement } from 'react';
import type { DeviceKind } from '../../types';

interface Props {
  kind: DeviceKind;
  size?: number;
  x?: number;
  y?: number;
}

export function DeviceIcon({ kind, size = 32, x = 0, y = 0 }: Props) {
  return (
    <svg x={x} y={y} width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {GLYPHS[kind]}
    </svg>
  );
}

const GLYPHS: Record<DeviceKind, ReactElement> = {
  internet: (
    <>
      <path d="M9 23h15a5 5 0 0 0 .6-9.96A7 7 0 0 0 11.2 11.5 5.8 5.8 0 0 0 9 23Z" />
      <circle cx="17" cy="17" r="3.2" strokeWidth={1.2} />
      <path d="M13.8 17h6.4M17 13.8c1 1 1.4 2 1.4 3.2s-.4 2.2-1.4 3.2M17 13.8c-1 1-1.4 2-1.4 3.2s.4 2.2 1.4 3.2" strokeWidth={1.1} />
    </>
  ),
  router: (
    <>
      <ellipse cx="16" cy="12" rx="11" ry="4.5" />
      <path d="M5 12v7c0 2.5 4.9 4.5 11 4.5s11-2 11-4.5v-7" />
      <path d="M12 10.2l-3 1.8 3 1.8M20 13.8l3-1.8-3-1.8M14.5 9.4l1.5-1.6 1.5 1.6M17.5 14.6 16 16.2l-1.5-1.6" strokeWidth={1.3} />
    </>
  ),
  l3switch: (
    <>
      <rect x="4" y="8" width="24" height="16" rx="2.5" />
      <path d="M9 13h9m0 0-2.2-2.2M18 13l-2.2 2.2M23 19h-9m0 0 2.2-2.2M14 19l2.2 2.2" strokeWidth={1.4} />
      <circle cx="23" cy="13" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="9" cy="19" r="1.6" fill="currentColor" stroke="none" />
    </>
  ),
  switch: (
    <>
      <rect x="4" y="10" width="24" height="12" rx="2" />
      <path d="M9 14.5h7m0 0-2-2m2 2-2 2M23 17.5h-7m0 0 2-2m-2 2 2 2" strokeWidth={1.4} />
    </>
  ),
  server: (
    <>
      <rect x="7" y="4.5" width="18" height="7" rx="1.5" />
      <rect x="7" y="12.5" width="18" height="7" rx="1.5" />
      <rect x="7" y="20.5" width="18" height="7" rx="1.5" />
      <circle cx="11" cy="8" r="1" fill="currentColor" stroke="none" />
      <circle cx="11" cy="16" r="1" fill="currentColor" stroke="none" />
      <circle cx="11" cy="24" r="1" fill="currentColor" stroke="none" />
      <path d="M15 8h6M15 16h6M15 24h6" strokeWidth={1.2} />
    </>
  ),
  pc: (
    <>
      <rect x="4.5" y="6" width="23" height="15" rx="1.8" />
      <path d="M13 21v4.5M19 21v4.5M10 25.5h12" />
      <path d="M8 17.5h16" strokeWidth={1} opacity={0.6} />
    </>
  ),
  laptop: (
    <>
      <rect x="7" y="7.5" width="18" height="12.5" rx="1.5" />
      <path d="M3.5 24h25l-2-4H5.5l-2 4Z" />
    </>
  ),
  printer: (
    <>
      <path d="M10 11V5h12v6" />
      <rect x="5" y="11" width="22" height="10" rx="2" />
      <rect x="10" y="17.5" width="12" height="8.5" rx="1" />
      <circle cx="23" cy="14.5" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  ap: (
    <>
      <rect x="9" y="19" width="14" height="6" rx="3" />
      <circle cx="16" cy="13" r="1.6" fill="currentColor" stroke="none" />
      <path d="M12.3 9.6a5.3 5.3 0 0 1 7.4 0M9.4 6.8a9.4 9.4 0 0 1 13.2 0" />
    </>
  ),
};
