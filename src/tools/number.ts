/**
 * Number tools: integer base conversion (binary/octal/decimal/hex
 * and any base 2-36, exact for arbitrarily large integers via
 * BigInt) and human-readable byte sizes (formatting a byte count
 * as KB/MiB/etc. and parsing such strings back to bytes).
 */

export class NumberError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NumberError";
  }
}

const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";

function checkBase(base: number, label: string): void {
  if (!Number.isInteger(base) || base < 2 || base > 36) {
    throw new NumberError(
      `Invalid ${label} ${base}: must be a whole number between 2 and 36.`,
    );
  }
}

/** Parse an integer string in the given base into a BigInt. */
export function parseInteger(value: string, base: number): bigint {
  checkBase(base, "fromBase");
  let text = value.trim().toLowerCase().replace(/_/g, "");
  if (text === "") throw new NumberError("Value is empty.");

  let negative = false;
  if (text.startsWith("+") || text.startsWith("-")) {
    negative = text[0] === "-";
    text = text.slice(1);
  }
  // Accept the conventional prefixes when they match the base.
  const prefixes: Record<number, string> = { 2: "0b", 8: "0o", 16: "0x" };
  const prefix = prefixes[base];
  if (prefix && text.startsWith(prefix)) text = text.slice(2);
  if (text === "") {
    throw new NumberError(`"${value}" has no digits after its prefix/sign.`);
  }

  let result = 0n;
  const bigBase = BigInt(base);
  for (const char of text) {
    const digit = DIGITS.indexOf(char);
    if (digit === -1 || digit >= base) {
      throw new NumberError(
        `Invalid digit "${char}" for base ${base} in "${value}". ` +
          `Base ${base} allows digits 0-${DIGITS[base - 1]}.`,
      );
    }
    result = result * bigBase + BigInt(digit);
  }
  return negative ? -result : result;
}

export interface BaseConversion {
  decimal: string;
  binary: string;
  octal: string;
  hexadecimal: string;
  /** The value rendered in the requested target base. */
  converted: string;
  fromBase: number;
  toBase: number;
}

/**
 * Convert an integer between bases 2-36. Exact for integers of
 * any size; the common bases are always reported alongside.
 */
export function convertBase(
  value: string,
  options: { fromBase?: number; toBase?: number; uppercase?: boolean } = {},
): BaseConversion {
  const fromBase = options.fromBase ?? 10;
  const toBase = options.toBase ?? 16;
  checkBase(toBase, "toBase");
  const parsed = parseInteger(value, fromBase);
  const render = (base: number) => {
    const text = parsed.toString(base);
    return options.uppercase ? text.toUpperCase() : text;
  };
  return {
    decimal: parsed.toString(10),
    binary: render(2),
    octal: render(8),
    hexadecimal: render(16),
    converted: render(toBase),
    fromBase,
    toBase,
  };
}

/** Render a base conversion as readable text for tool output. */
export function formatBaseConversion(result: BaseConversion): string {
  const lines = [
    `Base ${result.toBase}: ${result.converted}`,
    "",
    `Decimal (base 10): ${result.decimal}`,
    `Hexadecimal (base 16): ${result.hexadecimal}`,
    `Octal (base 8): ${result.octal}`,
    `Binary (base 2): ${result.binary}`,
  ];
  return lines.join("\n");
}

const DECIMAL_UNITS = ["B", "KB", "MB", "GB", "TB", "PB", "EB", "ZB", "YB"];
const BINARY_UNITS = ["B", "KiB", "MiB", "GiB", "TiB", "PiB", "EiB", "ZiB", "YiB"];

function formatWithUnits(
  bytes: number,
  units: string[],
  divisor: number,
  precision: number,
): string {
  let value = bytes;
  let unit = 0;
  while (Math.abs(value) >= divisor && unit < units.length - 1) {
    value /= divisor;
    unit++;
  }
  // Rounding can push e.g. 999.999 KB up to 1000.00 KB; promote.
  if (
    unit < units.length - 1 &&
    Math.abs(Number(value.toFixed(precision))) >= divisor
  ) {
    value /= divisor;
    unit++;
  }
  const text =
    unit === 0
      ? String(value)
      : value
          .toFixed(precision)
          .replace(/\.?0+$/, "");
  return `${text} ${units[unit]}`;
}

