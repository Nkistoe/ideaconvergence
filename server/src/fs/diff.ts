/**
 * Dependency-free unified diff.
 *
 * Line-level diff built on a longest-common-subsequence table. The output is
 * the conventional `--- a/… / +++ b/…` format with `@@ -l,c +l,c @@` hunks,
 * which is what the editor, the approval cards and the terminal all render.
 */

interface Op {
  type: "equal" | "delete" | "insert";
  line: string;
}

/** Hard ceiling on emitted lines so a huge rewrite cannot flood the UI. */
const MAX_OUTPUT_LINES = 4000;

/** Beyond this many cells the LCS table is abandoned for a whole-file replace. */
const MAX_LCS_CELLS = 4_000_000;

function splitLines(text: string): string[] {
  if (text.length === 0) return [];
  const lines = text.split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  return lines;
}

/** Produce a minimal edit script from `a` to `b` using an LCS table. */
function computeOps(a: string[], b: string[]): Op[] {
  const n = a.length;
  const m = b.length;

  if (n * m > MAX_LCS_CELLS) {
    return [
      ...a.map((line) => ({ type: "delete" as const, line })),
      ...b.map((line) => ({ type: "insert" as const, line })),
    ];
  }

  const width = m + 1;
  const dp = new Uint32Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * width + j] =
        a[i] === b[j]
          ? dp[(i + 1) * width + (j + 1)] + 1
          : Math.max(dp[(i + 1) * width + j], dp[i * width + (j + 1)]);
    }
  }

  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      ops.push({ type: "equal", line: a[i] });
      i++;
      j++;
    } else if (dp[(i + 1) * width + j] >= dp[i * width + (j + 1)]) {
      ops.push({ type: "delete", line: a[i] });
      i++;
    } else {
      ops.push({ type: "insert", line: b[j] });
      j++;
    }
  }
  while (i < n) ops.push({ type: "delete", line: a[i++] });
  while (j < m) ops.push({ type: "insert", line: b[j++] });
  return ops;
}

function renderDiff(a: string[], b: string[], path: string, context: number): string {
  const ops = computeOps(a, b);
  const n = ops.length;
  if (n === 0) return "";
  if (!ops.some((op) => op.type !== "equal")) return "";

  // Line number in the old/new file *before* each operation index.
  const oldAt = new Array<number>(n + 1);
  const newAt = new Array<number>(n + 1);
  let o = 1;
  let nw = 1;
  for (let i = 0; i < n; i++) {
    oldAt[i] = o;
    newAt[i] = nw;
    if (ops[i].type === "equal") {
      o++;
      nw++;
    } else if (ops[i].type === "delete") {
      o++;
    } else {
      nw++;
    }
  }
  oldAt[n] = o;
  newAt[n] = nw;

  // Group changed operations, padding by `context` and merging overlaps.
  const groups: Array<{ start: number; end: number }> = [];
  for (let i = 0; i < n; i++) {
    if (ops[i].type === "equal") continue;
    const start = Math.max(0, i - context);
    const end = Math.min(n, i + context + 1);
    const last = groups[groups.length - 1];
    if (last && start <= last.end) last.end = Math.max(last.end, end);
    else groups.push({ start, end });
  }

  let out = `--- a/${path}\n+++ b/${path}\n`;
  for (const g of groups) {
    let oldCount = 0;
    let newCount = 0;
    for (let i = g.start; i < g.end; i++) {
      if (ops[i].type !== "insert") oldCount++;
      if (ops[i].type !== "delete") newCount++;
    }
    const oldStart = oldCount === 0 ? oldAt[g.start] - 1 : oldAt[g.start];
    const newStart = newCount === 0 ? newAt[g.start] - 1 : newAt[g.start];
    out += `@@ -${oldStart},${oldCount} +${newStart},${newCount} @@\n`;
    for (let i = g.start; i < g.end; i++) {
      const op = ops[i];
      const prefix = op.type === "equal" ? " " : op.type === "delete" ? "-" : "+";
      out += `${prefix}${op.line}\n`;
    }
  }
  return out;
}

/**
 * Render a unified diff between two texts. Returns an empty string when the
 * texts are identical or when no hunks are produced. Output is capped at
 * ~4000 lines, after which a `... (diff truncated)` marker is appended.
 */
export function unifiedDiff(oldText: string, newText: string, path: string, context = 3): string {
  const body = renderDiff(splitLines(oldText), splitLines(newText), path, context);
  if (!body) return "";
  const lines = body.split("\n");
  if (lines.length > MAX_OUTPUT_LINES) {
    return `${lines.slice(0, MAX_OUTPUT_LINES).join("\n")}\n... (diff truncated)\n`;
  }
  return body;
}

/** Count added and removed lines in a unified diff, ignoring the `---`/`+++` headers. */
export function countChanges(diff: string): { additions: number; deletions: number } {
  let additions = 0;
  let deletions = 0;
  for (const line of diff.split("\n")) {
    if (line.startsWith("+++") || line.startsWith("---")) continue;
    if (line.startsWith("+")) additions++;
    else if (line.startsWith("-")) deletions++;
  }
  return { additions, deletions };
}
