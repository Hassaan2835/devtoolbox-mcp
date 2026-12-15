/**
 * JWT utilities: decode and inspect JSON Web Tokens.
 *
 * Decoding only — these tools never verify a signature, because
 * verification needs the issuer's key. The output says so plainly so
 * decoded claims are never mistaken for trusted ones.
 */

export class JwtError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "JwtError";
  }
}

export interface DecodedJwt {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  /** Raw signature segment, exactly as it appeared in the token. */
  signature: string;
  /** Decoded signature size in bytes (0 for an unsigned token). */
  signatureBytes: number;
}

function decodeSegment(segment: string, label: string): Record<string, unknown> {
  if (!/^[A-Za-z0-9_-]+$/.test(segment)) {
    throw new JwtError(
      `Invalid JWT: the ${label} segment is not valid Base64url ` +
        "(only A-Z, a-z, 0-9, '-' and '_' are allowed, with no padding).",
    );
  }
  if (segment.length % 4 === 1) {
    throw new JwtError(
      `Invalid JWT: the ${label} segment has an impossible Base64url ` +
        "length; the token looks truncated.",
    );
  }
  const standard = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padded = standard + "=".repeat((4 - (standard.length % 4)) % 4);
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(
      Buffer.from(padded, "base64"),
    );
  } catch {
    throw new JwtError(
      `Invalid JWT: the ${label} segment does not decode to UTF-8 text.`,
    );
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new JwtError(
      `Invalid JWT: the ${label} segment does not contain valid JSON.`,
    );
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new JwtError(
      `Invalid JWT: the ${label} must be a JSON object, not ` +
        `${Array.isArray(value) ? "an array" : typeof value}.`,
    );
  }
  return value as Record<string, unknown>;
}

/**
 * Decode a JWT into its header, payload and signature segment.
 * Accepts an optional "Bearer " prefix and surrounding whitespace.
 * Throws {@link JwtError} for anything that is not a well-formed
 * three-segment token with JSON object header and payload.
 */
export function decodeJwt(token: string): DecodedJwt {
  const cleaned = token.trim().replace(/^Bearer\s+/i, "");
  if (cleaned === "") {
    throw new JwtError("Invalid JWT: the token is empty.");
  }
  const parts = cleaned.split(".");
  if (parts.length !== 3) {
    throw new JwtError(
      `Invalid JWT: expected 3 segments separated by '.' ` +
        `(header.payload.signature), found ${parts.length}.`,
    );
  }
  const [headerSegment, payloadSegment, signature] = parts;
  if (headerSegment === "" || payloadSegment === "") {
    throw new JwtError(
      "Invalid JWT: the header and payload segments must not be empty.",
    );
  }
  if (signature !== "" && !/^[A-Za-z0-9_-]+$/.test(signature)) {
    throw new JwtError(
      "Invalid JWT: the signature segment is not valid Base64url.",
    );
  }
  const header = decodeSegment(headerSegment, "header");
  const payload = decodeSegment(payloadSegment, "payload");
  const signatureBytes =
    signature === ""
      ? 0
      : Buffer.from(
          signature.replace(/-/g, "+").replace(/_/g, "/") +
            "=".repeat((4 - (signature.length % 4)) % 4),
          "base64",
        ).length;
  return { header, payload, signature, signatureBytes };
}

const TIME_CLAIMS: Record<string, string> = {
  iat: "issued at",
  nbf: "not valid before",
  exp: "expires at",
  auth_time: "authenticated at",
};

function describeDuration(seconds: number): string {
  const abs = Math.abs(seconds);
  if (abs < 60) return `${Math.round(abs)} second(s)`;
  if (abs < 3600) return `${Math.round(abs / 60)} minute(s)`;
  if (abs < 86400) return `${(abs / 3600).toFixed(1)} hour(s)`;
  return `${(abs / 86400).toFixed(1)} day(s)`;
}

export interface JwtInspection {
  decoded: DecodedJwt;
  /** Human-readable claim lines, e.g. expiry status. */
  notes: string[];
  /** Things worth a second look: alg "none", expired, no expiry, ... */
  warnings: string[];
}

