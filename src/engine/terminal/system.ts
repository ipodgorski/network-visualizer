/**
 * Polecenia „systemowe” Help Desku: dsregcmd (dołączenie do Entra ID), manage-bde (BitLocker),
 * nltest (kontroler domeny i relacja zaufania), w32tm (czas w domenie), tasklist / taskkill (procesy).
 * Wyniki w formacie zbliżonym do prawdziwego Windows, liczone ze stanu komputera, AD i awarii zgłoszenia.
 * UPROSZCZENIE: terminal działa z uprawnieniami administratora, a każdy komputer ma tę samą listę procesów tła.
 */
import { findUser } from '../ad';
import { canLocateDc, DC_IP, reachIp } from '../diagnostics';
import { deriveCloud, flagOf } from '../m365';
import { getDevice } from '../network';
import type { Command, Line, TermCtx, TermResult } from './types';

const L = (text: string, tone?: Line['tone']): Line => ({ text, tone });
const sim = (ctx: TermCtx, pl: string, en: string) => (ctx.lang === 'en' ? en : pl);
const DOMAIN = 'firma.local';
const flagAt = (ctx: TermCtx, key: string, target = ctx.host) => flagOf(ctx.faults ?? [], key, target);
const serviceStopped = (ctx: TermCtx, name: string) => getDevice(ctx.topo, ctx.host).services?.some((s) => s.name === name && !s.running) ?? false;
const isDomainPc = (ctx: TermCtx) => !!getDevice(ctx.topo, ctx.host).adComputer || getDevice(ctx.topo, ctx.host).kind === 'server';

/** Stały „losowy” ciąg z nazwy komputera – żeby identyfikatory były te same przy każdym wywołaniu. */
function hashHex(s: string, len: number): string {
  let h = 2166136261;
  let out = '';
  for (let i = 0; out.length < len; i++) {
    h ^= s.charCodeAt(i % s.length) + i;
    h = Math.imul(h, 16777619) >>> 0;
    out += h.toString(16).padStart(8, '0');
  }
  return out.slice(0, len).toUpperCase();
}
const guid = (s: string) => {
  const x = hashHex(s, 32).toLowerCase();
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
};
const kv = (k: string, v: string, w = 30) => L(`${k.padStart(w)} : ${v}`);

// ───────────────────────── dsregcmd ─────────────────────────
function dsregcmd(args: string[], ctx: TermCtx): TermResult {
  if (!args.some((a) => a.toLowerCase() === '/status')) return { lines: [L('DSREGCMD switches'), L('                        /? : Displays the help message for DSREGCMD'), L('                   /status : Displays the device join status'), L('                    /leave : Performs Hybrid Unjoin'), L('                    /debug : Displays debug messages')] };
  const dev = getDevice(ctx.topo, ctx.host);
  const joined = isDomainPc(ctx);
  const user = findUser(ctx.ad, ctx.user);
  const blocked = !!flagOf(ctx.faults ?? [], 'signInBlocked', ctx.user);
  const prtProblem = !user ? 'user' : !user.enabled ? 'disabled' : user.passwordExpired ? 'expired' : blocked ? 'blocked' : null;
  const prt = joined && !prtProblem;
  const line = L('+----------------------------------------------------------------------+');
  const lines: Line[] = [
    line,
    L('| Device State                                                         |'),
    line,
    L(''),
    kv('AzureAdJoined', joined ? 'YES' : 'NO'),
    kv('EnterpriseJoined', 'NO'),
    kv('DomainJoined', joined ? 'YES' : 'NO'),
    ...(joined ? [kv('DomainName', 'FIRMA'), kv('Device Name', `${dev.hostname}.${DOMAIN}`)] : [kv('Device Name', dev.hostname)]),
    L(''),
  ];
  if (joined) {
    lines.push(
      line,
      L('| Device Details                                                       |'),
      line,
      L(''),
      kv('DeviceId', guid(dev.hostname)),
      kv('TpmProtected', 'YES'),
      kv('DeviceAuthStatus', dev.trustBroken ? 'FAILED. Device is either disabled or deleted.' : 'SUCCESS', 30),
      L(''),
      line,
      L('| Tenant Details                                                       |'),
      line,
      L(''),
      kv('TenantName', 'Firma Sp. z o.o.'),
      kv('TenantId', guid('firma-tenant')),
      L(''),
    );
  }
  lines.push(line, L('| SSO State                                                            |'), line, L(''), kv('AzureAdPrt', prt ? 'YES' : 'NO'));
  if (prt) lines.push(kv('AzureAdPrtUpdateTime', '2026-12-15 07:56:21.000 UTC'), kv('AzureAdPrtExpiryTime', '2026-12-29 07:56:20.000 UTC'), kv('EnterprisePrt', 'YES'));
  else if (joined) {
    const why: Record<string, string> = { disabled: '0xc0000072 (account disabled)', expired: '0xc0000071 (password expired)', blocked: 'AADSTS50057 (sign-in blocked)', user: '0xc000006d (logon failure)' };
    lines.push(L(''), kv('Attempt Status', why[prtProblem ?? 'user']));
  }
  lines.push(L(''));
  const hint = !joined
    ? sim(ctx, '(Symulator) Komputer nie należy do domeny ani do Entra ID – to laptop gościa.', '(Simulator) The computer is not joined to the domain or Entra ID – it is a guest laptop.')
    : prt
      ? sim(ctx, '(Symulator) Komputer jest w domenie i w Entra ID (hybrydowo), a użytkownik ma token PRT – logowanie do Microsoft 365 działa bez pytania o hasło.', '(Simulator) The computer is in the domain and Entra ID (hybrid), and the user has a PRT – Microsoft 365 sign-in works without asking for a password.')
      : sim(ctx, '(Symulator) Brak tokenu PRT – Outlook i Teams będą pytać o hasło. Sprawdź stan konta.', '(Simulator) No PRT – Outlook and Teams will keep asking for a password. Check the account state.');
  lines.push(L(hint, 'muted'));
  return { lines };
}

