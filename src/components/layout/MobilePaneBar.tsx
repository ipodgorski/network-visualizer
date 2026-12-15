/** Dolny pasek na telefonie w trakcie zgłoszenia: przełącza widok między zgłoszeniem, narzędziami i mapą. */
import { ClipboardList, Network, Wrench, type LucideIcon } from 'lucide-react';
import { useT } from '../../i18n/useT';
import { useUi, type MobilePane } from '../../state/uiStore';

const LABELS: Record<MobilePane, { pl: string; en: string }> = {
  ticket: { pl: 'Zgłoszenie', en: 'Ticket' },
  tools: { pl: 'Narzędzia', en: 'Tools' },
  map: { pl: 'Mapa', en: 'Map' },
};
const ICONS: Record<MobilePane, LucideIcon> = { ticket: ClipboardList, tools: Wrench, map: Network };

export function MobilePaneBar() {
  const { lang } = useT();
  const pane = useUi((s) => s.mobilePane);
  const setPane = useUi((s) => s.setMobilePane);
  return (
    <nav aria-label={lang === 'en' ? 'View' : 'Widok'} className="fixed inset-x-0 bottom-0 z-40 grid h-12 grid-cols-3 border-t border-ink-600 bg-ink-950/95 backdrop-blur lg:hidden">
      {(Object.keys(LABELS) as MobilePane[]).map((p) => {
        const Icon = ICONS[p];
        return (
          <button key={p} onClick={() => setPane(p)} aria-pressed={pane === p} className={`flex flex-col items-center justify-center gap-0.5 text-[11px] ${pane === p ? 'text-sky-300' : 'text-slate-400'}`}>
            <Icon size={17} />
            {LABELS[p][lang]}
          </button>
        );
      })}
    </nav>
  );
}
