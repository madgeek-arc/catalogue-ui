/** A run of text that both versions share, or that only one of them has. */
export interface TextPart {
  value: string;
  added: boolean;
  removed: boolean;
}

type Op = '=' | '-' | '+';

/**
 * Beyond this many edits the texts are reported as wholly replaced: the edit trace grows with the square of the edits,
 * and word marks stop helping a reader long before that.
 */
const MAX_EDITS = 1500;

/** Words, runs of whitespace and single punctuation marks: the units compared, so changes are marked word by word. */
const TOKEN = /\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu;

/**
 * Compares two texts word by word, keeping whitespace, and lists the shared, removed and added runs in reading order.
 * Joining the parts that are not added gives the older text back; joining those that are not removed gives the newer.
 */
export function diffWords(older: string, newer: string): TextPart[] {
  const a = older.match(TOKEN) ?? [];
  const b = newer.match(TOKEN) ?? [];

  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }

  const middle = editScript(a.slice(start, endA), b.slice(start, endB));
  const ops: Op[] = [...Array(start).fill('='), ...middle, ...Array(a.length - endA).fill('=')];
  return toParts(joinWhitespaceGaps(ops, a), a, b);
}

/**
 * The shortest edit script turning `a` into `b` (Myers' O(ND) algorithm), or a removal of all of `a` and an addition of
 * all of `b` when it would take more than MAX_EDITS edits.
 */
function editScript(a: string[], b: string[]): Op[] {
  const n = a.length;
  const m = b.length;
  const replaceAll = (): Op[] => [...Array(n).fill('-'), ...Array(m).fill('+')];
  if (n === 0 || m === 0) return replaceAll();

  const max = Math.min(n + m, MAX_EDITS);
  const offset = max + 1;
  // v[k + offset]: the furthest x reached on diagonal k = x - y
  const v = new Int32Array(2 * max + 3);
  // trace[d]: the diagonals -d..d of v before round d
  const trace: Int32Array[] = [];

  for (let d = 0; d <= max; d++) {
    trace.push(v.slice(offset - d, offset + d + 1));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[k - 1 + offset] < v[k + 1 + offset]) ? v[k + 1 + offset] : v[k - 1 + offset] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x++;
        y++;
      }
      v[k + offset] = x;
      if (x >= n && y >= m) return backtrack(trace, n, m);
    }
  }
  return replaceAll();
}

function backtrack(trace: Int32Array[], n: number, m: number): Op[] {
  const ops: Op[] = [];
  let x = n;
  let y = m;
  for (let d = trace.length - 1; d > 0; d--) {
    const v = trace[d];
    const at = (k: number) => v[k + d];
    const k = x - y;
    const prevK = k === -d || (k !== d && at(k - 1) < at(k + 1)) ? k + 1 : k - 1;
    const prevX = at(prevK);
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) {
      ops.push('=');
      x--;
      y--;
    }
    ops.push(x === prevX ? '+' : '-');
    x = prevX;
    y = prevY;
  }
  while (x > 0) {
    ops.push('=');
    x--;
  }
  return ops.reverse();
}

/**
 * Marks as changed the whitespace that alone separates two changes, so that a replaced phrase reads as one change
 * rather than word after word.
 */
function joinWhitespaceGaps(ops: Op[], a: string[]): Op[] {
  const result: Op[] = [];
  let ia = 0;
  for (let i = 0; i < ops.length;) {
    if (ops[i] !== '=') {
      if (ops[i] === '-') ia++;
      result.push(ops[i++]);
      continue;
    }
    let j = i;
    let blank = true;
    while (j < ops.length && ops[j] === '=') {
      blank &&= a[ia + j - i].trim() === '';
      j++;
    }
    const between = i > 0 && j < ops.length;
    for (let t = i; t < j; t++) {
      if (blank && between) result.push('-', '+');
      else result.push('=');
    }
    ia += j - i;
    i = j;
  }
  return result;
}

function toParts(ops: Op[], a: string[], b: string[]): TextPart[] {
  const parts: TextPart[] = [];
  let ia = 0;
  let ib = 0;
  // Removals and additions of one change are gathered separately, so each comes out as one part
  let removed = '';
  let added = '';
  const flushChange = () => {
    if (removed) parts.push({ value: removed, added: false, removed: true });
    if (added) parts.push({ value: added, added: true, removed: false });
    removed = added = '';
  };
  for (const op of ops) {
    if (op === '-') {
      removed += a[ia++];
    } else if (op === '+') {
      added += b[ib++];
    } else {
      flushChange();
      const last = parts.at(-1);
      if (last && !last.added && !last.removed) last.value += a[ia];
      else parts.push({ value: a[ia], added: false, removed: false });
      ia++;
      ib++;
    }
  }
  flushChange();
  return parts;
}
