/**
 * Markdown table generator: turns structured rows, or pasted
 * CSV/TSV text, into a GitHub-flavoured Markdown table.
 *
 * Cell text is escaped for Markdown tables: "|" becomes "\|"
 * and line breaks become "<br>", so values containing pipes or
 * multiple lines cannot break the table layout. Columns can be
 * left, centre or right aligned, and the output is padded so
 * the raw Markdown lines up in a monospace editor.
 */

export class MarkdownError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MarkdownError";
  }
}

export const TABLE_ALIGNMENTS = ["left", "center", "right", "none"] as const;
export type TableAlignment = (typeof TABLE_ALIGNMENTS)[number];

export interface MarkdownTableOptions {
  /** Per-column alignment; missing entries default to "none". */
  alignments?: TableAlignment[];
  /** Pad cells so columns line up in raw Markdown (default true). */
  pad?: boolean;
}

export interface MarkdownTableResult {
  markdown: string;
  columns: number;
  rows: number;
}

function escapeCell(value: string): string {
  return value
    .replace(/\r\n|\r|\n/g, "<br>")
    .replace(/\|/g, "\\|")
    .trim();
}

function displayWidth(value: string): number {
  return [...value].length;
}

function separatorCell(alignment: TableAlignment, width: number): string {
  const dashes = Math.max(3, width);
  switch (alignment) {
    case "left":
      return ":" + "-".repeat(dashes - 1);
    case "right":
      return "-".repeat(dashes - 1) + ":";
    case "center":
      return ":" + "-".repeat(Math.max(1, dashes - 2)) + ":";
    case "none":
      return "-".repeat(dashes);
  }
}

function padCell(
  value: string,
  width: number,
  alignment: TableAlignment,
): string {
  const gap = width - displayWidth(value);
  if (gap <= 0) return value;
  if (alignment === "right") return " ".repeat(gap) + value;
  if (alignment === "center") {
    const left = Math.floor(gap / 2);
    return " ".repeat(left) + value + " ".repeat(gap - left);
  }
  return value + " ".repeat(gap);
}

/**
 * Build a Markdown table from headers and rows of cell text.
 * Rows shorter than the header are padded with empty cells;
 * a row with more cells than headers is an error, so no data
 * is silently dropped. Throws {@link MarkdownError} on empty
 * headers or an unknown alignment.
 */
export function generateMarkdownTable(
  headers: string[],
  rows: string[][],
  options: MarkdownTableOptions = {},
): MarkdownTableResult {
  if (!Array.isArray(headers) || headers.length === 0) {
    throw new MarkdownError(
      "Headers are empty: a Markdown table needs at least one column.",
    );
  }
  const alignments = options.alignments ?? [];
  for (const alignment of alignments) {
    if (!TABLE_ALIGNMENTS.includes(alignment)) {
      throw new MarkdownError(
        `Invalid alignment "${alignment}": use left, center, right or none.`,
      );
    }
  }
  if (alignments.length > headers.length) {
    throw new MarkdownError(
      `Got ${alignments.length} alignment(s) for ${headers.length} column(s): ` +
        "provide at most one alignment per column.",
    );
  }

  const headerCells = headers.map((header) => escapeCell(String(header)));
  const bodyCells = rows.map((row, index) => {
    if (!Array.isArray(row)) {
      throw new MarkdownError(`Row ${index + 1} is not an array of cells.`);
    }
    if (row.length > headers.length) {
      throw new MarkdownError(
        `Row ${index + 1} has ${row.length} cell(s) but there are ` +
          `${headers.length} header(s): extra cells would be lost.`,
      );
    }
    const cells = row.map((cell) => escapeCell(String(cell)));
    while (cells.length < headers.length) cells.push("");
    return cells;
  });

  const columnAlignment = (column: number): TableAlignment =>
    alignments[column] ?? "none";
  const pad = options.pad ?? true;

  const widths = headerCells.map((header, column) =>
    Math.max(
      3,
      displayWidth(header),
      ...bodyCells.map((row) => displayWidth(row[column])),
    ),
  );

  const renderRow = (cells: string[]): string =>
    "| " +
    cells
      .map((cell, column) =>
        pad ? padCell(cell, widths[column], columnAlignment(column)) : cell,
      )
      .join(" | ") +
    " |";

  const separator =
    "| " +
    widths
      .map((width, column) =>
        separatorCell(columnAlignment(column), pad ? width : 3),
      )
      .join(" | ") +
    " |";

  const markdown = [renderRow(headerCells), separator, ...bodyCells.map(renderRow)].join(
    "\n",
  );
  return { markdown, columns: headers.length, rows: bodyCells.length };
}