// ───────────────────────── manage-bde ─────────────────────────
function recoveryKeyId(ctx: TermCtx): string {
  const cloud = deriveCloud(ctx.faults ?? []);
  const id = cloud.devices.find((d) => d.id === ctx.host)?.recoveryKeyId ?? hashHex(ctx.host, 8);
  return `${id}-${hashHex(`${ctx.host}a`, 4)}-${hashHex(`${ctx.host}b`, 4)}-${hashHex(`${ctx.host}c`, 4)}-${hashHex(`${ctx.host}d`, 12)}`;
}

function manageBde(args: string[], ctx: TermCtx): TermResult {
  const a = args.map((x) => x.toLowerCase());
  const head = [L('BitLocker Drive Encryption: Configuration Tool version 10.0.22621'), L('Copyright (C) 2013 Microsoft Corporation. All rights reserved.'), L('')];
  const encrypted = isDomainPc(ctx);
  if (a.includes('-status')) {
    return {
      lines: [
        ...head,
        L('Volume C: [Windows]'),
        L('[OS Volume]'),
        L(''),
        L('    Size:                 237.84 GB'),
        L('    BitLocker Version:    ' + (encrypted ? '2.0' : 'None')),
        L('    Conversion Status:    ' + (encrypted ? 'Used Space Only Encrypted' : 'Fully Decrypted')),
        L('    Percentage Encrypted: ' + (encrypted ? '100.0%' : '0.0%')),
        L('    Encryption Method:    ' + (encrypted ? 'XTS-AES 128' : 'None')),
        L('    Protection Status:    ' + (encrypted ? 'Protection On' : 'Protection Off'), encrypted ? 'ok' : 'warn'),
        L('    Lock Status:          Unlocked'),
        L('    Identification Field: Unknown'),
        L('    Key Protectors:'),
        ...(encrypted ? [L('        TPM'), L('        Numerical Password')] : [L('        None Found')]),
        L(''),
        L(encrypted ? sim(ctx, '(Symulator) Dysk jest zaszyfrowany. Klucz odzyskiwania („Numerical Password”) jest też zapisany w portalu Intune.', '(Simulator) The disk is encrypted. The recovery key ("Numerical Password") is also stored in the Intune portal.') : sim(ctx, '(Symulator) Dysk NIE jest zaszyfrowany – to prywatny laptop gościa.', '(Simulator) The disk is NOT encrypted – it is a guest\'s private laptop.'), 'muted'),
      ],
    };
  }
  if (a.includes('-protectors') && a.includes('-get')) {
    if (!encrypted) return { lines: [...head, L('Volume C: [Windows]'), L('All Key Protectors'), L(''), L('ERROR: No key protectors found.', 'err')] };
    return {
      lines: [
        ...head,
        L('Volume C: [Windows]'),
        L('All Key Protectors'),
        L(''),
        L('    TPM:'),
        L(`      ID: {${guid(`${ctx.host}tpm`).toUpperCase()}}`),
        L('      PCR Validation Profile:'),
        L('        7, 11'),
        L('        (Uses Secure Boot for integrity validation)'),
        L(''),
        L('    Numerical Password:'),
        L(`      ID: {${recoveryKeyId(ctx)}}`),
        L('      Password:'),
        L('        ******-******-******-******-******-******-******-******'),
        L(''),
        L(sim(ctx, '(Symulator) Pierwsze 8 znaków ID klucza widać na niebieskim ekranie odzyskiwania – po nich dopasowuje się klucz w portalu. Sam klucz podaje się dopiero po weryfikacji tożsamości.', '(Simulator) The first 8 characters of the key ID show on the blue recovery screen – they match the key in the portal. The key itself is given out only after verifying identity.'), 'muted'),
      ],
    };
  }
  return { lines: [...head, L('manage-bde[.exe] -parameter [arguments]'), L(''), L('    -status     Provides information about BitLocker-capable volumes.'), L('    -protectors Manages protection methods for the encryption key.'), L(''), L('Example: manage-bde -status C:'), L('         manage-bde -protectors -get C:')] };
}

