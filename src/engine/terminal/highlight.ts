/**
 * Kolorowanie wpisywanego polecenia jak w PowerShellu (PSReadLine): polecenie żółte, parametry szare,
 * teksty w cudzysłowie turkusowe, zmienne zielone, liczby białe, komentarze ciemnozielone.
 * UPROSZCZENIE: prosty skaner zamiast pełnego parsera PowerShella – wystarcza do poleceń z symulatora.
 */

export type PsToken = 'command' | 'parameter' | 'string' | 'variable' | 'number' | 'operator' | 'comment' | 'keyword' | 'type' | 'default';

export interface PsPart {
  text: string;
  kind: PsToken;
}

/** Kolory domyślnego schematu Windows Terminal („Campbell”) dla kolorów PSReadLine. */
export const PS_COLORS: Record<PsToken, string> = {
  command: '#F9F1A5', // Yellow
  parameter: '#767676', // DarkGray
  operator: '#767676', // DarkGray
  string: '#3A96DD', // DarkCyan
  variable: '#16C60C', // Green
  keyword: '#16C60C', // Green
  number: '#F2F2F2', // White
  comment: '#13A10E', // DarkGreen
  type: '#CCCCCC', // Gray
  default: '#CCCCCC', // kolor tekstu konsoli
};

const KEYWORDS = new Set(['if', 'else', 'elseif', 'foreach', 'for', 'while', 'do', 'switch', 'function', 'return', 'try', 'catch', 'finally', 'param', 'begin', 'process', 'end', 'in']);
const NUMBER = /^-?(0x[0-9a-f]+|\d+(\.\d+)?)(kb|mb|gb|tb)?$/i;
const STOP = /[\s|;,"'(){}]/;
/** Operatory porównania PowerShella (-eq, -like…) – szare jak parametry, ale to inny rodzaj słowa. */
const OPERATORS = new Set(['-eq', '-ne', '-gt', '-ge', '-lt', '-le', '-like', '-notlike', '-match', '-notmatch', '-contains', '-notcontains', '-in', '-notin', '-and', '-or', '-not', '-is', '-isnot', '-replace', '-split', '-join']);

export function highlightPs(line: string): PsPart[] {
  const out: PsPart[] = [];
  const push = (text: string, kind: PsToken) => {
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += text;
    else out.push({ text, kind });
  };
  let i = 0;
  let expectCommand = true;
  while (i < line.length) {
    const c = line[i];
    if (/\s/.test(c)) {
      push(c, 'default');
      i++;
      continue;
    }
    if (c === '#') {
      push(line.slice(i), 'comment');
      break;
    }
    if (c === '"' || c === "'") {
      const end = line.indexOf(c, i + 1);
      const stop = end < 0 ? line.length : end + 1;
      push(line.slice(i, stop), 'string');
      i = stop;
      expectCommand = false;
      continue;
    }
    if (c === ',') {
      push(c, 'operator');
      i++;
      continue;
    }
    if (c === '|' || c === ';') {
      push(c, c === '|' ? 'operator' : 'default');
      i++;
      expectCommand = true;
      continue;
    }
    if (c === '(' || c === '{') {
      push(c, 'default');
      i++;
      expectCommand = true;
      continue;
    }
    if (c === ')' || c === '}') {
      push(c, 'default');
      i++;
      continue;
    }
    if (c === '$') {
      const m = /^\$(\{[^}]*\}?|[\w:]*)/.exec(line.slice(i))!;
      push(m[0], 'variable');
      i += m[0].length;
      expectCommand = false;
      continue;
    }
    if (c === '[' && expectCommand) {
      const end = line.indexOf(']', i);
      const stop = end < 0 ? line.length : end + 1;
      push(line.slice(i, stop), 'type');
      i = stop;
      continue;
    }
    // Zwykłe słowo: do spacji, potoku, cudzysłowu albo nawiasu
    let j = i + 1;
    // Parametr z dwukropkiem (-Enabled:$false) kończy się na dwukropku
    while (j < line.length && !STOP.test(line[j]) && !(c === '-' && line[j - 1] === ':')) j++;
    const word = line.slice(i, j);
    const lower = word.toLowerCase();
    let kind: PsToken = 'default';
    if (expectCommand) {
      kind = KEYWORDS.has(lower) ? 'keyword' : 'command';
      expectCommand = KEYWORDS.has(lower);
    } else if (NUMBER.test(word)) kind = 'number';
    else if (OPERATORS.has(lower)) kind = 'operator';
    else if (/^-[a-z]/i.test(word)) kind = 'parameter';
    else if (/^(=|\+=|>|>>|2>|2>&1|<)$/.test(word)) {
      kind = 'operator';
      // Po przypisaniu ($u = Get-ADUser …) znowu zaczyna się polecenie
      if (word === '=' || word === '+=') expectCommand = true;
    }
    push(word, kind);
    i = j;
  }
  return out;
}