export interface FormattedBytes {
  bytes: number;
  /** SI/decimal units: 1 KB = 1000 bytes. */
  decimal: string;
  /** IEC/binary units: 1 KiB = 1024 bytes. */
  binary: string;
}

/** Format a byte count in both decimal (KB) and binary (KiB) units. */
export function formatBytes(
  bytes: number,
  options: { precision?: number } = {},
): FormattedBytes {
  const precision = options.precision ?? 2;
  if (!Number.isFinite(bytes) || bytes < 0) {
    throw new NumberError(
      `Invalid byte count ${bytes}: must be a finite number >= 0.`,
    );
  }
  if (!Number.isInteger(precision) || precision < 0 || precision > 6) {
    throw new NumberError(
      `Invalid precision ${precision}: must be a whole number between 0 and 6.`,
    );
  }
  return {
    bytes,
    decimal: formatWithUnits(bytes, DECIMAL_UNITS, 1000, precision),
    binary: formatWithUnits(bytes, BINARY_UNITS, 1024, precision),
  };
}

/** Render formatted bytes as readable text for tool output. */
export function formatFormattedBytes(result: FormattedBytes): string {
  return [
    `${result.bytes} byte(s)`,
    `Decimal (SI): ${result.decimal}`,
    `Binary (IEC): ${result.binary}`,
  ].join("\n");
}

const UNIT_MULTIPLIERS: Record<string, number> = {
  b: 1,
  byte: 1,
  bytes: 1,
  kb: 1000,
  mb: 1000 ** 2,
  gb: 1000 ** 3,
  tb: 1000 ** 4,
  pb: 1000 ** 5,
  eb: 1000 ** 6,
  kib: 1024,
  mib: 1024 ** 2,
  gib: 1024 ** 3,
  tib: 1024 ** 4,
  pib: 1024 ** 5,
  eib: 1024 ** 6,
  // Bare letters are the binary units, as in `ls -lh` / `du -h`.
  k: 1024,
  m: 1024 ** 2,
  g: 1024 ** 3,
  t: 1024 ** 4,
  p: 1024 ** 5,
  e: 1024 ** 6,
};

export interface ParsedBytes {
  input: string;
  /** Exact byte count (may be fractional for inputs like "0.5 KB"). */
  bytes: number;
  /** Byte count rounded to the nearest whole byte. */
  wholeBytes: number;
  decimal: string;
  binary: string;
}

/**
 * Parse a human-readable size such as "1.5 GiB", "500 MB" or
 * "2K" into a byte count. KB/MB/... are decimal (1000-based),
 * KiB/MiB/... and bare K/M/... are binary (1024-based).
 */
export function parseBytes(input: string): ParsedBytes {
  const match = input
    .trim()
    .match(/^([0-9]+(?:\.[0-9]+)?|\.[0-9]+)\s*([a-zA-Z]+)?$/);
  if (!match) {
    throw new NumberError(
      `Could not parse "${input}" as a size. ` +
        `Use a number plus a unit, e.g. "1.5 GiB", "500 MB" or "2048 B".`,
    );
  }
  const amount = Number(match[1]);
  const unit = (match[2] ?? "B").toLowerCase();
  const multiplier = UNIT_MULTIPLIERS[unit];
  if (multiplier === undefined) {
    throw new NumberError(
      `Unknown unit "${match[2]}" in "${input}". Supported units: ` +
        `B, KB, MB, GB, TB, PB, EB (decimal) and KiB, MiB, GiB, TiB, PiB, EiB (binary).`,
    );
  }
  const bytes = amount * multiplier;
  const formatted = formatBytes(bytes);
  return {
    input: input.trim(),
    bytes,
    wholeBytes: Math.round(bytes),
    decimal: formatted.decimal,
    binary: formatted.binary,
  };
}

/** Render a parsed size as readable text for tool output. */
export function formatParsedBytes(result: ParsedBytes): string {
  const lines = [
    `${result.input} = ${result.wholeBytes} byte(s)`,
    `Decimal (SI): ${result.decimal}`,
    `Binary (IEC): ${result.binary}`,
  ];
  if (result.bytes !== result.wholeBytes) {
    lines.splice(1, 0, `Exact value: ${result.bytes} byte(s)`);
  }
  return lines.join("\n");
}
