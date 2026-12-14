/**
 * Blok kodu z lekkim podświetlaniem składni (Cisco IOS / PowerShell) bez zewnętrznych bibliotek.
 * UPROSZCZENIE: podświetlanie oparte na kilku wyrażeniach regularnych, nie na pełnym parserze.
 */
import { Fragment, type ReactNode } from 'react';
import type { ConfigSnippet } from '../../types';
import { CopyButton } from './CopyButton';

function highlightLine(line: string, lang: ConfigSnippet['language']): ReactNode {
  if (lang === 'cisco' && /^\s*!/.test(line)) return <span className="text-slate-500">{line}</span>;
  if (lang === 'powershell' && /^\s*#/.test(line)) return <span className="text-slate-500">{line}</span>;
  const re =
    lang === 'cisco'
      ? /(\b(?:interface|ip|vlan|switchport|no|name|description|access-list|permit|deny|nat|route|spanning-tree|helper-address|access-group|trunk|mode|encapsulation|routing|default-gateway)\b)|(\b\d{1,3}(?:\.\d{1,3}){3}\b)|(\b(?:Gi|GigabitEthernet|TenGigabitEthernet|Vlan)\S*)/g
      : /(\b[A-Z][a-z]+-[A-Za-z]+\b)|(\b\d{1,3}(?:\.\d{1,3}){3}\b)|(-[A-Z][A-Za-z]+\b)|(\$\w+)|("[^"]*")/g;
  const parts: ReactNode[] = [];
  let last = 0;
  for (const m of line.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > last) parts.push(line.slice(last, i));
    const cls =
      lang === 'cisco'
        ? m[1] ? 'text-sky-300' : m[2] ? 'text-amber-300' : 'text-emerald-300'
        : m[1] ? 'text-sky-300' : m[2] ? 'text-amber-300' : m[3] ? 'text-violet-300' : m[4] ? 'text-emerald-300' : 'text-orange-200';
    parts.push(<span key={i} className={cls}>{m[0]}</span>);
    last = i + m[0].length;
  }
  parts.push(line.slice(last));
  return parts;
}

export function CodeBlock({ snippet }: { snippet: ConfigSnippet }) {
  return (
    <div className="overflow-hidden rounded-lg border border-ink-600 bg-ink-950">
      <div className="flex items-center justify-between border-b border-ink-700 px-3 py-1.5">
        <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">{snippet.language === 'cisco' ? 'Cisco IOS' : 'PowerShell'}</span>
        <CopyButton text={snippet.code} />
      </div>
      <pre className="scrollbar-thin overflow-x-auto p-3 font-mono text-[11.5px] leading-relaxed text-slate-300">
        {snippet.code.split('\n').map((l, i) => (
          <Fragment key={i}>
            {highlightLine(l, snippet.language)}
            {'\n'}
          </Fragment>
        ))}
      </pre>
    </div>
  );
}
