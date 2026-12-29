/**
 * Unit conversion tools: convert between units of length, mass,
 * volume, area, speed, temperature, time, pressure, energy, angle
 * and data size, and list the supported units. All factors are the
 * exact international definitions where one exists (inch = 25.4 mm,
 * pound = 0.45359237 kg, US gallon = 3.785411784 L, ...).
 * Temperature is affine (offset + scale), so it is handled apart
 * from the plain factor-based categories.
 */

export class UnitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnitError";
  }
}

export const UNIT_CATEGORIES = [
  "length",
  "mass",
  "volume",
  "area",
  "speed",
  "temperature",
  "time",
  "pressure",
  "energy",
  "angle",
  "data",
] as const;

export type UnitCategory = (typeof UNIT_CATEGORIES)[number];

interface UnitDef {
  /** Canonical symbol, e.g. "km". */
  symbol: string;
  name: string;
  /** Multiply by this to get the category's base unit. */
  factor: number;
  aliases: string[];
}

const INCH_M = 0.0254;
const FOOT_M = 0.3048;
const POUND_KG = 0.45359237;
const GALLON_US_L = 3.785411784;

const UNITS: Record<Exclude<UnitCategory, "temperature">, UnitDef[]> = {
  length: [
    { symbol: "mm", name: "millimetre", factor: 0.001, aliases: ["millimeter", "millimeters", "millimetres"] },
    { symbol: "cm", name: "centimetre", factor: 0.01, aliases: ["centimeter", "centimeters", "centimetres"] },
    { symbol: "m", name: "metre", factor: 1, aliases: ["meter", "meters", "metres", "metre"] },
    { symbol: "km", name: "kilometre", factor: 1000, aliases: ["kilometer", "kilometers", "kilometres"] },
    { symbol: "in", name: "inch", factor: INCH_M, aliases: ["inch", "inches", '"'] },
    { symbol: "ft", name: "foot", factor: FOOT_M, aliases: ["foot", "feet", "'"] },
    { symbol: "yd", name: "yard", factor: 0.9144, aliases: ["yard", "yards"] },
    { symbol: "mi", name: "mile", factor: 1609.344, aliases: ["mile", "miles"] },
    { symbol: "nmi", name: "nautical mile", factor: 1852, aliases: ["nautical-mile", "nautical-miles", "nm"] },
  ],
  mass: [
    { symbol: "mg", name: "milligram", factor: 1e-6, aliases: ["milligram", "milligrams"] },
    { symbol: "g", name: "gram", factor: 0.001, aliases: ["gram", "grams", "gramme", "grammes"] },
    { symbol: "kg", name: "kilogram", factor: 1, aliases: ["kilogram", "kilograms", "kilo", "kilos"] },
    { symbol: "t", name: "tonne", factor: 1000, aliases: ["tonne", "tonnes", "metric-ton", "metric-tons"] },
    { symbol: "oz", name: "ounce", factor: POUND_KG / 16, aliases: ["ounce", "ounces"] },
    { symbol: "lb", name: "pound", factor: POUND_KG, aliases: ["pound", "pounds", "lbs"] },
    { symbol: "st", name: "stone", factor: POUND_KG * 14, aliases: ["stone", "stones"] },
    { symbol: "ton_us", name: "US ton (short ton)", factor: POUND_KG * 2000, aliases: ["short-ton", "short-tons", "us-ton"] },
  ],
  volume: [
    { symbol: "ml", name: "millilitre", factor: 0.001, aliases: ["milliliter", "milliliters", "millilitres", "cc", "cm3"] },
    { symbol: "l", name: "litre", factor: 1, aliases: ["liter", "liters", "litres", "litre"] },
    { symbol: "m3", name: "cubic metre", factor: 1000, aliases: ["cubic-meter", "cubic-metre", "cubic-meters", "m^3"] },
    { symbol: "tsp", name: "US teaspoon", factor: GALLON_US_L / 768, aliases: ["teaspoon", "teaspoons"] },
    { symbol: "tbsp", name: "US tablespoon", factor: GALLON_US_L / 256, aliases: ["tablespoon", "tablespoons"] },
    { symbol: "fl_oz", name: "US fluid ounce", factor: GALLON_US_L / 128, aliases: ["fluid-ounce", "fluid-ounces", "floz"] },
    { symbol: "cup", name: "US cup", factor: GALLON_US_L / 16, aliases: ["cups"] },
    { symbol: "pt", name: "US pint", factor: GALLON_US_L / 8, aliases: ["pint", "pints"] },
    { symbol: "qt", name: "US quart", factor: GALLON_US_L / 4, aliases: ["quart", "quarts"] },
    { symbol: "gal", name: "US gallon", factor: GALLON_US_L, aliases: ["gallon", "gallons", "gal_us", "us-gallon"] },
    { symbol: "gal_uk", name: "imperial gallon", factor: 4.54609, aliases: ["imperial-gallon", "imperial-gallons", "uk-gallon"] },
  ],
  area: [
    { symbol: "mm2", name: "square millimetre", factor: 1e-6, aliases: ["mm^2"] },
    { symbol: "cm2", name: "square centimetre", factor: 1e-4, aliases: ["cm^2"] },
    { symbol: "m2", name: "square metre", factor: 1, aliases: ["m^2", "sqm", "square-meter", "square-metre"] },
    { symbol: "ha", name: "hectare", factor: 1e4, aliases: ["hectare", "hectares"] },
    { symbol: "km2", name: "square kilometre", factor: 1e6, aliases: ["km^2", "square-kilometer", "square-kilometre"] },
    { symbol: "in2", name: "square inch", factor: INCH_M ** 2, aliases: ["in^2", "sq-in"] },
    { symbol: "ft2", name: "square foot", factor: FOOT_M ** 2, aliases: ["ft^2", "sq-ft", "square-feet"] },
    { symbol: "yd2", name: "square yard", factor: 0.9144 ** 2, aliases: ["yd^2", "sq-yd"] },
    { symbol: "acre", name: "acre", factor: 4046.8564224, aliases: ["acres"] },
    { symbol: "mi2", name: "square mile", factor: 1609.344 ** 2, aliases: ["mi^2", "sq-mi", "square-miles"] },
  ],
  speed: [
    { symbol: "m/s", name: "metres per second", factor: 1, aliases: ["mps", "meters-per-second", "metres-per-second"] },
    { symbol: "km/h", name: "kilometres per hour", factor: 1000 / 3600, aliases: ["kmh", "kph", "kilometers-per-hour", "kilometres-per-hour"] },
    { symbol: "mph", name: "miles per hour", factor: 1609.344 / 3600, aliases: ["miles-per-hour"] },
    { symbol: "ft/s", name: "feet per second", factor: FOOT_M, aliases: ["fps", "feet-per-second"] },
    { symbol: "kn", name: "knot", factor: 1852 / 3600, aliases: ["knot", "knots", "kt"] },
  ],
  time: [
    { symbol: "ms", name: "millisecond", factor: 0.001, aliases: ["millisecond", "milliseconds", "msec"] },
    { symbol: "s", name: "second", factor: 1, aliases: ["second", "seconds", "sec", "secs"] },
    { symbol: "min", name: "minute", factor: 60, aliases: ["minute", "minutes", "mins"] },
    { symbol: "h", name: "hour", factor: 3600, aliases: ["hour", "hours", "hr", "hrs"] },
    { symbol: "day", name: "day", factor: 86400, aliases: ["days", "d"] },
    { symbol: "week", name: "week", factor: 604800, aliases: ["weeks", "wk"] },
    { symbol: "year", name: "year (Julian, 365.25 days)", factor: 31557600, aliases: ["years", "yr", "yrs"] },
  ],
  pressure: [
    { symbol: "pa", name: "pascal", factor: 1, aliases: ["pascal", "pascals"] },
    { symbol: "kpa", name: "kilopascal", factor: 1000, aliases: ["kilopascal", "kilopascals"] },
    { symbol: "mpa", name: "megapascal", factor: 1e6, aliases: ["megapascal", "megapascals"] },
    { symbol: "bar", name: "bar", factor: 1e5, aliases: ["bars"] },
    { symbol: "atm", name: "standard atmosphere", factor: 101325, aliases: ["atmosphere", "atmospheres"] },
    { symbol: "psi", name: "pounds per square inch", factor: (POUND_KG * 9.80665) / INCH_M ** 2, aliases: ["lbf/in2"] },
    { symbol: "mmhg", name: "millimetre of mercury (torr)", factor: 101325 / 760, aliases: ["torr", "mm-hg"] },
  ],
  energy: [
    { symbol: "j", name: "joule", factor: 1, aliases: ["joule", "joules"] },
    { symbol: "kj", name: "kilojoule", factor: 1000, aliases: ["kilojoule", "kilojoules"] },
    { symbol: "cal", name: "calorie (thermochemical)", factor: 4.184, aliases: ["calorie", "calories"] },
    { symbol: "kcal", name: "kilocalorie", factor: 4184, aliases: ["kilocalorie", "kilocalories"] },
    { symbol: "wh", name: "watt-hour", factor: 3600, aliases: ["watt-hour", "watt-hours"] },
    { symbol: "kwh", name: "kilowatt-hour", factor: 3.6e6, aliases: ["kilowatt-hour", "kilowatt-hours"] },
    { symbol: "btu", name: "British thermal unit", factor: 1055.05585262, aliases: ["btus"] },
    { symbol: "ev", name: "electronvolt", factor: 1.602176634e-19, aliases: ["electronvolt", "electronvolts"] },
  ],
  angle: [
    { symbol: "deg", name: "degree", factor: Math.PI / 180, aliases: ["degree", "degrees", "°"] },
    { symbol: "rad", name: "radian", factor: 1, aliases: ["radian", "radians"] },
    { symbol: "grad", name: "gradian", factor: Math.PI / 200, aliases: ["gradian", "gradians", "gon"] },
    { symbol: "turn", name: "turn (revolution)", factor: 2 * Math.PI, aliases: ["turns", "rev", "revolution", "revolutions"] },
    { symbol: "arcmin", name: "arcminute", factor: Math.PI / 10800, aliases: ["arcminute", "arcminutes", "′"] },
    { symbol: "arcsec", name: "arcsecond", factor: Math.PI / 648000, aliases: ["arcsecond", "arcseconds", "″"] },
  ],
  data: [
    { symbol: "bit", name: "bit", factor: 0.125, aliases: ["bits"] },
    { symbol: "b", name: "byte", factor: 1, aliases: ["byte", "bytes"] },
    { symbol: "kb", name: "kilobyte (1000 bytes)", factor: 1000, aliases: ["kilobyte", "kilobytes"] },
    { symbol: "mb", name: "megabyte (1000^2 bytes)", factor: 1000 ** 2, aliases: ["megabyte", "megabytes"] },
    { symbol: "gb", name: "gigabyte (1000^3 bytes)", factor: 1000 ** 3, aliases: ["gigabyte", "gigabytes"] },
    { symbol: "tb", name: "terabyte (1000^4 bytes)", factor: 1000 ** 4, aliases: ["terabyte", "terabytes"] },
    { symbol: "kib", name: "kibibyte (1024 bytes)", factor: 1024, aliases: ["kibibyte", "kibibytes"] },
    { symbol: "mib", name: "mebibyte (1024^2 bytes)", factor: 1024 ** 2, aliases: ["mebibyte", "mebibytes"] },
    { symbol: "gib", name: "gibibyte (1024^3 bytes)", factor: 1024 ** 3, aliases: ["gibibyte", "gibibytes"] },
    { symbol: "tib", name: "tebibyte (1024^4 bytes)", factor: 1024 ** 4, aliases: ["tebibyte", "tebibytes"] },
  ],
};

