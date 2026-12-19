/**
 * Color conversion utilities: parse a color written as hex, RGB
 * or HSL (with optional alpha, plus the basic CSS color names)
 * and render it in every format, or build a small palette
 * (complementary, analogous, triadic, shades and tints) from it.
 *
 * Conversions use the standard sRGB / HSL cylinder formulas.
 * Hue is reported in degrees (0-359), saturation/lightness as
 * percentages, and alpha as 0-1.
 */

export class ColorError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ColorError";
  }
}

export interface RgbaColor {
  /** Red, green, blue channels, each 0-255. */
  r: number;
  g: number;
  b: number;
  /** Opacity, 0 (transparent) to 1 (opaque). */
  a: number;
}

export interface HslaColor {
  /** Hue in degrees, 0-359. */
  h: number;
  /** Saturation and lightness as percentages, 0-100. */
  s: number;
  l: number;
  a: number;
}

/** The 16 basic CSS color keywords, plus transparent. */
const NAMED_COLORS: Record<string, RgbaColor> = {
  black: { r: 0, g: 0, b: 0, a: 1 },
  silver: { r: 192, g: 192, b: 192, a: 1 },
  gray: { r: 128, g: 128, b: 128, a: 1 },
  grey: { r: 128, g: 128, b: 128, a: 1 },
  white: { r: 255, g: 255, b: 255, a: 1 },
  maroon: { r: 128, g: 0, b: 0, a: 1 },
  red: { r: 255, g: 0, b: 0, a: 1 },
  purple: { r: 128, g: 0, b: 128, a: 1 },
  fuchsia: { r: 255, g: 0, b: 255, a: 1 },
  green: { r: 0, g: 128, b: 0, a: 1 },
  lime: { r: 0, g: 255, b: 0, a: 1 },
  olive: { r: 128, g: 128, b: 0, a: 1 },
  yellow: { r: 255, g: 255, b: 0, a: 1 },
  navy: { r: 0, g: 0, b: 128, a: 1 },
  blue: { r: 0, g: 0, b: 255, a: 1 },
  teal: { r: 0, g: 128, b: 128, a: 1 },
  aqua: { r: 0, g: 255, b: 255, a: 1 },
  transparent: { r: 0, g: 0, b: 0, a: 0 },
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function parseAlpha(raw: string | undefined, input: string): number {
  if (raw === undefined) return 1;
  const trimmed = raw.trim();
  const value = trimmed.endsWith("%")
    ? Number(trimmed.slice(0, -1)) / 100
    : Number(trimmed);
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new ColorError(
      `Invalid alpha "${raw}" in "${input}": use 0-1 or a percentage such as 50%.`,
    );
  }
  return value;
}

function parseChannel(raw: string, input: string): number {
  const trimmed = raw.trim();
  const value = trimmed.endsWith("%")
    ? (Number(trimmed.slice(0, -1)) / 100) * 255
    : Number(trimmed);
  if (!Number.isFinite(value) || value < 0 || value > 255) {
    throw new ColorError(
      `Invalid RGB channel "${raw}" in "${input}": use 0-255 or a percentage.`,
    );
  }
  return Math.round(value);
}

function parsePercent(raw: string, label: string, input: string): number {
  const trimmed = raw.trim();
  const value = Number(
    trimmed.endsWith("%") ? trimmed.slice(0, -1) : trimmed,
  );
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new ColorError(
      `Invalid ${label} "${raw}" in "${input}": use a percentage from 0% to 100%.`,
    );
  }
  return value;
}

/**
 * Parse a color in any supported notation:
 * `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb(255, 0, 0)`,
 * `rgba(255, 0, 0, 0.5)`, `hsl(0, 100%, 50%)`,
 * `hsla(0, 100%, 50%, 50%)`, space-separated CSS Color 4 forms
 * such as `rgb(255 0 0 / 50%)`, or a basic CSS color name.
 * Throws {@link ColorError} for anything else.
 */
