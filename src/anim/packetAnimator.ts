/**
 * Animator pakietów – własna pętla requestAnimationFrame.
 *
 * Dlaczego nie React state? Przy kilkudziesięciu kropkach × 60 klatek/s re-render drzewa Reacta
 * kosztowałby za dużo. Animator tworzy elementy SVG imperatywnie i przesuwa je atrybutami,
 * a React rysuje tylko statyczną mapę. Pozycję na łączu daje SVGPathElement.getPointAtLength().
 */
import type { DeviceId, LinkId, Packet, PacketHop } from '../types';
import { PROTOCOL_COLORS } from '../styles/theme';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Bazowa prędkość pakietu w jednostkach viewBox na sekundę. */
const BASE_SPEED = 300;

export interface LinkGeometry {
  path: SVGPathElement;
  /** Urządzenie, przy którym ścieżka SVG się zaczyna (strona `a` łącza). */
  start: DeviceId;
}

export interface SpawnOptions {
  /** Pakiety tła są mniejsze i przygaszone, żeby nie odciągały uwagi od scenariusza. */
  variant?: 'idle' | 'primary' | 'copy';
  onArrive?: () => void;
  onHop?: (hop: PacketHop, index: number) => void;
}

interface Running {
  packet: Packet;
  opts: SpawnOptions;
  el: SVGGElement;
  hop: number;
  dist: number;
}

export class PacketAnimator {
  private layer: SVGGElement;
  /** Warstwa nad urządzeniami – na znaczniki blokady, żeby nie chowały się pod kafelkami. */
  private fxLayer: SVGGElement;
  private geometry: (link: LinkId) => LinkGeometry | undefined;
  private running: Running[] = [];
  /** Znaczniki blokady ACL – zostają na mapie do końca kroku. */
  private effects: { el: SVGGElement; variant: SpawnOptions['variant'] }[] = [];
  private raf = 0;
  private last = 0;
  private paused = false;
  private speed = 1;
  private reduced = false;
  /** Wywoływane, gdy pakiet dociera do urządzenia (podświetlenie „puls”). */
  onDeviceTouch?: (device: DeviceId, color: string) => void;
  onPacketClick?: (packet: Packet, hopIndex: number) => void;

  constructor(layer: SVGGElement, geometry: (link: LinkId) => LinkGeometry | undefined, fxLayer?: SVGGElement) {
    this.layer = layer;
    this.fxLayer = fxLayer ?? layer;
    this.geometry = geometry;
  }

  setSpeed(mult: number) {
    this.speed = mult;
  }

  setReducedMotion(reduced: boolean) {
    this.reduced = reduced;
  }

  pause() {
    this.paused = true;
  }

  resume() {
    if (!this.paused) return;
    this.paused = false;
    this.last = performance.now();
    this.ensureLoop();
  }

  get isPaused() {
    return this.paused;
  }

  /** Usuwa pakiety (wszystkie albo spełniające warunek) bez wywoływania onArrive. */
  clear(filter?: (variant: SpawnOptions['variant']) => boolean) {
    this.running = this.running.filter((r) => {
      const remove = !filter || filter(r.opts.variant);
      if (remove) r.el.remove();
      return !remove;
    });
    this.effects = this.effects.filter((e) => {
      const remove = !filter || filter(e.variant);
      if (remove) e.el.remove();
      return !remove;
    });
  }

