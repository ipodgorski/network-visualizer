/** Teksty interfejsu: EventViewer (PL/EN). */
import type { EventLevel, EventLogName } from '../../engine/events';

export const eventViewerTxt = {
  pl: {
    logs: 'Dzienniki systemu Windows',
    names: { System: 'System', Application: 'Aplikacja', Security: 'Zabezpieczenia' } as Record<EventLogName, string>,
    computer: 'Komputer',
    local: 'lokalny',
    onlyProblems: 'Tylko błędy i ostrzeżenia',
    level: 'Poziom',
    date: 'Data i godzina',
    source: 'Źródło',
    id: 'Identyfikator zdarzenia',
    levels: { Error: 'Błąd', Warning: 'Ostrzeżenie', Information: 'Informacje', 'Audit Success': 'Inspekcja sukcesów', 'Audit Failure': 'Inspekcja niepowodzeń' } as Record<EventLevel, string>,
    none: 'Brak zdarzeń do wyświetlenia.',
    pick: 'Kliknij zdarzenie, żeby zobaczyć jego treść.',
    unreachable: 'Nie można połączyć się z komputerem: serwer RPC jest niedostępny.',
    tip: 'Wskazówka: szukaj czerwonych i żółtych wpisów z godziny, o której zaczął się problem.',
  },
  en: {
    logs: 'Windows Logs',
    names: { System: 'System', Application: 'Application', Security: 'Security' } as Record<EventLogName, string>,
    computer: 'Computer',
    local: 'local',
    onlyProblems: 'Errors and warnings only',
    level: 'Level',
    date: 'Date and Time',
    source: 'Source',
    id: 'Event ID',
    levels: { Error: 'Error', Warning: 'Warning', Information: 'Information', 'Audit Success': 'Audit Success', 'Audit Failure': 'Audit Failure' } as Record<EventLevel, string>,
    none: 'No events to display.',
    pick: 'Click an event to see its details.',
    unreachable: 'Cannot connect to the computer: the RPC server is unavailable.',
    tip: 'Tip: look for red and yellow entries from the time the problem started.',
  },
};