// ───────────────────────── nltest ─────────────────────────
function nltest(args: string[], ctx: TermCtx): TermResult {
  const arg = (args[0] ?? '').toLowerCase();
  const dev = getDevice(ctx.topo, ctx.host);
  const joined = isDomainPc(ctx);
  if (arg.startsWith('/sc_verify') || arg.startsWith('/sc_query')) {
    if (!joined) return { lines: [L('I_NetLogonControl failed: Status = 1355 0x54b ERROR_NO_SUCH_DOMAIN', 'err')] };
    const verify = arg.startsWith('/sc_verify');
    if (dev.trustBroken) {
      return {
        lines: [
          L('Flags: 0'),
          L('Trusted DC Name'),
          L('Trusted DC Connection Status Status = 5 0x5 ERROR_ACCESS_DENIED', 'err'),
          ...(verify ? [L('Trust Verification Status = 5 0x5 ERROR_ACCESS_DENIED', 'err')] : []),
          L('The command completed successfully'),
          L(sim(ctx, '(Symulator) Kontroler domeny odrzuca hasło konta komputera – relacja zaufania jest zerwana.', '(Simulator) The domain controller rejects the computer account password – the trust relationship is broken.'), 'muted'),
        ],
      };
    }
    if (!canLocateDc(ctx.topo, ctx.host)) {
      return { lines: [L('Flags: 0'), L('Trusted DC Name'), L('Trusted DC Connection Status Status = 1311 0x51f ERROR_NO_LOGON_SERVERS', 'err'), ...(verify ? [L('Trust Verification Status = 1311 0x51f ERROR_NO_LOGON_SERVERS', 'err')] : []), L('The command completed successfully'), L(sim(ctx, '(Symulator) Komputer nie znajduje kontrolera domeny – sprawdź sieć i DNS.', '(Simulator) The computer cannot find a domain controller – check the network and DNS.'), 'muted')] };
    }
    return { lines: [L('Flags: b0 HAS_IP  HAS_TIMESERV'), L(`Trusted DC Name \\\\DC01.${DOMAIN}`), L('Trusted DC Connection Status Status = 0 0x0 NERR_Success', 'ok'), ...(verify ? [L('Trust Verification Status = 0 0x0 NERR_Success', 'ok')] : []), L('The command completed successfully')] };
  }
  if (arg.startsWith('/dsgetdc')) {
    if (!joined || !canLocateDc(ctx.topo, ctx.host)) return { lines: [L('Getting DC name failed: Status = 1355 0x54b ERROR_NO_SUCH_DOMAIN', 'err'), L(sim(ctx, '(Symulator) Nie udało się znaleźć kontrolera domeny (rekord SRV w DNS albo brak łączności).', '(Simulator) No domain controller found (DNS SRV record or no connectivity).'), 'muted')] };
    return {
      lines: [
        L(`           DC: \\\\DC01.${DOMAIN}`),
        L(`      Address: \\\\${DC_IP}`),
        L(`     Dom Guid: ${guid('firma-domain')}`),
        L(`     Dom Name: ${DOMAIN}`),
        L(`  Forest Name: ${DOMAIN}`),
        L(' Dc Site Name: Default-First-Site-Name'),
        L('Our Site Name: Default-First-Site-Name'),
        L('        Flags: PDC GC DS LDAP KDC TIMESERV WRITABLE DNS_DC DNS_DOMAIN DNS_FOREST CLOSE_SITE FULL_SECRET WS DS_8 DS_9 DS_10'),
        L('The command completed successfully'),
      ],
    };
  }
  if (arg.startsWith('/dclist')) {
    if (!joined || !canLocateDc(ctx.topo, ctx.host)) return { lines: [L('Cannot find DC to get DC list from.Status = 1355 0x54b ERROR_NO_SUCH_DOMAIN', 'err')] };
    return { lines: [L(`Get list of DCs in domain '${DOMAIN}' from '\\\\DC01.${DOMAIN}'.`), L(`    DC01.${DOMAIN} [PDC]  [DS] Site: Default-First-Site-Name`), L('The command completed successfully')] };
  }
  return { lines: [L('Usage: nltest [/OPTIONS]'), L(`    /SC_VERIFY:<Domain> - Verify Secure Channel (np. nltest /sc_verify:${DOMAIN})`), L(`    /DSGETDC:<Domain>   - Call DsGetDcName (np. nltest /dsgetdc:${DOMAIN})`), L(`    /DCLIST:<Domain>    - Get list of DC's for <Domain>`)] };
}

