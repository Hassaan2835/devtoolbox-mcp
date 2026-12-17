/**
 * Cron expression utilities: explain a standard 5-field cron
 * expression in plain English and compute its next run times.
 *
 * Supported syntax, per field: `*`, single values, comma lists,
 * ranges (`1-5`), steps (star-slash-15, `1-30/2`,
 * `2/5`), and three-letter names for months (`JAN`-`DEC`) and
 * weekdays (`SUN`-`SAT`). Weekday 0 and 7 both mean Sunday.
 * The aliases `@yearly`, `@annually`, `@monthly`, `@weekly`,
 * `@daily`, `@midnight` and `@hourly` are also accepted.
 *
 * Day matching follows standard cron: when both day-of-month and
 * day-of-week are restricted (neither starts with `*`), a day
 * matches when either field matches; otherwise both must match.
 */

import { parseDateInput } from "./datetime.js";

export class CronError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CronError";
  }
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const WEEKDAY_NAMES = [
  "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday",
  "Saturday",
];

const ALIASES: Record<string, string> = {
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
  "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@hourly": "0 * * * *",
};

interface FieldSpec {
  name: string;
  min: number;
  max: number;
  names?: Record<string, number>;
}

const FIELD_SPECS: FieldSpec[] = [
  { name: "minute", min: 0, max: 59 },
  { name: "hour", min: 0, max: 23 },
  { name: "day of month", min: 1, max: 31 },
  {
    name: "month",
    min: 1,
    max: 12,
    names: Object.fromEntries(
      MONTH_NAMES.map((name, i) => [name.slice(0, 3).toUpperCase(), i + 1]),
    ),
  },
  {
    name: "day of week",
    min: 0,
    max: 7,
    names: Object.fromEntries(
      WEEKDAY_NAMES.map((name, i) => [name.slice(0, 3).toUpperCase(), i]),
    ),
  },
];

export interface CronField {
  /** Original field text, e.g. "MON-FRI". */
  text: string;
  /** Sorted matching values; weekday 7 is normalised to 0 (Sunday). */
  values: number[];
  /** True when the field text starts with `*` (matters for day matching). */
  star: boolean;
}

export interface ParsedCron {
  /** The expression as given (trimmed). */
  expression: string;
  /** The 5-field form, after alias expansion. */
  expanded: string;
  minute: CronField;
  hour: CronField;
  dayOfMonth: CronField;
  month: CronField;
  dayOfWeek: CronField;
}

function parseValue(token: string, spec: FieldSpec): number {
  const named = spec.names?.[token.toUpperCase()];
  if (named !== undefined) return named;
  if (!/^\d+$/.test(token)) {
    const hint = spec.names
      ? ` Use a number ${spec.min}-${spec.max} or a name such as ` +
        `"${Object.keys(spec.names)[0]}".`
      : ` Use a number ${spec.min}-${spec.max}.`;
    throw new CronError(
      `Invalid ${spec.name} value "${token}".${hint}`,
    );
  }
  const value = Number(token);
  if (value < spec.min || value > spec.max) {
    throw new CronError(
      `Invalid ${spec.name} value ${value}: must be between ` +
        `${spec.min} and ${spec.max}.`,
    );
  }
  return value;
}

function parseField(text: string, spec: FieldSpec): CronField {
  const values = new Set<number>();
  for (const item of text.split(",")) {
    if (item === "") {
      throw new CronError(
        `Invalid ${spec.name} field "${text}": empty item in list.`,
      );
    }
    const [rangePart, stepPart, ...extra] = item.split("/");
    if (extra.length > 0 || rangePart === "") {
      throw new CronError(
        `Invalid ${spec.name} field "${text}": "${item}" is not a ` +
          "value, range or step.",
      );
    }
    let step = 1;
    if (stepPart !== undefined) {
      if (!/^\d+$/.test(stepPart) || Number(stepPart) === 0) {
        throw new CronError(
          `Invalid ${spec.name} step "${stepPart}" in "${item}": ` +
            "the step must be a positive whole number.",
        );
      }
      step = Number(stepPart);
    }

    let low: number;
    let high: number;
    if (rangePart === "*") {
      low = spec.min;
      high = spec.max;
    } else if (rangePart.includes("-")) {
      const [startToken, endToken, ...rest] = rangePart.split("-");
      if (rest.length > 0 || !startToken || !endToken) {
        throw new CronError(
          `Invalid ${spec.name} range "${rangePart}": use the form ` +
            `"${spec.min}-${spec.max}".`,
        );
      }
      low = parseValue(startToken, spec);
      high = parseValue(endToken, spec);
      if (low > high) {
        throw new CronError(
          `Invalid ${spec.name} range "${rangePart}": the start must ` +
            "not be greater than the end (wrap-around ranges are " +
            "not supported).",
        );
      }
    } else {
      low = parseValue(rangePart, spec);
      // "2/5" means "from 2 to the maximum, every 5".
      high = stepPart !== undefined ? spec.max : low;
    }

    for (let value = low; value <= high; value += step) {
      // Weekday 7 is Sunday, same as 0.
      values.add(spec.name === "day of week" && value === 7 ? 0 : value);
    }
  }
  return {
    text,
    values: [...values].sort((a, b) => a - b),
    star: text.startsWith("*"),
  };
}

