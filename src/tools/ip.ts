/**
 * IP and subnet calculator: parse IPv4 and IPv6 addresses,
 * work out the subnet a CIDR block describes (network,
 * broadcast/last address, usable host range, address counts,
 * netmask and wildcard mask), classify an address (private,
 * loopback, link-local, multicast, ...), and test whether an
 * address falls inside a subnet.
 *
 * All arithmetic uses BigInt, so IPv6 blocks of any size are
 * exact. Everything is offline string math: no DNS, no network.
 */

export class IpError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IpError";
  }
}

export type IpVersion = 4 | 6;

export interface ParsedIp {
  version: IpVersion;
  /** Numeric value of the address (32-bit for v4, 128-bit for v6). */
  value: bigint;
  /** Canonical text form. */
  text: string;
}

const BITS: Record<IpVersion, number> = { 4: 32, 6: 128 };

/** Parse a dotted-quad IPv4 address strictly (no leading zeros). */
export function parseIpv4(input: string): bigint {
  const parts = input.split(".");
  if (parts.length !== 4) {
    throw new IpError(
      `Invalid IPv4 address "${input}": expected four octets separated by dots, e.g. "192.168.1.10".`,
    );
  }
  let value = 0n;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part) || (part.length > 1 && part.startsWith("0"))) {
      throw new IpError(
        `Invalid IPv4 address "${input}": octet "${part}" is not a plain decimal number (leading zeros are not accepted).`,
      );
    }
    const octet = Number(part);
    if (octet > 255) {
      throw new IpError(
        `Invalid IPv4 address "${input}": octet "${part}" is above 255.`,
      );
    }
    value = (value << 8n) | BigInt(octet);
  }
  return value;
}

export function formatIpv4(value: bigint): string {
  const octets: string[] = [];
  for (let shift = 24n; shift >= 0n; shift -= 8n) {
    octets.push(String((value >> shift) & 0xffn));
  }
  return octets.join(".");
}

/** Parse an IPv6 address, including "::" compression and an embedded IPv4 tail. */
export function parseIpv6(input: string): bigint {
  const text = input.trim().toLowerCase();
  if (text.includes("%")) {
    throw new IpError(
      `Invalid IPv6 address "${input}": zone identifiers (the "%eth0" part) are not supported.`,
    );
  }
  const halves = text.split("::");
  if (halves.length > 2) {
    throw new IpError(
      `Invalid IPv6 address "${input}": "::" may appear at most once.`,
    );
  }
  const parseGroups = (side: string): number[] => {
    if (side === "") return [];
    const groups: number[] = [];
    const parts = side.split(":");
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (part.includes(".")) {
        if (i !== parts.length - 1) {
          throw new IpError(
            `Invalid IPv6 address "${input}": an embedded IPv4 address is only allowed at the end.`,
          );
        }
        const v4 = parseIpv4(part);
        groups.push(Number(v4 >> 16n), Number(v4 & 0xffffn));
        continue;
      }
      if (!/^[0-9a-f]{1,4}$/.test(part)) {
        throw new IpError(
          `Invalid IPv6 address "${input}": "${part}" is not a 1-4 digit hex group.`,
        );
      }
      groups.push(parseInt(part, 16));
    }
    return groups;
  };

  let groups: number[];
  if (halves.length === 2) {
    const left = parseGroups(halves[0]);
    const right = parseGroups(halves[1]);
    if (left.length + right.length > 7) {
      throw new IpError(
        `Invalid IPv6 address "${input}": too many groups around "::" (it must stand for at least one all-zero group).`,
      );
    }
    groups = [
      ...left,
      ...Array.from({ length: 8 - left.length - right.length }, () => 0),
      ...right,
    ];
  } else {
    groups = parseGroups(text);
    if (groups.length !== 8) {
      throw new IpError(
        `Invalid IPv6 address "${input}": expected eight hex groups, or use "::" to compress all-zero groups.`,
      );
    }
  }
  let value = 0n;
  for (const group of groups) value = (value << 16n) | BigInt(group);
  return value;
}

