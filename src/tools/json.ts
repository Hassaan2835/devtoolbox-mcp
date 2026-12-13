/**
 * JSON utilities: format (pretty-print), validate and minify.
 *
 * All functions take raw JSON text and throw {@link JsonParseError} with
 * line/column information when the input is not valid JSON.
 */

export class JsonParseError extends Error {
  readonly position: number | null;
  readonly line: number | null;
  readonly column: number | null;

  constructor(message: string, input: string) {
    super(message);
    this.name = "JsonParseError";

    const match = /position (\d+)/i.exec(message);
    // "Unexpected end of JSON input" carries no position; the error is at EOF.
    this.position = match
      ? Number(match[1])
      : /unexpected end/i.test(message)
        ? input.length
        : null;

    if (this.position !== null && this.position <= input.length) {
      const before = input.slice(0, this.position);
      const lines = before.split("\n");
      this.line = lines.length;
      this.column = lines[lines.length - 1].length + 1;
    } else {
      this.line = null;
      this.column = null;
    }
  }

  /** Human-readable description, including line/column when known. */
  describe(): string {
    if (this.line !== null && this.column !== null) {
      return `Invalid JSON at line ${this.line}, column ${this.column}: ${this.message}`;
    }
    return `Invalid JSON: ${this.message}`;
  }
}

function parseJson(input: string): unknown {
  try {
    return JSON.parse(input);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new JsonParseError(message, input);
  }
}

/** Recursively sort object keys alphabetically; arrays keep their order. */
function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeysDeep);
  }
  if (value !== null && typeof value === "object") {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = sortKeysDeep((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

export interface FormatJsonOptions {
  /** Spaces per indentation level (0-8). */
  indent?: number;
  /** Sort object keys alphabetically at every level. */
  sortKeys?: boolean;
}

/** Pretty-print JSON text with the given indentation. */
export function formatJson(input: string, options: FormatJsonOptions = {}): string {
  const { indent = 2, sortKeys = false } = options;
  const parsed = parseJson(input);
  return JSON.stringify(sortKeys ? sortKeysDeep(parsed) : parsed, null, indent);
}

/** Remove all insignificant whitespace from JSON text. */
export function minifyJson(input: string): string {
  return JSON.stringify(parseJson(input));
}

export type JsonTopLevelType =
  | "object"
  | "array"
  | "string"
  | "number"
  | "boolean"
  | "null";

export interface JsonValidationResult {
  valid: boolean;
  /** Present when `valid` is true. */
  type?: JsonTopLevelType;
  /** Top-level key count for objects, item count for arrays. */
  size?: number;
  /** Input length in characters. */
  length: number;
  /** Present when `valid` is false. */
  error?: string;
  line?: number | null;
  column?: number | null;
}

function topLevelType(value: unknown): JsonTopLevelType {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value as JsonTopLevelType;
}

/** Check whether `input` is valid JSON and describe the top-level value. */
export function validateJson(input: string): JsonValidationResult {
  try {
    const parsed = parseJson(input);
    const type = topLevelType(parsed);
    const result: JsonValidationResult = {
      valid: true,
      type,
      length: input.length,
    };
    if (type === "object") {
      result.size = Object.keys(parsed as Record<string, unknown>).length;
    } else if (type === "array") {
      result.size = (parsed as unknown[]).length;
    }
    return result;
  } catch (error) {
    if (error instanceof JsonParseError) {
      return {
        valid: false,
        length: input.length,
        error: error.message,
        line: error.line,
        column: error.column,
      };
    }
    throw error;
  }
}