// ───────────────────────── w32tm ─────────────────────────
const NOW_MIN = 10 * 60 + 30; // „teraz” w symulatorze: 10:30
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const W32_STOPPED = 'The following error occurred: The service has not been started. (0x80070426)';

function w32tm(args: string[], ctx: TermCtx): TermResult {
  const a = args.map((x) => x.toLowerCase());
  const dev = getDevice(ctx.topo, ctx.host);
  const stopped = serviceStopped(ctx, 'W32Time');
  const skew = Number(flagAt(ctx, 'clockSkew')?.value ?? 0);
  const fixedSource = (ctx.session.ntpDomain ?? []).includes(ctx.host);
  const badSource = !fixedSource ? flagAt(ctx, 'ntpSource')?.value : undefined;
  const joined = isDomainPc(ctx);
  const isPdc = dev.id === 'DC01';

  if (a.includes('/tz')) return { lines: [L('Time zone: Current:TIME_ZONE_ID_STANDARD Bias: -60min (UTC=LocalTime+Bias)'), L('  [Standard Name:"Central European Standard Time" Bias:0min Date:(M:10 D:5 DoW:0)]'), L('  [Daylight Name:"Central European Summer Time" Bias:-60min Date:(M:3 D:5 DoW:0)]')] };

  if (a.includes('/query')) {
    if (stopped) return { lines: [L(W32_STOPPED, 'err'), L(sim(ctx, '(Symulator) Usługa Czas systemu Windows (W32Time) jest zatrzymana – zegar się nie synchronizuje.', '(Simulator) The Windows Time service (W32Time) is stopped – the clock does not sync.'), 'muted')] };
    const peer = isPdc ? 'tempus1.gum.gov.pl,0x8' : !joined ? 'time.windows.com,0x9' : badSource ? `${badSource},0x8` : `DC01.${DOMAIN}`;
    if (a.includes('/source')) return { lines: [L(badSource ? 'Local CMOS Clock' : peer)] };
    if (a.includes('/peers')) {
      return { lines: [L('#Peers: 1'), L(''), L(`Peer: ${peer}`), L(`State: ${badSource ? 'Pending' : 'Active'}`, badSource ? 'warn' : undefined), L(`Time Remaining: ${badSource ? '412.0000000s' : '815.2031250s'}`), L(`Mode: ${badSource ? '1 (Symmetric Active)' : '3 (Client)'}`), L(`Stratum: ${badSource ? '0 (unspecified)' : '3 (secondary reference - syncd by (S)NTP)'}`), L(`Last Successful Sync Time: ${badSource ? '12.08.2026 09:14:03' : '15.12.2026 09:47:12'}`)] };
    }
    if (a.includes('/configuration')) {
      return { lines: [L('[TimeProviders]'), L(''), L('NtpClient (Local)'), L(`Type: ${!joined || badSource ? 'NTP' : 'NT5DS'} (Local)`, badSource ? 'warn' : undefined), L(`NtpServer: ${!joined ? 'time.windows.com,0x9' : badSource ? `${badSource},0x8` : '(unused)'} (Local)`, badSource ? 'warn' : undefined), L(''), L('MaxPosPhaseCorrection: 4294967295 (Local)'), L('MaxNegPhaseCorrection: 4294967295 (Local)')] };
    }
    if (a.includes('/status')) {
      const lines = badSource
        ? [L('Leap Indicator: 3(not synchronized)', 'warn'), L('Stratum: 0 (unspecified)'), L('Precision: -23 (119.209ns per tick)'), L('Root Delay: 0.0000000s'), L('Root Dispersion: 0.0000000s'), L('ReferenceId: 0x00000000 (unspecified)'), L('Last Successful Sync Time: 12.08.2026 09:14:03', 'warn'), L('Source: Local CMOS Clock', 'warn'), L('Poll Interval: 10 (1024s)')]
        : [L('Leap Indicator: 0(no warning)'), L(`Stratum: ${isPdc ? '2' : '3'} (secondary reference - syncd by (S)NTP)`), L('Precision: -23 (119.209ns per tick)'), L('Root Delay: 0.0156250s'), L('Root Dispersion: 7.7766089s'), L(isPdc ? 'ReferenceId: 0xD4B4B47B (source IP:  212.180.180.123)' : !joined ? 'ReferenceId: 0x33910000 (source IP:  51.145.123.29)' : 'ReferenceId: 0x0A0A0A0A (source IP:  10.10.10.10)'), L('Last Successful Sync Time: 15.12.2026 09:47:12'), L(`Source: ${peer}`), L('Poll Interval: 10 (1024s)')];
      if (badSource) lines.push(L(''), L(sim(ctx, `(Symulator) Komputer od sierpnia nie dostaje czasu: ustawione źródło ${badSource} nie odpowiada. Sprawdź: w32tm /query /configuration.`, `(Simulator) The PC has not received time since August: the configured source ${badSource} does not answer. Check: w32tm /query /configuration.`), 'muted'));
      return { lines };
    }
  }

  if (a.includes('/resync')) {
    if (stopped) return { lines: [L(W32_STOPPED, 'err')] };
    if (badSource) return { lines: [L('Sending resync command to local computer'), L('The computer did not resync because no time data was available.', 'err')] };
    return { lines: [L('Sending resync command to local computer'), L('The command completed successfully.', 'ok')], effects: { action: `pc.timesync:${ctx.host}` } };
  }

  if (a.includes('/config')) {
    if (stopped && a.includes('/update')) return { lines: [L(W32_STOPPED, 'err')] };
    const domhier = a.some((x) => x === '/syncfromflags:domhier');
    if (!domhier) return { lines: [L('The command completed successfully.'), L(sim(ctx, '(Symulator) Komputery w domenie powinny brać czas z kontrolera domeny: /syncfromflags:domhier.', '(Simulator) Domain computers should take time from the domain controller: /syncfromflags:domhier.'), 'muted')] };
    return { lines: [L('The command completed successfully.', 'ok')], effects: { action: `pc.ntpdomain:${ctx.host}`, session: { ntpDomain: [...(ctx.session.ntpDomain ?? []), ctx.host] } } };
  }

  if (a.includes('/stripchart')) {
    const target = (a.find((x) => x.startsWith('/computer:')) ?? '/computer:dc01').slice('/computer:'.length);
    const samples = Math.min(5, Math.max(1, Number((a.find((x) => x.startsWith('/samples:')) ?? '/samples:3').slice('/samples:'.length)) || 3));
    const ip = target.replace(/\..*$/, '') === 'dc01' || target === DC_IP ? DC_IP : undefined;
    if (!ip) return { lines: [L(`Tracking ${target} [0.0.0.0:123].`), L('error: 0x80072AF9', 'err')] };
    if (!reachIp(ctx.topo, ctx.host, ip).ok) return { lines: [L(`Tracking ${target} [${ip}:123].`), L(`Collecting ${samples} samples.`), ...Array.from({ length: samples }, () => L('error: 0x800705B4', 'err'))] };
    const local = NOW_MIN - skew;
    return {
      lines: [
        L(`Tracking ${target} [${ip}:123].`),
        L(`Collecting ${samples} samples.`),
        L(`The current time is 15.12.2026 ${hhmm(local)}:07.`),
        ...Array.from({ length: samples }, (_, i) => L(`${hhmm(local)}:${String(7 + i * 2).padStart(2, '0')}, ${skew >= 0 ? '+' : '-'}${(Math.abs(skew) * 60 + 0.0012 * (i + 1)).toFixed(7)}s`, Math.abs(skew) >= 5 ? 'warn' : undefined)),
        ...(Math.abs(skew) >= 5 ? [L(sim(ctx, `(Symulator) Zegar komputera różni się od DC01 o ${Math.abs(skew)} min. Kerberos toleruje najwyżej 5 minut – logowanie w domenie nie zadziała.`, `(Simulator) The PC clock differs from DC01 by ${Math.abs(skew)} min. Kerberos allows at most 5 minutes – domain sign-in fails.`), 'muted')] : []),
      ],
    };
  }

  return { lines: [L('w32tm [/? | /query | /resync | /config | /stripchart | /tz]'), L('  w32tm /query /status        – stan i źródło czasu'), L('  w32tm /query /configuration – skąd komputer ma brać czas'), L('  w32tm /stripchart /computer:dc01 /samples:3 – różnica zegara względem DC01'), L('  w32tm /resync                – wymuś synchronizację'), L('  w32tm /config /syncfromflags:domhier /update – bierz czas z domeny')] };
}

