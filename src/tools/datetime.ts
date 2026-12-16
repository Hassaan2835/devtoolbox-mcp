/**
 * Date and time conversion utilities.
 *
 * Inputs may be Unix timestamps (seconds, milliseconds or
 * microseconds, detected by magnitude) or date strings such as
 * "2026-12-16T10:10:00Z". A date-time without a timezone designator
 * is interpreted in the requested timezone, or in UTC when none is
 * given, so results never depend on the server's local timezone.
 */

export class DateTimeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DateTimeError";
  }
}

export type DateUnit =
  | "seconds"
  | "minutes"
  | "hours"
  | "days"
  | "weeks"
  | "months"
  | "years";

function assertValidTimeZone(timeZone: string | undefined): string {
  const zone = timeZone?.trim() || "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
  } catch {
    throw new DateTimeError(
      `Invalid timezone "${zone}": use an IANA name such as ` +
        '"Asia/Karachi", "Europe/London" or "UTC".',
    );
  }
  return zone;
}

/** Offset of `timeZone` from UTC, in milliseconds, at instant `date`. */
function timeZoneOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour") % 24,
    get("minute"),
    get("second"),
  );
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** Convert a wall-clock time in `timeZone` to the matching UTC instant. */
function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  millisecond: number,
  timeZone: string,
): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute, second, millisecond);
  // Two passes settle the offset even around DST transitions.
  let utc = guess - timeZoneOffsetMs(new Date(guess), timeZone);
  utc = guess - timeZoneOffsetMs(new Date(utc), timeZone);
  return new Date(utc);
}

const NAIVE_DATE_TIME =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?$/;

/**
 * Parse a Unix timestamp or date string into a Date.
 * Numeric input is detected by magnitude: below 1e11 is seconds,
 * below 1e14 is milliseconds, below 1e17 is microseconds.
 * Throws {@link DateTimeError} for anything unparseable.
 */
export function parseDateInput(
  value: string,
  timeZone?: string,
): { date: Date; detected: string } {
  const zone = assertValidTimeZone(timeZone);
  const input = value.trim();
  if (input === "") {
    throw new DateTimeError("Invalid date: the input is empty.");
  }

  if (/^[+-]?\d+(\.\d+)?$/.test(input)) {
    const numeric = Number(input);
    const magnitude = Math.abs(numeric);
    let milliseconds: number;
    let detected: string;
    if (magnitude < 1e11) {
      milliseconds = numeric * 1000;
      detected = "Unix timestamp (seconds)";
    } else if (magnitude < 1e14) {
      milliseconds = numeric;
      detected = "Unix timestamp (milliseconds)";
    } else if (magnitude < 1e17) {
      milliseconds = numeric / 1000;
      detected = "Unix timestamp (microseconds)";
    } else {
      throw new DateTimeError(
        `Invalid timestamp "${input}": too large to be seconds, ` +
          "milliseconds or microseconds since the epoch.",
      );
    }
    const date = new Date(milliseconds);
    if (Number.isNaN(date.getTime())) {
      throw new DateTimeError(`Invalid timestamp "${input}".`);
    }
    return { date, detected };
  }

  const naive = NAIVE_DATE_TIME.exec(input);
  if (naive) {
    const [, y, mo, d, h, mi, s, ms] = naive;
    const date = zonedTimeToUtc(
      Number(y),
      Number(mo),
      Number(d),
      Number(h ?? "0"),
      Number(mi ?? "0"),
      Number(s ?? "0"),
      Number((ms ?? "0").padEnd(3, "0")),
      zone,
    );
    // Reject impossible dates such as 2026-02-31, which Date.UTC rolls over.
    const check = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
    if (check !== `${y}-${mo}-${d}`) {
      throw new DateTimeError(
        `Invalid date "${input}": that calendar date does not exist.`,
      );
    }
    return {
      date,
      detected:
        h === undefined
          ? `calendar date (midnight in ${zone})`
          : `date-time without timezone (read as ${zone})`,
    };
  }

  const parsed = new Date(input);
  if (Number.isNaN(parsed.getTime())) {
    throw new DateTimeError(
      `Invalid date "${input}": use a Unix timestamp or an ISO 8601 ` +
        'date-time such as "2026-12-16T10:10:00Z".',
    );
  }
  return { date: parsed, detected: "date string" };
}

function describeRelative(date: Date, now: Date): string {
  const seconds = Math.round((date.getTime() - now.getTime()) / 1000);
  const abs = Math.abs(seconds);
  let amount: string;
  if (abs < 60) amount = `${abs} second(s)`;
  else if (abs < 3600) amount = `${Math.round(abs / 60)} minute(s)`;
  else if (abs < 86400) amount = `${(abs / 3600).toFixed(1)} hour(s)`;
  else if (abs < 30 * 86400) amount = `${(abs / 86400).toFixed(1)} day(s)`;
  else amount = `${(abs / (365.25 * 86400)).toFixed(2)} year(s)`;
  if (seconds === 0) return "now";
  return seconds > 0 ? `in ${amount}` : `${amount} ago`;
}

export interface ConvertedDate {
  detected: string;
  unixSeconds: number;
  unixMilliseconds: number;
  isoUtc: string;
  rfc2822: string;
  timeZone: string;
  inTimeZone: string;
  relative: string;
}

