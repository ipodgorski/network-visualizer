/**
 * Ewaluacja list ACL Cisco: reguły sprawdzane od góry, pierwsze dopasowanie wygrywa,
 * a gdy nic nie pasuje – niejawne „deny any” na końcu listy.
 */
import type { Acl, AclRule } from '../types';
import { inSubnet, prefixToWildcard } from './ip';

export interface AclInput {
  protocol: 'TCP' | 'UDP' | 'ICMP';
  src: string;
  dst: string;
  dstPort?: number;
}

export interface AclVerdict {
  action: 'permit' | 'deny';
  /** Dopasowana reguła; undefined = niejawne deny na końcu. */
  rule?: AclRule;
}

function ruleMatches(r: AclRule, p: AclInput): boolean {
  if (r.protocol !== 'ip' && r.protocol.toUpperCase() !== p.protocol) return false;
  if (!inSubnet(p.src, r.src) || !inSubnet(p.dst, r.dst)) return false;
  if (r.dstPort !== undefined && r.dstPort !== p.dstPort) return false;
  return true;
}

export function evaluateAcl(acl: Acl, p: AclInput): AclVerdict {
  const rule = [...acl.rules].sort((a, b) => a.seq - b.seq).find((r) => ruleMatches(r, p));
  return rule ? { action: rule.action, rule } : { action: 'deny' };
}

/** Reguła w składni IOS, np. „20 deny ip 10.10.40.0 0.0.0.255 10.10.0.0 0.0.255.255”. */
export function formatAclRule(r: AclRule): string {
  const addr = (cidr: string) => {
    if (cidr === 'any') return 'any';
    const [ip, p] = cidr.split('/');
    return p === '32' ? `host ${ip}` : `${ip} ${prefixToWildcard(Number(p))}`;
  };
  const port = r.dstPort !== undefined ? ` eq ${r.dstPort}` : '';
  return `${r.seq} ${r.action} ${r.protocol} ${addr(r.src)} ${addr(r.dst)}${port}`;
}