export function parseColor(input: string): RgbaColor {
  const text = input.trim().toLowerCase();
  if (!text) {
    throw new ColorError(
      'Empty color. Try "#ff5733", "rgb(255, 87, 51)" or "hsl(11, 100%, 60%)".',
    );
  }
  const named = NAMED_COLORS[text];
  if (named) return { ...named };

  const hex = /^#([0-9a-f]{3,8})$/.exec(text);
  if (hex && [3, 4, 6, 8].includes(hex[1].length)) {
    const digits = hex[1];
    const step = digits.length <= 4 ? 1 : 2;
    const channel = (i: number): number => {
      const part = digits.slice(i * step, i * step + step);
      return parseInt(step === 1 ? part + part : part, 16);
    };
    return {
      r: channel(0),
      g: channel(1),
      b: channel(2),
      a: digits.length === 4 || digits.length === 8 ? channel(3) / 255 : 1,
    };
  }

  const fn = /^(rgb|rgba|hsl|hsla)\((.+)\)$/.exec(text);
  if (fn) {
    const [, name, body] = fn;
    // Accept comma syntax and space syntax with "/" before alpha.
    const parts = body.includes(",")
      ? body.split(",").map((part) => part.trim())
      : body.replace("/", " ").split(/\s+/).filter(Boolean);
    if (parts.length !== 3 && parts.length !== 4) {
      throw new ColorError(
        `Invalid ${name}() color "${input}": expected 3 values plus optional alpha.`,
      );
    }
    const a = parseAlpha(parts[3], input);
    if (name.startsWith("rgb")) {
      return {
        r: parseChannel(parts[0], input),
        g: parseChannel(parts[1], input),
        b: parseChannel(parts[2], input),
        a,
      };
    }
    const hueRaw = parts[0].replace(/deg$/, "");
    const hue = Number(hueRaw);
    if (!Number.isFinite(hue)) {
      throw new ColorError(
        `Invalid hue "${parts[0]}" in "${input}": use degrees, e.g. hsl(210, 50%, 40%).`,
      );
    }
    return hslToRgb({
      h: ((hue % 360) + 360) % 360,
      s: parsePercent(parts[1], "saturation", input),
      l: parsePercent(parts[2], "lightness", input),
      a,
    });
  }

  throw new ColorError(
    `Unrecognized color "${input}". Use hex (#ff5733), rgb(255, 87, 51), ` +
      "hsl(11, 100%, 60%) or a basic CSS color name such as teal.",
  );
}

/** Convert RGB(A) to HSL(A). Hue is 0 for greys (undefined there). */
export function rgbToHsl(color: RgbaColor): HslaColor {
  const r = color.r / 255;
  const g = color.g / 255;
  const b = color.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  const delta = max - min;
  let hue = 0;
  if (delta !== 0) {
    if (max === r) hue = 60 * (((g - b) / delta) % 6);
    else if (max === g) hue = 60 * ((b - r) / delta + 2);
    else hue = 60 * ((r - g) / delta + 4);
  }
  const saturation =
    delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));
  return {
    h: Math.round(((hue % 360) + 360) % 360) % 360,
    s: Math.round(saturation * 100),
    l: Math.round(lightness * 100),
    a: color.a,
  };
}

/** Convert HSL(A) to RGB(A), rounding channels to whole numbers. */
export function hslToRgb(color: HslaColor): RgbaColor {
  const h = ((color.h % 360) + 360) % 360;
  const s = clamp(color.s, 0, 100) / 100;
  const l = clamp(color.l, 0, 100) / 100;
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const x = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - chroma / 2;
  const [r, g, b] =
    h < 60
      ? [chroma, x, 0]
      : h < 120
        ? [x, chroma, 0]
        : h < 180
          ? [0, chroma, x]
          : h < 240
            ? [0, x, chroma]
            : h < 300
              ? [x, 0, chroma]
              : [chroma, 0, x];
  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
    a: color.a,
  };
}

function hexByte(value: number): string {
  return clamp(Math.round(value), 0, 255).toString(16).padStart(2, "0");
}

function formatAlpha(a: number): string {
  return String(Math.round(a * 100) / 100);
}

