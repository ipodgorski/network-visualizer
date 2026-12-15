/** Active Directory z nałożonymi awariami (usunięcie z grupy, blokada konta). */
import type { ActiveDirectory, AdUser, Fault } from '../types';

export function deriveAd(base: ActiveDirectory, faults: Fault[] = []): ActiveDirectory {
  const ad: ActiveDirectory = structuredClone(base);
  for (const f of faults) {
    // Zmiany w zasadach grupy (GPMC)
    if (f.type === 'gpoLink' || f.type === 'gpoSet') {
      const g = ad.gpos.find((x) => x.name.toLowerCase() === f.gpo.toLowerCase());
      if (!g) continue;
      if (f.type === 'gpoLink') g.linkedTo = f.linked ? [...new Set([...g.linkedTo, f.target])] : g.linkedTo.filter((x) => x.toLowerCase() !== f.target.toLowerCase());
      else {
        const policies = { ...g.policies };
        if (f.state === 'notConfigured') delete policies[f.key];
        else policies[f.key] = { state: f.state, ...(f.value !== undefined ? { value: f.value } : {}) };
        g.policies = policies;
      }
      continue;
    }
    // Konta utworzone i usunięte w tej sesji
    if (f.type === 'adNewUser') {
      if (ad.users.some((x) => x.sam === f.user)) continue;
      const src = f.copyOf ? ad.users.find((x) => x.sam === f.copyOf) : undefined;
      ad.users.push({ sam: f.user, displayName: f.user, ou: src?.ou ?? f.ou, groups: src ? [...src.groups] : ['Domain Users'], enabled: true, lockedOut: false, badPwdCount: 0 });
      continue;
    }
    if (f.type === 'adDeleteUser') {
      ad.users = ad.users.filter((x) => x.sam !== f.user);
      continue;
    }
    const u = 'user' in f ? ad.users.find((x) => x.sam === f.user) : undefined;
    if (!u) continue;
    if (f.type === 'passwordExpired') u.passwordExpired = true;
    if (f.type === 'accountDisabled') u.enabled = false;
    if (f.type === 'moveUser') u.ou = f.ou;
    if (f.type === 'removeFromGroup') u.groups = u.groups.filter((g) => g !== f.group);
    if (f.type === 'addToGroup' && !u.groups.includes(f.group)) u.groups = [...u.groups, f.group];
    if (f.type === 'lockout') {
      u.lockedOut = true;
      u.badPwdCount = 5;
    }
  }
  return ad;
}

export function findUser(ad: ActiveDirectory, sam: string): AdUser | undefined {
  return ad.users.find((u) => u.sam.toLowerCase() === sam.toLowerCase().replace(/^firma\\/, ''));
}

/** DN użytkownika, np. CN=Joanna Kowalska,OU=Biuro,DC=firma,DC=local */
export function userDn(u: AdUser): string {
  return `CN=${u.displayName},${u.ou},DC=firma,DC=local`;
}

/** GPO, które obejmują dany kontener (OU) – podpięte do OU lub do całej domeny. */
export function gposFor(ad: ActiveDirectory, ou: string): string[] {
  return ad.gpos.filter((g) => g.linkedTo.includes('DC=firma,DC=local') || g.linkedTo.includes(ou)).map((g) => g.name);
}

/** Czy któraś z GPO obejmujących kontener ma włączone ustawienie (np. 'usbDeny', 'printerBiuro'). */
export function policyApplies(ad: ActiveDirectory, ou: string, key: string): boolean {
  return ad.gpos.some((g) => (g.linkedTo.includes('DC=firma,DC=local') || g.linkedTo.includes(ou)) && g.policies?.[key]?.state === 'enabled');
}

/** Zasady haseł i blokady kont domeny – z Default Domain Policy (razem ze zmianami zrobionymi w sesji). */
export interface DomainPolicy {
  minLength: number;
  complexity: boolean;
  /** 0 = konto nigdy się nie blokuje. */
  lockoutThreshold: number;
  lockoutMinutes: number;
}
export function domainPolicy(ad: ActiveDirectory): DomainPolicy {
  const p = ad.gpos.find((g) => g.name === 'Default Domain Policy')?.policies ?? {};
  const num = (k: string) => (p[k]?.state === 'enabled' ? Number(p[k]?.value ?? 0) || 0 : 0);
  return { minLength: num('minPwdLength'), complexity: p.pwdComplexity?.state === 'enabled', lockoutThreshold: num('lockoutThreshold'), lockoutMinutes: num('lockoutDuration') };
}

/**
 * Drukarka Biura dodawana przez GPO (preferencja z filtrem na grupę GG_Biuro).
 * UPROSZCZENIE: w pozostałych działach drukarka jest dodana ręcznie, więc zawsze ją widać.
 */
export function officePrinterInstalled(ad: ActiveDirectory, user: string): boolean {
  const u = findUser(ad, user);
  if (!u || u.ou !== 'OU=Biuro') return true;
  return u.groups.includes('GG_Biuro') && policyApplies(ad, u.ou, 'printerBiuro');
}

/** Wbudowane grupy domeny (nie ma ich w ad.groups) i ich stali członkowie. */
export const BUILTIN_GROUPS: Record<string, string[]> = { 'Domain Admins': ['Administrator'], 'Enterprise Admins': ['Administrator'], 'Domain Users': [] };
