/**
 * Zoom i przesuwanie mapy przez zmianę viewBox SVG.
 * Obsługuje: kółko myszy (zoom do kursora), przeciąganie, pinch na ekranie dotykowym.
 * `wasDrag()` pozwala odróżnić kliknięcie od przeciągnięcia.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface ViewBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

const MIN_SCALE = 0.35; // maks. przybliżenie (w stosunku do pełnego widoku)
const MAX_SCALE = 1.6;

export function usePanZoom(base: ViewBox) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [vb, setVb] = useState<ViewBox>(base);
  const vbRef = useRef(vb);
  useLayoutEffect(() => {
    vbRef.current = vb;
  });
  // Nowy widok bazowy (np. obrót telefonu → inny układ mapy) resetuje zoom
  const [prevBase, setPrevBase] = useState(base);
  if (prevBase !== base) {
    setPrevBase(base);
    setVb(base);
  }
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);

  /** Ile jednostek viewBox przypada na piksel ekranu (preserveAspectRatio = meet). */
  const unitsPerPx = useCallback(() => {
    const r = svgRef.current!.getBoundingClientRect();
    return Math.max(vbRef.current.w / r.width, vbRef.current.h / r.height);
  }, []);

  /** Punkt ekranu → współrzędne viewBox. */
  const toSvg = useCallback((cx: number, cy: number) => {
    const r = svgRef.current!.getBoundingClientRect();
    const u = unitsPerPx();
    const v = vbRef.current;
    const offX = (r.width * u - v.w) / 2;
    const offY = (r.height * u - v.h) / 2;
    return { x: v.x - offX + (cx - r.left) * u, y: v.y - offY + (cy - r.top) * u };
  }, [unitsPerPx]);

  const zoomAt = useCallback(
    (factor: number, cx?: number, cy?: number) => {
      const v = vbRef.current;
      const nw = Math.min(base.w * MAX_SCALE, Math.max(base.w * MIN_SCALE, v.w * factor));
      const f = nw / v.w;
      let px = v.x + v.w / 2;
      let py = v.y + v.h / 2;
      if (cx !== undefined && cy !== undefined && svgRef.current) ({ x: px, y: py } = toSvg(cx, cy));
      setVb({ x: px - (px - v.x) * f, y: py - (py - v.y) * f, w: v.w * f, h: v.h * f });
    },
    [base.w, toSvg],
  );

  const reset = useCallback(() => setVb(base), [base]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    // Listener nie-pasywny, żeby zablokować przewijanie strony przy zoomie
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomAt(Math.exp(e.deltaY * 0.0015), e.clientX, e.clientY);
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const onPointerDown = (e: React.PointerEvent) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) moved.current = 0;
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const pts = [...pointers.current.values()];
    if (pointers.current.size === 2) {
      // Pinch: zmiana odległości między palcami = zoom wokół środka
      const other = pts.find((p) => p !== prev)!;
      const before = Math.hypot(prev.x - other.x, prev.y - other.y);
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      if (before > 0 && after > 0) zoomAt(before / after, (e.clientX + other.x) / 2, (e.clientY + other.y) / 2);
      moved.current += 10;
    } else {
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      moved.current += Math.abs(dx) + Math.abs(dy);
      if (moved.current > 4) {
        if (!(e.currentTarget as Element).hasPointerCapture(e.pointerId)) (e.currentTarget as Element).setPointerCapture(e.pointerId);
        const u = unitsPerPx();
        setVb((v) => ({ ...v, x: v.x - dx * u, y: v.y - dy * u }));
      }
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };

  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
  };

  return {
    svgRef,
    viewBox: `${vb.x} ${vb.y} ${vb.w} ${vb.h}`,
    zoomIn: () => zoomAt(0.8),
    zoomOut: () => zoomAt(1.25),
    reset,
    wasDrag: () => moved.current > 4,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp },
  };
}