// ───────────────────────── tasklist / taskkill ─────────────────────────
interface Proc {
  image: string;
  pid: number;
  session: 'Services' | 'Console';
  memK: number;
  hung?: boolean;
  critical?: boolean;
}

function processes(ctx: TermCtx): Proc[] {
  const killed = (ctx.session.killed ?? []).filter((k) => k.startsWith(`${ctx.host}:`)).map((k) => k.split(':')[1]);
  const ghost = flagAt(ctx, 'ghostProcess')?.value?.toLowerCase();
  const user = getDevice(ctx.topo, ctx.host).loggedOnUser ?? ctx.user;
  const list: Proc[] = [
    { image: 'System Idle Process', pid: 0, session: 'Services', memK: 8, critical: true },
    { image: 'System', pid: 4, session: 'Services', memK: 2076, critical: true },
    { image: 'smss.exe', pid: 412, session: 'Services', memK: 1180, critical: true },
    { image: 'csrss.exe', pid: 620, session: 'Services', memK: 5612, critical: true },
    { image: 'wininit.exe', pid: 704, session: 'Services', memK: 6840, critical: true },
    { image: 'services.exe', pid: 776, session: 'Services', memK: 11240, critical: true },
    { image: 'lsass.exe', pid: 792, session: 'Services', memK: 21516, critical: true },
    { image: 'svchost.exe', pid: 912, session: 'Services', memK: 30112 },
  ];
  if (!serviceStopped(ctx, 'Spooler')) list.push({ image: 'spoolsv.exe', pid: 2384, session: 'Services', memK: 14208 });
  if (!serviceStopped(ctx, 'WSearch')) list.push({ image: 'SearchIndexer.exe', pid: 3120, session: 'Services', memK: 38904 });
  list.push({ image: 'MsMpEng.exe', pid: 3348, session: 'Services', memK: 182440 });
  if (user) {
    list.push({ image: 'explorer.exe', pid: 5216, session: 'Console', memK: 98320 }, { image: 'OUTLOOK.EXE', pid: 6640, session: 'Console', memK: 210512 }, { image: 'ms-teams.exe', pid: 7020, session: 'Console', memK: 245880 }, { image: 'msedge.exe', pid: 7184, session: 'Console', memK: 164232 });
    if (ghost === 'excel.exe') list.push({ image: 'EXCEL.EXE', pid: 7412, session: 'Console', memK: 1254600, hung: true });
  }
  return list.filter((p) => !killed.includes(p.image.toLowerCase()));
}