/** Parse a 5-field cron expression (or alias). Throws {@link CronError}. */
export function parseCron(expression: string): ParsedCron {
  const input = expression.trim();
  if (input === "") {
    throw new CronError(
      'Invalid cron expression: it is empty. Use 5 fields, e.g. ' +
        '"10 10 * * *" (minute hour day-of-month month day-of-week).',
    );
  }
  let expanded = input;
  if (input.startsWith("@")) {
    const alias = ALIASES[input.toLowerCase()];
    if (!alias) {
      throw new CronError(
        `Unknown cron alias "${input}". Supported aliases: ` +
          `${Object.keys(ALIASES).join(", ")}.`,
      );
    }
    expanded = alias;
  }
  const parts = expanded.split(/\s+/);
  if (parts.length !== 5) {
    throw new CronError(
      `Invalid cron expression "${input}": expected 5 fields ` +
        "(minute hour day-of-month month day-of-week), " +
        `got ${parts.length}.`,
    );
  }
  const [minute, hour, dayOfMonth, month, dayOfWeek] = parts.map(
    (part, i) => parseField(part, FIELD_SPECS[i]),
  );
  return { expression: input, expanded, minute, hour, dayOfMonth, month, dayOfWeek };
}

function ordinal(n: number): string {
  const suffix =
    n % 100 >= 11 && n % 100 <= 13
      ? "th"
      : n % 10 === 1
        ? "st"
        : n % 10 === 2
          ? "nd"
          : n % 10 === 3
            ? "rd"
            : "th";
  return `${n}${suffix}`;
}