/** Canonical IPv6 text: lowercase, longest zero run (2+ groups) compressed. */
export function formatIpv6(value: bigint): string {
  const groups: number[] = [];
  for (let shift = 112n; shift >= 0n; shift -= 16n) {
    groups.push(Number((value >> shift) & 0xffffn));
  }
  // IPv4-mapped addresses read best in mixed form: ::ffff:192.168.1.10
  if (groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff) {
    return `::ffff:${formatIpv4(value & 0xffffffffn)}`;
  }
  let bestStart = -1;
  let bestLength = 0;
  let runStart = -1;
  let runLength = 0;
  for (let i = 0; i < 8; i++) {
    if (groups[i] === 0) {
      if (runStart === -1) runStart = i;
      runLength++;
      if (runLength > bestLength) {
        bestStart = runStart;
        bestLength = runLength;
      }
    } else {
      runStart = -1;
      runLength = 0;
    }
  }
  const hex = groups.map((g) => g.toString(16));
  if (bestLength < 2) return hex.join(":");
  const left = hex.slice(0, bestStart).join(":");
  const right = hex.slice(bestStart + bestLength).join(":");
  return `${left}::${right}`;
}

export function parseIp(input: string): ParsedIp {
  const text = input.trim();
  if (text === "") throw new IpError("No IP address given.");
  if (text.includes(":")) {
    const value = parseIpv6(text);
    return { version: 6, value, text: formatIpv6(value) };
  }
  const value = parseIpv4(text);
  return { version: 4, value, text: formatIpv4(value) };
}

function formatIp(version: IpVersion, value: bigint): string {
  return version === 4 ? formatIpv4(value) : formatIpv6(value);
}

function inRange(value: bigint, base: string, prefixLength: number, version: IpVersion): boolean {
  const shift = BigInt(BITS[version] - prefixLength);
  const baseValue = version === 4 ? parseIpv4(base) : parseIpv6(base);
  return value >> shift === baseValue >> shift;
}

export interface IpClassification {
  /** Short label, e.g. "Private (RFC 1918)". */
  kind: string;
  detail: string;
  /** True for addresses meant to be reachable on the public internet. */
  isPublic: boolean;
}

/** Classify an address by its special-use range, if any. */
export function classifyIp(ip: ParsedIp): IpClassification {
  const v = ip.value;
  if (ip.version === 4) {
    const checks: Array<[string, number, string, string]> = [
      ["0.0.0.0", 32, "Unspecified", "The all-zero address; used as a placeholder, never assigned to a host."],
      ["255.255.255.255", 32, "Limited broadcast", "Broadcast to every host on the local network segment."],
      ["10.0.0.0", 8, "Private (RFC 1918)", "Private network address; not routed on the public internet."],
      ["172.16.0.0", 12, "Private (RFC 1918)", "Private network address; not routed on the public internet."],
      ["192.168.0.0", 16, "Private (RFC 1918)", "Private network address; not routed on the public internet."],
      ["127.0.0.0", 8, "Loopback", "Traffic to this address stays on the same machine (localhost)."],
      ["169.254.0.0", 16, "Link-local", "Self-assigned when DHCP fails; only reachable on the local link."],
      ["100.64.0.0", 10, "Shared address space (CGNAT)", "Used by ISPs for carrier-grade NAT; not a public address."],
      ["192.0.2.0", 24, "Documentation (TEST-NET-1)", "Reserved for examples and documentation; never assigned."],
      ["198.51.100.0", 24, "Documentation (TEST-NET-2)", "Reserved for examples and documentation; never assigned."],
      ["203.0.113.0", 24, "Documentation (TEST-NET-3)", "Reserved for examples and documentation; never assigned."],
      ["224.0.0.0", 4, "Multicast", "Delivers to a group of subscribed hosts, not a single host."],
      ["240.0.0.0", 4, "Reserved", "Reserved for future use; not assigned to hosts."],
      ["0.0.0.0", 8, "Software scope", "Refers to hosts on 'this' network; not a normal host address."],
    ];
    for (const [base, prefix, kind, detail] of checks) {
      if (inRange(v, base, prefix, 4)) return { kind, detail, isPublic: false };
    }
    return {
      kind: "Public",
      detail: "Globally routable address on the public internet.",
      isPublic: true,
    };
  }
  const checks: Array<[string, number, string, string]> = [
    ["::", 128, "Unspecified", "The all-zero address; used as a placeholder, never assigned to a host."],
    ["::1", 128, "Loopback", "Traffic to this address stays on the same machine (localhost)."],
    ["::ffff:0.0.0.0", 96, "IPv4-mapped", "An IPv4 address embedded in IPv6 form, used by dual-stack sockets."],
    ["fe80::", 10, "Link-local", "Automatically configured on every interface; only reachable on the local link."],
    ["fc00::", 7, "Unique local (private)", "Private IPv6 address; not routed on the public internet."],
    ["ff00::", 8, "Multicast", "Delivers to a group of subscribed hosts, not a single host."],
    ["2001:db8::", 32, "Documentation", "Reserved for examples and documentation; never assigned."],
  ];
  for (const [base, prefix, kind, detail] of checks) {
    if (inRange(v, base, prefix, 6)) return { kind, detail, isPublic: false };
  }
  return {
    kind: "Global unicast",
    detail: "Globally routable address on the public internet.",
    isPublic: true,
  };
}