  /** Czerwony znacznik „X” w miejscu, gdzie ACL odrzuciła pakiet. */
  private showBlock(x: number, y: number, variant: SpawnOptions['variant']) {
    const g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('transform', `translate(${x} ${y})`);
    g.setAttribute('pointer-events', 'none');
    const ring = document.createElementNS(SVG_NS, 'circle');
    ring.setAttribute('r', '30');
    ring.setAttribute('fill', 'rgba(239,68,68,0.12)');
    ring.setAttribute('stroke', '#ef4444');
    ring.setAttribute('stroke-width', '2.5');
    const x1 = document.createElementNS(SVG_NS, 'path');
    x1.setAttribute('d', 'M -11 -11 L 11 11 M 11 -11 L -11 11');
    x1.setAttribute('stroke', '#ef4444');
    x1.setAttribute('stroke-width', '4');
    x1.setAttribute('stroke-linecap', 'round');
    g.append(ring, x1);
    this.fxLayer.appendChild(g);
    if (!this.reduced && typeof ring.animate === 'function') {
      // Krótki „wybuch”: pierścień rośnie i wraca, cały znacznik lekko pulsuje
      ring.animate([{ r: '6', opacity: 1 }, { r: '40', opacity: 0.6 }, { r: '30', opacity: 1 }] as Keyframe[], { duration: 650, easing: 'ease-out' });
      x1.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, delay: 150, fill: 'backwards' });
    }
    this.effects.push({ el: g, variant });
  }

  spawn(packet: Packet, opts: SpawnOptions = {}) {
    if (packet.hops.length === 0) {
      opts.onArrive?.();
      return;
    }
    const color = PROTOCOL_COLORS[packet.protocol];
    const variant = opts.variant ?? 'primary';
    const r = variant === 'idle' ? 3.2 : variant === 'copy' ? 4.5 : 6;

    const g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('class', 'packet');
    g.style.cursor = 'pointer';
    if (variant !== 'primary') g.setAttribute('opacity', variant === 'idle' ? '0.75' : '0.6');

    // Poświata: duże, półprzezroczyste koło z gradientem radialnym (tańsze niż filtr blur)
    const halo = document.createElementNS(SVG_NS, 'circle');
    halo.setAttribute('r', String(r * 3.2));
    halo.setAttribute('fill', `url(#glow-${packet.protocol})`);
    const core = document.createElementNS(SVG_NS, 'circle');
    core.setAttribute('r', String(r));
    core.setAttribute('fill', color);
    const shine = document.createElementNS(SVG_NS, 'circle');
    shine.setAttribute('r', String(r * 0.45));
    shine.setAttribute('fill', '#fff');
    shine.setAttribute('opacity', '0.85');
    g.append(halo, core, shine);

    const run: Running = { packet, opts, el: g, hop: 0, dist: 0 };
    g.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onPacketClick?.(packet, run.hop);
    });
    this.layer.appendChild(g);
    this.running.push(run);
    opts.onHop?.(packet.hops[0], 0);
    this.place(run);
    this.ensureLoop();
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.clear();
  }

  private ensureLoop() {
    if (this.raf || this.paused || this.running.length === 0) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.raf = 0;
    if (this.paused) return;
    // Ograniczamy dt, żeby po powrocie na kartę pakiety nie „teleportowały się”
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;

    const done: Running[] = [];
    for (const run of this.running) {
      const geo = this.geometry(run.packet.hops[run.hop].link);
      if (!geo) {
        done.push(run);
        continue;
      }
      const len = geo.path.getTotalLength();
      // Tryb ograniczonego ruchu: brak płynnego przejazdu, pakiet „przeskakuje” całe łącze
      run.dist += this.reduced ? len : BASE_SPEED * this.speed * dt;
      if (run.dist >= len) {
        const hop = run.packet.hops[run.hop];
        this.onDeviceTouch?.(hop.to, PROTOCOL_COLORS[run.packet.protocol]);
        if (run.hop + 1 < run.packet.hops.length) {
          run.hop += 1;
          run.dist = 0;
          run.opts.onHop?.(run.packet.hops[run.hop], run.hop);
        } else {
          done.push(run);
          continue;
        }
      }
      this.place(run);
    }

    for (const run of done) {
      if (run.packet.blockedAt) {
        const last = run.packet.hops[run.packet.hops.length - 1];
        const geo = this.geometry(last.link);
        if (geo) {
          const len = geo.path.getTotalLength();
          const pt = geo.path.getPointAtLength(geo.start === last.from ? len : 0);
          this.showBlock(pt.x, pt.y, run.opts.variant);
        }
      }
      run.el.remove();
      this.running.splice(this.running.indexOf(run), 1);
      run.opts.onArrive?.();
    }
    if (this.running.length) this.raf = requestAnimationFrame(this.tick);
  };

  private place(run: Running) {
    const hop = run.packet.hops[run.hop];
    const geo = this.geometry(hop.link);
    if (!geo) return;
    const len = geo.path.getTotalLength();
    const d = Math.min(run.dist, len);
    const forward = geo.start === hop.from;
    const pt = geo.path.getPointAtLength(forward ? d : len - d);
    run.el.setAttribute('transform', `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`);
  }
}
