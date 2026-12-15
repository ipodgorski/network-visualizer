/**
 * Polecenia do odczytu zasad domeny i kolejek wydruku:
 * Get-ADDefaultDomainPasswordPolicy, Get-GPOReport, Get-PrintJob.
 * Wyniki liczone z bieżącego stanu AD (razem ze zmianami zrobionymi w sesji) i z flag zgłoszenia.
 */
import { domainPolicy } from '../ad';
import { POLICIES, POLICY_FOLDERS } from '../../data/gpoCatalog';
import { getDevice } from '../network';
import { offlineMode, queueFor, serverJobs, SHARED_QUEUE, type PrintJob } from '../printQueue';
import { param } from './admin';
import type { Command, Line, TermCtx, TermResult } from './types';

const L = (text: string, tone?: Line['tone']): Line => ({ text, tone });

/** Minuty → zapis TimeSpan z PowerShell (00:15:00). */
const span = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}:00`;

function dcDown(ctx: TermCtx): TermResult | null {
  const dc = getDevice(ctx.topo, 'DC01');
  if (dc.interfaces.every((i) => i.status !== 'up')) return { lines: [L('Unable to contact the server. This may be because this server does not exist, it is currently down, or it does not have the Active Directory Web Services running.', 'err')] };
  return null;
}

// ───────────────────────── zasady haseł domeny ─────────────────────────
const getPasswordPolicy: Command['run'] = (_args, ctx) => {
  const down = dcDown(ctx);
  if (down) return down;
  const p = domainPolicy(ctx.ad);
  const row = (k: string, v: string, tone?: Line['tone']) => L(`${k.padEnd(28)}: ${v}`, tone);
  return {
    lines: [
      L(''),
      row('ComplexityEnabled', p.complexity ? 'True' : 'False', p.complexity ? undefined : 'warn'),
      row('DistinguishedName', 'DC=firma,DC=local'),
      row('LockoutDuration', span(p.lockoutMinutes || 30)),
      row('LockoutObservationWindow', span(p.lockoutMinutes || 30)),
      row('LockoutThreshold', String(p.lockoutThreshold), p.lockoutThreshold ? undefined : 'warn'),
      row('MaxPasswordAge', '90.00:00:00'),
      row('MinPasswordAge', '1.00:00:00'),
      row('MinPasswordLength', String(p.minLength), p.minLength >= 8 ? undefined : 'warn'),
      row('objectClass', '{domainDNS}'),
      row('PasswordHistoryCount', '24'),
      row('ReversibleEncryptionEnabled', 'False'),
      L(''),
    ],
  };
};

// ───────────────────────── raport GPO ─────────────────────────
/**
 * Get-GPOReport -Name <GPO> -ReportType Html: co jest ustawione w zasadzie i gdzie jest podpięta.
 * UPROSZCZENIE: prawdziwe polecenie zwraca dokument HTML/XML; tu pokazujemy jego treść jako tekst.
 */
const getGpoReport: Command['run'] = (args, ctx) => {
  const name = param(args, 'name') ?? args.find((a) => !a.startsWith('-') && !/^(html|xml)$/i.test(a));
  if (!name) return { lines: [L("Get-GPOReport : Missing an argument for parameter 'Name'. Example: Get-GPOReport -Name GPO_Tapeta -ReportType Html", 'err')] };
  const gpo = ctx.ad.gpos.find((g) => g.name.toLowerCase() === name.toLowerCase());
  if (!gpo) return { lines: [L(`Get-GPOReport : A GPO with the name "${name}" was not found in the firma.local domain.`, 'err')] };
  const out: Line[] = [L(''), L(gpo.name), L('='.repeat(gpo.name.length)), L('Links'), ...(gpo.linkedTo.length ? gpo.linkedTo.map((l) => L(`    ${l === 'DC=firma,DC=local' ? 'firma.local' : `${l},DC=firma,DC=local`}   Enforced: No   Link Status: Enabled`)) : [L('    (none) – the GPO is not linked anywhere and applies to nobody', 'warn')]), L('')];
  for (const scope of ['computer', 'user'] as const) {
    const set = POLICIES.filter((p) => POLICY_FOLDERS.find((f) => f.id === p.folder)?.scope === scope && gpo.policies?.[p.key]);
    out.push(L(scope === 'computer' ? 'Computer Configuration (Enabled)' : 'User Configuration (Enabled)'));
    if (!set.length) out.push(L('    No settings defined.', 'muted'));
    let lastFolder = '';
    for (const p of set) {
      const v = gpo.policies![p.key];
      if (p.folder !== lastFolder) out.push(L(`    ${POLICY_FOLDERS.find((f) => f.id === p.folder)!.path.map((x) => x.en).join('/')}`, 'muted'));
      lastFolder = p.folder;
      out.push(L(`        ${p.name.en.padEnd(60)} ${v.state === 'enabled' ? 'Enabled' : 'Disabled'}${v.value !== undefined ? `  (${v.value})` : ''}`));
    }
    out.push(L(''));
  }
  return { lines: out };
};

// ───────────────────────── zadania wydruku ─────────────────────────
const STATUS: Record<PrintJob['status'], string> = { error: 'Error, Printing', waiting: 'Normal', offline: 'Offline' };

/** Get-PrintJob -PrinterName PRN-BIURO -ComputerName FS01 (kolejka serwera) albo bez -ComputerName (lokalnie). */
const getPrintJob: Command['run'] = (args, ctx) => {
  const printer = param(args, 'printername') ?? args.find((a) => !a.startsWith('-'));
  const server = param(args, 'computername');
  if (!printer) return { lines: [L("Get-PrintJob : Missing an argument for parameter 'PrinterName'. Example: Get-PrintJob -PrinterName PRN-BIURO -ComputerName FS01", 'err')] };
  const known = /prn-biuro/i.test(printer);
  if (!known) return { lines: [L(`Get-PrintJob : The specified printer was not found. (${printer})`, 'err')] };
  const onServer = !!server && /^fs01/i.test(server);
  if (server && !onServer) return { lines: [L(`Get-PrintJob : The spooler service is not reachable on ${server}.`, 'err')] };
  const faults = ctx.faults ?? [];
  const local = !onServer && offlineMode(faults, ctx.host);
  const jobs = onServer ? serverJobs(faults) : local ? queueFor(faults, ctx.host, ctx.user).jobs : serverJobs(faults);
  if (!jobs.length) return { lines: [L('')] };
  const where = onServer ? 'FS01' : getDevice(ctx.topo, ctx.host).hostname;
  return {
    lines: [
      L(''),
      L('Id  ComputerName  PrinterName  DocumentName           SubmittedTime     UserName     JobStatus'),
      L('--  ------------  -----------  ------------           -------------     --------     ---------'),
      ...jobs.map((j) => L(`${String(j.id).padEnd(4)}${where.padEnd(14)}${SHARED_QUEUE.padEnd(13)}${j.document.padEnd(23)}${`15.12.2026 ${j.submitted}`.padEnd(18)}${j.owner.padEnd(13)}${STATUS[j.status]}`, j.status === 'error' ? 'err' : j.status === 'offline' ? 'warn' : undefined)),
      L(''),
    ],
  };
};

export const policyCommands: Command[] = [
  { names: ['get-addefaultdomainpasswordpolicy'], usage: 'Get-ADDefaultDomainPasswordPolicy', scope: 'windows', run: getPasswordPolicy },
  { names: ['get-gporeport'], usage: 'Get-GPOReport -Name <GPO> -ReportType Html', scope: 'windows', run: getGpoReport },
  { names: ['get-printjob'], usage: 'Get-PrintJob -PrinterName PRN-BIURO [-ComputerName FS01]', scope: 'windows', run: getPrintJob },
];
