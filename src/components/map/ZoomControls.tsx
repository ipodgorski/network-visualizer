import { useT } from '../../i18n/useT';

export function ZoomControls({ onIn, onOut, onReset }: { onIn: () => void; onOut: () => void; onReset: () => void }) {
  const { t } = useT();
  const btn = 'grid h-9 w-9 place-items-center text-slate-300 hover:bg-ink-700 hover:text-white transition-colors';
  return (
    <div className="absolute right-3 top-3 flex flex-col overflow-hidden rounded-xl border border-ink-600 bg-ink-900/85 backdrop-blur">
      <button className={btn} onClick={onIn} aria-label={t('zoomIn')} title={t('zoomIn')}>
        <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M8 3v10M3 8h10" /></svg>
      </button>
      <button className={btn} onClick={onOut} aria-label={t('zoomOut')} title={t('zoomOut')}>
        <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 8h10" /></svg>
      </button>
      <button className={btn} onClick={onReset} aria-label={t('zoomReset')} title={t('zoomReset')}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" /></svg>
      </button>
    </div>
  );
}