/** Convert a timestamp or date string into every common representation. */
export function convertDate(
  value: string,
  options: { timeZone?: string; now?: Date } = {},
): ConvertedDate {
  const zone = assertValidTimeZone(options.timeZone);
  const { date, detected } = parseDateInput(value, zone);
  return describeDate(date, zone, detected, options.now ?? new Date());
}

function describeDate(
  date: Date,
  zone: string,
  detected: string,
  now: Date,
): ConvertedDate {
  const inTimeZone = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZoneName: "shortOffset",
  }).format(date);
  return {
    detected,
    unixSeconds: Math.floor(date.getTime() / 1000),
    unixMilliseconds: date.getTime(),
    isoUtc: date.toISOString(),
    rfc2822: date.toUTCString(),
    timeZone: zone,
    inTimeZone,
    relative: describeRelative(date, now),
  };
}

/** The current time in every common representation. */
export function nowInZone(
  timeZone?: string,
  now: Date = new Date(),
): ConvertedDate {
  const zone = assertValidTimeZone(timeZone);
  return describeDate(now, zone, "current time", now);
}

const UNIT_MS: Record<Exclude<DateUnit, "months" | "years">, number> = {
  seconds: 1000,
  minutes: 60_000,
  hours: 3_600_000,
  days: 86_400_000,
  weeks: 604_800_000,
};

/**
 * Add (or, with a negative amount, subtract) a duration to a date.
 * Months and years are calendar arithmetic in UTC, clamping the day
 * to the end of shorter months (31 Jan + 1 month = 28/29 Feb).
 */
export function addToDate(
  value: string,
  amount: number,
  unit: DateUnit,
  options: { timeZone?: string; now?: Date } = {},
): ConvertedDate {
  if (!Number.isFinite(amount)) {
    throw new DateTimeError("Invalid amount: it must be a finite number.");
  }
  const zone = assertValidTimeZone(options.timeZone);
  const { date } = parseDateInput(value, zone);
  let result: Date;
  if (unit === "months" || unit === "years") {
    if (!Number.isInteger(amount)) {
      throw new DateTimeError(
        `Invalid amount ${amount}: months and years must be whole numbers.`,
      );
    }
    const months = unit === "years" ? amount * 12 : amount;
    const day = date.getUTCDate();
    result = new Date(date.getTime());
    result.setUTCDate(1);
    result.setUTCMonth(result.getUTCMonth() + months);
    const lastDay = new Date(
      Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
    ).getUTCDate();
    result.setUTCDate(Math.min(day, lastDay));
  } else {
    result = new Date(date.getTime() + amount * UNIT_MS[unit]);
  }
  if (Number.isNaN(result.getTime())) {
    throw new DateTimeError("The resulting date is out of range.");
  }
  return describeDate(
    result,
    zone,
    `${date.toISOString()} ${amount >= 0 ? "+" : "-"} ${Math.abs(amount)} ${unit}`,
    options.now ?? new Date(),
  );
}

export interface DateDifference {
  /** Signed difference (end - start) in whole seconds. */
  totalSeconds: number;
  breakdown: string;
  direction: string;
}

/** Difference between two timestamps or date strings. */
export function diffDates(
  start: string,
  end: string,
  options: { timeZone?: string } = {},
): DateDifference {
  const zone = assertValidTimeZone(options.timeZone);
  const from = parseDateInput(start, zone).date;
  const to = parseDateInput(end, zone).date;
  const totalSeconds = Math.round((to.getTime() - from.getTime()) / 1000);
  let remaining = Math.abs(totalSeconds);
  const parts: string[] = [];
  for (const [label, size] of [
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
    ["second", 1],
  ] as const) {
    const count = Math.floor(remaining / size);
    remaining -= count * size;
    if (count > 0 || (label === "second" && parts.length === 0)) {
      parts.push(`${count} ${label}${count === 1 ? "" : "s"}`);
    }
  }
  return {
    totalSeconds,
    breakdown: parts.join(", "),
    direction:
      totalSeconds === 0
        ? "both inputs are the same instant"
        : totalSeconds > 0
          ? "end is after start"
          : "end is before start",
  };
}

/** Render a converted date as readable text for tool output. */
export function formatConvertedDate(converted: ConvertedDate): string {
  return [
    `Input read as: ${converted.detected}`,
    `Unix seconds: ${converted.unixSeconds}`,
    `Unix milliseconds: ${converted.unixMilliseconds}`,
    `ISO 8601 (UTC): ${converted.isoUtc}`,
    `RFC 2822: ${converted.rfc2822}`,
    `In ${converted.timeZone}: ${converted.inTimeZone}`,
    `Relative to now: ${converted.relative}`,
  ].join("\n");
}

/** Render a date difference as readable text for tool output. */
export function formatDateDifference(diff: DateDifference): string {
  return [
    `Difference: ${diff.breakdown} (${diff.direction})`,
    `Total seconds: ${diff.totalSeconds}`,
    `Total minutes: ${(diff.totalSeconds / 60).toFixed(2)}`,
    `Total hours: ${(diff.totalSeconds / 3600).toFixed(2)}`,
    `Total days: ${(diff.totalSeconds / 86400).toFixed(4)}`,
  ].join("\n");
}