const mem = (k: number) => `${k.toLocaleString('en-US')} K`;

function tasklist(args: string[], ctx: TermCtx): TermResult {
  const a = args.map((x) => x.toLowerCase());
  const verbose = a.includes('/v');
  const fi = a.indexOf('/fi');
  let procs = processes(ctx);
  if (fi >= 0) {
    const m = (args[fi + 1] ?? '').match(/^(imagename|status)\s+eq\s+(.+)$/i);
    if (m) procs = procs.filter((p) => (m[1].toLowerCase() === 'imagename' ? p.image.toLowerCase() === m[2].trim().toLowerCase() : m[2].trim().toLowerCase() === 'not responding' ? p.hung : !p.hung));
  }
  if (!procs.length) return { lines: [L('INFO: No tasks are running which match the specified criteria.')] };
  const head = verbose ? 'Image Name                     PID Session Name     Mem Usage  Status' : 'Image Name                     PID Session Name        Session#    Mem Usage';
  const sep = verbose ? '========================= ======== ================ ============ ===============' : '========================= ======== ================ =========== ============';
  return {
    lines: [
      L(''),
      L(head),
      L(sep),
      ...procs.map((p) =>
        verbose
          ? L(`${p.image.padEnd(25)} ${String(p.pid).padStart(8)} ${p.session.padEnd(16)} ${mem(p.memK).padStart(12)} ${p.hung ? 'Not Responding' : p.session === 'Services' ? 'Unknown' : 'Running'}`, p.hung ? 'err' : undefined)
          : L(`${p.image.padEnd(25)} ${String(p.pid).padStart(8)} ${p.session.padEnd(16)} ${String(p.session === 'Console' ? 1 : 0).padStart(11)} ${mem(p.memK).padStart(12)}`, p.hung ? 'warn' : undefined),
      ),
      L(''),
      ...(procs.some((p) => p.hung) && !verbose ? [L(sim(ctx, '(Symulator) Podejrzanie dużo pamięci, a na pasku zadań nie ma takiego okna? Sprawdź: tasklist /v (kolumna Status).', '(Simulator) Suspiciously high memory and no such window on the taskbar? Check: tasklist /v (Status column).'), 'muted')] : []),
    ],
  };
}

