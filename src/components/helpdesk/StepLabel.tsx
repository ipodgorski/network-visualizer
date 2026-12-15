/**
 * Krok ścieżki rozwiązania z ikoną zamiast emoji: dane zgłoszeń oznaczają kroki prefiksami
 * „🔎” (sprawdzenie), „💬” (pytanie do użytkownika), „🔐” (tożsamość), „⚙” (czynność w narzędziu).
 */
import { KeyRound, MessageSquare, Search, Settings2, SquareTerminal, type LucideIcon } from 'lucide-react';

const KINDS: [string, LucideIcon, string][] = [
  ['🔎', Search, 'text-sky-300'],
  ['💬', MessageSquare, 'text-violet-300'],
  ['🔐', KeyRound, 'text-amber-300'],
  ['⚙', Settings2, 'text-emerald-300'],
];

export function splitStep(step: string): { Icon: LucideIcon; cls: string; text: string } {
  for (const [mark, Icon, cls] of KINDS) if (step.startsWith(mark)) return { Icon, cls, text: step.slice(mark.length).trim() };
  return { Icon: SquareTerminal, cls: 'text-slate-400', text: step };
}

export function StepLabel({ step }: { step: string }) {
  const { Icon, cls, text } = splitStep(step);
  return (
    <span className="inline-flex items-start gap-1.5">
      <Icon size={12} className={`mt-[2px] shrink-0 ${cls}`} aria-hidden />
      <span>{text}</span>
    </span>
  );
}
