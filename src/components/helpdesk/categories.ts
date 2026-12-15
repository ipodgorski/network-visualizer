import type { TicketCategory } from '../../types';

/** Kategorie zgłoszeń – nazwy i kolory (do filtra i plakietek). */
export const CATEGORY: Record<TicketCategory, { pl: string; en: string; cls: string }> = {
  ad: { pl: 'Konta i AD', en: 'Accounts & AD', cls: 'border-indigo-400/40 text-indigo-200' },
  network: { pl: 'Sieć', en: 'Network', cls: 'border-sky-400/40 text-sky-200' },
  hardware: { pl: 'Sprzęt', en: 'Hardware', cls: 'border-orange-400/40 text-orange-200' },
  printer: { pl: 'Drukarki', en: 'Printers', cls: 'border-teal-400/40 text-teal-200' },
  software: { pl: 'Oprogramowanie', en: 'Software', cls: 'border-violet-400/40 text-violet-200' },
  security: { pl: 'Bezpieczeństwo', en: 'Security', cls: 'border-rose-400/40 text-rose-200' },
};