function joinList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function isFullRange(field: CronField, spec: FieldSpec): boolean {
  const max = spec.name === "day of week" ? 6 : spec.max;
  return field.values.length === max - spec.min + 1;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function describeTime(cron: ParsedCron): string {
  const { minute, hour } = cron;
  if (isFullRange(minute, FIELD_SPECS[0]) && isFullRange(hour, FIELD_SPECS[1])) {
    return "Every minute";
  }
  const stepMatch = /^\*\/(\d+)$/.exec(minute.text);
  if (stepMatch && isFullRange(hour, FIELD_SPECS[1])) {
    return `Every ${stepMatch[1]} minutes`;
  }
  if (minute.values.length === 1 && isFullRange(hour, FIELD_SPECS[1])) {
    return `At minute ${minute.values[0]} past every hour`;
  }
  if (minute.values.length === 1 && hour.values.length === 1) {
    return `At ${pad(hour.values[0])}:${pad(minute.values[0])}`;
  }
  if (hour.values.length === 1) {
    return (
      `At minute(s) ${joinList(minute.values.map(String))} ` +
      `past hour ${pad(hour.values[0])}`
    );
  }
  return (
    `At minute(s) ${joinList(minute.values.map(String))} ` +
    `of hour(s) ${joinList(hour.values.map((h) => pad(h)))}`
  );
}

function describeDays(cron: ParsedCron): string {
  const { dayOfMonth, month, dayOfWeek } = cron;
  const domFull = isFullRange(dayOfMonth, FIELD_SPECS[2]);
  const dowFull = isFullRange(dayOfWeek, FIELD_SPECS[4]);
  const monthFull = isFullRange(month, FIELD_SPECS[3]);

  const domText = `on day ${joinList(dayOfMonth.values.map(String))} of the month`;
  const dowText = `on ${joinList(dayOfWeek.values.map((d) => `${WEEKDAY_NAMES[d]}s`))}`;

  let days: string;
  if (domFull && dowFull) {
    days = "every day";
  } else if (!dayOfMonth.star && !dayOfWeek.star) {
    // Standard cron OR rule for two restricted day fields.
    days = `${domText} or ${dowText}`;
  } else if (!dowFull) {
    days = dowText;
    if (!domFull) days += `, ${domText}`;
  } else {
    days = domText;
  }

  if (!monthFull) {
    days += ` in ${joinList(month.values.map((m) => MONTH_NAMES[m - 1]))}`;
  }
  return days;
}

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export interface CronExplanation {
  expression: string;
  expanded: string;
  summary: string;
  fields: { name: string; text: string; meaning: string }[];
  warnings: string[];
}

/** Explain a cron expression in plain English. Throws {@link CronError}. */
export function explainCron(expression: string): CronExplanation {
  const cron = parseCron(expression);
  const warnings: string[] = [];

  // A day-of-month that no selected month ever reaches never runs,
  // unless day-of-week can still trigger it via the OR rule.
  const maxDay = Math.max(
    ...cron.month.values.map((m) => DAYS_IN_MONTH[m - 1]),
  );
  if (Math.min(...cron.dayOfMonth.values) > maxDay) {
    warnings.push(
      !cron.dayOfMonth.star && !cron.dayOfWeek.star
        ? "The day-of-month never occurs in the selected month(s), " +
            "so only the day-of-week can trigger this schedule."
        : "This schedule never runs: the day-of-month does not " +
            "occur in the selected month(s).",
    );
  }

  const fields = [
    {
      name: "minute",
      text: cron.minute.text,
      meaning: isFullRange(cron.minute, FIELD_SPECS[0])
        ? "every minute"
        : `minute(s) ${joinList(cron.minute.values.map(String))}`,
    },
    {
      name: "hour",
      text: cron.hour.text,
      meaning: isFullRange(cron.hour, FIELD_SPECS[1])
        ? "every hour"
        : `hour(s) ${joinList(cron.hour.values.map((h) => pad(h)))}`,
    },
    {
      name: "day of month",
      text: cron.dayOfMonth.text,
      meaning: isFullRange(cron.dayOfMonth, FIELD_SPECS[2])
        ? "every day of the month"
        : `the ${joinList(cron.dayOfMonth.values.map(ordinal))}`,
    },
    {
      name: "month",
      text: cron.month.text,
      meaning: isFullRange(cron.month, FIELD_SPECS[3])
        ? "every month"
        : joinList(cron.month.values.map((m) => MONTH_NAMES[m - 1])),
    },
    {
      name: "day of week",
      text: cron.dayOfWeek.text,
      meaning: isFullRange(cron.dayOfWeek, FIELD_SPECS[4])
        ? "every day of the week"
        : joinList(cron.dayOfWeek.values.map((d) => WEEKDAY_NAMES[d])),
    },
  ];

  return {
    expression: cron.expression,
    expanded: cron.expanded,
    summary: `${describeTime(cron)}, ${describeDays(cron)}.`,
    fields,
    warnings,
  };
}

/** Render an explanation as readable text for tool output. */
export function formatCronExplanation(explanation: CronExplanation): string {
  const lines = [`Expression: ${explanation.expression}`];
  if (explanation.expanded !== explanation.expression) {
    lines.push(`Expanded: ${explanation.expanded}`);
  }
  lines.push(`Meaning: ${explanation.summary}`, "", "Fields:");
  for (const field of explanation.fields) {
    lines.push(`  ${field.name} (${field.text}): ${field.meaning}`);
  }
  for (const warning of explanation.warnings) {
    lines.push("", `Warning: ${warning}`);
  }
  return lines.join("\n");
}

function assertValidTimeZone(timeZone: string | undefined): string {
  const zone = timeZone?.trim() || "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
  } catch {
    throw new CronError(
      `Invalid timezone "${zone}": use an IANA name such as ` +
        '"Asia/Karachi", "Europe/London" or "UTC".',
    );
  }
  return zone;
}

/** Wall-clock parts of an instant in `timeZone`, as a pseudo-UTC Date. */
function wallClock(date: Date, timeZone: string): Date {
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
  return new Date(
    Date.UTC(
      get("year"),
      get("month") - 1,
      get("day"),
      get("hour") % 24,
      get("minute"),
      get("second"),
    ),
  );
}

function dayMatches(cron: ParsedCron, wall: Date): boolean {
  const domMatch = cron.dayOfMonth.values.includes(wall.getUTCDate());
  const dowMatch = cron.dayOfWeek.values.includes(wall.getUTCDay());
  if (!cron.dayOfMonth.star && !cron.dayOfWeek.star) {
    return domMatch || dowMatch;
  }
  return domMatch && dowMatch;
}

