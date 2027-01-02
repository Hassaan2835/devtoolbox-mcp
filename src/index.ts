#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer as createHttpServer } from "node:http";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { generateUuids } from "./tools/uuid.js";
import { hashText } from "./tools/hash.js";
import {
  JsonParseError,
  formatJson,
  minifyJson,
  validateJson,
} from "./tools/json.js";
import {
  EncodingError,
  decodeBase64,
  decodeUrl,
  encodeBase64,
  encodeUrl,
} from "./tools/encoding.js";
import {
  JwtError,
  decodeJwt,
  formatDecodedJwt,
  formatJwtInspection,
  inspectJwt,
} from "./tools/jwt.js";
import {
  DateTimeError,
  addToDate,
  convertDate,
  diffDates,
  formatConvertedDate,
  formatDateDifference,
  nowInZone,
} from "./tools/datetime.js";
import {
  CronError,
  explainCron,
  formatCronExplanation,
  formatCronNextRuns,
  nextCronRuns,
} from "./tools/cron.js";
import {
  RegexError,
  formatRegexReplace,
  formatRegexTest,
  replaceRegex,
  testRegex,
} from "./tools/regex.js";
import {
  ColorError,
  buildPalette,
  convertColor,
  formatColorPalette,
  formatConvertedColor,
} from "./tools/color.js";
import {
  CASE_TARGETS,
  TextError,
  convertCase,
  countText,
  formatTextCounts,
  slugify,
} from "./tools/text.js";
import { DiffError, diffText, formatDiff } from "./tools/diff.js";
import {
  NumberError,
  convertBase,
  formatBaseConversion,
  formatBytes,
  formatFormattedBytes,
  formatParsedBytes,
  parseBytes,
} from "./tools/number.js";
import {
  PasswordError,
  checkPasswordStrength,
  formatGeneratedPasswords,
  formatPasswordStrength,
  generatePasswords,
} from "./tools/password.js";
import {
  QrCodeError,
  formatQrCodeSummary,
  generateQrCode,
} from "./tools/qrcode.js";
import {
  MarkdownError,
  TABLE_ALIGNMENTS,
  formatMarkdownTableSummary,
  generateMarkdownTable,
  markdownTableFromDelimited,
} from "./tools/markdown.js";
import {
  HTTP_STATUS_CATEGORIES,
  HttpStatusError,
  formatHttpStatusLookup,
  formatHttpStatusSearch,
  lookupHttpStatus,
  searchHttpStatuses,
} from "./tools/http-status.js";
import {
  IpError,
  calculateSubnet,
  formatMembership,
  formatSubnet,
  ipInSubnet,
} from "./tools/ip.js";
import {
  FakeDataError,
  formatFakeCompanies,
  formatFakePeople,
  generateFakeCompanies,
  generateFakePeople,
  generateLorem,
} from "./tools/fake-data.js";
import {
  ToolCatalogEntry,
  categoryForTool,
  registerCatalogResources,
} from "./resources/catalog.js";
import {
  UNIT_CATEGORIES,
  UnitError,
  convertUnit,
  formatUnitConversion,
  formatUnitListing,
  listUnits,
} from "./tools/unit.js";
import {
  PROMPT_NAMES,
  registerPromptTemplates,
} from "./prompts/templates.js";

const SERVER_INFO = { name: "devtoolbox-mcp", version: "0.1.0" };

/**
 * Build a fresh MCP server with every tool, resource and prompt
 * registered. A new instance is needed per HTTP session (and one for
 * stdio), because an McpServer can only be connected to one transport.
 */
