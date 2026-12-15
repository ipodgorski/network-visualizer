/**
 * Kolejki wydruku: wspólna kolejka PRN-BIURO na serwerze wydruku FS01 i lokalna kolejka na komputerze.
 * Liczone z awarii zgłoszenia (flagi) – ten sam stan widać w oknie kolejki na pulpicie i w Get-PrintJob.
 * UPROSZCZENIE: zadania są stałe (nie przybywa nowych), a usunięcie jednego zapamiętujemy flagą w sesji.
 */
import type { DeviceId, Fault } from '../types';
import { flagOf } from './m365';

export type JobStatus = 'error' | 'waiting' | 'offline';

export interface PrintJob {
  id: number;
  document: string;
  owner: string;
  pages: number;
  size: string;
  submitted: string;
  status: JobStatus;
}

/** Nazwa wspólnej kolejki na serwerze (\\FS01\PRN-BIURO). */
export const SHARED_QUEUE = 'PRN-BIURO';

/** Kolejka zablokowana przez jedno ogromne zadanie: za nim czekają wydruki czterech osób. */
const STUCK: PrintJob[] = [
  { id: 1, document: 'Katalog_2027.pdf', owner: 'pnowak', pages: 186, size: '412 MB', submitted: '09:41', status: 'error' },
  { id: 2, document: 'Faktura_FV_1203.pdf', owner: 'jkowalska', pages: 1, size: '182 KB', submitted: '09:52', status: 'waiting' },
  { id: 3, document: 'Umowa_najmu.docx', owner: 'mzielinski', pages: 4, size: '96 KB', submitted: '09:55', status: 'waiting' },
  { id: 4, document: 'Faktura_FV_1203.pdf', owner: 'jkowalska', pages: 1, size: '182 KB', submitted: '09:58', status: 'waiting' },
  { id: 5, document: 'Raport_grudzien.xlsx', owner: 'kwojcik', pages: 3, size: '64 KB', submitted: '10:02', status: 'waiting' },
  { id: 6, document: 'Faktura_FV_1203.pdf', owner: 'jkowalska', pages: 1, size: '182 KB', submitted: '10:05', status: 'waiting' },
  { id: 7, document: 'Oferta_Kowalczyk.pdf', owner: 'awozniak', pages: 2, size: '240 KB', submitted: '10:07', status: 'waiting' },
];

/** Zadania czekające na komputerze, gdy drukarka jest w trybie offline. */
const OFFLINE: Omit<PrintJob, 'owner'>[] = [
  { id: 1, document: 'Faktura_FV_1203.pdf', pages: 1, size: '182 KB', submitted: '09:52', status: 'offline' },
  { id: 2, document: 'Faktura_FV_1203.pdf', pages: 1, size: '182 KB', submitted: '09:58', status: 'offline' },
  { id: 3, document: 'Faktura_FV_1203.pdf', pages: 1, size: '182 KB', submitted: '10:05', status: 'offline' },
];

const cancelled = (faults: Fault[], queue: string, id: number) => !!flagOf(faults, 'printJobCancelled', `${queue}:${id}`) || !!flagOf(faults, 'printQueuePurged', queue);

/** Zadania we wspólnej kolejce na FS01. */
export function serverJobs(faults: Fault[]): PrintJob[] {
  if (!flagOf(faults, 'printQueueStuck', SHARED_QUEUE)) return [];
  return STUCK.filter((j) => !cancelled(faults, SHARED_QUEUE, j.id));
}

/** Czy na tym komputerze zaznaczono „Użyj drukarki w trybie offline”. */
export const offlineMode = (faults: Fault[], host: DeviceId) => !!flagOf(faults, 'printerOfflineMode', host);

/**
 * Kolejka widziana z komputera: w trybie offline – zadania czekające lokalnie, w przeciwnym razie
 * zadania ze wspólnej kolejki serwera (okno kolejki drukarki sieciowej pokazuje kolejkę serwera).
 */
export function queueFor(faults: Fault[], host: DeviceId, user: string): { queue: string; offline: boolean; jobs: PrintJob[] } {
  if (offlineMode(faults, host)) return { queue: host, offline: true, jobs: OFFLINE.filter((j) => !cancelled(faults, host, j.id)).map((j) => ({ ...j, owner: user })) };
  return { queue: SHARED_QUEUE, offline: false, jobs: serverJobs(faults) };
}
