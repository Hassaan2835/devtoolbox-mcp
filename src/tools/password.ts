/**
 * Password tools: a cryptographically secure password generator
 * (Node's crypto.randomInt, so no modulo bias) and a strength
 * checker that estimates entropy from the character classes used,
 * then penalises common passwords, sequences, repeats and
 * keyboard walks. Everything runs locally; a checked password is
 * never echoed back in the report.
 */

import { randomInt } from "node:crypto";

export class PasswordError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PasswordError";
  }
}

const LOWERCASE = "abcdefghijklmnopqrstuvwxyz";
const UPPERCASE = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const DIGITS = "0123456789";
const SYMBOLS = "!@#$%^&*()-_=+[]{};:,.<>?";
/** Characters that are easy to confuse when read aloud or copied. */
const AMBIGUOUS = "Il1O0";

export interface PasswordOptions {
  length?: number;
  count?: number;
  lowercase?: boolean;
  uppercase?: boolean;
  digits?: boolean;
  symbols?: boolean;
  excludeAmbiguous?: boolean;
}

export interface GeneratedPasswords {
  passwords: string[];
  length: number;
  /** Size of the character pool each password was drawn from. */
  poolSize: number;
  /** Entropy per password, in bits (length * log2(poolSize)). */
  entropyBits: number;
}

function selectedPools(options: PasswordOptions): string[] {
  const pools: string[] = [];
  if (options.lowercase ?? true) pools.push(LOWERCASE);
  if (options.uppercase ?? true) pools.push(UPPERCASE);
  if (options.digits ?? true) pools.push(DIGITS);
  if (options.symbols ?? true) pools.push(SYMBOLS);
  if (pools.length === 0) {
    throw new PasswordError(
      "At least one character class (lowercase, uppercase, digits, symbols) must be enabled.",
    );
  }
  if (options.excludeAmbiguous) {
    return pools.map((pool) =>
      [...pool].filter((char) => !AMBIGUOUS.includes(char)).join(""),
    );
  }
  return pools;
}

/**
 * Generate one or more random passwords. Each enabled character
 * class is guaranteed to appear at least once (when the length
 * allows), and the characters are shuffled with a Fisher-Yates
 * shuffle driven by crypto.randomInt.
 */
export function generatePasswords(
  options: PasswordOptions = {},
): GeneratedPasswords {
  const length = options.length ?? 16;
  const count = options.count ?? 1;
  if (!Number.isInteger(length) || length < 4 || length > 128) {
    throw new PasswordError(
      `Invalid length ${length}: must be a whole number between 4 and 128.`,
    );
  }
  if (!Number.isInteger(count) || count < 1 || count > 20) {
    throw new PasswordError(
      `Invalid count ${count}: must be a whole number between 1 and 20.`,
    );
  }
  const pools = selectedPools(options);
  const pool = pools.join("");

  const passwords: string[] = [];
  for (let n = 0; n < count; n++) {
    const chars: string[] = [];
    // Guarantee one character from each enabled class first.
    for (const classPool of pools) {
      if (chars.length < length) {
        chars.push(classPool[randomInt(classPool.length)]);
      }
    }
    while (chars.length < length) {
      chars.push(pool[randomInt(pool.length)]);
    }
    for (let i = chars.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    passwords.push(chars.join(""));
  }

  return {
    passwords,
    length,
    poolSize: pool.length,
    entropyBits: Math.round(length * Math.log2(pool.length) * 10) / 10,
  };
}

/** Render generated passwords as readable text for tool output. */
export function formatGeneratedPasswords(result: GeneratedPasswords): string {
  return [
    ...result.passwords,
    "",
    `${result.length} character(s) from a pool of ${result.poolSize}, ` +
      `about ${result.entropyBits} bits of entropy each.`,
  ].join("\n");
}

const COMMON_PASSWORDS = new Set([
  "password", "password1", "123456", "123456789", "12345678", "12345",
  "1234567", "qwerty", "abc123", "football", "monkey", "letmein",
  "dragon", "111111", "baseball", "iloveyou", "trustno1", "sunshine",
  "master", "welcome", "shadow", "ashley", "michael", "ninja",
  "mustang", "password123", "admin", "login", "princess", "solo",
  "starwars", "freedom", "whatever", "qazwsx", "charlie", "aa123456",
  "donald", "bailey", "access", "flower", "1234567890", "superman",
  "qwerty123", "1q2w3e4r", "pokemon", "naruto", "lol123", "123123",
]);

const KEYBOARD_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm", "0123456789"];

export interface PasswordStrength {
  length: number;
  /** Character classes present, e.g. ["lowercase", "digits"]. */
  classes: string[];
  /** Pool size implied by the classes present. */
  poolSize: number;
  /** Entropy estimate in bits, after penalties. */
  entropyBits: number;
  /** 0 (very weak) to 4 (very strong). */
  score: number;
  label: string;
  /** Human-readable crack-time estimate for a fast offline attack. */
  crackTimeOffline: string;
  warnings: string[];
  suggestions: string[];
}

function humanizeSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds > 1e17) return "centuries";
  if (seconds < 1) return "less than a second";
  const units: [number, string][] = [
    [60, "second"], [60, "minute"], [24, "hour"], [365.25, "day"],
    [100, "year"], [10, "century"],
  ];
  let value = seconds;
  let unit = "second";
  for (const [divisor, next] of units) {
    if (value < divisor) break;
    value /= divisor;
    unit = next;
  }
  const rounded = value < 10 ? Math.round(value * 10) / 10 : Math.round(value);
  return `${rounded} ${unit}${rounded === 1 ? "" : "s"}`;
}