export function createDevToolboxServer(): McpServer {
const server = new McpServer(SERVER_INFO);

/**
 * Every tool registered through here is also recorded for the catalog
 * resources (devtoolbox://catalog and friends), so the catalog always
 * matches the tools the server actually offers.
 */
const toolCatalog: ToolCatalogEntry[] = [];

type ToolResult = {
  content: { type: "text"; text: string }[];
  isError?: boolean;
};

function registerTool<Args extends Record<string, z.ZodTypeAny>>(
  name: string,
  config: { title: string; description: string; inputSchema: Args },
  handler: (args: z.output<z.ZodObject<Args>>) => ToolResult | Promise<ToolResult>,
): void {
  toolCatalog.push({
    name,
    title: config.title,
    description: config.description,
    category: categoryForTool(name),
  });
  server.registerTool(name, config, handler as never);
}

registerTool(
  "uuid_generate",
  {
    title: "Generate UUIDs",
    description: "Generate one or more random UUIDs (version 4).",
    inputSchema: {
      count: z
        .number()
        .int()
        .min(1)
        .max(100)
        .default(1)
        .describe("How many UUIDs to generate (1-100)."),
    },
  },
  async ({ count }) => ({
    content: [{ type: "text" as const, text: generateUuids(count).join("\n") }],
  }),
);

registerTool(
  "hash_text",
  {
    title: "Hash text",
    description:
      "Hash text with MD5, SHA-1, SHA-256 or SHA-512 and return the hex digest.",
    inputSchema: {
      text: z.string().describe("The text to hash."),
      algorithm: z
        .enum(["md5", "sha1", "sha256", "sha512"])
        .default("sha256")
        .describe("Hash algorithm to use."),
    },
  },
  async ({ text, algorithm }) => ({
    content: [{ type: "text" as const, text: hashText(text, algorithm) }],
  }),
);

function jsonError(error: unknown) {
  const text =
    error instanceof JsonParseError
      ? error.describe()
      : `Invalid JSON: ${error instanceof Error ? error.message : String(error)}`;
  return { content: [{ type: "text" as const, text }], isError: true };
}

registerTool(
  "json_format",
  {
    title: "Format JSON",
    description:
      "Pretty-print JSON text with configurable indentation, optionally sorting object keys alphabetically.",
    inputSchema: {
      json: z.string().describe("The JSON text to format."),
      indent: z
        .number()
        .int()
        .min(0)
        .max(8)
        .default(2)
        .describe("Spaces per indentation level (0-8)."),
      sortKeys: z
        .boolean()
        .default(false)
        .describe("Sort object keys alphabetically at every level."),
    },
  },
  async ({ json, indent, sortKeys }) => {
    try {
      return {
        content: [
          { type: "text" as const, text: formatJson(json, { indent, sortKeys }) },
        ],
      };
    } catch (error) {
      return jsonError(error);
    }
  },
);

registerTool(
  "json_validate",
  {
    title: "Validate JSON",
    description:
      "Check whether text is valid JSON. Reports the top-level type and size when valid, or the error with line and column when not.",
    inputSchema: {
      json: z.string().describe("The JSON text to validate."),
    },
  },
  async ({ json }) => {
    const result = validateJson(json);
    if (!result.valid) {
      const where =
        result.line !== null && result.line !== undefined
          ? ` at line ${result.line}, column ${result.column}`
          : "";
      return {
        content: [
          {
            type: "text" as const,
            text: `Invalid JSON${where}: ${result.error}`,
          },
        ],
      };
    }
    const size =
      result.size !== undefined
        ? result.type === "array"
          ? `, ${result.size} item(s)`
          : `, ${result.size} key(s)`
        : "";
    return {
      content: [
        {
          type: "text" as const,
          text: `Valid JSON: top-level ${result.type}${size}, ${result.length} character(s).`,
        },
      ],
    };
  },
);

registerTool(
  "json_minify",
  {
    title: "Minify JSON",
    description: "Remove all insignificant whitespace from JSON text.",
    inputSchema: {
      json: z.string().describe("The JSON text to minify."),
    },
  },
  async ({ json }) => {
    try {
      return { content: [{ type: "text" as const, text: minifyJson(json) }] };
    } catch (error) {
      return jsonError(error);
    }
  },
);

function encodingError(error: unknown) {
  const text =
    error instanceof EncodingError
      ? error.message
      : `Encoding error: ${error instanceof Error ? error.message : String(error)}`;
  return { content: [{ type: "text" as const, text }], isError: true };
}

registerTool(
  "base64_encode",
  {
    title: "Base64 encode",
    description:
      "Encode UTF-8 text as Base64. Optionally use the URL-safe alphabet without padding.",
    inputSchema: {
      text: z.string().describe("The text to encode."),
      urlSafe: z
        .boolean()
        .default(false)
        .describe(
          "Use '-' and '_' instead of '+' and '/', and omit '=' padding.",
        ),
    },
  },
  async ({ text, urlSafe }) => ({
    content: [{ type: "text" as const, text: encodeBase64(text, { urlSafe }) }],
  }),
);

registerTool(
  "base64_decode",
  {
    title: "Base64 decode",
    description:
      "Decode Base64 (standard or URL-safe, with or without padding) back to UTF-8 text.",
    inputSchema: {
      text: z.string().describe("The Base64 text to decode."),
    },
  },
  async ({ text }) => {
    try {
      return { content: [{ type: "text" as const, text: decodeBase64(text) }] };
    } catch (error) {
      return encodingError(error);
    }
  },
);

registerTool(
  "url_encode",
  {
    title: "URL encode",
    description:
      "Percent-encode text for a URL. By default encodes a single URI component (including '/', '?', '&' and '='); set component to false to encode a whole URI while keeping its structure.",
    inputSchema: {
      text: z.string().describe("The text to encode."),
      component: z
        .boolean()
        .default(true)
        .describe(
          "Encode as a URI component (true) or as a whole URI (false).",
        ),
    },
  },
  async ({ text, component }) => {
    try {
      return {
        content: [{ type: "text" as const, text: encodeUrl(text, { component }) }],
      };
    } catch (error) {
      return encodingError(error);
    }
  },
);

registerTool(
  "url_decode",
  {
    title: "URL decode",
    description:
      "Decode percent-encoded URL text. Optionally treat '+' as a space, as in form-encoded query strings.",
    inputSchema: {
      text: z.string().describe("The percent-encoded text to decode."),
      component: z
        .boolean()
        .default(true)
        .describe(
          "Decode as a URI component (true) or as a whole URI (false, leaving escapes for reserved characters untouched).",
        ),
      plusAsSpace: z
        .boolean()
        .default(false)
        .describe("Treat '+' as a space (form-encoded query strings)."),
    },
  },
  async ({ text, component, plusAsSpace }) => {
    try {
      return {
        content: [
          {
            type: "text" as const,
            text: decodeUrl(text, { component, plusAsSpace }),
          },
        ],
      };
    } catch (error) {
      return encodingError(error);
    }
  },
);

function jwtError(error: unknown) {
  const text =
    error instanceof JwtError
      ? error.message
      : `JWT error: ${error instanceof Error ? error.message : String(error)}`;
  return { content: [{ type: "text" as const, text }], isError: true };
}

registerTool(
  "jwt_decode",
  {
    title: "Decode JWT",
    description:
      "Decode a JSON Web Token into its header, payload and signature segment. Decoding only: the signature is NOT verified, so the claims must not be trusted without verification. An optional 'Bearer ' prefix is accepted.",
    inputSchema: {
      token: z.string().describe("The JWT to decode (header.payload.signature)."),
    },
  },
  async ({ token }) => {
    try {
      return {
        content: [{ type: "text" as const, text: formatDecodedJwt(decodeJwt(token)) }],
      };
    } catch (error) {
      return jwtError(error);
    }
  },
);

registerTool(
  "jwt_inspect",
  {
    title: "Inspect JWT",
    description:
      "Decode a JWT and inspect it: explains the standard claims (iss, sub, aud, iat, nbf, exp) with human-readable times and warns about problems such as an expired token, alg 'none', a missing expiry or an unusually long lifetime. The signature is NOT verified.",
    inputSchema: {
      token: z.string().describe("The JWT to inspect (header.payload.signature)."),
    },
  },
  async ({ token }) => {
    try {
      return {
        content: [
          { type: "text" as const, text: formatJwtInspection(inspectJwt(token)) },
        ],
      };
    } catch (error) {
      return jwtError(error);
    }
  },
);

function dateTimeError(error: unknown) {
  const text =
    error instanceof DateTimeError
      ? error.message
      : `Date/time error: ${error instanceof Error ? error.message : String(error)}`;
  return { content: [{ type: "text" as const, text }], isError: true };
}

const timeZoneSchema = z
  .string()
  .default("UTC")
  .describe(
    'IANA timezone for display, and for reading date-times that carry no timezone, e.g. "Asia/Karachi".',
  );

registerTool(
  "date_now",
  {
    title: "Current date and time",
    description:
      "Get the current date and time as Unix seconds/milliseconds, ISO 8601 (UTC), RFC 2822, and in a chosen timezone.",
    inputSchema: {
      timeZone: timeZoneSchema,
    },
  },
  async ({ timeZone }) => {
    try {
      return {
        content: [{ type: "text" as const, text: formatConvertedDate(nowInZone(timeZone)) }],
      };
    } catch (error) {
      return dateTimeError(error);
    }
  },
);

registerTool(
  "timestamp_convert",
  {
    title: "Convert timestamp or date",
    description:
      "Convert between Unix timestamps (seconds, milliseconds or microseconds, detected by magnitude) and human-readable dates. Accepts ISO 8601 date-times; a date-time without a timezone is read in the given timezone (UTC by default).",
    inputSchema: {
      value: z
        .string()
        .describe(
          'A Unix timestamp such as "1765872600", or a date such as "2026-12-16T10:10:00Z".',
        ),
      timeZone: timeZoneSchema,
    },
  },
  async ({ value, timeZone }) => {
    try {
      return {
        content: [
          { type: "text" as const, text: formatConvertedDate(convertDate(value, { timeZone })) },
        ],
      };
    } catch (error) {
      return dateTimeError(error);
    }
  },
);

registerTool(
  "date_add",
  {
    title: "Add to a date",
    description:
      "Add or subtract seconds, minutes, hours, days, weeks, months or years from a timestamp or date. Months and years use calendar arithmetic, clamping to the end of shorter months.",
    inputSchema: {
      value: z.string().describe("The starting Unix timestamp or date string."),
      amount: z
        .number()
        .describe("How much to add; negative values subtract. Months/years must be whole numbers."),
      unit: z
        .enum(["seconds", "minutes", "hours", "days", "weeks", "months", "years"])
        .describe("The unit of the amount."),
      timeZone: timeZoneSchema,
    },
  },
  async ({ value, amount, unit, timeZone }) => {
    try {
      return {
        content: [
          {
            type: "text" as const,
            text: formatConvertedDate(addToDate(value, amount, unit, { timeZone })),
          },
        ],
      };
    } catch (error) {
      return dateTimeError(error);
    }
  },
);

registerTool(
  "date_diff",
  {
    title: "Difference between dates",
    description:
      "Calculate the difference between two Unix timestamps or date strings, as a days/hours/minutes/seconds breakdown plus totals.",
    inputSchema: {
      start: z.string().describe("The start Unix timestamp or date string."),
      end: z.string().describe("The end Unix timestamp or date string."),
      timeZone: timeZoneSchema,
    },
  },
  async ({ start, end, timeZone }) => {
    try {
      return {
        content: [
          { type: "text" as const, text: formatDateDifference(diffDates(start, end, { timeZone })) },
        ],
      };
    } catch (error) {
      return dateTimeError(error);
    }
  },
);

function cronError(error: unknown) {
  const text =
    error instanceof CronError
      ? error.message
      : `Cron error: ${error instanceof Error ? error.message : String(error)}`;
  return { content: [{ type: "text" as const, text }], isError: true };
}

const cronExpressionSchema = z
  .string()
  .describe(
    'A 5-field cron expression (minute hour day-of-month month day-of-week), e.g. "10 10 * * MON-FRI", or an alias such as "@daily". Month (JAN-DEC) and weekday (SUN-SAT) names, lists, ranges and steps are supported.',
  );

registerTool(
  "cron_explain",
  {
    title: "Explain cron expression",
    description:
      "Explain a cron expression in plain English, field by field, and warn about schedules that can never run (such as 31 February).",
    inputSchema: {
      expression: cronExpressionSchema,
    },
  },
  async ({ expression }) => {
    try {
      return {
        content: [
          { type: "text" as const, text: formatCronExplanation(explainCron(expression)) },
        ],
      };
    } catch (error) {
      return cronError(error);
    }
  },
);

registerTool(
  "cron_next",
  {
    title: "Next cron runs",
    description:
      "Compute the next run times of a cron expression, in a chosen timezone. Optionally start from a given timestamp or date instead of now.",
    inputSchema: {
      expression: cronExpressionSchema,
      count: z
        .number()
        .int()
        .min(1)
        .max(50)
        .default(5)
        .describe("How many upcoming runs to list (1-50)."),
      from: z
        .string()
        .optional()
        .describe(
          'Start after this Unix timestamp or ISO date instead of now, e.g. "2026-12-17T10:10:00Z".',
        ),
      timeZone: timeZoneSchema,
    },
  },
  async ({ expression, count, from, timeZone }) => {
    try {
      return {
        content: [
          {
            type: "text" as const,
            text: formatCronNextRuns(
              nextCronRuns(expression, { count, from, timeZone }),
            ),
          },
        ],
      };
    } catch (error) {
      return cronError(error);
    }
  },
);

function regexError(error: unknown) {
  const text =
    error instanceof RegexError
      ? error.message
      : `Regex error: ${error instanceof Error ? error.message : String(error)}`;
  return { content: [{ type: "text" as const, text }], isError: true };
}

const regexPatternSchema = z
  .string()
  .describe(
    'A JavaScript regular expression pattern without slashes, e.g. "\\b\\w+@\\w+\\.\\w+\\b" or "(?<year>\\d{4})-(?<month>\\d{2})".',
  );
const regexFlagsSchema = z
  .string()
  .default("")
  .describe(
    'Any of i (ignore case), m (multiline anchors), s (dot matches newlines), u (Unicode). Matching is always global, so g is not needed.',
  );

registerTool(
  "regex_test",
  {
    title: "Test regular expression",
    description:
      "Test a JavaScript regular expression against text. Reports every match with its index and numbered/named capture groups, or that there were no matches.",
    inputSchema: {
      pattern: regexPatternSchema,
      text: z.string().describe("The text to search."),
      flags: regexFlagsSchema,
      maxMatches: z
        .number()
        .int()
        .min(1)
        .max(1000)
        .default(100)
        .describe("Maximum matches to report (1-1000)."),
    },
  },
  async ({ pattern, text, flags, maxMatches }) => {
    try {
      return {
        content: [
          {
            type: "text" as const,
            text: formatRegexTest(testRegex(pattern, text, { flags, maxMatches })),
          },
        ],
      };
    } catch (error) {
      return regexError(error);
    }
  },
);

registerTool(
  "regex_replace",
  {
    title: "Replace with regular expression",
    description:
      "Replace every match of a JavaScript regular expression in text. The replacement may use $1, $& (whole match), $<name> and $$ (literal $). Reports how many replacements were made.",
    inputSchema: {
      pattern: regexPatternSchema,
      text: z.string().describe("The text to search and replace in."),
      replacement: z
        .string()
        .describe('Replacement text, e.g. "$<month>/$<year>" or "[$&]".'),
      flags: regexFlagsSchema,
    },
  },
  async ({ pattern, text, replacement, flags }) => {
    try {
      return {
        content: [
          {
            type: "text" as const,
            text: formatRegexReplace(
              replaceRegex(pattern, text, replacement, { flags }),
            ),
          },
        ],
      };
    } catch (error) {
      return regexError(error);
    }
  },
);

function colorError(error: unknown) {
  const text =
    error instanceof ColorError
      ? error.message
      : `Color error: ${error instanceof Error ? error.message : String(error)}`;
  return { content: [{ type: "text" as const, text }], isError: true };
}

const colorSchema = z
  .string()
  .describe(
    'A color as hex ("#ff5733", "#f53", "#ff573380"), rgb(255, 87, 51), rgba(255, 87, 51, 0.5), hsl(11, 100%, 60%), hsla(11, 100%, 60%, 50%), or a basic CSS color name such as "teal".',
  );

registerTool(
  "color_convert",
  {
    title: "Convert color",
    description:
      "Convert a color between hex, RGB and HSL. Accepts any of those notations (with optional alpha) or a basic CSS color name, and reports all three forms.",
    inputSchema: {
      color: colorSchema,
    },
  },
  async ({ color }) => {
    try {
      return {
        content: [
          { type: "text" as const, text: formatConvertedColor(convertColor(color)) },
        ],
      };
    } catch (error) {
      return colorError(error);
    }
  },
);

registerTool(
  "color_palette",
  {
    title: "Color palette",
    description:
      "Build a palette from a base color: complementary, analogous and triadic partners, plus shade (toward black) and tint (toward white) ramps as hex values.",
    inputSchema: {
      color: colorSchema,
      steps: z
        .number()
        .int()
        .min(1)
        .max(10)
        .default(5)
        .describe("How many shades and tints to generate (1-10)."),
    },
  },
  async ({ color, steps }) => {
    try {
      return {
        content: [
          {
            type: "text" as const,
            text: formatColorPalette(buildPalette(color, { steps })),
          },
        ],
      };
    } catch (error) {
      return colorError(error);
    }
  },
);

function textError(error: unknown) {
  const text =
    error instanceof TextError
      ? error.message
      : `Text error: ${error instanceof Error ? error.message : String(error)}`;
  return { content: [{ type: "text" as const, text }], isError: true };
}

registerTool(
  "text_slugify",
  {
    title: "Slugify text",
    description:
      'Turn a title into a URL slug: accents are folded away ("Café déjà vu" becomes "cafe-deja-vu"), "&" becomes "and", and punctuation runs become one separator.',
    inputSchema: {
      text: z.string().describe('The title to slugify, e.g. "Hello, World!".'),
      separator: z
        .enum(["-", "_"])
        .default("-")
        .describe('Join words with "-" (default) or "_".'),
      lowercase: z
        .boolean()
        .default(true)
        .describe("Lowercase the slug."),
      maxLength: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe(
          "Truncate to at most this many characters, at a word boundary when possible.",
        ),
    },
  },
  async ({ text, separator, lowercase, maxLength }) => {
    try {
      return {
        content: [
          {
            type: "text" as const,
            text: slugify(text, { separator, lowercase, maxLength }),
          },
        ],
      };
    } catch (error) {
      return textError(error);
    }
  },
);

registerTool(
  "text_convert_case",
  {
    title: "Convert text case",
    description:
      "Convert text between naming cases: camel, pascal, snake, kebab, constant, title, sentence, lower, upper, dot and path. The input may already be in any case; camelCase humps and acronyms are understood.",
    inputSchema: {
      text: z
        .string()
        .describe(
          'The text to convert, e.g. "parseHTTPResponse" or "parse http response".',
        ),
      target: z
        .enum(CASE_TARGETS)
        .describe("The case to convert to."),
    },
  },
  async ({ text, target }) => {
    try {
      return {
        content: [{ type: "text" as const, text: convertCase(text, target) }],
      };
    } catch (error) {
      return textError(error);
    }
  },
);

registerTool(
  "text_word_count",
  {
    title: "Count words in text",
    description:
      "Count words, unique words, characters (with and without spaces), UTF-8 bytes, sentences, paragraphs and lines, plus average word length, longest word and estimated reading time.",
    inputSchema: {
      text: z.string().describe("The text to count."),
    },
  },
  async ({ text }) => ({
    content: [{ type: "text" as const, text: formatTextCounts(countText(text)) }],
  }),
);

function diffError(error: unknown) {
  const text =
    error instanceof DiffError
      ? error.message
      : `Diff error: ${error instanceof Error ? error.message : String(error)}`;
  return { content: [{ type: "text" as const, text }], isError: true };
}

registerTool(
  "text_diff",
  {
    title: "Diff two texts",
    description:
      "Compare two texts line by line and return a unified diff (like git diff) with added/removed line counts. Optionally ignore letter case or whitespace-only differences, and choose how many unchanged context lines surround each change.",
    inputSchema: {
      original: z.string().describe("The original text."),
      changed: z.string().describe("The changed text to compare against the original."),
      contextLines: z
        .number()
        .int()
        .min(0)
        .max(20)
        .default(3)
        .describe("Unchanged lines shown around each change (0-20)."),
      ignoreCase: z
        .boolean()
        .default(false)
        .describe("Treat lines differing only in letter case as equal."),
      ignoreWhitespace: z
        .boolean()
        .default(false)
        .describe("Treat lines differing only in whitespace as equal."),
      originalLabel: z
        .string()
        .default("original")
        .describe('Label for the original text in the diff header, e.g. "a/config.txt".'),
      changedLabel: z
        .string()
        .default("changed")
        .describe('Label for the changed text in the diff header, e.g. "b/config.txt".'),
    },
  },
  async ({ original, changed, contextLines, ignoreCase, ignoreWhitespace, originalLabel, changedLabel }) => {
    try {
      return {
        content: [
          {
            type: "text" as const,
            text: formatDiff(
              diffText(original, changed, {
                contextLines,
                ignoreCase,
                ignoreWhitespace,
                originalLabel,
                changedLabel,
              }),
            ),
          },
        ],
      };
    } catch (error) {
      return diffError(error);
    }
  },
);

function numberError(error: unknown) {
  const text =
    error instanceof NumberError
      ? error.message
      : `Number error: ${error instanceof Error ? error.message : String(error)}`;
  return { content: [{ type: "text" as const, text }], isError: true };
}

registerTool(
  "number_convert_base",
  {
    title: "Convert number base",
    description:
      "Convert an integer between bases 2-36 (binary, octal, decimal, hexadecimal and beyond), exact for arbitrarily large integers. Accepts 0b/0o/0x prefixes and underscores, and reports the common bases alongside the requested one.",
    inputSchema: {
      value: z.string().describe('The integer to convert, e.g. "255", "0xff" or "11111111".'),
      fromBase: z.number().int().min(2).max(36).default(10).describe("Base of the input value (2-36)."),
      toBase: z.number().int().min(2).max(36).default(16).describe("Base to convert to (2-36)."),
      uppercase: z.boolean().default(false).describe("Render letter digits in uppercase."),
    },
  },
  async ({ value, fromBase, toBase, uppercase }) => {
    try {
      return {
        content: [
          {
            type: "text" as const,
            text: formatBaseConversion(convertBase(value, { fromBase, toBase, uppercase })),
          },
        ],
      };
    } catch (error) {
      return numberError(error);
    }
  },
);

registerTool(
  "number_format_bytes",
  {
    title: "Format byte size",
    description:
      "Format a byte count as a human-readable size in both decimal SI units (KB = 1000 bytes) and binary IEC units (KiB = 1024 bytes).",
    inputSchema: {
      bytes: z.number().min(0).describe("The byte count, e.g. 1536000."),
      precision: z.number().int().min(0).max(6).default(2).describe("Decimal places to show (0-6)."),
    },
  },
  async ({ bytes, precision }) => {
    try {
      return {
        content: [
          { type: "text" as const, text: formatFormattedBytes(formatBytes(bytes, { precision })) },
        ],
      };
    } catch (error) {
      return numberError(error);
    }
  },
);

registerTool(
  "number_parse_bytes",
  {
    title: "Parse byte size",
    description:
      'Parse a human-readable size such as "1.5 GiB", "500 MB" or "2K" into an exact byte count. KB/MB are decimal (1000-based); KiB/MiB and bare K/M are binary (1024-based).',
    inputSchema: {
      size: z.string().describe('The size to parse, e.g. "1.5 GiB".'),
    },
  },
  async ({ size }) => {
    try {
      return {
        content: [{ type: "text" as const, text: formatParsedBytes(parseBytes(size)) }],
      };
    } catch (error) {
      return numberError(error);
    }
  },
);

function passwordError(error: unknown) {
  const text =
    error instanceof PasswordError
      ? error.message
      : `Password error: ${error instanceof Error ? error.message : String(error)}`;
  return { content: [{ type: "text" as const, text }], isError: true };
}

registerTool(
  "password_generate",
  {
    title: "Generate passwords",
    description:
      "Generate cryptographically secure random passwords. Each enabled character class appears at least once; ambiguous characters (I, l, 1, O, 0) can be excluded. Reports the entropy per password.",
    inputSchema: {
      length: z.number().int().min(4).max(128).default(16).describe("Password length (4-128)."),
      count: z.number().int().min(1).max(20).default(1).describe("How many passwords to generate (1-20)."),
      lowercase: z.boolean().default(true).describe("Include lowercase letters."),
      uppercase: z.boolean().default(true).describe("Include uppercase letters."),
      digits: z.boolean().default(true).describe("Include digits."),
      symbols: z.boolean().default(true).describe("Include symbols."),
      excludeAmbiguous: z.boolean().default(false).describe("Exclude look-alike characters: I, l, 1, O, 0."),
    },
  },
  async (options) => {
    try {
      return {
        content: [{ type: "text" as const, text: formatGeneratedPasswords(generatePasswords(options)) }],
      };
    } catch (error) {
      return passwordError(error);
    }
  },
);

registerTool(
  "password_strength",
  {
    title: "Check password strength",
    description:
      "Estimate a password's strength locally: entropy in bits, a 0-4 score, an offline crack-time estimate, and warnings for common passwords, sequences, repeats and keyboard walks. The password is never echoed back.",
    inputSchema: {
      password: z.string().describe("The password to check."),
    },
  },
  async ({ password }) => {
    try {
      return {
        content: [{ type: "text" as const, text: formatPasswordStrength(checkPasswordStrength(password)) }],
      };
    } catch (error) {
      return passwordError(error);
    }
  },
);

function qrCodeError(error: unknown) {
  const text =
    error instanceof QrCodeError
      ? error.message
      : `QR code error: ${error instanceof Error ? error.message : String(error)}`;
  return { content: [{ type: "text" as const, text }], isError: true };
}

registerTool(
  "qr_generate",
  {
    title: "Generate QR code",
    description:
      "Generate a QR code for text or a URL and return it as a standalone SVG (save it to a .svg file or embed it in a page). Error correction L/M/Q/H trades capacity for damage tolerance (about 7%/15%/25%/30%).",
    inputSchema: {
      text: z.string().describe('The text or URL to encode, e.g. "https://example.com".'),
      errorCorrectionLevel: z
        .enum(["L", "M", "Q", "H"])
        .default("M")
        .describe("Error correction level: L (most capacity) to H (most damage tolerance)."),
      margin: z
        .number()
        .int()
        .min(0)
        .max(10)
        .default(4)
        .describe("Quiet-zone width around the code, in modules (0-10)."),
      width: z
        .number()
        .int()
        .min(64)
        .max(2048)
        .default(512)
        .describe("Rendered width/height of the SVG in pixels (64-2048)."),
      darkColor: z
        .string()
        .default("#000000")
        .describe('Dark module hex color, e.g. "#000000".'),
      lightColor: z
        .string()
        .default("#ffffff")
        .describe('Light module hex color, e.g. "#ffffff".'),
    },
  },
  async (options) => {
    try {
      const result = await generateQrCode(options.text, options);
      return {
        content: [
          { type: "text" as const, text: formatQrCodeSummary(result) },
          { type: "text" as const, text: result.svg },
        ],
      };
    } catch (error) {
      return qrCodeError(error);
    }
  },
);

function markdownError(error: unknown) {
  const text =
    error instanceof MarkdownError
      ? error.message
      : `Markdown error: ${error instanceof Error ? error.message : String(error)}`;
  return { content: [{ type: "text" as const, text }], isError: true };
}

const alignmentsSchema = z
  .array(z.enum(TABLE_ALIGNMENTS))
  .default([])
  .describe(
    'Per-column alignment, e.g. ["left", "right"] for a name and a price column. Missing entries default to none.',
  );
const padSchema = z
  .boolean()
  .default(true)
  .describe("Pad cells so the raw Markdown columns line up.");

registerTool(
  "markdown_table",
  {
    title: "Generate Markdown table",
    description:
      "Generate a GitHub-flavoured Markdown table from headers and rows, with optional per-column alignment (left, center, right). Pipes and line breaks inside cells are escaped automatically.",
    inputSchema: {
      headers: z
        .array(z.string())
        .min(1)
        .describe('Column headers, e.g. ["Name", "Price"].'),
      rows: z
        .array(z.array(z.string()))
        .default([])
        .describe(
          'Data rows, one array of cell strings per row, e.g. [["Widget", "9.99"]]. Short rows are padded with empty cells.',
        ),
      alignments: alignmentsSchema,
      pad: padSchema,
    },
  },
  async ({ headers, rows, alignments, pad }) => {
    try {
      const result = generateMarkdownTable(headers, rows, { alignments, pad });
      return {
        content: [
          { type: "text" as const, text: formatMarkdownTableSummary(result) },
          { type: "text" as const, text: result.markdown },
        ],
      };
    } catch (error) {
      return markdownError(error);
    }
  },
);

registerTool(
  "markdown_table_from_csv",
  {
    title: "Markdown table from CSV",
    description:
      "Convert pasted CSV, TSV, semicolon or pipe-delimited text into a GitHub-flavoured Markdown table. Quoted fields containing commas or line breaks are handled; the delimiter is auto-detected by default.",
    inputSchema: {
      text: z
        .string()
        .describe(
          'Delimited text with one row per line, e.g. "Name,Price\\nWidget,9.99".',
        ),
      delimiter: z
        .enum(["auto", "comma", "tab", "semicolon", "pipe"])
        .default("auto")
        .describe("Delimiter to split on; auto detects it from the first line."),
      hasHeader: z
        .boolean()
        .default(true)
        .describe(
          "Treat the first row as headers; when false, Column 1, Column 2, ... are generated.",
        ),
      alignments: alignmentsSchema,
      pad: padSchema,
    },
  },
  async ({ text, delimiter, hasHeader, alignments, pad }) => {
    try {
      const result = markdownTableFromDelimited(text, {
        delimiter,
        hasHeader,
        alignments,
        pad,
      });
      return {
        content: [
          { type: "text" as const, text: formatMarkdownTableSummary(result) },
          { type: "text" as const, text: result.markdown },
        ],
      };
    } catch (error) {
      return markdownError(error);
    }
  },
);

function httpStatusError(error: unknown) {
  const text =
    error instanceof HttpStatusError
      ? error.message
      : `HTTP status error: ${error instanceof Error ? error.message : String(error)}`;
  return { content: [{ type: "text" as const, text }], isError: true };
}

registerTool(
  "http_status_lookup",
  {
    title: "Look up HTTP status code",
    description:
      "Look up an HTTP status code (100-599): its name, class (1xx-5xx), what it means, practical guidance on when to send it or how a client should react, and whether it is retryable or cacheable by default. Unassigned codes are explained with their nearest assigned neighbours instead of erroring.",
    inputSchema: {
      code: z
        .number()
        .int()
        .min(100)
        .max(599)
        .describe("The status code to look up, e.g. 404 or 503."),
    },
  },
  async ({ code }) => {
    try {
      return {
        content: [
          { type: "text" as const, text: formatHttpStatusLookup(lookupHttpStatus(code)) },
        ],
      };
    } catch (error) {
      return httpStatusError(error);
    }
  },
);

registerTool(
  "http_status_search",
  {
    title: "Search HTTP status codes",
    description:
      'Search the HTTP status code catalogue by keyword (every word must match, e.g. "permanent redirect" or "rate limit") and/or by class. With neither, lists every assigned code.',
    inputSchema: {
      query: z
        .string()
        .default("")
        .describe('Keyword(s) to match against code, name and description, e.g. "timeout".'),
      category: z
        .enum([...HTTP_STATUS_CATEGORIES, "all"])
        .default("all")
        .describe(
          "Limit to one class: informational (1xx), success (2xx), redirection (3xx), client-error (4xx) or server-error (5xx).",
        ),
    },
  },
  async ({ query, category }) => {
    try {
      const options = { query, category };
      return {
        content: [
          {
            type: "text" as const,
            text: formatHttpStatusSearch(searchHttpStatuses(options), options),
          },
        ],
      };
    } catch (error) {
      return httpStatusError(error);
    }
  },
);

function ipError(error: unknown) {
  const text =
    error instanceof IpError
      ? error.message
      : `IP error: ${error instanceof Error ? error.message : String(error)}`;
  return { content: [{ type: "text" as const, text }], isError: true };
}

registerTool(
  "ip_subnet_calculate",
  {
    title: "Calculate IP subnet",
    description:
      "Calculate the subnet for an IPv4 or IPv6 CIDR block: network address, broadcast (IPv4) or last address (IPv6), usable host range, total/usable address counts, netmask and wildcard mask (IPv4), binary form, and whether the address is private, loopback, link-local, multicast or public. A bare address is treated as a single host (/32 or /128).",
    inputSchema: {
      cidr: z
        .string()
        .describe(
          'An address with prefix length, e.g. "192.168.1.10/24", "10.0.0.0/8" or "2001:db8::1/64". A plain address works too when netmask is given.',
        ),
      netmask: z
        .string()
        .optional()
        .describe(
          'IPv4 dotted netmask as an alternative to the /prefix, e.g. "255.255.255.0".',
        ),
    },
  },
  async ({ cidr, netmask }) => {
    try {
      return {
        content: [
          { type: "text" as const, text: formatSubnet(calculateSubnet(cidr, { netmask })) },
        ],
      };
    } catch (error) {
      return ipError(error);
    }
  },
);

registerTool(
  "ip_in_subnet",
  {
    title: "Check IP in subnet",
    description:
      "Check whether an IPv4 or IPv6 address falls inside a CIDR subnet, and report the subnet's range and usable hosts.",
    inputSchema: {
      address: z.string().describe('The address to test, e.g. "192.168.1.50".'),
      cidr: z.string().describe('The subnet to test against, e.g. "192.168.1.0/24".'),
    },
  },
  async ({ address, cidr }) => {
    try {
      return {
        content: [
          { type: "text" as const, text: formatMembership(ipInSubnet(address, cidr)) },
        ],
      };
    } catch (error) {
      return ipError(error);
    }
  },
);

function fakeDataError(error: unknown) {
  const text =
    error instanceof FakeDataError
      ? error.message
      : `Fake data error: ${error instanceof Error ? error.message : String(error)}`;
  return { content: [{ type: "text" as const, text }], isError: true };
}

const fakeCountSchema = z
  .number()
  .int()
  .min(1)
  .max(50)
  .default(1)
  .describe("How many records to generate (1-50).");
const fakeSeedSchema = z
  .number()
  .int()
  .optional()
  .describe(
    "Optional seed: the same seed always produces the same records, for reproducible tests and snapshots.",
  );

registerTool(
  "fake_person",
  {
    title: "Generate fake people",
    description:
      "Generate invented people as JSON for tests, demos and seed data: name, username, email (example.* domains), fictional 555-01xx phone, date of birth, job title, company and address. Pass a seed for reproducible output.",
    inputSchema: {
      count: fakeCountSchema,
      seed: fakeSeedSchema,
    },
  },
  async ({ count, seed }) => {
    try {
      return {
        content: [
          { type: "text" as const, text: formatFakePeople(generateFakePeople({ count, seed }), seed) },
        ],
      };
    } catch (error) {
      return fakeDataError(error);
    }
  },
);

registerTool(
  "fake_company",
  {
    title: "Generate fake companies",
    description:
      "Generate invented companies as JSON for tests, demos and seed data: name, industry, catchphrase, contact email (example.com), fictional phone, employee count, founded year, address and website. Pass a seed for reproducible output.",
    inputSchema: {
      count: fakeCountSchema,
      seed: fakeSeedSchema,
    },
  },
  async ({ count, seed }) => {
    try {
      return {
        content: [
          { type: "text" as const, text: formatFakeCompanies(generateFakeCompanies({ count, seed }), seed) },
        ],
      };
    } catch (error) {
      return fakeDataError(error);
    }
  },
);

registerTool(
  "fake_lorem",
  {
    title: "Generate lorem ipsum",
    description:
      "Generate lorem ipsum placeholder text, starting with the classic 'Lorem ipsum dolor sit amet'. Pass a seed for reproducible output.",
    inputSchema: {
      paragraphs: z
        .number()
        .int()
        .min(1)
        .max(50)
        .default(3)
        .describe("How many paragraphs to generate (1-50)."),
      sentencesPerParagraph: z
        .number()
        .int()
        .min(1)
        .max(20)
        .default(5)
        .describe("Sentences in each paragraph (1-20)."),
      seed: fakeSeedSchema,
    },
  },
  async ({ paragraphs, sentencesPerParagraph, seed }) => {
    try {
      return {
        content: [
          { type: "text" as const, text: generateLorem({ paragraphs, sentencesPerParagraph, seed }) },
        ],
      };
    } catch (error) {
      return fakeDataError(error);
    }
  },
);

function unitError(error: unknown) {
  const text =
    error instanceof UnitError
      ? error.message
      : `Unit error: ${error instanceof Error ? error.message : String(error)}`;
  return { content: [{ type: "text" as const, text }], isError: true };
}

registerTool(
  "unit_convert",
  {
    title: "Convert units",
    description:
      "Convert a value between units of the same category: length, mass, volume, area, speed, temperature, time, pressure, energy, angle or data size. Symbols and full names both work (km, kilometres, lb, pounds, °C, fahrenheit, km/h, mph, GiB...). Use unit_list for the full catalogue. Temperature uses the proper offset, so 0 °C is 32 °F, not 0.",
    inputSchema: {
      value: z.number().describe("The value to convert, e.g. 100."),
      from: z.string().describe('Unit to convert from, e.g. "km", "lb" or "celsius".'),
      to: z.string().describe('Unit to convert to, e.g. "mi", "kg" or "fahrenheit".'),
      precision: z
        .number()
        .int()
        .min(0)
        .max(15)
        .optional()
        .describe("Fixed decimal places for the result (0-15); omitted means a clean significant-figure rendering."),
    },
  },
  async ({ value, from, to, precision }) => {
    try {
      return {
        content: [
          { type: "text" as const, text: formatUnitConversion(convertUnit(value, from, to), precision) },
        ],
      };
    } catch (error) {
      return unitError(error);
    }
  },
);

registerTool(
  "unit_list",
  {
    title: "List supported units",
    description:
      "List the units unit_convert understands, with symbols, names and aliases, optionally for one category only.",
    inputSchema: {
      category: z
        .enum([...UNIT_CATEGORIES, "all"])
        .default("all")
        .describe("Limit to one category, or all (default)."),
    },
  },
  async ({ category }) => ({
    content: [
      {
        type: "text" as const,
        text: formatUnitListing(listUnits(category === "all" ? undefined : category)),
      },
    ],
  }),
);

registerCatalogResources(server, toolCatalog, SERVER_INFO, PROMPT_NAMES);
registerPromptTemplates(server);

return server;
}

