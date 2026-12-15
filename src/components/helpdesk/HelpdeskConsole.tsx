/** Dolny pulpit narzędzi Help Desku (terminal, pulpit użytkownika, ADUC, M365, baza wiedzy) – ładowany dopiero po wejściu w tryb Help Desk. */
import { ConsoleTabs } from './AducConsole';
import { Terminal } from './Terminal';

export default function HelpdeskConsole() {
  return (
    <ConsoleTabs>
      <Terminal />
    </ConsoleTabs>
  );
}
