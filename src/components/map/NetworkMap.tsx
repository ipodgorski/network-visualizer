/**
 * Mapa sieci w SVG. Warstwy od dołu: strefy VLAN → łącza → pakiety → urządzenia.
 * Pakiety rysuje imperatywnie PacketAnimator (anim/), żeby utrzymać 60 fps.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PacketAnimator } from '../../anim/packetAnimator';
import { startIdleTraffic } from '../../anim/idleTraffic';
import { buildStepPackets } from '../../engine/packetBuilder';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { usePanZoom } from '../../hooks/usePanZoom';
import { getScenario, useScenario } from '../../state/scenarioStore';
import { useSimTopology } from '../../state/useSimTopology';
import { useUi } from '../../state/uiStore';
import { PROTOCOL_COLORS } from '../../styles/theme';
import type { Protocol } from '../../types';
import { useSim } from '../../state/simStore';
import { getTicket, useHelpdesk } from '../../state/helpdeskStore';
import { computeLoad } from '../../engine/load';
import { reachability } from '../../engine/reachability';
import { clientGroups, loadProfiles } from '../../data/loadProfiles';
import { DeviceNode } from './DeviceNode';
import { fitViewBox, orientTopology, zoneEdgePoints } from './geometry';
import { topology as baseTopology } from '../../data/topology';
import { Legend } from './Legend';
import { LinkPath } from './LinkPath';
import { OutsideLinks, OutsideNodes, outsidePoints, OutsideZones } from './OutsideLayer';
import { VlanZone } from './VlanZone';
import { ZoomControls } from './ZoomControls';
import { useT } from '../../i18n/useT';

/** Czas na przeczytanie opisu kroku przed automatycznym przejściem dalej (ms przy prędkości 1×). */
const STEP_READ_TIME = 2600;