interface TemperatureDef {
  symbol: string;
  name: string;
  aliases: string[];
  toCelsius: (value: number) => number;
  fromCelsius: (value: number) => number;
}

const TEMPERATURES: TemperatureDef[] = [
  {
    symbol: "c",
    name: "degrees Celsius",
    aliases: ["celsius", "centigrade", "°c", "degc"],
    toCelsius: (v) => v,
    fromCelsius: (v) => v,
  },
  {
    symbol: "f",
    name: "degrees Fahrenheit",
    aliases: ["fahrenheit", "°f", "degf"],
    toCelsius: (v) => ((v - 32) * 5) / 9,
    fromCelsius: (v) => (v * 9) / 5 + 32,
  },
  {
    symbol: "k",
    name: "kelvin",
    aliases: ["kelvin", "kelvins"],
    toCelsius: (v) => v - 273.15,
    fromCelsius: (v) => v + 273.15,
  },
];

function normalize(unit: string): string {
  return unit.trim().toLowerCase().replace(/[\s_]+/g, "-").replace(/^-|-$/g, "");
}

interface Resolved {
  category: UnitCategory;
  symbol: string;
  name: string;
  factor?: number;
  temperature?: TemperatureDef;
}

function resolve(unit: string): Resolved {
  const key = normalize(unit);
  if (key === "") throw new UnitError("Unit is empty.");
  for (const temp of TEMPERATURES) {
    if (key === temp.symbol || temp.aliases.includes(key)) {
      return { category: "temperature", symbol: temp.symbol, name: temp.name, temperature: temp };
    }
  }
  for (const category of UNIT_CATEGORIES) {
    if (category === "temperature") continue;
    for (const def of UNITS[category]) {
      if (key === normalize(def.symbol) || def.aliases.some((a) => normalize(a) === key)) {
        return { category, symbol: def.symbol, name: def.name, factor: def.factor };
      }
    }
  }
  throw new UnitError(
    `Unknown unit "${unit}". Use unit_list to see the supported units and their symbols.`,
  );
}

