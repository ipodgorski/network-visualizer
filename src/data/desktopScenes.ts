/**
 * Dodatki do pulpitu Windows zależne od zgłoszenia i wariantu – to, czego nie da się wyliczyć z sieci:
 * tryb ekranu, poczta, komunikaty, zacięty papier, zawartość dysku.
 */
import type { DeskOverride } from '../engine/desktop';
import type { LocalizedText } from '../types';

const T = (pl: string, en: string): LocalizedText => ({ pl, en });

export const DESK_SCENES: Record<string, (variantId: string) => DeskOverride> = {
  'logon-dns': () => ({ logon: T('Obecnie nie ma serwerów logowania dostępnych do obsłużenia żądania logowania.', 'There are currently no logon servers available to service the logon request.') }),
  'second-monitor': () => ({ display: 'duplicate' }),
  // Kierownik IT włożył firmowy pendrive testowy
  'usb-block': () => ({ usb: true }),
  'monitor-black': () => ({ localScreenDark: true }),
  'printer-not-printing': (v) => (v === 'paper-jam' ? { printer: 'jam' } : {}),
  'disk-full': () => ({
    folders: [
      ['Wideo (nagrania Teams)', 180.2],
      ['Pliki tymczasowe', 6.1],
      ['Kosz', 4.0],
      ['Dokumenty', 3.9],
      ['Pobrane', 2.4],
    ],
  }),
  'install-software': () => ({
    popups: [T('Kontrola konta użytkownika: Czy chcesz zezwolić tej aplikacji („SuperPDF_Pro_Free_setup.exe”, wydawca: nieznany) na wprowadzanie zmian? Podaj hasło administratora.', 'User Account Control: Do you want to allow this app ("SuperPDF_Pro_Free_setup.exe", publisher: unknown) to make changes? Enter an administrator password.')],
  }),
  'guest-wifi': () => ({ popups: [T('Nie można połączyć z tą siecią (Firma-Goscie).', "Can't connect to this network (Firma-Goscie).")] }),
  phishing: () => ({
    mails: [
      {
        from: 'it-support@firma-local-poczta.com',
        subject: T('PILNE: Twoja skrzynka jest pełna', 'URGENT: Your mailbox is full'),
        body: T('Twoja skrzynka przekroczyła limit. Zaloguj się w ciągu 24 godzin, aby nie stracić poczty: http://firma-local-poczta.com/login', 'Your mailbox is over its limit. Log in within 24 hours so you do not lose mail: http://firma-local-poczta.com/login'),
        time: '10:41',
        suspicious: true,
      },
    ],
  }),
  'new-employee': () => ({
    mails: [
      { from: 'kadry@firma.local', subject: T('Wniosek: konto dla Ewy Nowickiej (Sprzedaż)', 'Request: account for Ewa Nowicka (Sales)'), body: T('Umowa od 21.12. Stanowisko: handlowiec. Uprawnienia: jak pozostali handlowcy. Przełożona: Agnieszka Woźniak.', 'Contract from 21 Dec. Position: sales rep. Permissions: same as other sales reps. Manager: Agnieszka Woźniak.'), time: '09:12' },
    ],
  }),
};