export interface CronNextRuns {
  expression: string;
  expanded: string;
  timeZone: string;
  fromIso: string;
  runs: { isoUtc: string; unixSeconds: number; inTimeZone: string }[];
}

/**
 * Compute the next `count` run times strictly after `from`
 * (default: now), reading the schedule in `timeZone` (default UTC).
 * Wall-clock times skipped by a DST spring-forward do not run;
 * a repeated fall-back time runs once. Throws {@link CronError}
 * when fewer than `count` runs exist within 100 years.
 */
export function nextCronRuns(
  expression: string,
  options: { count?: number; from?: string; timeZone?: string } = {},
): CronNextRuns {
  const cron = parseCron(expression);
  const timeZone = assertValidTimeZone(options.timeZone);
  const count = options.count ?? 5;
  if (!Number.isInteger(count) || count < 1 || count > 50) {
    throw new CronError(
      `Invalid count ${count}: must be a whole number between 1 and 50.`,
    );
  }
  const from = options.from
    ? parseDateInput(options.from, timeZone).date
    : new Date();

  // Start at the next whole wall-clock minute after `from`.
  const wall = wallClock(from, timeZone);
  wall.setUTCSeconds(0, 0);
  wall.setUTCMinutes(wall.getUTCMinutes() + 1);
  const limitYear = wall.getUTCFullYear() + 100;

  const runs: CronNextRuns["runs"] = [];
  while (runs.length < count && wall.getUTCFullYear() <= limitYear) {
    if (!cron.month.values.includes(wall.getUTCMonth() + 1)) {
      wall.setUTCDate(1);
      wall.setUTCHours(0, 0, 0, 0);
      wall.setUTCMonth(wall.getUTCMonth() + 1);
      continue;
    }
    if (!dayMatches(cron, wall)) {
      wall.setUTCHours(0, 0, 0, 0);
      wall.setUTCDate(wall.getUTCDate() + 1);
      continue;
    }
    if (!cron.hour.values.includes(wall.getUTCHours())) {
      wall.setUTCMinutes(0, 0, 0);
      wall.setUTCHours(wall.getUTCHours() + 1);
      continue;
    }
    if (!cron.minute.values.includes(wall.getUTCMinutes())) {
      wall.setUTCMinutes(wall.getUTCMinutes() + 1);
      continue;
    }

    const naive =
      `${wall.getUTCFullYear()}-${pad(wall.getUTCMonth() + 1)}-` +
      `${pad(wall.getUTCDate())}T${pad(wall.getUTCHours())}:` +
      `${pad(wall.getUTCMinutes())}:00`;
    const instant = parseDateInput(naive, timeZone).date;
    // Skip wall times that a DST transition skipped (they convert
    // to a different wall time) and anything not after `from`.
    if (
      instant.getTime() > from.getTime() &&
      wallClock(instant, timeZone).getTime() === wall.getTime()
    ) {
      runs.push({
        isoUtc: instant.toISOString(),
        unixSeconds: Math.floor(instant.getTime() / 1000),
        inTimeZone: new Intl.DateTimeFormat("en-GB", {
          timeZone,
          weekday: "short",
          year: "numeric",
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
          timeZoneName: "shortOffset",
        }).format(instant),
      });
    }
    wall.setUTCMinutes(wall.getUTCMinutes() + 1);
  }

  if (runs.length < count) {
    throw new CronError(
      `Only ${runs.length} run(s) of "${cron.expression}" exist in ` +
        "the next 100 years; the schedule may never run (check the " +
        "day-of-month against the selected month).",
    );
  }

  return {
    expression: cron.expression,
    expanded: cron.expanded,
    timeZone,
    fromIso: from.toISOString(),
    runs,
  };
}

/** Render next runs as readable text for tool output. */
export function formatCronNextRuns(result: CronNextRuns): string {
  const lines = [
    `Expression: ${result.expression}` +
      (result.expanded !== result.expression
        ? ` (expanded: ${result.expanded})`
        : ""),
    `Timezone: ${result.timeZone}`,
    `After: ${result.fromIso}`,
    "",
    `Next ${result.runs.length} run(s):`,
  ];
  result.runs.forEach((run, i) => {
    lines.push(
      `  ${i + 1}. ${run.inTimeZone}  |  ${run.isoUtc}  |  unix ${run.unixSeconds}`,
    );
  });
  return lines.join("\n");
}
