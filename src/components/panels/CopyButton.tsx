import { useState } from 'react';
import { useT } from '../../i18n/useT';

export function CopyButton({ text }: { text: string }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  return (
    <button
      className="rounded-md border border-ink-600 bg-ink-800 px-2 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-accent hover:text-white"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          /* schowek niedostępny (np. brak HTTPS) – ignorujemy */
        }
      }}
    >
      {copied ? t('copied') : t('copy')}
    </button>
  );
}