/** Render a color as `#rrggbb`, or `#rrggbbaa` when translucent. */
export function toHex(color: RgbaColor): string {
  const base = `#${hexByte(color.r)}${hexByte(color.g)}${hexByte(color.b)}`;
  return color.a < 1 ? base + hexByte(color.a * 255) : base;
}

/** Render a color as `rgb(r, g, b)` or `rgba(r, g, b, a)`. */
export function toRgbString(color: RgbaColor): string {
  return color.a < 1
    ? `rgba(${color.r}, ${color.g}, ${color.b}, ${formatAlpha(color.a)})`
    : `rgb(${color.r}, ${color.g}, ${color.b})`;
}

/** Render a color as `hsl(h, s%, l%)` or `hsla(h, s%, l%, a)`. */
export function toHslString(color: RgbaColor): string {
  const hsl = rgbToHsl(color);
  return color.a < 1
    ? `hsla(${hsl.h}, ${hsl.s}%, ${hsl.l}%, ${formatAlpha(color.a)})`
    : `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`;
}

export interface ConvertedColor {
  input: string;
  hex: string;
  rgb: string;
  hsl: string;
  rgba: RgbaColor;
  hsla: HslaColor;
}

/** Parse `input` and express it in hex, RGB and HSL. */
export function convertColor(input: string): ConvertedColor {
  const rgba = parseColor(input);
  return {
    input,
    hex: toHex(rgba),
    rgb: toRgbString(rgba),
    hsl: toHslString(rgba),
    rgba,
    hsla: rgbToHsl(rgba),
  };
}

/** Render a conversion as readable text for tool output. */
export function formatConvertedColor(color: ConvertedColor): string {
  const lines = [
    `Input: ${color.input}`,
    `Hex:   ${color.hex}`,
    `RGB:   ${color.rgb}`,
    `HSL:   ${color.hsl}`,
  ];
  if (color.rgba.a < 1) {
    lines.push(`Alpha: ${formatAlpha(color.rgba.a)}`);
  }
  return lines.join("\n");
}

export interface ColorPalette {
  base: ConvertedColor;
  complementary: string;
  analogous: string[];
  triadic: string[];
  /** Darker steps toward black, darkest last. */
  shades: string[];
  /** Lighter steps toward white, lightest last. */
  tints: string[];
}

/**
 * Build a palette from a base color: its complement, analogous
 * and triadic partners (hue rotations), plus shade and tint
 * ramps. Palette colors are opaque hex values.
 */
export function buildPalette(
  input: string,
  options: { steps?: number } = {},
): ColorPalette {
  const steps = options.steps ?? 5;
  if (!Number.isInteger(steps) || steps < 1 || steps > 10) {
    throw new ColorError(
      `Invalid steps ${steps}: must be a whole number between 1 and 10.`,
    );
  }
  const base = convertColor(input);
  const { h, s, l } = base.hsla;
  const rotate = (degrees: number): string =>
    toHex(hslToRgb({ h: h + degrees, s, l, a: 1 }));
  const ramp = (target: number): string[] =>
    Array.from({ length: steps }, (_, i) => {
      const lightness = l + ((target - l) * (i + 1)) / (steps + 1);
      return toHex(hslToRgb({ h, s, l: lightness, a: 1 }));
    });
  return {
    base,
    complementary: rotate(180),
    analogous: [rotate(-30), rotate(30)],
    triadic: [rotate(120), rotate(240)],
    shades: ramp(0),
    tints: ramp(100),
  };
}

/** Render a palette as readable text for tool output. */
export function formatColorPalette(palette: ColorPalette): string {
  return [
    `Base:          ${palette.base.hex} (${palette.base.hsl})`,
    `Complementary: ${palette.complementary}`,
    `Analogous:     ${palette.analogous.join(", ")}`,
    `Triadic:       ${palette.triadic.join(", ")}`,
    `Shades:        ${palette.shades.join(", ")}`,
    `Tints:         ${palette.tints.join(", ")}`,
  ].join("\n");
}
