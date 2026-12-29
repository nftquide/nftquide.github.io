export const MAX_CHARS = 1_000_000;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const kind = (v) => v === null ? 'null' : Array.isArray(v) ? 'a list' : typeof v === 'object' ? 'an object' : `a ${typeof v}`;
const DISPLAY = ['number', 'boost_number', 'boost_percentage', 'date'];

/** Rough shape check of an IPFS content ID. It does not decode or look up the ID. */
export const looksLikeCid = (s) => /^Qm[1-9A-HJ-NP-Za-km-z]{44}$/.test(s) || /^b[a-z2-7]{58,}$/.test(s) || /^k[a-z0-9]{40,}$/.test(s);

/** Describe a link: { type, url (what a browser could load, or null), host, level, message } */
export function inspectLink(value) {
  const s = value.trim();
  const out = (type, level, message, url = null) => {
    let host = null;
    if (url) { try { host = new URL(url).host; } catch { url = null; } }
    return { type, level, message, url, host };
  };
  if (!s) return out('empty', 'error', 'is empty.');
  if (/\{id\}/.test(s)) return out('template', 'template', 'contains {id}.');
  const scheme = s.match(/^([a-z][a-z0-9+.-]*):/i)?.[1].toLowerCase();
  if (scheme === 'ipfs') {
    let path = s.replace(/^ipfs:(\/\/)?/i, '');
    const doubled = /^ipfs\//i.test(path);
    if (doubled) path = path.slice(5);
    const cid = path.split(/[/?#]/)[0];
    if (!looksLikeCid(cid)) return out('ipfs', 'error', `has "${cid.slice(0, 60)}" where an IPFS content ID should be. IDs usually start with Qm or baf.`);
    const url = 'https://ipfs.io/ipfs/' + path;
    if (doubled) return out('ipfs', 'warning', 'repeats ipfs in the path. Write ipfs://CID, not ipfs://ipfs/CID.', url);
    if (!/^ipfs:\/\//i.test(s)) return out('ipfs', 'warning', 'should have two slashes: ipfs://CID.', url);
    return out('ipfs', 'ok', 'uses ipfs:// with a content ID.', url);
  }
  if (scheme === 'ar') {
    const id = s.replace(/^ar:(\/\/)?/i, '');
    return id ? out('arweave', 'ok', 'uses an Arweave link.', 'https://arweave.net/' + id) : out('arweave', 'error', 'has no ID after ar://.');
  }
  if (scheme === 'data') return /^data:[^,]*,/i.test(s) ? out('data', 'ok', 'is stored inside the metadata itself.') : out('data', 'error', 'is a data link with no comma, so it holds no content.');
  if (scheme === 'http' || scheme === 'https') {
    let u; try { u = new URL(s); } catch { return out(scheme, 'error', 'is not a valid web address.'); }
    const gate = u.pathname.match(/^\/ipfs\/([^/]+)(\/.*)?$/);
    if (gate && looksLikeCid(gate[1])) return out('gateway', 'warning', `depends on the gateway ${u.host}. Use ipfs://${gate[1]}${gate[2] ?? ''} so any gateway can serve it.`, u.href);
    if (scheme === 'http') return out('http', 'warning', 'uses http, which is not encrypted. Many sites block it. Use https or ipfs.', u.href);
    return out('https', 'warning', 'is on a normal web server, so the owner can change or remove it. Use ipfs:// or ar:// if it should stay the same.', u.href);
  }
  if (scheme) return out('other', 'error', `uses "${scheme}:", which wallets and marketplaces are unlikely to open.`);
  if (looksLikeCid(s.split('/')[0])) return out('bare', 'error', `is a bare IPFS ID. Write ipfs://${s.slice(0, 80)}`);
  return out('relative', 'error', 'is not a full link. Start it with ipfs://, ar:// or https://.');
}

function jsonError(text, e) {
  let at = Number(e.message.match(/position (\d+)/)?.[1] ?? NaN), where = '';
  if (Number.isFinite(at)) {
    const before = text.slice(0, at).split('\n');
    where = ` near line ${before.length}, column ${before.at(-1).length + 1}`;
  }
  let hint = 'Check for a missing comma, quote or bracket.';
  if (/[“”]/.test(text)) hint = 'It contains curly quotes. JSON needs straight quotes.';
  else if (/,\s*[}\]]/.test(text)) hint = 'There may be a comma before a closing bracket. JSON does not allow that.';
  else if (/^\s*(\/\/|\/\*)/m.test(text)) hint = 'It may contain a comment. JSON does not allow comments.';
  return `This is not valid JSON${where}. ${hint}`;
}

export function check(text, standard = '721') {
  const issues = [];
  const add = (level, field, message) => issues.push({ level, field, message });
  const fail = (message) => ({ data: null, issues: [{ level: 'error', field: 'JSON', message }] });
  if (!text.trim()) return { data: null, issues: [] };
  if (text.length > MAX_CHARS) return fail('That is over 1 million characters. Check one token at a time, and keep images out of the JSON.');
  let d;
  try { d = JSON.parse(text.replace(/^\uFEFF/, '')); } catch (e) { return fail(jsonError(text, e)); }
  if (Array.isArray(d)) return fail('This is a list. Metadata for one token is a single object, so check the entries one by one.');
  if (!isObj(d)) return fail(`Metadata must be an object in curly brackets. This is ${kind(d)}.`);
  if (d.type === 'object' && isObj(d.properties) && d.name === undefined) return fail('This looks like the JSON schema from the standard, not metadata for a token. Metadata looks like {"name": "…", "image": "…"}.');

  const text1 = (key, level, why) => {
    if (d[key] === undefined) return level && add(level, key, `Missing. ${why}`);
    if (typeof d[key] !== 'string') return add('error', key, `Should be text, but it is ${kind(d[key])}.`);
    if (!d[key].trim()) return add(level || 'warning', key, 'Empty.');
  };
  text1('name', 'error', 'Apps have nothing to show as a title.');
  text1('description', 'warning', 'Most apps show it under the title.');

  const link = (key, soft) => {
    if (typeof d[key] !== 'string') return add('error', key, `Should be a link in text, but it is ${kind(d[key])}.`);
    const r = inspectLink(d[key]);
    if (r.type === 'template') return standard === '1155' ? add('ok', key, 'Contains {id}, which ERC-1155 apps replace with the token ID as 64 lowercase hex digits.') : add('error', key, 'Contains {id}. Only ERC-1155 apps replace that, so use the full link.');
    if (soft && r.type === 'https') return;
    const m = r.message;
    add(r.level, key, 'The link ' + m);
  };
  if (d.image === undefined) {
    const alt = ['image_data', 'image_url'].find((k) => d[k] !== undefined);
    if (alt) add('warning', 'image', `Missing. There is an ${alt}, which only some apps read.`);
    else add(standard === '1155' ? 'warning' : 'error', 'image', 'Missing. Apps have no picture to show.');
  } else link('image');
  if (d.animation_url !== undefined) link('animation_url');
  if (d.external_url !== undefined) link('external_url', true);
  if (d.background_color !== undefined && !(typeof d.background_color === 'string' && /^[0-9a-f]{6}$/i.test(d.background_color))) add('warning', 'background_color', 'Marketplaces that read this expect six hex digits with no #, such as F4F4F4.');

  if (d.decimals !== undefined) {
    if (standard === '721') add('warning', 'decimals', 'ERC-721 tokens cannot be split, so this has no effect. It belongs to ERC-1155.');
    else if (!Number.isInteger(d.decimals) || d.decimals < 0) add('error', 'decimals', `Must be a whole number of zero or more, without quotes. It is ${typeof d.decimals === 'string' ? `the text "${d.decimals.slice(0, 20)}"` : JSON.stringify(d.decimals)?.slice(0, 40)}.`);
    else if (d.decimals > 18) add('warning', 'decimals', `${d.decimals} is unusually high. 18 or fewer is typical.`);
  }
  if (standard === '1155' && d.properties !== undefined && !isObj(d.properties)) add('error', 'properties', `Should be an object, but it is ${kind(d.properties)}.`);
  if (standard === '1155' && d.localization !== undefined) {
    const l = d.localization;
    if (!isObj(l) || typeof l.uri !== 'string' || typeof l.default !== 'string' || !Array.isArray(l.locales)) add('error', 'localization', 'Needs uri (text), default (text) and locales (a list).');
    else if (!l.uri.includes('{locale}')) add('error', 'localization', 'The uri must contain {locale}.');
  }
  if (d.attributes !== undefined) attributes(d.attributes, add);
  return { data: d, issues };
}

function attributes(list, add) {
  if (!Array.isArray(list)) return add('error', 'attributes', `Should be a list in square brackets, but it is ${kind(list)}.`);
  const seen = new Set();
  let shown = 0;
  list.forEach((a, i) => {
    const say = (level, m) => { if (++shown <= 100) add(level, `attributes[${i}]`, m); };
    if (!isObj(a)) return say('error', `Should be an object with trait_type and value, but it is ${kind(a)}.`);
    if (a.trait_type === undefined) say('warning', 'No trait_type, so apps show the value without a label.');
    else if (typeof a.trait_type !== 'string') say('error', `trait_type should be text, but it is ${kind(a.trait_type)}.`);
    else if (seen.has(a.trait_type)) say('warning', `The trait "${a.trait_type.slice(0, 60)}" appears more than once. Some apps keep only one.`);
    else seen.add(a.trait_type);
    if (a.value === undefined) say('error', 'No value.');
    else if (a.value === null || typeof a.value === 'object') say('error', `value should be text or a number, but it is ${kind(a.value)}.`);
    else if (a.value === '') say('warning', 'The value is empty.');
    if (a.display_type !== undefined) {
      if (!DISPLAY.includes(a.display_type)) say('warning', `display_type ${JSON.stringify(a.display_type)?.slice(0, 40)} is not one of the common ones: ${DISPLAY.join(', ')}.`);
      else if (typeof a.value === 'string') say('error', `display_type ${a.display_type} needs a number, without quotes.`);
      else if (a.display_type === 'date' && a.value > 1e11) say('warning', 'The date looks like milliseconds. It should be in seconds since 1970.');
    }
    if (a.max_value !== undefined) {
      if (typeof a.max_value !== 'number') say('error', 'max_value should be a number.');
      else if (typeof a.value === 'number' && a.value > a.max_value) say('warning', 'The value is higher than max_value.');
    }
  });
  if (shown > 100) add('warning', 'attributes', `${shown - 100} more attribute problems are not listed.`);
}