function taskkill(args: string[], ctx: TermCtx): TermResult {
  const a = args.map((x) => x.toLowerCase());
  const force = a.includes('/f');
  const im = a.indexOf('/im');
  const pidI = a.indexOf('/pid');
  const procs = processes(ctx);
  const target = im >= 0 ? procs.find((p) => p.image.toLowerCase() === (a[im + 1] ?? '')) : pidI >= 0 ? procs.find((p) => String(p.pid) === a[pidI + 1]) : undefined;
  if (im < 0 && pidI < 0) return { lines: [L('ERROR: Invalid syntax. Neither /FI nor /PID nor /IM were specified.', 'err'), L('Type "TASKKILL /?" for usage.')] };
  if (!target) return { lines: [L(im >= 0 ? `ERROR: The process "${args[im + 1] ?? ''}" not found.` : `ERROR: The process "${args[pidI + 1] ?? ''}" not found.`, 'err')] };
  if (target.critical) return { lines: [L(`ERROR: The process with PID ${target.pid} could not be terminated.`, 'err'), L('Reason: Access is denied.', 'err'), L(sim(ctx, '(Symulator) To proces systemowy – jego zakończenie położyłoby Windows.', '(Simulator) That is a system process – ending it would crash Windows.'), 'muted')] };
  if (target.hung && !force) return { lines: [L(`ERROR: The process "${target.image}" with PID ${target.pid} could not be terminated.`, 'err'), L('Reason: This process can only be terminated forcefully (with /F option).', 'err')] };
  const name = target.image.toLowerCase();
  return {
    lines: [L(force ? `SUCCESS: The process "${target.image}" with PID ${target.pid} has been terminated.` : `SUCCESS: Sent termination signal to the process "${target.image}" with PID ${target.pid}.`, 'ok')],
    effects: { action: `pc.kill:${ctx.host}:${name}`, session: { killed: [...(ctx.session.killed ?? []), `${ctx.host}:${name}`] } },
  };
}

export const systemCommands: Command[] = [
  { names: ['dsregcmd'], usage: 'dsregcmd /status', scope: 'windows', run: dsregcmd },
  { names: ['manage-bde'], usage: 'manage-bde -status C: | -protectors -get C:', scope: 'windows', run: manageBde },
  { names: ['nltest'], usage: `nltest /sc_verify:${DOMAIN} | /dsgetdc:${DOMAIN}`, scope: 'windows', run: nltest },
  { names: ['w32tm'], usage: 'w32tm /query /status | /stripchart /computer:dc01 | /resync', scope: 'windows', run: w32tm },
  { names: ['tasklist'], usage: 'tasklist [/v] [/fi "imagename eq excel.exe"]', scope: 'windows', run: tasklist },
  { names: ['taskkill'], usage: 'taskkill /im <program.exe> [/f] | /pid <nr> [/f]', scope: 'windows', run: taskkill },
];