/** Prefix length from a dotted netmask such as 255.255.255.0. */
export function prefixFromNetmask(netmask: string): number {
  const value = parseIpv4(netmask.trim());
  let prefix = 0;
  let seenZero = false;
  for (let shift = 31n; shift >= 0n; shift -= 1n) {
    const bit = (value >> shift) & 1n;
    if (bit === 1n) {
      if (seenZero) {
        throw new IpError(
          `Invalid netmask "${netmask}": mask bits must be a run of 1s followed by a run of 0s, e.g. "255.255.255.0".`,
        );
      }
      prefix++;
    } else {
      seenZero = true;
    }
  }
  return prefix;
}

export interface SubnetInfo {
  version: IpVersion;
  /** The address as given, canonicalised. */
  address: string;
  prefixLength: number;
  /** CIDR of the block itself, e.g. 192.168.1.0/24. */
  cidr: string;
  network: string;
  /** Broadcast address (IPv4) or last address of the block (IPv6). */
  broadcastOrLast: string;
  firstUsable: string;
  lastUsable: string;
  totalAddresses: bigint;
  usableHosts: bigint;
  /** IPv4 only: dotted netmask and wildcard mask. */
  netmask: string | null;
  wildcardMask: string | null;
  /** IPv4 only: dotted binary with the network/host split marked. */
  binary: string | null;
  classification: IpClassification;
  /** True when the given address is the network address itself. */
  addressIsNetwork: boolean;
  addressIsBroadcast: boolean;
}

export interface SubnetOptions {
  /** Dotted IPv4 netmask, as an alternative to a /prefix in the input. */
  netmask?: string;
}

/**
 * Calculate the subnet described by "address/prefix" (or an
 * address plus a dotted netmask). A bare address with neither
 * is treated as a single-host block (/32 or /128).
 */
export function calculateSubnet(input: string, options: SubnetOptions = {}): SubnetInfo {
  const text = input.trim();
  if (text === "") throw new IpError("No IP address or CIDR block given.");
  const slash = text.lastIndexOf("/");
  let addressText = text;
  let prefixLength: number | null = null;
  if (slash !== -1) {
    addressText = text.slice(0, slash);
    const prefixText = text.slice(slash + 1).trim();
    if (!/^\d{1,3}$/.test(prefixText)) {
      throw new IpError(
        `Invalid CIDR "${input}": the part after "/" must be a prefix length such as /24.`,
      );
    }
    prefixLength = Number(prefixText);
  }
  const ip = parseIp(addressText);
  const bits = BITS[ip.version];

  if (options.netmask !== undefined && options.netmask.trim() !== "") {
    if (ip.version !== 4) {
      throw new IpError("A dotted netmask only applies to IPv4; use a /prefix for IPv6.");
    }
    const fromMask = prefixFromNetmask(options.netmask);
    if (prefixLength !== null && prefixLength !== fromMask) {
      throw new IpError(
        `Conflicting masks: /${prefixLength} in the address but netmask ${options.netmask.trim()} is /${fromMask}. Give only one.`,
      );
    }
    prefixLength = fromMask;
  }
  if (prefixLength === null) prefixLength = bits;
  if (prefixLength > bits) {
    throw new IpError(
      `Invalid prefix /${prefixLength} for IPv${ip.version}: it must be between /0 and /${bits}.`,
    );
  }

  const hostBits = BigInt(bits - prefixLength);
  const totalAddresses = 1n << hostBits;
  const networkValue = (ip.value >> hostBits) << hostBits;
  const lastValue = networkValue + totalAddresses - 1n;

  let firstUsableValue: bigint;
  let lastUsableValue: bigint;
  let usableHosts: bigint;
  if (ip.version === 4 && prefixLength <= 30) {
    // Classic IPv4: network and broadcast addresses are not hosts.
    firstUsableValue = networkValue + 1n;
    lastUsableValue = lastValue - 1n;
    usableHosts = totalAddresses - 2n;
  } else {
    // IPv4 /31 point-to-point links (RFC 3021), /32 single hosts,
    // and IPv6 (no broadcast concept) use every address.
    firstUsableValue = networkValue;
    lastUsableValue = lastValue;
    usableHosts = totalAddresses;
  }

  let netmask: string | null = null;
  let wildcardMask: string | null = null;
  let binary: string | null = null;
  if (ip.version === 4) {
    const maskValue = totalAddresses === 1n << 32n ? 0n : (0xffffffffn << hostBits) & 0xffffffffn;
    netmask = formatIpv4(maskValue);
    wildcardMask = formatIpv4(0xffffffffn ^ maskValue);
    const bitsText = ip.value.toString(2).padStart(32, "0");
    const octets = [0, 8, 16, 24].map((i) => bitsText.slice(i, i + 8));
    binary = `${octets.join(".")}  (first ${prefixLength} bit(s) = network, last ${bits - prefixLength} = host)`;
  }

  return {
    version: ip.version,
    address: ip.text,
    prefixLength,
    cidr: `${formatIp(ip.version, networkValue)}/${prefixLength}`,
    network: formatIp(ip.version, networkValue),
    broadcastOrLast: formatIp(ip.version, lastValue),
    firstUsable: formatIp(ip.version, firstUsableValue),
    lastUsable: formatIp(ip.version, lastUsableValue),
    totalAddresses,
    usableHosts,
    netmask,
    wildcardMask,
    binary,
    classification: classifyIp(ip),
    addressIsNetwork: ip.value === networkValue,
    addressIsBroadcast: ip.version === 4 && prefixLength <= 30 && ip.value === lastValue,
  };
}

