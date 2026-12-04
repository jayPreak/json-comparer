import { diffJson, lineDiff, sortKeysDeep } from './diff.js';

const $ = (s) => document.querySelector(s);
const ta = { left: $('#left'), right: $('#right') };
const statusEl = { left: $('#left-status'), right: $('#right-status') };
const LOADING_THRESHOLD = 150_000; // chars; below this the diff is instant
let lastDiff = [];
let hasResult = false;

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
document.querySelectorAll('.kbd-mod').forEach((el) => (el.textContent = isMac ? '⌘' : 'Ctrl'));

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

/* ---------- parsing + live status ---------- */
function describeError(raw, e) {
  let msg = e.message.replace(/^JSON\.parse: /, '');
  const m = /position (\d+)/.exec(msg);
  if (m && !/line \d+/i.test(msg)) {
    const pos = Number(m[1]);
    const before = raw.slice(0, pos);
    msg += ` (line ${before.split('\n').length}, column ${pos - before.lastIndexOf('\n')})`;
  }
  return msg;
}

function parse(side, { requireValue = true } = {}) {
  const raw = ta[side].value.trim();
  const st = statusEl[side];
  if (!raw) {
    st.className = requireValue ? 'status bad' : 'status';
    st.textContent = requireValue ? 'Paste a JSON document here first.' : '';
    ta[side].setAttribute('aria-invalid', String(requireValue));
    return { ok: false };
  }
  try {
    const value = JSON.parse(raw);
    const lines = raw.split('\n').length;
    st.className = 'status ok';
    st.textContent = `Valid JSON, ${lines} line${lines === 1 ? '' : 's'}`;
    ta[side].setAttribute('aria-invalid', 'false');
    return { ok: true, value };
  } catch (e) {
    st.className = 'status bad';
    st.textContent = describeError(raw, e);
    ta[side].setAttribute('aria-invalid', 'true');
    return { ok: false };
  }
}

const timers = {};
Object.keys(ta).forEach((side) =>
  ta[side].addEventListener('input', () => {
    clearTimeout(timers[side]);
    timers[side] = setTimeout(() => parse(side, { requireValue: false }), 250);
  }),
);

/* ---------- rendering ---------- */
const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const short = (v) => {
  if (v === undefined) return '';
  const s = JSON.stringify(v);
  return s.length > 160 ? s.slice(0, 157) + '...' : s;
};
const LABEL = { added: 'Added', removed: 'Removed', changed: 'Changed', type: 'Type changed' };

function show(state) {
  $('#state-empty').hidden = state !== 'empty';
  $('#state-loading').hidden = state !== 'loading';
  const done = $('#state-done');
  done.hidden = state !== 'done';
  if (state === 'done') {
    done.classList.remove('reveal');
    void done.offsetWidth; // restart the entry animation
    done.classList.add('reveal');
  }
}

function renderSummary() {
  const n = lastDiff.length;
  const count = (t) => lastDiff.filter((d) => d.type === t).length;
  const stat = (t, label) => {
    const c = count(t);
    return `<div class="stat ${t}${c ? '' : ' zero'}"><b>${c}</b><span>${label}</span></div>`;
  };
  $('#summary').innerHTML = n
    ? `<p class="total">${n} difference${n === 1 ? '' : 's'}<small>between A and B</small></p>
       ${stat('added', 'Added')}${stat('removed', 'Removed')}${stat('changed', 'Changed')}${stat('type', 'Type changed')}`
    : `<p class="total equal">No differences<small>A and B are equal with the current options.</small></p>`;
}

function renderChanges() {
  const q = $('#filter').value.trim().toLowerCase();
  const rows = lastDiff.filter((d) => !q || d.path.toLowerCase().includes(q));
  if (!rows.length) {
    $('#changes-body').innerHTML = lastDiff.length
      ? `<tr><td colspan="4" class="none"><strong>No paths match "${esc(q)}".</strong>Try a shorter filter or clear it.</td></tr>`
      : `<tr><td colspan="4" class="none"><strong>Nothing to list.</strong>Every path and value matches.</td></tr>`;
    return;
  }
  $('#changes-body').innerHTML = rows
    .map((d) => {
      const lCls = d.type === 'added' ? 'blank' : 'del';
      const rCls = d.type === 'removed' ? 'blank' : 'add';
      return `<tr><td><span class="mark ${d.type}">${LABEL[d.type]}</span></td>
        <td class="path"><code>${esc(d.path)}</code></td>
        <td class="val ${lCls}" data-label="A"><code>${esc(short(d.left))}</code></td>
        <td class="val ${rCls}" data-label="B"><code>${esc(short(d.right))}</code></td></tr>`;
    })
    .join('');
}

