import { diffJson, lineDiff, sortKeysDeep } from './diff.js';

const $ = (s) => document.querySelector(s);
const ta = { left: $('#left'), right: $('#right') };
const errEl = { left: $('#left-err'), right: $('#right-err') };
let lastDiff = [];

const SAMPLE_LEFT = {
  id: 1042,
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  roles: ['admin', 'editor'],
  address: { city: 'London', zip: 'NW1' },
  active: true,
  tags: [{ k: 'tier', v: 'gold' }],
};
const SAMPLE_RIGHT = {
  id: 1042,
  name: 'Ada King',
  roles: ['admin', 'editor', 'viewer'],
  address: { city: 'London', zip: 'NW1 6XE', country: 'UK' },
  active: 'yes',
  tags: [{ k: 'tier', v: 'platinum' }],
  updatedAt: '2026-12-04',
};

function parse(side) {
  const raw = ta[side].value.trim();
  errEl[side].textContent = '';
  ta[side].classList.remove('bad');
  if (!raw) {
    errEl[side].textContent = 'Empty.';
    ta[side].classList.add('bad');
    return { ok: false };
  }
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch (e) {
    let msg = e.message;
    const m = /position (\d+)/.exec(msg);
    if (m && !/line \d+/i.test(msg)) {
      const pos = Number(m[1]);
      const before = raw.slice(0, pos);
      const line = before.split('\n').length;
      const col = pos - before.lastIndexOf('\n');
      msg += ` (line ${line}, column ${col})`;
    }
    errEl[side].textContent = msg;
    ta[side].classList.add('bad');
    return { ok: false };
  }
}

function short(v) {
  if (v === undefined) return '';
  const s = JSON.stringify(v);
  return s.length > 140 ? s.slice(0, 137) + '…' : s;
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

const LABEL = { added: 'Added', removed: 'Removed', changed: 'Changed', type: 'Type changed' };

function renderChanges() {
  const q = $('#filter').value.trim().toLowerCase();
  const rows = lastDiff.filter((d) => !q || d.path.toLowerCase().includes(q));
  $('#changes-body').innerHTML = rows.length
    ? rows
        .map(
          (d) => `<tr class="${d.type}"><td><span class="pill ${d.type}">${LABEL[d.type]}</span></td>
          <td class="path"><code>${esc(d.path)}</code></td>
          <td><code>${esc(short(d.left))}</code></td>
          <td><code>${esc(short(d.right))}</code></td></tr>`,
        )
        .join('')
    : `<tr><td colspan="4" class="none">${lastDiff.length ? 'No changes match the filter.' : 'No differences. The documents are equal.'}</td></tr>`;
}

function renderSide(a, b) {
  const prep = (v) => JSON.stringify($('#opt-sort').checked ? sortKeysDeep(v) : v, null, 2).split('\n');
  const al = prep(a);
  const bl = prep(b);
  if (al.length * bl.length > 25_000_000) {
    $('#side-body').innerHTML = '<tr><td class="none">Documents are too large for the side-by-side view. Use the Changes tab.</td></tr>';
    return;
  }
  const rows = lineDiff(al, bl);
  $('#side-body').innerHTML = rows
    .map((r) => {
      const lk = r.kind === 'add' ? 'empty' : r.kind === 'same' ? '' : 'del';
      const rk = r.kind === 'del' ? 'empty' : r.kind === 'same' ? '' : 'add';
      return `<tr><td class="ln">${r.ln ?? ''}</td><td class="code ${lk}">${r.l == null ? '' : esc(r.l)}</td>
        <td class="ln">${r.rn ?? ''}</td><td class="code ${rk}">${r.r == null ? '' : esc(r.r)}</td></tr>`;
    })
    .join('');
}

function compare() {
  const L = parse('left');
  const R = parse('right');
  if (!L.ok || !R.ok) {
    $('#result').hidden = true;
    return;
  }
  lastDiff = diffJson(L.value, R.value, {
    ignoreArrayOrder: $('#opt-order').checked,
    ignoreCase: $('#opt-case').checked,
  });
  const count = (t) => lastDiff.filter((d) => d.type === t).length;
  $('#summary').innerHTML = lastDiff.length
    ? `<strong>${lastDiff.length}</strong> difference${lastDiff.length === 1 ? '' : 's'}:
       <span class="pill added">${count('added')} added</span>
       <span class="pill removed">${count('removed')} removed</span>
       <span class="pill changed">${count('changed')} changed</span>
       <span class="pill type">${count('type')} type changed</span>`
    : '<span class="pill equal">Equal</span> The documents match.';
  renderChanges();
  renderSide(L.value, R.value);
  $('#result').hidden = false;
}

function format(side) {
  const r = parse(side);
  if (r.ok) ta[side].value = JSON.stringify(r.value, null, 2);
}

document.querySelectorAll('[data-fmt]').forEach((b) => b.addEventListener('click', () => format(b.dataset.fmt)));
document.querySelectorAll('[data-clear]').forEach((b) =>
  b.addEventListener('click', () => {
    ta[b.dataset.clear].value = '';
    errEl[b.dataset.clear].textContent = '';
    ta[b.dataset.clear].classList.remove('bad');
  }),
);
document.querySelectorAll('[data-file]').forEach((inp) =>
  inp.addEventListener('change', async () => {
    const f = inp.files?.[0];
    if (f) ta[inp.dataset.file].value = await f.text();
    inp.value = '';
  }),
);
document.querySelectorAll('[data-tab]').forEach((b) =>
  b.addEventListener('click', () => {
    document.querySelectorAll('[data-tab]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    $('#tab-changes').hidden = b.dataset.tab !== 'changes';
    $('#tab-side').hidden = b.dataset.tab !== 'side';
  }),
);

$('#compare').addEventListener('click', compare);
$('#swap').addEventListener('click', () => {
  [ta.left.value, ta.right.value] = [ta.right.value, ta.left.value];
  if (!$('#result').hidden) compare();
});
$('#sample').addEventListener('click', () => {
  ta.left.value = JSON.stringify(SAMPLE_LEFT, null, 2);
  ta.right.value = JSON.stringify(SAMPLE_RIGHT, null, 2);
  compare();
});
['#opt-order', '#opt-case', '#opt-sort'].forEach((s) =>
  $(s).addEventListener('change', () => !$('#result').hidden && compare()),
);
$('#filter').addEventListener('input', renderChanges);
$('#copy').addEventListener('click', async () => {
  await navigator.clipboard.writeText(JSON.stringify(lastDiff, null, 2));
  $('#copy').textContent = 'Copied ✓';
  setTimeout(() => ($('#copy').textContent = 'Copy changes as JSON'), 1500);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    compare();
  }
});
