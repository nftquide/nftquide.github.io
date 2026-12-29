import { check, inspectLink } from './core.js';
const $ = (id) => document.getElementById(id);
const el = (t, text, cls) => { const e = document.createElement(t); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
const EXAMPLE = JSON.stringify({ name: 'Paper boat #7', description: 'A made-up token for trying the checker.', image: 'http://example.com/boat.png', decimals: '0', attributes: [{ trait_type: 'Paper', value: 'Blue' }, { trait_type: 'Folds', value: '12', display_type: 'number' }, { trait_type: 'Sail' }] }, null, 2);
const short = (v, n) => { const s = typeof v === 'string' ? v : v === undefined ? '' : JSON.stringify(v); return s.length > n ? s.slice(0, n) + '…' : s; };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
let shownImage = null;

function picture(d) {
  const src = typeof d?.image === 'string' ? d.image.trim() : '';
  if (src === shownImage) return; // keep a picture the visitor chose to load while other fields change
  shownImage = src;
  const frame = $('frame');
  if (!src) return frame.replaceChildren(el('p', d ? 'No image' : 'Preview'));
  const put = (url) => {
    const img = el('img'); img.alt = 'Image from the metadata'; img.referrerPolicy = 'no-referrer';
    img.onerror = () => { if (shownImage === src) frame.replaceChildren(el('p', 'The image could not be loaded. The link may be wrong, or the host may be slow or blocking this page.')); };
    img.src = url; frame.replaceChildren(img);
  };
  if (/^data:image\//i.test(src)) return put(src);
  const link = inspectLink(src);
  if (!link.url) return frame.replaceChildren(el('p', link.type === 'template' ? 'The image link needs a token ID, so it cannot be previewed.' : 'The image link cannot be opened.'));
  const b = el('button', `Load image from ${short(link.host, 60)}`); b.type = 'button'; b.onclick = () => put(link.url);
  frame.replaceChildren(b, el('p', 'Not loaded yet. That host will see your IP address.'));
}
function render() {
  const std = document.querySelector('[name=std]:checked').value, text = $('json').value;
  const { data, issues } = check(text, std);
  const n = (l) => issues.filter((i) => i.level === l).length;
  $('sum').textContent = !text.trim() ? 'Paste some metadata to check it' : n('error') + n('warning') ? `${plural(n('error'), 'error')}, ${plural(n('warning'), 'warning')}` : 'No problems found';
  const order = ['error', 'warning', 'ok'];
  $('issues').replaceChildren(...[...issues].sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level)).map((i) => {
    const li = el('li', null, i.level), p = el('p');
    p.append(el('b', { error: 'Error', warning: 'Warning', ok: 'Good' }[i.level]), ' ', el('code', i.field)); li.append(p, el('p', i.message)); return li;
  }));
  $('pname').textContent = data ? short(data.name, 200) || 'Untitled' : 'Title';
  $('pdesc').textContent = data ? short(data.description, 1500) : 'The description goes here.';
  const list = Array.isArray(data?.attributes) ? data.attributes : [];
  $('pattr').replaceChildren(...list.slice(0, 60).filter((a) => a && typeof a === 'object').flatMap((a) => {
    let v = short(a.value, 120);
    if (a.display_type === 'date' && typeof a.value === 'number') { const t = new Date(a.value * 1000); if (!isNaN(t)) v = t.toISOString().slice(0, 10); }
    return [el('dt', short(a.trait_type, 80) || 'No label'), el('dd', v || 'No value')];
  }));
  picture(data);
}
let timer; $('json').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(render, 120); });
for (const r of document.querySelectorAll('[name=std]')) r.addEventListener('change', render);
$('ex').onclick = () => { $('json').value = EXAMPLE; render(); };
$('clear').onclick = () => { $('json').value = ''; render(); $('json').focus(); };
$('tidy').onclick = () => { try { $('json').value = JSON.stringify(JSON.parse($('json').value), null, 2); } catch { /* the error is already listed */ } render(); };
$('json').value = EXAMPLE; render();
