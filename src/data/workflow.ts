/**
 * Procedury pracy Help Desku: do kogo eskalować i kiedy.
 * UPROSZCZENIE: w prawdziwej firmie są tu konkretne kolejki w systemie zgłoszeń (np. „IT-L2-Serwery”).
 */
import type { EscalationTarget, LocalizedText } from '../types';

const t = (pl: string, en: string): LocalizedText => ({ pl, en });

export const ESCALATION_TARGETS: Record<EscalationTarget, { label: LocalizedText; when: LocalizedText }> = {
  l2: { label: t('II linia – administratorzy', 'Second line – administrators'), when: t('serwery, sieć rdzeniowa, zmiany wymagające uprawnień admina', 'servers, core network, changes needing admin rights') },
  vendor: { label: t('Serwis / dostawca sprzętu', 'Hardware vendor / service'), when: t('naprawa gwarancyjna, uszkodzony sprzęt', 'warranty repair, broken hardware') },
  security: { label: t('Zespół bezpieczeństwa IT', 'IT security team'), when: t('incydenty, podejrzenie włamania, wyciek danych', 'incidents, suspected breach, data leak') },
  owner: { label: t('Właściciel danych / przełożony', 'Data owner / manager'), when: t('zgoda na dostęp do danych lub zakup', 'approval for data access or a purchase') },
};