export function NetworkMap() {
  const { t } = useT();
  const topo = useSimTopology();
  const topoRef = useRef(topo);
  useLayoutEffect(() => {
    topoRef.current = topo;
  });

  const selection = useUi((s) => s.selection);
  const select = useUi((s) => s.select);
  const idleTraffic = useUi((s) => s.idleTraffic);
  const inspected = useUi((s) => s.inspected);
  const { loadPanelOpen, failureMode, levels, faults, toggleLinkDown, toggleDeviceDown } = useSim();

  // Obciążenie łączy liczone tylko, gdy otwarty jest panel obciążenia
  const loads = useMemo(() => (loadPanelOpen ? computeLoad(topo, loadProfiles, levels) : null), [loadPanelOpen, topo, levels]);
  // Hosty, które przez awarię tracą dostęp do jakiejś usługi
  const alerts = useMemo(() => {
    if (faults.length === 0) return new Set<string>();
    const r = reachability(baseTopology, topo, clientGroups.all.map((c) => c.device));
    return new Set(r.filter((h) => h.services.some((s) => !s.ok)).map((h) => h.device));
  }, [faults, topo]);
  // Więcej użytkowników = gęstszy ruch w tle
  // Ruch tła rozkłada się na wszystkie komputery (5 sieci), więc pakiety startują częściej niż przy kilku klientach
  const idleInterval = Math.max(100, Math.round(2600 / (levels.users + 1) + 50));
  const reduced = useReducedMotion();

  const { scenarioId, stepIndex, stepDone, playing, frozen, speed, runToken, markStepDone, advance } = useScenario();
  const scenario = getScenario(scenarioId);
  const step = scenario?.steps[stepIndex];

  // Wąski, wysoki kontener (telefon pionowo) → pionowy układ mapy
  const wrapRef = useRef<HTMLDivElement>(null);
  const [portrait, setPortrait] = useState(false);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      if (width > 0 && height > 0) setPortrait(width / height < 0.8);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const viewTopo = useMemo(() => orientTopology(topo, portrait), [topo, portrait]);
  const baseView = useMemo(() => {
    const t = orientTopology(baseTopology, portrait);
    return fitViewBox(t, [...outsidePoints(portrait), ...zoneEdgePoints(t, portrait)]);
  }, [portrait]);
  const pz = usePanZoom(baseView);
  const pathEls = useRef(new Map<string, SVGPathElement>());
  const packetLayer = useRef<SVGGElement>(null);
  const fxLayer = useRef<SVGGElement>(null);
  const animator = useRef<PacketAnimator | null>(null);

  const registerPath = useCallback((id: string, el: SVGPathElement | null) => {
    if (el) pathEls.current.set(id, el);
    else pathEls.current.delete(id);
  }, []);

  // --- tworzenie animatora (raz) ---
  useEffect(() => {
    const a = new PacketAnimator(packetLayer.current!, (linkId) => {
      const path = pathEls.current.get(linkId);
      const link = topoRef.current.links.find((l) => l.id === linkId);
      return path && link ? { path, start: link.a.device } : undefined;
    }, fxLayer.current!);
    a.onDeviceTouch = (deviceId, color) => {
      const el = document.querySelector<SVGRectElement>(`[data-pulse="${CSS.escape(deviceId)}"]`);
      el?.setAttribute('stroke', color);
      el?.animate?.(
        [
          { opacity: 0.9, transform: 'scale(1)' },
          { opacity: 0, transform: 'scale(1.45)' },
        ],
        { duration: 650, easing: 'ease-out' },
      );
    };
    // Klik w pakiet: zatrzymaj wszystko i otwórz inspektor
    a.onPacketClick = (packet, hop) => {
      const sc = useScenario.getState();
      if (sc.playing) sc.pause();
      useUi.getState().inspect(packet, hop);
    };
    animator.current = a;
    return () => a.destroy();
  }, []);

  useEffect(() => animator.current?.setReducedMotion(reduced), [reduced]);
  useEffect(() => animator.current?.setSpeed(speed), [speed]);

  // --- ruch w tle: tylko gdy nie trwa scenariusz i użytkownik nie prosi o ograniczenie ruchu ---
  useEffect(() => {
    const a = animator.current;
    if (!a || !idleTraffic || reduced || scenarioId) return;
    // W trybie Help Desk komputer zgłaszającego nie generuje ruchu w tle (nie podpowiadamy, co działa)
    const stop = startIdleTraffic(a, () => topoRef.current, idleInterval, () => {
      const hd = useHelpdesk.getState();
      const t = hd.phase === 'diagnosing' ? getTicket(hd.ticketId) : undefined;
      return t ? [t.reporter.device] : [];
    });
    return () => stop();
  }, [idleTraffic, reduced, scenarioId, idleInterval]);

  // Wyłączenie ruchu w tle (albo start scenariusza) czyści pakiety tła
  useEffect(() => {
    if (!idleTraffic || reduced || scenarioId) animator.current?.clear((v) => v === 'idle');
  }, [idleTraffic, reduced, scenarioId]);

  // --- uruchomienie kroku scenariusza ---
  useEffect(() => {
    const a = animator.current;
    if (!a || !step) return;
    a.clear((v) => v !== 'idle');
    const packets = buildStepPackets(topoRef.current, step);
    useScenario.getState().setCurrentPacket(packets[0] ?? null);
    if (packets.length === 0) {
      markStepDone();
      return;
    }
    let pending = packets.length;
    const finish = () => {
      if (--pending === 0) markStepDone();
    };
    packets.forEach((p) => a.spawn(p, { variant: p.primary ? 'primary' : 'copy', onArrive: finish }));
    // Celowo tylko runToken: zmienia się przy każdym (ponownym) starcie kroku – tylko on uruchamia animację
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runToken]);

  // --- zamknięcie scenariusza czyści jego pakiety ---
  useEffect(() => {
    if (!scenarioId) animator.current?.clear((v) => v !== 'idle');
  }, [scenarioId]);

  // --- pauza / wznowienie ---
  useEffect(() => {
    const a = animator.current;
    if (!a) return;
    if (frozen || inspected) a.pause();
    else a.resume();
  }, [frozen, inspected]);

  // --- automatyczne przejście do kolejnego kroku ---
  useEffect(() => {
    if (!scenario || !stepDone || !playing) return;
    const t = setTimeout(advance, (reduced ? 4000 : STEP_READ_TIME) / speed);
    return () => clearTimeout(t);
  }, [scenario, stepDone, playing, speed, advance, reduced]);

  const involved = useMemo(() => new Set(step ? [step.from, step.to] : []), [step]);
  const protocols = Object.keys(PROTOCOL_COLORS) as Protocol[];

  return (
    <div ref={wrapRef} className="map-grid relative h-full w-full overflow-hidden">
      <svg
        ref={pz.svgRef}
        viewBox={pz.viewBox}
        className="h-full w-full touch-none select-none"
        role="img"
        aria-label={t('mapLabel')}
        {...pz.handlers}
        onClick={() => {
          if (!pz.wasDrag()) select(null);
        }}
        onClickCapture={(e) => {
          // Kliknięcie po przeciągnięciu nie zaznacza urządzenia
          if (pz.wasDrag()) e.stopPropagation();
        }}
      >
        <defs>
          <linearGradient id="tile-bg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#16213a" />
            <stop offset="1" stopColor="#0c1324" />
          </linearGradient>
          {protocols.map((p) => (
            <radialGradient key={p} id={`glow-${p}`}>
              <stop offset="0" stopColor={PROTOCOL_COLORS[p]} stopOpacity={0.55} />
              <stop offset="0.4" stopColor={PROTOCOL_COLORS[p]} stopOpacity={0.18} />
              <stop offset="1" stopColor={PROTOCOL_COLORS[p]} stopOpacity={0} />
            </radialGradient>
          ))}
        </defs>

        <g>
          <OutsideZones portrait={portrait} />
          {topo.vlans.map((v) => (
            <VlanZone key={v.id} topo={viewTopo} vlan={v} padTop={portrait ? 76 : undefined} portrait={portrait} part="area" />
          ))}
        </g>
        <OutsideLinks topo={viewTopo} portrait={portrait} animate={idleTraffic && !reduced && !scenarioId} />
        <g>
          {topo.links.map((l) => (
            <LinkPath
              key={l.id}
              topo={viewTopo}
              link={l}
              selected={(selection?.type === 'link' && selection.id === l.id) || inspected?.packet.hops[inspected.hop]?.link === l.id}
              dimmed={false}
              utilization={loads?.get(l.id)?.utilization}
              failureMode={failureMode}
              registerPath={registerPath}
              onSelect={(id) => (failureMode ? toggleLinkDown(id) : select({ type: 'link', id }))}
            />
          ))}
        </g>
        <g>
          {topo.vlans.map((v) => (
            <VlanZone key={v.id} topo={viewTopo} vlan={v} padTop={portrait ? 76 : undefined} portrait={portrait} part="label" />
          ))}
        </g>
        <g ref={packetLayer} />
        <OutsideNodes portrait={portrait} selected={selection?.type === 'outside' ? selection.id : undefined} onSelect={(id) => select({ type: 'outside', id })} />
        <g>
          {viewTopo.devices.map((d) => (
            <DeviceNode
              key={d.id}
              topo={viewTopo}
              device={d}
              selected={selection?.type === 'device' && selection.id === d.id}
              highlighted={involved.has(d.id)}
              dimmed={false}
              alert={alerts.has(d.id)}
              onSelect={(id) => (failureMode && d.kind !== 'internet' ? toggleDeviceDown(id) : select({ type: 'device', id }))}
            />
          ))}
        </g>
        <g ref={fxLayer} />
      </svg>
      <Legend />
      <ZoomControls onIn={pz.zoomIn} onOut={pz.zoomOut} onReset={pz.reset} />
    </div>
  );
}
