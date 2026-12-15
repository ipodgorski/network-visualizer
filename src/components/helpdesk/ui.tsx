/** Wspólne drobne elementy interfejsu trybu Help Desk: karty sekcji, przyciski, priorytety, zegar. */
import type { LucideIcon } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

export const PRIORITY = {
  high: { cls: 'border-red-500/50 bg-red-500/10 text-red-300', dot: 'bg-red-400', pl: 'wysoki', en: 'high' },
  medium: { cls: 'border-amber-500/50 bg-amber-500/10 text-amber-300', dot: 'bg-amber-400', pl: 'średni', en: 'medium' },
  low: { cls: 'border-slate-500/50 bg-slate-500/10 text-slate-300', dot: 'bg-slate-400', pl: 'niski', en: 'low' },
};

export const LEVEL = {
  1: { pl: 'Poziom 1', en: 'Level 1', cls: 'text-emerald-300 border-emerald-400/40' },
  2: { pl: 'Poziom 2', en: 'Level 2', cls: 'text-sky-300 border-sky-400/40' },
  3: { pl: 'Poziom 3', en: 'Level 3', cls: 'text-fuchsia-300 border-fuchsia-400/40' },
} as const;

export const fmtTime = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

export function Timer({ from }: { from: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  return <>{fmtTime(now - from)}</>;
}

type Icon = LucideIcon;

/** Karta sekcji z nagłówkiem (ikona + tytuł + opcjonalnie coś po prawej). */
export function Section({ icon: I, title, right, children, tone = 'default', className = '' }: { icon?: Icon; title: string; right?: ReactNode; children: ReactNode; tone?: 'default' | 'accent' | 'warn'; className?: string }) {
  const border = tone === 'accent' ? 'border-sky-400/40' : tone === 'warn' ? 'border-amber-400/40' : 'border-ink-600';
  return (
    <section className={`rounded-xl border ${border} bg-ink-850/80 ${className}`}>
      <header className="flex items-center gap-2 border-b border-ink-700/80 px-3 py-2">
        {I && <I size={14} strokeWidth={2} className="shrink-0 text-slate-400" />}
        <h3 className="flex-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">{title}</h3>
        {right}
      </header>
      <div className="p-3">{children}</div>
    </section>
  );
}

/** Przycisk-opcja (pytanie, czynność, decyzja). */
export function OptionButton({ icon: I, children, onClick, disabled, tone = 'default', hint }: { icon?: Icon; children: ReactNode; onClick?: () => void; disabled?: boolean; tone?: 'default' | 'warn' | 'danger'; hint?: string }) {
  const cls =
    tone === 'warn'
      ? 'border-amber-400/40 text-amber-100 hover:border-amber-300 hover:bg-amber-400/10'
      : tone === 'danger'
        ? 'border-red-400/40 text-red-100 hover:border-red-300 hover:bg-red-400/10'
        : 'border-ink-600 text-slate-200 hover:border-sky-400/60 hover:bg-sky-400/5 hover:text-white';
  return (
    <button onClick={onClick} disabled={disabled} className={`flex w-full items-start gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors disabled:cursor-default disabled:opacity-50 ${cls}`}>
      {I && <I size={14} className="mt-px shrink-0 opacity-70" />}
      <span className="flex-1">{children}</span>
      {hint && <span className="shrink-0 text-[10px] text-slate-500">{hint}</span>}
    </button>
  );
}

export function Pill({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-px text-[10px] ${className}`}>{children}</span>;
}
