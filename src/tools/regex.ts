/**
 * Regular expression utilities: test a pattern against text and
 * perform a global replacement, reporting every match with its
 * position and capture groups (numbered and named).
 *
 * Patterns use JavaScript (ECMAScript) regex syntax. Supported
 * flags: `i` (ignore case), `m` (multiline anchors), `s` (dot
 * matches newlines) and `u` (Unicode mode). Matching is always
 * global, so `g` is added internally and need not be passed.
 */

export class RegexError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RegexError";
  }
}

const SUPPORTED_FLAGS = "imsu";
const MAX_PATTERN_LENGTH = 1000;
const MAX_TEXT_LENGTH = 100_000;

function compile(pattern: string, flags: string): RegExp {
  if (pattern.length > MAX_PATTERN_LENGTH) {
    throw new RegexError(
      `Pattern is too long: ${pattern.length} characters ` +
        `(maximum ${MAX_PATTERN_LENGTH}).`,
    );
  }
  const seen = new Set<string>();
  for (const flag of flags) {
    if (!SUPPORTED_FLAGS.includes(flag)) {
      throw new RegexError(
        `Unsupported flag "${flag}". Supported flags: i (ignore ` +
          "case), m (multiline), s (dot matches newlines), u " +
          "(Unicode). Matching is always global, so g is not needed.",
      );
    }
    if (seen.has(flag)) {
      throw new RegexError(`Duplicate flag "${flag}".`);
    }
    seen.add(flag);
  }
  try {
    // `d` gives match indices; `g` makes matching global.
    return new RegExp(pattern, `${flags}gd`);
  } catch (error) {
    throw new RegexError(
      `Invalid regular expression /${pattern}/${flags}: ` +
        `${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function checkText(text: string): void {
  if (text.length > MAX_TEXT_LENGTH) {
    throw new RegexError(
      `Text is too long: ${text.length} characters ` +
        `(maximum ${MAX_TEXT_LENGTH}).`,
    );
  }
}

export interface RegexMatch {
  /** The whole matched text (may be empty for zero-width matches). */
  match: string;
  /** Start index (inclusive) and end index (exclusive) in the text. */
  index: number;
  endIndex: number;
  /** Numbered capture groups; `null` when a group did not participate. */
  groups: (string | null)[];
  /** Named capture groups; `null` when a group did not participate. */
  namedGroups: Record<string, string | null>;
}

export interface RegexTestResult {
  pattern: string;
  flags: string;
  matched: boolean;
  matches: RegexMatch[];
  /** True when more matches exist beyond the requested maximum. */
  truncated: boolean;
}

/**
 * Find up to `maxMatches` matches of `pattern` in `text`.
 * Throws {@link RegexError} for an invalid pattern or flags.
 */
export function testRegex(
  pattern: string,
  text: string,
  options: { flags?: string; maxMatches?: number } = {},
): RegexTestResult {
  const flags = options.flags ?? "";
  const maxMatches = options.maxMatches ?? 100;
  if (!Number.isInteger(maxMatches) || maxMatches < 1 || maxMatches > 1000) {
    throw new RegexError(
      `Invalid maxMatches ${maxMatches}: must be a whole number ` +
        "between 1 and 1000.",
    );
  }
  checkText(text);
  const regex = compile(pattern, flags);

  const matches: RegexMatch[] = [];
  let truncated = false;
  let result: RegExpExecArray | null;
  while ((result = regex.exec(text)) !== null) {
    if (matches.length >= maxMatches) {
      truncated = true;
      break;
    }
    const indices = result.indices?.[0];
    matches.push({
      match: result[0],
      index: indices ? indices[0] : result.index,
      endIndex: indices ? indices[1] : result.index + result[0].length,
      groups: result.slice(1).map((group) => group ?? null),
      namedGroups: Object.fromEntries(
        Object.entries(result.groups ?? {}).map(([name, value]) => [
          name,
          value ?? null,
        ]),
      ),
    });
    // Zero-width matches do not advance lastIndex on their own.
    if (result[0] === "") {
      regex.lastIndex += 1;
    }
  }

  return {
    pattern,
    flags,
    matched: matches.length > 0,
    matches,
    truncated,
  };
}

function quote(value: string): string {
  return JSON.stringify(value);
}

/** Render a test result as readable text for tool output. */
export function formatRegexTest(result: RegexTestResult): string {
  const lines = [`Pattern: /${result.pattern}/${result.flags}`];
  if (!result.matched) {
    lines.push("No matches.");
    return lines.join("\n");
  }
  lines.push(
    `${result.matches.length} match(es)` +
      (result.truncated ? " (more exist; raise maxMatches to see them)" : "") +
      ":",
  );
  result.matches.forEach((match, i) => {
    lines.push(
      `  ${i + 1}. ${quote(match.match)} at index ${match.index}` +
        (match.match === ""
          ? " (zero-width)"
          : match.endIndex !== match.index + 1
            ? `-${match.endIndex - 1}`
            : ""),
    );
    match.groups.forEach((group, groupIndex) => {
      lines.push(
        `       $${groupIndex + 1}: ${group === null ? "(did not participate)" : quote(group)}`,
      );
    });
    for (const [name, value] of Object.entries(match.namedGroups)) {
      lines.push(
        `       $<${name}>: ${value === null ? "(did not participate)" : quote(value)}`,
      );
    }
  });
  return lines.join("\n");
}

export interface RegexReplaceResult {
  pattern: string;
  flags: string;
  replacements: number;
  output: string;
}

/**
 * Replace every match of `pattern` in `text` with `replacement`.
 * The replacement may reference capture groups as `$1`, `$&`
 * (the whole match) and `$<name>`; `$$` is a literal `$`.
 * Throws {@link RegexError} for an invalid pattern or flags.
 */
export function replaceRegex(
  pattern: string,
  text: string,
  replacement: string,
  options: { flags?: string } = {},
): RegexReplaceResult {
  const flags = options.flags ?? "";
  checkText(text);
  const regex = compile(pattern, flags);
  // Count matches first; String.replace with a global regex
  // handles zero-width matches correctly on its own.
  let replacements = 0;
  let result: RegExpExecArray | null;
  while ((result = regex.exec(text)) !== null) {
    replacements += 1;
    if (result[0] === "") {
      regex.lastIndex += 1;
    }
  }
  regex.lastIndex = 0;
  return {
    pattern,
    flags,
    replacements,
    output: text.replace(regex, replacement),
  };
}

/** Render a replacement result as readable text for tool output. */
export function formatRegexReplace(result: RegexReplaceResult): string {
  return [
    `Pattern: /${result.pattern}/${result.flags}`,
    `Replacements: ${result.replacements}`,
    "",
    result.output,
  ].join("\n");
}