/**
 * Parse delimited text (CSV by default) into rows of cells.
 * Double-quoted fields may contain the delimiter, line breaks
 * and escaped quotes (""). A trailing empty line is ignored.
 */
export function parseDelimited(
  text: string,
  delimiter: string,
): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  const endCell = () => {
    row.push(cell);
    cell = "";
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
    } else if (char === '"' && cell === "") {
      inQuotes = true;
    } else if (char === delimiter) {
      endCell();
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      endRow();
    } else {
      cell += char;
    }
  }
  if (inQuotes) {
    throw new MarkdownError(
      "Unterminated quoted field: a double quote was opened but never closed.",
    );
  }
  if (cell !== "" || row.length > 0) endRow();
  // Drop fully empty trailing rows from a final newline.
  while (
    rows.length > 0 &&
    rows[rows.length - 1].length === 1 &&
    rows[rows.length - 1][0].trim() === ""
  ) {
    rows.pop();
  }
  return rows;
}

export type DelimiterChoice = "auto" | "comma" | "tab" | "semicolon" | "pipe";

const DELIMITERS: Record<Exclude<DelimiterChoice, "auto">, string> = {
  comma: ",",
  tab: "\t",
  semicolon: ";",
  pipe: "|",
};

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r\n|\r|\n/, 1)[0] ?? "";
  let best = ",";
  let bestCount = 0;
  for (const delimiter of Object.values(DELIMITERS)) {
    const count = firstLine.split(delimiter).length - 1;
    if (count > bestCount) {
      best = delimiter;
      bestCount = count;
    }
  }
  return best;
}

export interface DelimitedTableOptions extends MarkdownTableOptions {
  /** Delimiter to split on; "auto" (default) detects it from the first line. */
  delimiter?: DelimiterChoice;
  /** Treat the first row as headers (default true). */
  hasHeader?: boolean;
}

export interface DelimitedTableResult extends MarkdownTableResult {
  delimiter: string;
}

/**
 * Turn pasted CSV/TSV/semicolon/pipe-delimited text into a
 * Markdown table. With hasHeader false, "Column 1", "Column 2",
 * ... headers are generated. Throws {@link MarkdownError} when
 * the text has no rows.
 */
export function markdownTableFromDelimited(
  text: string,
  options: DelimitedTableOptions = {},
): DelimitedTableResult {
  if (text.trim() === "") {
    throw new MarkdownError("Input is empty: there is no table data to convert.");
  }
  const choice = options.delimiter ?? "auto";
  const delimiter =
    choice === "auto" ? detectDelimiter(text) : DELIMITERS[choice];
  if (delimiter === undefined) {
    throw new MarkdownError(
      `Invalid delimiter "${choice}": use auto, comma, tab, semicolon or pipe.`,
    );
  }

  const parsed = parseDelimited(text, delimiter);
  if (parsed.length === 0) {
    throw new MarkdownError("Input contains no rows to convert.");
  }

  const columnCount = Math.max(...parsed.map((row) => row.length));
  const hasHeader = options.hasHeader ?? true;
  const headers = hasHeader
    ? parsed[0]
    : Array.from({ length: columnCount }, (_, i) => `Column ${i + 1}`);
  const rows = hasHeader ? parsed.slice(1) : parsed;

  // A short header row is widened so wider data rows are not rejected.
  const widenedHeaders = [...headers];
  while (widenedHeaders.length < columnCount) {
    widenedHeaders.push(`Column ${widenedHeaders.length + 1}`);
  }

  const result = generateMarkdownTable(widenedHeaders, rows, options);
  return { ...result, delimiter };
}

/** One-line summary shown alongside the table in tool output. */
export function formatMarkdownTableSummary(
  result: MarkdownTableResult,
): string {
  return (
    `Markdown table with ${result.columns} column(s) and ` +
    `${result.rows} data row(s):`
  );
}