export interface UnitConversion {
  value: number;
  from: string;
  fromName: string;
  to: string;
  toName: string;
  category: UnitCategory;
  result: number;
  /** Multiply the input by this to get the result; null for temperature. */
  factor: number | null;
}

/** Convert a value between two units of the same category. */
export function convertUnit(value: number, from: string, to: string): UnitConversion {
  if (!Number.isFinite(value)) {
    throw new UnitError(`Invalid value ${value}: must be a finite number.`);
  }
  const source = resolve(from);
  const target = resolve(to);
  if (source.category !== target.category) {
    throw new UnitError(
      `Cannot convert ${source.category} (${source.symbol}) to ${target.category} (${target.symbol}): ` +
        `units must be in the same category.`,
    );
  }
  let result: number;
  let factor: number | null;
  if (source.temperature && target.temperature) {
    result = target.temperature.fromCelsius(source.temperature.toCelsius(value));
    factor = null;
  } else {
    factor = (source.factor as number) / (target.factor as number);
    result = value * factor;
  }
  if (!Number.isFinite(result)) {
    throw new UnitError(`Converting ${value} ${source.symbol} to ${target.symbol} overflows.`);
  }
  return {
    value,
    from: source.symbol,
    fromName: source.name,
    to: target.symbol,
    toName: target.name,
    category: source.category,
    result,
    factor,
  };
}

