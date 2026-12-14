/**
 * Encoding utilities: Base64 and URL (percent) encode/decode.
 *
 * Text is treated as UTF-8 throughout. Invalid input throws
 * {@link EncodingError} with a message that explains what is wrong,
 * rather than silently producing replacement characters.
 */

export class EncodingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EncodingError";
  }
}

export interface Base64EncodeOptions {
  /**
   * Use the URL-safe alphabet (`-` and `_` instead of `+` and `/`)
   * and omit `=` padding, as in JWTs and other URL contexts.
   */
  urlSafe?: boolean;
}

/** Encode UTF-8 text as Base64. */
export function encodeBase64(
  text: string,
  options: Base64EncodeOptions = {},
): string {
  const encoded = Buffer.from(text, "utf8").toString("base64");
  if (!options.urlSafe) {
    return encoded;
  }
  return encoded.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * Decode Base64 text back to a UTF-8 string.
 *
 * Accepts both the standard and URL-safe alphabets, with or without
 * padding, and ignores whitespace (so line-wrapped input works).
 * Throws {@link EncodingError} for malformed Base64 or for bytes
 * that are not valid UTF-8 text.
 */
export function decodeBase64(input: string): string {
  const compact = input.replace(/\s+/g, "");
  if (compact === "") {
    return "";
  }

  // Padding, when present, must be one or two `=` at the very end and
  // bring the total length to a multiple of four.
  const paddingMatch = /=+$/.exec(compact);
  const padding = paddingMatch ? paddingMatch[0].length : 0;
  if (padding > 2 || (padding > 0 && compact.length % 4 !== 0)) {
    throw new EncodingError(
      "Invalid Base64: padding must be one or two '=' characters at the end, " +
        "making the total length a multiple of 4.",
    );
  }

  const body = padding > 0 ? compact.slice(0, -padding) : compact;
  if (!/^[A-Za-z0-9+/_\-]+$/.test(body)) {
    throw new EncodingError(
      "Invalid Base64: only A-Z, a-z, 0-9, '+', '/', '-' and '_' are allowed " +
        "(plus '=' padding at the end).",
    );
  }
  if (body.length % 4 === 1) {
    throw new EncodingError(
      "Invalid Base64: length cannot leave a single trailing character; " +
        "the input looks truncated.",
    );
  }

  const standard = body.replace(/-/g, "+").replace(/_/g, "/");
  const padded = standard + "=".repeat((4 - (standard.length % 4)) % 4);
  const bytes = Buffer.from(padded, "base64");

  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new EncodingError(
      "Decoded bytes are not valid UTF-8 text; this tool only decodes " +
        "Base64 that was encoded from text.",
    );
  }
}

export interface UrlEncodeOptions {
  /**
   * Encode as a single URI component (the default): reserved characters
   * such as `/`, `?`, `&` and `=` are percent-encoded too. Set to
   * `false` to encode a whole URI, leaving its structure intact.
   */
  component?: boolean;
}

/** Percent-encode text for use in a URL. */
export function encodeUrl(text: string, options: UrlEncodeOptions = {}): string {
  const { component = true } = options;
  try {
    return component ? encodeURIComponent(text) : encodeURI(text);
  } catch {
    // encodeURIComponent/encodeURI throw URIError on lone surrogates.
    throw new EncodingError(
      "Cannot URL-encode text containing unpaired surrogate characters.",
    );
  }
}

export interface UrlDecodeOptions {
  /**
   * Decode a single URI component (the default), so `%2F` becomes `/`.
   * Set to `false` to decode a whole URI, leaving percent-escapes for
   * reserved characters (such as `%2F`) untouched.
   */
  component?: boolean;
  /**
   * Treat `+` as a space, as in `application/x-www-form-urlencoded`
   * query strings. Off by default, since `+` is a literal plus in
   * most other URL contexts.
   */
  plusAsSpace?: boolean;
}

/** Decode percent-encoded URL text. */
export function decodeUrl(input: string, options: UrlDecodeOptions = {}): string {
  const { component = true, plusAsSpace = false } = options;
  const prepared = plusAsSpace ? input.replace(/\+/g, " ") : input;
  try {
    return component ? decodeURIComponent(prepared) : decodeURI(prepared);
  } catch {
    throw new EncodingError(
      "Invalid URL encoding: every '%' must be followed by two hex digits " +
        "forming valid UTF-8 (for example '%20' for a space).",
    );
  }
}
