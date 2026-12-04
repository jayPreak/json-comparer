// Pure structural JSON diff. Works in browser (ES module) and Node.
export function typeOf(v) {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  return typeof v;
}

function pathJoin(base, key) {
  if (typeof key === 'number') return `${base}[${key}]`;
  return /^[A-Za-z_$][\w$]*$/.test(key) ? (base ? `${base}.${key}` : key) : `${base}[${JSON.stringify(key)}]`;
}

function canonical(v) {
  const t = typeOf(v);
  if (t === 'array') return `[${v.map(canonical).join(',')}]`;
  if (t === 'object') {
    return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
  }
  return JSON.stringify(v);
}

/**
 * @returns {{type:'added'|'removed'|'changed'|'type', path:string, left?:any, right?:any}[]}
 */
export function diffJson(left, right, opts = {}, path = '', out = []) {
  const tl = typeOf(left);
  const tr = typeOf(right);
  if (tl !== tr) {
    out.push({ type: 'type', path: path || '(root)', left, right });
    return out;
  }
  if (tl === 'object') {
    const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
    for (const k of [...keys].sort()) {
      const p = pathJoin(path, k);
      if (!(k in right)) out.push({ type: 'removed', path: p, left: left[k] });
      else if (!(k in left)) out.push({ type: 'added', path: p, right: right[k] });
      else diffJson(left[k], right[k], opts, p, out);
    }
    return out;
  }
  if (tl === 'array') {
    if (opts.ignoreArrayOrder) {
      const rest = right.map((v) => canonical(v));
      const unmatchedLeft = [];
      left.forEach((v, i) => {
        const idx = rest.indexOf(canonical(v));
        if (idx === -1) unmatchedLeft.push(i);
        else rest[idx] = undefined;
      });
      unmatchedLeft.forEach((i) => out.push({ type: 'removed', path: pathJoin(path, i), left: left[i] }));
      rest.forEach((c, i) => {
        if (c !== undefined) out.push({ type: 'added', path: pathJoin(path, i), right: right[i] });
      });
      return out;
    }
    const n = Math.max(left.length, right.length);
    for (let i = 0; i < n; i++) {
      const p = pathJoin(path, i);
      if (i >= right.length) out.push({ type: 'removed', path: p, left: left[i] });
      else if (i >= left.length) out.push({ type: 'added', path: p, right: right[i] });
      else diffJson(left[i], right[i], opts, p, out);
    }
    return out;
  }
  let a = left;
  let b = right;
  if (opts.ignoreCase && tl === 'string') {
    a = a.toLowerCase();
    b = b.toLowerCase();
  }
  if (a !== b) out.push({ type: 'changed', path: path || '(root)', left, right });
  return out;
}

export function sortKeysDeep(v) {
  const t = typeOf(v);
  if (t === 'array') return v.map(sortKeysDeep);
  if (t === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeysDeep(v[k])]));
  return v;
}

/** Line diff (LCS) for side-by-side view. Returns rows {l, r, kind}. */
export function lineDiff(aLines, bLines) {
  const n = aLines.length;
  const m = bLines.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = aLines[i] === bLines[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const rows = [];
  let i = 0;
  let j = 0;
  let li = 1;
  let ri = 1;
  while (i < n || j < m) {
    if (i < n && j < m && aLines[i] === bLines[j]) {
      rows.push({ kind: 'same', l: aLines[i++], r: bLines[j++], ln: li++, rn: ri++ });
    } else if (j < m && (i >= n || dp[i][j + 1] > dp[i + 1][j])) {
      rows.push({ kind: 'add', l: null, r: bLines[j++], ln: null, rn: ri++ });
    } else {
      rows.push({ kind: 'del', l: aLines[i++], r: null, ln: li++, rn: null });
    }
  }
  // pair adjacent del/add runs into "mod" rows
  const merged = [];
  for (let k = 0; k < rows.length; ) {
    if (rows[k].kind !== 'del') { merged.push(rows[k++]); continue; }
    const dels = [];
    while (k < rows.length && rows[k].kind === 'del') dels.push(rows[k++]);
    const adds = [];
    while (k < rows.length && rows[k].kind === 'add') adds.push(rows[k++]);
    const len = Math.max(dels.length, adds.length);
    for (let x = 0; x < len; x++) {
      const d = dels[x];
      const a = adds[x];
      if (d && a) merged.push({ kind: 'mod', l: d.l, r: a.r, ln: d.ln, rn: a.rn });
      else merged.push(d || a);
    }
  }
  return merged;
}