/**
 * Render a number without floating-point noise: up to 12
 * significant figures, trailing zeros trimmed, exponential form
 * only for very large or very small magnitudes. An explicit
 * precision fixes the decimal places instead.
 */
export function formatUnitNumber(value: number, precision?: number): string {
  if (precision !== undefined) {
    if (!Number.isInteger(precision) || precision < 0 || precision > 15) {
      throw new UnitError(
        `Invalid precision ${precision}: must be a whole number between 0 and 15.`,
      );
    }
    return value.toFixed(precision);
  }
  if (value === 0) return "0";
  const rounded = Number(value.toPrecision(12));
  return String(rounded);
}

/** Render a conversion as readable text for tool output. */
export function formatUnitConversion(
  conversion: UnitConversion,
  precision?: number,
): string {
  const lines = [
    `${formatUnitNumber(conversion.value)} ${conversion.from} = ${formatUnitNumber(conversion.result, precision)} ${conversion.to}`,
    "",
    `Category: ${conversion.category}`,
    `From: ${conversion.from} (${conversion.fromName})`,
    `To: ${conversion.to} (${conversion.toName})`,
  ];
  if (conversion.factor !== null) {
    lines.push(`Factor: 1 ${conversion.from} = ${formatUnitNumber(conversion.factor)} ${conversion.to}`);
  } else {
    lines.push("Temperature conversions use an offset as well as a scale, so there is no single factor.");
  }
  return lines.join("\n");
}

export interface UnitListing {
  category: UnitCategory;
  units: { symbol: string; name: string; aliases: string[] }[];
}

/** List supported units, optionally for one category only. */
export function listUnits(category?: UnitCategory): UnitListing[] {
  const categories = category ? [category] : [...UNIT_CATEGORIES];
  return categories.map((cat) => ({
    category: cat,
    units:
      cat === "temperature"
        ? TEMPERATURES.map((t) => ({ symbol: t.symbol, name: t.name, aliases: t.aliases }))
        : UNITS[cat].map((u) => ({ symbol: u.symbol, name: u.name, aliases: u.aliases })),
  }));
}

/** Render a unit listing as readable text for tool output. */
export function formatUnitListing(listings: UnitListing[]): string {
  return listings
    .map((listing) => {
      const lines = listing.units.map(
        (u) => `  ${u.symbol} — ${u.name} (aliases: ${u.aliases.join(", ")})`,
      );
      return `${listing.category}:\n${lines.join("\n")}`;
    })
    .join("\n\n");
}
