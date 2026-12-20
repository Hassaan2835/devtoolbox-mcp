/**
 * Text utilities: slugify a title for a URL, convert between
 * naming cases (camelCase, snake_case, kebab-case and friends),
 * and count words, sentences and reading time.
 *
 * Word splitting understands existing separators as well as
 * camelCase humps and acronyms, so "parseHTTPResponse" splits
 * into ["parse", "HTTP", "Response"]. Unicode letters are kept;
 * slugify additionally folds accented letters to plain ASCII.
 */

export class TextError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TextError";
  }
}

/**
 * Split text into words on separators, camelCase humps and
 * acronym boundaries. Digits stay attached to the word they
 * follow, so "version2Update" gives ["version2", "Update"].
 */
export function splitWords(text: string): string[] {
  const spaced = text
    // Acronym followed by a normal word: "HTTPResponse" -> "HTTP Response".
    .replace(/(\p{Lu}+)(\p{Lu}\p{Ll})/gu, "$1 $2")
    // Lowercase or digit followed by uppercase: "parseHTTP" -> "parse HTTP".
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, "$1 $2");
  return spaced.match(/[\p{L}\p{N}]+/gu) ?? [];
}

export interface SlugifyOptions {
  /** Join words with "-" (default) or "_". */
  separator?: "-" | "_";
  /** Lowercase the slug (default true). */
  lowercase?: boolean;
  /** Truncate to at most this many characters, at a word boundary when possible. */
  maxLength?: number;
}

/**
 * Turn a title into a URL slug: accents are folded away
 * ("Café déjà vu" -> "cafe-deja-vu"), "&" becomes "and", and
 * every run of non-alphanumeric characters becomes one separator.
 * Throws {@link TextError} when nothing slug-able remains.
 */
export function slugify(text: string, options: SlugifyOptions = {}): string {
  const separator = options.separator ?? "-";
  const lowercase = options.lowercase ?? true;
  const maxLength = options.maxLength;
  if (
    maxLength !== undefined &&
    (!Number.isInteger(maxLength) || maxLength < 1)
  ) {
    throw new TextError(
      `Invalid maxLength ${maxLength}: must be a positive whole number.`,
    );
  }

  let slug = text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/&/g, " and ")
    .replace(/['’]/g, "");
  if (lowercase) slug = slug.toLowerCase();
  slug = slug
    .replace(/[^\p{L}\p{N}]+/gu, separator)
    .replace(new RegExp(`^\\${separator}+|\\${separator}+$`, "g"), "");

  if (!slug) {
    throw new TextError(
      `Nothing to slugify in "${text}": it contains no letters or digits.`,
    );
  }

  if (maxLength !== undefined && slug.length > maxLength) {
    const cut = slug.slice(0, maxLength);
    const boundary = cut.lastIndexOf(separator);
    slug = (boundary > 0 ? cut.slice(0, boundary) : cut).replace(
      new RegExp(`\\${separator}+$`),
      "",
    );
  }
  return slug;
}

export const CASE_TARGETS = [
  "camel",
  "pascal",
  "snake",
  "kebab",
  "constant",
  "title",
  "sentence",
  "lower",
  "upper",
  "dot",
  "path",
] as const;

export type CaseTarget = (typeof CASE_TARGETS)[number];

function capitalize(word: string): string {
  const lower = word.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/**
 * Convert text to a naming case. The input may already be in any
 * case ("parseHTTPResponse", "parse_http_response" and
 * "Parse HTTP response" all convert the same way).
 * Throws {@link TextError} when the text contains no words.
 */
export function convertCase(text: string, target: CaseTarget): string {
  const words = splitWords(text);
  if (words.length === 0) {
    throw new TextError(
      `Nothing to convert in "${text}": it contains no letters or digits.`,
    );
  }
  const lower = words.map((word) => word.toLowerCase());
  switch (target) {
    case "camel":
      return lower
        .map((word, i) => (i === 0 ? word : capitalize(word)))
        .join("");
    case "pascal":
      return lower.map(capitalize).join("");
    case "snake":
      return lower.join("_");
    case "kebab":
      return lower.join("-");
    case "constant":
      return lower.join("_").toUpperCase();
    case "title":
      return lower.map(capitalize).join(" ");
    case "sentence":
      return capitalize(lower.join(" "));
    case "lower":
      return lower.join(" ");
    case "upper":
      return lower.join(" ").toUpperCase();
    case "dot":
      return lower.join(".");
    case "path":
      return lower.join("/");
  }
}

export interface TextCounts {
  characters: number;
  charactersWithoutSpaces: number;
  bytes: number;
  words: number;
  uniqueWords: number;
  sentences: number;
  paragraphs: number;
  lines: number;
  longestWord: string | null;
  averageWordLength: number;
  /** Estimated reading time in minutes at 200 words per minute. */
  readingTimeMinutes: number;
}

/**
 * Count the basics of a piece of text. A word is a run of
 * letters/digits, allowing internal apostrophes and hyphens
 * ("don't", "well-known" each count once). Empty text counts
 * as all zeros rather than an error.
 */
export function countText(text: string): TextCounts {
  const words =
    text.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? [];
  const sentences =
    text.match(/[^.!?…]+[.!?…]+/g)?.filter((s) => /[\p{L}\p{N}]/u.test(s))
      .length ?? 0;
  const paragraphs = text
    .split(/\n\s*\n/)
    .filter((part) => part.trim().length > 0).length;
  const longestWord =
    words.reduce<string | null>(
      (longest, word) =>
        longest === null || word.length > longest.length ? word : longest,
      null,
    ) ?? null;
  const totalWordLength = words.reduce((sum, word) => sum + word.length, 0);

  return {
    characters: [...text].length,
    charactersWithoutSpaces: [...text.replace(/\s/g, "")].length,
    bytes: new TextEncoder().encode(text).length,
    words: words.length,
    uniqueWords: new Set(words.map((word) => word.toLowerCase())).size,
    // Text with words but no sentence terminator is one sentence.
    sentences: sentences === 0 && words.length > 0 ? 1 : sentences,
    paragraphs,
    lines: text === "" ? 0 : text.split("\n").length,
    longestWord,
    averageWordLength:
      words.length === 0
        ? 0
        : Math.round((totalWordLength / words.length) * 10) / 10,
    readingTimeMinutes: Math.round((words.length / 200) * 100) / 100,
  };
}

/** Render counts as readable text for tool output. */
export function formatTextCounts(counts: TextCounts): string {
  const reading =
    counts.readingTimeMinutes < 1
      ? `${Math.round(counts.readingTimeMinutes * 60)} second(s)`
      : `${counts.readingTimeMinutes} minute(s)`;
  const lines = [
    `Words:                      ${counts.words}`,
    `Unique words:               ${counts.uniqueWords}`,
    `Characters:                 ${counts.characters}`,
    `Characters (no spaces):     ${counts.charactersWithoutSpaces}`,
    `Bytes (UTF-8):              ${counts.bytes}`,
    `Sentences:                  ${counts.sentences}`,
    `Paragraphs:                 ${counts.paragraphs}`,
    `Lines:                      ${counts.lines}`,
    `Average word length:        ${counts.averageWordLength}`,
    `Estimated reading time:     ${reading} (at 200 wpm)`,
  ];
  if (counts.longestWord !== null) {
    lines.push(
      `Longest word:               ${counts.longestWord} (${counts.longestWord.length} characters)`,
    );
  }
  return lines.join("\n");
}
