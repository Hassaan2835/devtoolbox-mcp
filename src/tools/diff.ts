/**
 * Text diff: line-by-line comparison of two texts, rendered as a
 * unified diff (the format `git diff` produces) with a short
 * summary of added/removed lines.
 *
 * The comparison uses a longest-common-subsequence table over
 * lines. To keep memory bounded the inputs are capped: if the
 * line counts multiply past the limit, a {@link DiffError} asks
 * for smaller inputs instead of grinding.
 */

export class DiffError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DiffError";
  }
}

export interface DiffOptions {
  /** Unchanged lines shown around each change (default 3). */
  contextLines?: number;
  /** Treat lines differing only in letter case as equal. */
  ignoreCase?: boolean;
  /** Treat lines differing only in whitespace as equal. */
  ignoreWhitespace?: boolean;
  /** Label for the original text in the diff header (default "original"). */
  originalLabel?: string;
  /** Label for the changed text in the diff header (default "changed"). */
  changedLabel?: string;
}

export interface DiffResult {
  identical: boolean;
  addedLines: number;
  removedLines: number;
  unchangedLines: number;
  /** The unified diff text; empty when the texts are identical. */
  unified: string;
}

/** Cap on the LCS table size (oldLines * newLines). */
const MAX_TABLE_CELLS = 4_000_000;

type Op =
  | { type: "equal"; line: string }
  | { type: "remove"; line: string }
  | { type: "add"; line: string };

function splitLines(text: string): string[] {
  if (text === "") return [];
  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n");
  // A trailing newline terminates the last line; it is not an
  // extra empty line.
  if (lines[lines.length - 1] === "") lines.pop();
  return lines;
}

function comparisonKey(line: string, options: DiffOptions): string {
  let key = line;
  if (options.ignoreWhitespace) key = key.trim().replace(/\s+/g, " ");
  if (options.ignoreCase) key = key.toLowerCase();
  return key;
}

/** Diff two arrays of lines into equal/remove/add operations. */
function diffLines(
  oldLines: string[],
  newLines: string[],
  options: DiffOptions,
): Op[] {
  const oldKeys = oldLines.map((line) => comparisonKey(line, options));
  const newKeys = newLines.map((line) => comparisonKey(line, options));
  const n = oldLines.length;
  const m = newLines.length;
  if (n * m > MAX_TABLE_CELLS) {
    throw new DiffError(
      `Texts are too large to diff line by line (${n} x ${m} lines). ` +
        `Please diff smaller excerpts.`,
    );
  }

  // lcs[i][j] = length of the longest common subsequence of
  // oldLines[i..] and newLines[j..], stored row-major.
  const width = m + 1;
  const lcs = new Uint32Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i * width + j] =
        oldKeys[i] === newKeys[j]
          ? lcs[(i + 1) * width + (j + 1)] + 1
          : Math.max(lcs[(i + 1) * width + j], lcs[i * width + (j + 1)]);
    }
  }

  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (oldKeys[i] === newKeys[j]) {
      ops.push({ type: "equal", line: oldLines[i] });
      i++;
      j++;
    } else if (lcs[(i + 1) * width + j] >= lcs[i * width + (j + 1)]) {
      ops.push({ type: "remove", line: oldLines[i] });
      i++;
    } else {
      ops.push({ type: "add", line: newLines[j] });
      j++;
    }
  }
  while (i < n) ops.push({ type: "remove", line: oldLines[i++] });
  while (j < m) ops.push({ type: "add", line: newLines[j++] });
  return ops;
}

interface Hunk {
  oldStart: number;
  oldCount: number;
  newStart: number;
  newCount: number;
  ops: Op[];
}

/** Group operations into unified-diff hunks with context. */
function buildHunks(ops: Op[], contextLines: number): Hunk[] {
  const changeIndexes = ops
    .map((op, index) => (op.type === "equal" ? -1 : index))
    .filter((index) => index >= 0);
  if (changeIndexes.length === 0) return [];

  // Ranges of op indexes to include: context around each change,
  // merging ranges that overlap or touch.
  const ranges: Array<[number, number]> = [];
  for (const index of changeIndexes) {
    const start = Math.max(0, index - contextLines);
    const end = Math.min(ops.length - 1, index + contextLines);
    const last = ranges[ranges.length - 1];
    if (last && start <= last[1] + 1) {
      last[1] = Math.max(last[1], end);
    } else {
      ranges.push([start, end]);
    }
  }

  // Line numbers (1-based) in each text at every op index.
  const oldLineAt: number[] = [];
  const newLineAt: number[] = [];
  let oldLine = 1;
  let newLine = 1;
  for (const op of ops) {
    oldLineAt.push(oldLine);
    newLineAt.push(newLine);
    if (op.type !== "add") oldLine++;
    if (op.type !== "remove") newLine++;
  }

  return ranges.map(([start, end]) => {
    const hunkOps = ops.slice(start, end + 1);
    const oldCount = hunkOps.filter((op) => op.type !== "add").length;
    const newCount = hunkOps.filter((op) => op.type !== "remove").length;
    return {
      // Unified format: a zero-count range starts at the line
      // before it.
      oldStart: oldCount === 0 ? oldLineAt[start] - 1 : oldLineAt[start],
      oldCount,
      newStart: newCount === 0 ? newLineAt[start] - 1 : newLineAt[start],
      newCount,
      ops: hunkOps,
    };
  });
}

function formatRange(start: number, count: number): string {
  return count === 1 ? `${start}` : `${start},${count}`;
}

/**
 * Compare two texts line by line and render a unified diff.
 * Identical texts (under the chosen ignore options) report
 * `identical: true` with an empty diff.
 */
export function diffText(
  original: string,
  changed: string,
  options: DiffOptions = {},
): DiffResult {
  const contextLines = options.contextLines ?? 3;
  if (!Number.isInteger(contextLines) || contextLines < 0) {
    throw new DiffError(
      `Invalid contextLines ${contextLines}: must be a whole number >= 0.`,
    );
  }
  const ops = diffLines(splitLines(original), splitLines(changed), options);
  const addedLines = ops.filter((op) => op.type === "add").length;
  const removedLines = ops.filter((op) => op.type === "remove").length;
  const unchangedLines = ops.filter((op) => op.type === "equal").length;

  if (addedLines === 0 && removedLines === 0) {
    return {
      identical: true,
      addedLines,
      removedLines,
      unchangedLines,
      unified: "",
    };
  }

  const lines = [
    `--- ${options.originalLabel ?? "original"}`,
    `+++ ${options.changedLabel ?? "changed"}`,
  ];
  for (const hunk of buildHunks(ops, contextLines)) {
    lines.push(
      `@@ -${formatRange(hunk.oldStart, hunk.oldCount)} +${formatRange(hunk.newStart, hunk.newCount)} @@`,
    );
    for (const op of hunk.ops) {
      const prefix = op.type === "add" ? "+" : op.type === "remove" ? "-" : " ";
      lines.push(prefix + op.line);
    }
  }
  return {
    identical: false,
    addedLines,
    removedLines,
    unchangedLines,
    unified: lines.join("\n"),
  };
}

/** Render a diff result as readable text for tool output. */
export function formatDiff(result: DiffResult): string {
  if (result.identical) {
    return `Texts are identical (${result.unchangedLines} line(s), no differences).`;
  }
  const summary =
    `${result.addedLines} line(s) added, ${result.removedLines} line(s) removed, ` +
    `${result.unchangedLines} line(s) unchanged.`;
  return `${summary}\n\n${result.unified}`;
}