async function runStdio(): Promise<void> {
  const transport = new StdioServerTransport();
  await createDevToolboxServer().connect(transport);
  console.error("devtoolbox-mcp running on stdio");
}

async function runHttp(port: number, host: string): Promise<void> {
  const sessions = new Map<
    string,
    { server: McpServer; transport: StreamableHTTPServerTransport }
  >();

  const httpServer = createHttpServer(async (req, res) => {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? host}`);
    if (url.pathname === "/health") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ status: "ok", sessions: sessions.size }));
      return;
    }
    if (url.pathname !== "/mcp") {
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "Not found. MCP endpoint is /mcp" }));
      return;
    }

    const sessionId = req.headers["mcp-session-id"];
    const existing =
      typeof sessionId === "string" ? sessions.get(sessionId) : undefined;
    if (existing) {
      await existing.transport.handleRequest(req, res);
      return;
    }
    if (sessionId) {
      res.writeHead(404, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          jsonrpc: "2.0",
          error: { code: -32001, message: "Session not found" },
          id: null,
        }),
      );
      return;
    }
    if (req.method !== "POST") {
      res.writeHead(400, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          jsonrpc: "2.0",
          error: { code: -32000, message: "No session ID; initialize first" },
          id: null,
        }),
      );
      return;
    }

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      onsessioninitialized: (id) => {
        sessions.set(id, { server, transport });
      },
    });
    const server = createDevToolboxServer();
    transport.onclose = () => {
      if (transport.sessionId) sessions.delete(transport.sessionId);
    };
    await server.connect(transport);
    await transport.handleRequest(req, res);
  });

  await new Promise<void>((resolve) => httpServer.listen(port, host, resolve));
  console.error(`devtoolbox-mcp running on http://${host}:${port}/mcp`);
}

async function main(): Promise<void> {
  const useHttp =
    process.argv.includes("--http") || process.env.TRANSPORT === "http";
  if (useHttp) {
    const port = Number(process.env.PORT ?? 3000);
    const host = process.env.HOST ?? "127.0.0.1";
    await runHttp(port, host);
  } else {
    await runStdio();
  }
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
