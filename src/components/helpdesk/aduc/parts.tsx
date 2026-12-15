/** Wspólne elementy okien konsol MMC (ADUC, GPMC): okno dialogowe, zakładki, menu kontekstowe, drzewo. */
import { ChevronDown, ChevronRight, X, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';

export const inputCls = 'w-full rounded border border-ink-600 bg-ink-950 px-2 py-1 font-mono text-[11.5px] text-slate-200 outline-none focus:border-accent';

export function Btn({ children, onClick, primary, danger, disabled, type = 'button' }: { children: ReactNode; onClick?: () => void; primary?: boolean; danger?: boolean; disabled?: boolean; type?: 'button' | 'submit' }) {
  const cls = primary ? 'border-sky-400/60 bg-sky-500/20 text-white hover:bg-sky-500/30' : danger ? 'border-red-500/50 text-red-200 hover:bg-red-500/10' : 'border-ink-600 text-slate-200 hover:border-sky-400/50 hover:bg-white/5';
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={`min-w-16 rounded border px-2.5 py-1 text-[11.5px] transition-colors disabled:cursor-default disabled:opacity-40 ${cls}`}>
      {children}
    </button>
  );
}

/** Otwarte okna (od najstarszego) – Escape zamyka tylko to na wierzchu. */
const STACK: symbol[] = [];

/** Okno dialogowe nad konsolą (właściwości, kreator, potwierdzenie). Escape zamyka. */
export function Win({ title, icon: I, onClose, children, footer, wide }: { title: string; icon?: LucideIcon; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const me = Symbol('win');
    STACK.push(me);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && STACK.at(-1) === me && close.current();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      STACK.splice(STACK.indexOf(me), 1);
    };
  }, []);
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 p-2" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-label={title} className={`flex max-h-full w-full flex-col overflow-hidden rounded-lg border border-ink-500 bg-ink-850 shadow-2xl shadow-black/60 ${wide ? 'max-w-3xl' : 'max-w-md'}`}>
        <header className="flex items-center gap-2 border-b border-ink-700 bg-ink-800 px-3 py-1.5">
          {I && <I size={13} className="shrink-0 text-indigo-300" />}
          <h4 className="flex-1 truncate text-[12px] font-medium text-slate-100">{title}</h4>
          <button onClick={onClose} aria-label="Zamknij" className="rounded p-0.5 text-slate-400 hover:bg-red-500/20 hover:text-white">
            <X size={13} />
          </button>
        </header>
        <div className="scrollbar-thin min-h-0 flex-1 overflow-auto p-3 text-[12px] text-slate-300">{children}</div>
        {footer && <footer className="flex flex-wrap items-center justify-end gap-1.5 border-t border-ink-700 bg-ink-900/60 px-3 py-2">{footer}</footer>}
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: [T, string][]; value: T; onChange: (t: T) => void }) {
  return (
    <div role="tablist" className="mb-3 flex flex-wrap gap-0.5 border-b border-ink-600">
      {tabs.map(([k, label]) => (
        <button
          key={k}
          role="tab"
          aria-selected={value === k}
          onClick={() => onChange(k)}
          className={`-mb-px rounded-t border px-2.5 py-1 text-[11.5px] ${value === k ? 'border-ink-600 border-b-ink-850 bg-ink-850 text-white' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export interface MenuItem {
  label: string;
  icon?: LucideIcon;
  onClick?: () => void;
  danger?: boolean;
  disabled?: boolean;
  bold?: boolean;
  sep?: boolean;
}

/** Menu pod prawym przyciskiem – pozycja względem okna konsoli. */
export function ContextMenu({ x, y, items, onClose }: { x: number; y: number; items: MenuItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const down = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('mousedown', down);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('mousedown', down);
      window.removeEventListener('keydown', key);
    };
  }, [onClose]);
  return (
    <div ref={ref} role="menu" className="absolute z-40 min-w-44 rounded-md border border-ink-500 bg-ink-800 py-1 text-[12px] shadow-xl shadow-black/50" style={{ left: x, top: y }}>
      {items.map((it, i) =>
        it.sep ? (
          <div key={i} className="my-1 border-t border-ink-600" />
        ) : (
          <button
            key={i}
            role="menuitem"
            disabled={it.disabled}
            onClick={() => {
              onClose();
              it.onClick?.();
            }}
            className={`flex w-full items-center gap-2 px-3 py-1 text-left disabled:opacity-40 ${it.danger ? 'text-red-200 enabled:hover:bg-red-500/15' : 'text-slate-200 enabled:hover:bg-sky-500/20'} ${it.bold ? 'font-semibold' : ''}`}
          >
            <span className="w-3.5">{it.icon && <it.icon size={13} className="opacity-80" />}</span>
            {it.label}
          </button>
        ),
      )}
    </div>
  );
}

/** Pozycja menu względem kontenera (okno konsoli ma position: relative). */
export function menuPos(e: React.MouseEvent, box: HTMLElement | null) {
  const r = box?.getBoundingClientRect();
  if (!r) return { x: 0, y: 0 };
  return { x: Math.min(e.clientX - r.left, r.width - 190), y: Math.min(e.clientY - r.top, r.height - 220) };
}

export function TreeRow({ depth, icon: I, label, selected, open, hasChildren, onToggle, onClick, onContextMenu, iconCls = 'text-amber-200/80' }: { depth: number; icon: LucideIcon; label: string; selected?: boolean; open?: boolean; hasChildren?: boolean; onToggle?: () => void; onClick: () => void; onContextMenu?: (e: React.MouseEvent) => void; iconCls?: string }) {
  return (
    <div
      role="treeitem"
      aria-selected={selected}
      aria-expanded={hasChildren ? open : undefined}
      onClick={onClick}
      onContextMenu={onContextMenu}
      className={`flex cursor-default select-none items-center gap-1 whitespace-nowrap rounded px-1 py-[3px] text-[12px] ${selected ? 'bg-sky-500/25 text-white' : 'text-slate-300 hover:bg-white/5'}`}
      style={{ paddingLeft: 4 + depth * 12 }}
    >
      <span
        className="grid h-3.5 w-3.5 place-items-center text-slate-500"
        onClick={(e) => {
          if (!hasChildren) return;
          e.stopPropagation();
          onToggle?.();
        }}
      >
        {hasChildren ? open ? <ChevronDown size={12} /> : <ChevronRight size={12} /> : null}
      </span>
      <I size={13} className={`shrink-0 ${iconCls}`} />
      <span className="truncate">{label}</span>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-0.5">
      <span className="text-[11px] text-slate-400">{label}</span>
      {children}
    </label>
  );
}

export function Check({ checked, onChange, children, disabled }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; disabled?: boolean }) {
  return (
    <label className={`flex items-start gap-2 text-[12px] ${disabled ? 'opacity-50' : 'cursor-pointer'}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 accent-sky-400" />
      <span>{children}</span>
    </label>
  );
}
