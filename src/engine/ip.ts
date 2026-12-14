/** Narzędzia do adresacji IPv4 (bez zależności zewnętrznych). */

export function ipToInt(ip: string): number {
  return ip.split('.').reduce((acc, octet) => (acc << 8) + Number(octet), 0) >>> 0;
}

export function intToIp(n: number): string {
  return [24, 16, 8, 0].map((s) => (n >>> s) & 255).join('.');
}

export function prefixToMask(prefix: number): string {
  return intToIp(prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0);
}

/** Czy adres należy do podsieci w notacji CIDR ('any' pasuje do wszystkiego). */
export function inSubnet(ip: string, cidr: string): boolean {
  if (cidr === 'any') return true;
  const [net, p] = cidr.split('/');
  const prefix = p === undefined ? 32 : Number(p);
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return ((ipToInt(ip) & mask) >>> 0) === ((ipToInt(net) & mask) >>> 0);
}

/** Maska odwrotna (wildcard) używana w ACL Cisco, np. /24 → 0.0.0.255. */
export function prefixToWildcard(prefix: number): string {
  return intToIp(~ipToInt(prefixToMask(prefix)) >>> 0);
}