/**
 * Estimate a password's strength. The base estimate is
 * length * log2(pool size of the classes present); penalties then
 * apply for common passwords, ascending/descending sequences,
 * repeated characters or blocks, and keyboard walks.
 */
export function checkPasswordStrength(password: string): PasswordStrength {
  if (password === "") throw new PasswordError("Password is empty.");

  const classes: string[] = [];
  let poolSize = 0;
  if (/[a-z]/.test(password)) { classes.push("lowercase"); poolSize += 26; }
  if (/[A-Z]/.test(password)) { classes.push("uppercase"); poolSize += 26; }
  if (/[0-9]/.test(password)) { classes.push("digits"); poolSize += 10; }
  if (/[^a-zA-Z0-9]/.test(password)) { classes.push("symbols"); poolSize += 33; }

  const warnings: string[] = [];
  const suggestions: string[] = [];
  let entropy = password.length * Math.log2(Math.max(poolSize, 2));

  const lowered = password.toLowerCase();

  // Ascending/descending runs such as "abcd" or "9876".
  let sequence = 1;
  let longestSequence = 1;
  for (let i = 1; i < lowered.length; i++) {
    const step = lowered.charCodeAt(i) - lowered.charCodeAt(i - 1);
    const prevStep =
      i > 1 ? lowered.charCodeAt(i - 1) - lowered.charCodeAt(i - 2) : 0;
    sequence = step !== 0 && step === prevStep && Math.abs(step) === 1
      ? sequence + 1
      : Math.abs(step) === 1 ? 2 : 1;
    longestSequence = Math.max(longestSequence, sequence);
  }
  if (longestSequence >= 4) {
    entropy -= (longestSequence - 3) * 4;
    warnings.push(`It contains a ${longestSequence}-character sequence (like "abcd" or "9876").`);
  }

  // Keyboard walks such as "qwerty" or "asdf".
  for (const row of KEYBOARD_ROWS) {
    const reversed = [...row].reverse().join("");
    for (let len = Math.min(lowered.length, row.length); len >= 4; len--) {
      let found = false;
      for (let i = 0; i + len <= lowered.length && !found; i++) {
        const slice = lowered.slice(i, i + len);
        if (row.includes(slice) || reversed.includes(slice)) found = true;
      }
      if (found) {
        entropy -= (len - 3) * 4;
        warnings.push("It contains a keyboard walk (like \"qwerty\" or \"asdf\").");
        len = 3; // report once per row at the longest length
      }
    }
  }

  // Repeated characters ("aaa") and repeated blocks ("abcabc").
  const repeatRun = password.match(/(.)\1{2,}/);
  if (repeatRun) {
    entropy -= (repeatRun[0].length - 2) * 3;
    warnings.push("It repeats the same character several times in a row.");
  }
  for (let block = 2; block <= password.length / 2; block++) {
    const unit = password.slice(0, block);
    if (unit.repeat(Math.ceil(password.length / block)).startsWith(password)) {
      entropy = Math.min(entropy, block * Math.log2(Math.max(poolSize, 2)) + 4);
      warnings.push("It is a short pattern repeated over and over.");
      break;
    }
  }

  // Common-password check last, as a cap, so it is not double-counted
  // with the sequence/keyboard penalties above.
  if (COMMON_PASSWORDS.has(lowered)) {
    entropy = Math.min(entropy, 8);
    warnings.unshift("This is one of the most commonly used passwords.");
  } else if ([...COMMON_PASSWORDS].some((common) => lowered.includes(common))) {
    entropy -= 12;
    warnings.push("It contains a very common password or word.");
  }

  entropy = Math.max(0, Math.round(entropy * 10) / 10);

  if (password.length < 12) {
    suggestions.push("Use at least 12 characters — length helps more than complexity.");
  }
  if (classes.length < 3) {
    suggestions.push("Mix character types: lowercase, uppercase, digits and symbols.");
  }
  if (warnings.length > 0) {
    suggestions.push("Avoid common words, sequences, repeats and keyboard patterns.");
  }
  if (entropy >= 80 && warnings.length === 0) {
    suggestions.push("This looks strong. Keep it unique to this account and store it in a password manager.");
  }

  const score =
    entropy < 28 ? 0 : entropy < 40 ? 1 : entropy < 60 ? 2 : entropy < 80 ? 3 : 4;
  const label = ["very weak", "weak", "fair", "strong", "very strong"][score];

  // Average guesses to crack is 2^(entropy-1); a fast offline
  // attack against a weak hash manages roughly 10^10 guesses/sec.
  const crackSeconds = Math.pow(2, entropy - 1) / 1e10;

  return {
    length: password.length,
    classes,
    poolSize,
    entropyBits: entropy,
    score,
    label,
    crackTimeOffline: humanizeSeconds(crackSeconds),
    warnings,
    suggestions,
  };
}

/** Render a strength report as readable text (never echoes the password). */
export function formatPasswordStrength(result: PasswordStrength): string {
  const lines = [
    `Strength: ${result.label} (${result.score}/4), about ${result.entropyBits} bits of entropy`,
    `Length: ${result.length} character(s); classes: ${result.classes.join(", ")} (pool of ${result.poolSize})`,
    `Estimated crack time (fast offline attack): ${result.crackTimeOffline}`,
  ];
  if (result.warnings.length > 0) {
    lines.push("", "Warnings:", ...result.warnings.map((w) => `- ${w}`));
  }
  if (result.suggestions.length > 0) {
    lines.push("", "Suggestions:", ...result.suggestions.map((s) => `- ${s}`));
  }
  return lines.join("\n");
}