/**
 * Inspect a JWT: decode it, explain the standard time claims
 * relative to now, and flag common problems. `nowSeconds` is
 * injectable so the logic stays testable.
 */
export function inspectJwt(
  token: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): JwtInspection {
  const decoded = decodeJwt(token);
  const { header, payload } = decoded;
  const notes: string[] = [];
  const warnings: string[] = [];

  const alg = header["alg"];
  if (typeof alg === "string") {
    notes.push(`Algorithm (alg): ${alg}`);
    if (alg.toLowerCase() === "none") {
      warnings.push(
        'Algorithm is "none": this token is unsigned and anyone can forge it.',
      );
    }
  } else {
    warnings.push("Header has no string \"alg\" claim.");
  }
  if (decoded.signatureBytes === 0) {
    warnings.push("Signature segment is empty: the token is unsigned.");
  } else {
    notes.push(`Signature: ${decoded.signatureBytes} byte(s), not verified.`);
  }
  if (typeof header["typ"] === "string") {
    notes.push(`Type (typ): ${header["typ"]}`);
  }
  if (typeof header["kid"] === "string") {
    notes.push(`Key ID (kid): ${header["kid"]}`);
  }
  for (const claim of ["iss", "sub", "aud", "jti"] as const) {
    const value = payload[claim];
    if (typeof value === "string" || Array.isArray(value)) {
      notes.push(`${claim}: ${Array.isArray(value) ? value.join(", ") : value}`);
    }
  }

  for (const [claim, label] of Object.entries(TIME_CLAIMS)) {
    const value = payload[claim];
    if (value === undefined) continue;
    if (typeof value !== "number" || !Number.isFinite(value)) {
      warnings.push(
        `Claim "${claim}" should be a NumericDate (seconds since epoch), ` +
          `found ${typeof value}.`,
      );
      continue;
    }
    const iso = new Date(value * 1000).toISOString();
    const delta = value - nowSeconds;
    const relative =
      delta >= 0
        ? `in ${describeDuration(delta)}`
        : `${describeDuration(delta)} ago`;
    notes.push(`${claim} (${label}): ${iso} (${relative})`);
  }

  const exp = payload["exp"];
  const iat = payload["iat"];
  const nbf = payload["nbf"];
  if (exp === undefined) {
    warnings.push(
      'No "exp" claim: this token never expires on its own.',
    );
  } else if (typeof exp === "number" && exp <= nowSeconds) {
    warnings.push(
      `Token is expired (expired ${describeDuration(nowSeconds - exp)} ago).`,
    );
  }
  if (typeof nbf === "number" && nbf > nowSeconds) {
    warnings.push(
      `Token is not valid yet (becomes valid in ${describeDuration(nbf - nowSeconds)}).`,
    );
  }
  if (
    typeof exp === "number" &&
    typeof iat === "number" &&
    exp - iat > 30 * 86400
  ) {
    warnings.push(
      `Long-lived token: lifetime is ${describeDuration(exp - iat)} ` +
        "(over 30 days).",
    );
  }

  return { decoded, notes, warnings };
}

/** Render a decoded JWT as readable text for tool output. */
export function formatDecodedJwt(decoded: DecodedJwt): string {
  return [
    "Header:",
    JSON.stringify(decoded.header, null, 2),
    "",
    "Payload:",
    JSON.stringify(decoded.payload, null, 2),
    "",
    decoded.signatureBytes === 0
      ? "Signature: (empty — unsigned token)"
      : `Signature: ${decoded.signature} (${decoded.signatureBytes} byte(s))`,
    "",
    "Note: decoding only — the signature was NOT verified. " +
      "Do not trust these claims without verifying against the issuer's key.",
  ].join("\n");
}

/** Render an inspection (decoded token + notes + warnings) as text. */
export function formatJwtInspection(inspection: JwtInspection): string {
  const lines = [formatDecodedJwt(inspection.decoded), "", "Inspection:"];
  for (const note of inspection.notes) {
    lines.push(`- ${note}`);
  }
  if (inspection.warnings.length > 0) {
    lines.push("", "Warnings:");
    for (const warning of inspection.warnings) {
      lines.push(`- ${warning}`);
    }
  } else {
    lines.push("", "Warnings: none.");
  }
  return lines.join("\n");
}
