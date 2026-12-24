/**
 * QR code generator: encodes text (a URL, Wi-Fi credentials, plain
 * text, ...) as a QR code and returns it as a standalone SVG, so
 * the result can be saved to a .svg file or embedded in a page.
 * Encoding is done locally by the `qrcode` package; nothing leaves
 * the machine.
 */

import QRCode from "qrcode";

export class QrCodeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QrCodeError";
  }
}

export type QrErrorCorrectionLevel = "L" | "M" | "Q" | "H";

export interface QrCodeOptions {
  /** Error correction: L ~7%, M ~15%, Q ~25%, H ~30% damage tolerance. */
  errorCorrectionLevel?: QrErrorCorrectionLevel;
  /** Quiet-zone width around the code, in modules (0-10). */
  margin?: number;
  /** Rendered width/height of the SVG in pixels (64-2048). */
  width?: number;
  /** Dark module color as #rgb, #rrggbb or #rrggbbaa. */
  darkColor?: string;
  /** Light module color as #rgb, #rrggbb or #rrggbbaa. */
  lightColor?: string;
}

export interface QrCodeResult {
  svg: string;
  /** QR version (1-40); higher versions hold more data. */
  version: number;
  /** Modules per side, excluding the quiet zone. */
  modules: number;
  errorCorrectionLevel: QrErrorCorrectionLevel;
  /** UTF-8 byte length of the encoded text. */
  byteLength: number;
}

const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

function checkColor(name: string, value: string): string {
  if (!HEX_COLOR.test(value)) {
    throw new QrCodeError(
      `Invalid ${name} color "${value}": use a hex color such as "#000000" or "#ffffff".`,
    );
  }
  return value;
}

/**
 * Generate a QR code for `text` as an SVG string.
 * Throws QrCodeError for empty text, invalid options, or text too
 * long to fit in a QR code at the chosen error correction level.
 */
export async function generateQrCode(
  text: string,
  options: QrCodeOptions = {},
): Promise<QrCodeResult> {
  if (text === "") {
    throw new QrCodeError("Text is empty: there is nothing to encode.");
  }
  const errorCorrectionLevel = options.errorCorrectionLevel ?? "M";
  if (!["L", "M", "Q", "H"].includes(errorCorrectionLevel)) {
    throw new QrCodeError(
      `Invalid error correction level "${errorCorrectionLevel}": use L, M, Q or H.`,
    );
  }
  const margin = options.margin ?? 4;
  if (!Number.isInteger(margin) || margin < 0 || margin > 10) {
    throw new QrCodeError(
      `Invalid margin ${margin}: must be a whole number between 0 and 10 modules.`,
    );
  }
  const width = options.width ?? 512;
  if (!Number.isInteger(width) || width < 64 || width > 2048) {
    throw new QrCodeError(
      `Invalid width ${width}: must be a whole number between 64 and 2048 pixels.`,
    );
  }
  const darkColor = checkColor("dark", options.darkColor ?? "#000000");
  const lightColor = checkColor("light", options.lightColor ?? "#ffffff");
  if (darkColor.toLowerCase() === lightColor.toLowerCase()) {
    throw new QrCodeError(
      "Dark and light colors are the same: the QR code would be invisible.",
    );
  }

  let created;
  try {
    created = QRCode.create(text, { errorCorrectionLevel });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new QrCodeError(
      `Could not encode the text as a QR code (${detail}). ` +
        "It may be too long for the chosen error correction level; " +
        "try shorter text or level L.",
    );
  }

  const svg = await QRCode.toString(text, {
    type: "svg",
    errorCorrectionLevel,
    margin,
    width,
    color: { dark: darkColor, light: lightColor },
  });

  return {
    svg: svg.trim(),
    version: created.version,
    modules: created.modules.size,
    errorCorrectionLevel,
    byteLength: new TextEncoder().encode(text).length,
  };
}

/** One-line summary shown alongside the SVG in tool output. */
export function formatQrCodeSummary(result: QrCodeResult): string {
  return (
    `QR code (version ${result.version}, ${result.modules}x${result.modules} modules, ` +
    `error correction ${result.errorCorrectionLevel}) encoding ${result.byteLength} byte(s). ` +
    "Save the SVG below to a .svg file or embed it in a page."
  );
}