export interface SubnetMembership {
  address: string;
  subnet: SubnetInfo;
  inside: boolean;
}

/** Test whether an address falls inside a CIDR block. */
export function ipInSubnet(addressInput: string, cidrInput: string): SubnetMembership {
  const ip = parseIp(addressInput);
  const subnet = calculateSubnet(cidrInput);
  if (ip.version !== subnet.version) {
    throw new IpError(
      `Version mismatch: ${ip.text} is IPv${ip.version} but ${subnet.cidr} is IPv${subnet.version}.`,
    );
  }
  const hostBits = BigInt(BITS[ip.version] - subnet.prefixLength);
  const networkValue = parseIp(subnet.network).value;
  const inside = ip.value >> hostBits === networkValue >> hostBits;
  return { address: ip.text, subnet, inside };
}

function formatCount(count: bigint): string {
  const grouped = count.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  if (count < 1_000_000_000_000n) return grouped;
  const approx = Number(count);
  return `${grouped} (~${approx.toExponential(2).replace("e+", " x 10^")})`;
}

/** Human-readable subnet report. */
export function formatSubnet(info: SubnetInfo): string {
  const lines: string[] = [
    `${info.cidr}  (IPv${info.version}, /${info.prefixLength})`,
    `Address given: ${info.address} — ${info.classification.kind}. ${info.classification.detail}`,
    `Network address: ${info.network}`,
    info.version === 4
      ? `Broadcast address: ${info.broadcastOrLast}`
      : `Last address: ${info.broadcastOrLast}`,
    `Usable host range: ${info.firstUsable} - ${info.lastUsable}`,
    `Total addresses: ${formatCount(info.totalAddresses)}`,
    `Usable hosts: ${formatCount(info.usableHosts)}`,
  ];
  if (info.netmask !== null) {
    lines.push(`Netmask: ${info.netmask}  Wildcard mask: ${info.wildcardMask}`);
  }
  if (info.binary !== null) lines.push(`Binary: ${info.binary}`);
  if (info.version === 4 && info.prefixLength === 31) {
    lines.push("Note: /31 point-to-point link (RFC 3021) — both addresses are usable, no broadcast.");
  }
  if (info.prefixLength === BITS[info.version]) {
    lines.push("Note: single-host block; the one address is the host itself.");
  }
  if (
    info.addressIsNetwork &&
    info.totalAddresses > 1n &&
    !(info.version === 4 && info.prefixLength === 31)
  ) {
    lines.push("Note: the address given is the network address itself, not a host.");
  }
  if (info.addressIsBroadcast) {
    lines.push("Note: the address given is the broadcast address, not a host.");
  }
  return lines.join("\n");
}

/** Human-readable membership answer. */
export function formatMembership(result: SubnetMembership): string {
  const { subnet } = result;
  const range =
    subnet.version === 4
      ? `${subnet.network} - ${subnet.broadcastOrLast} (broadcast)`
      : `${subnet.network} - ${subnet.broadcastOrLast}`;
  return [
    result.inside
      ? `Yes: ${result.address} is inside ${subnet.cidr}.`
      : `No: ${result.address} is NOT inside ${subnet.cidr}.`,
    `Subnet range: ${range}; usable hosts ${subnet.firstUsable} - ${subnet.lastUsable} (${formatCount(subnet.usableHosts)}).`,
  ].join("\n");
}