function renderSide(a, b) {
  const prep = (v) => JSON.stringify($('#opt-sort').checked ? sortKeysDeep(v) : v, null, 2).split('\n');
  const al = prep(a);
  const bl = prep(b);
  if (al.length * bl.length > 25_000_000) {
    $('#side-body').innerHTML =
      '<tr><td class="none"><strong>Too large for the side view.</strong>Use the Changes tab for documents this size.</td></tr>';
    return;
  }
  $('#side-body').innerHTML = lineDiff(al, bl)
    .map((r) => {
      const lk = r.kind === 'add' ? 'empty' : r.kind === 'same' ? '' : 'del';
      const rk = r.kind === 'del' ? 'empty' : r.kind === 'same' ? '' : 'add';
      return `<tr><td class="ln">${r.ln ?? ''}</td><td class="code ${lk}">${r.l == null ? '' : esc(r.l)}</td><td class="ln">${r.rn ?? ''}</td><td class="code ${rk}">${r.r == null ? '' : esc(r.r)}</td></tr>`;
    })
    .join('');
}

/* ---------- compare ---------- */
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

async function compare() {
  const L = parse('left');
  const R = parse('right');
  if (!L.ok || !R.ok) {
    (L.ok ? ta.right : ta.left).focus();
    return;
  }
  const btn = $('#compare');
  const big = ta.left.value.length + ta.right.value.length > LOADING_THRESHOLD;
  btn.setAttribute('aria-busy', 'true');
  if (big) {
    show('loading');
    await nextFrame();
  }
  lastDiff = diffJson(L.value, R.value, {
    ignoreArrayOrder: $('#opt-order').checked,
    ignoreCase: $('#opt-case').checked,
  });
  renderSummary();
  renderChanges();
  renderSide(L.value, R.value);
  hasResult = true;
  show('done');
  btn.removeAttribute('aria-busy');
}

function format(side) {
  const r = parse(side);
  if (r.ok) ta[side].value = JSON.stringify(r.value, null, 2);
}

/* ---------- wiring ---------- */
document.querySelectorAll('[data-fmt]').forEach((b) => b.addEventListener('click', () => format(b.dataset.fmt)));
document.querySelectorAll('[data-clear]').forEach((b) =>
  b.addEventListener('click', () => {
    const side = b.dataset.clear;
    const previous = ta[side].value;
    if (!previous) return ta[side].focus();
    ta[side].value = '';
    ta[side].setAttribute('aria-invalid', 'false');
    const st = statusEl[side];
    st.className = 'status';
    st.innerHTML = 'Cleared.<button class="undo" type="button">Undo</button>';
    st.querySelector('.undo').addEventListener('click', () => {
      ta[side].value = previous;
      parse(side, { requireValue: false });
      ta[side].focus();
    });
    ta[side].focus();
  }),
);
document.querySelectorAll('[data-file]').forEach((inp) =>
  inp.addEventListener('change', async () => {
    const f = inp.files?.[0];
    if (!f) return;
    const side = inp.dataset.file;
    const label = inp.parentElement.querySelector('.file-label');
    label.textContent = 'Reading';
    statusEl[side].className = 'status';
    statusEl[side].textContent = `Reading ${f.name}...`;
    ta[side].value = await f.text();
    label.textContent = 'Open';
    inp.value = '';
    parse(side);
  }),
);

const tabs = [...document.querySelectorAll('[role="tab"]')];
function selectTab(btn, focus = false) {
  tabs.forEach((t) => {
    const on = t === btn;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    const panel = document.getElementById(t.getAttribute('aria-controls'));
    panel.hidden = !on;
    if (on) {
      panel.classList.remove('reveal');
      void panel.offsetWidth;
      panel.classList.add('reveal');
    }
  });
  $('#changes-tools').hidden = btn.id !== 'tab-btn-changes';
  if (focus) btn.focus();
}
tabs.forEach((t, i) => {
  t.addEventListener('click', () => selectTab(t));
  t.addEventListener('keydown', (e) => {
    const dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (dir) selectTab(tabs[(i + dir + tabs.length) % tabs.length], true);
  });
});

$('#compare').addEventListener('click', compare);
$('#start').addEventListener('click', () => ta.left.focus());
$('#swap').addEventListener('click', () => {
  [ta.left.value, ta.right.value] = [ta.right.value, ta.left.value];
  [statusEl.left.textContent, statusEl.right.textContent] = [statusEl.right.textContent, statusEl.left.textContent];
  [statusEl.left.className, statusEl.right.className] = [statusEl.right.className, statusEl.left.className];
  if (hasResult) compare();
});
$('#sample').addEventListener('click', () => {
  ta.left.value = JSON.stringify(SAMPLE_LEFT, null, 2);
  ta.right.value = JSON.stringify(SAMPLE_RIGHT, null, 2);
  compare();
});
['#opt-order', '#opt-case', '#opt-sort'].forEach((s) => $(s).addEventListener('change', () => hasResult && compare()));
$('#filter').addEventListener('input', renderChanges);
$('#copy').addEventListener('click', async () => {
  const label = $('#copy span');
  try {
    await navigator.clipboard.writeText(JSON.stringify(lastDiff, null, 2));
    label.textContent = 'Copied';
  } catch {
    label.textContent = 'Copy failed';
  }
  setTimeout(() => (label.textContent = 'Copy as JSON'), 1600);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    compare();
  }
});
