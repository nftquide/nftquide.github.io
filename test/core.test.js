import test from 'node:test';
import assert from 'node:assert/strict';
import { check, inspectLink, looksLikeCid, MAX_CHARS } from '../core.js';
const CID = 'QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG';
const V1 = 'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi';
const good = { name: 'A', description: 'B', image: `ipfs://${CID}/1.png` };
const run = (o, s) => check(JSON.stringify(o), s).issues;
const has = (iss, level, field, re = /./) => assert.ok(iss.some((i) => i.level === level && i.field === field && re.test(i.message)), JSON.stringify(iss));
const bad = (iss) => iss.filter((i) => i.level !== 'ok');

test('clean metadata has no problems', () => {
  assert.deepEqual(bad(run(good)), []);
  assert.deepEqual(bad(run({ ...good, decimals: 0, properties: {} }, '1155')), []);
});
test('missing and mistyped basics', () => {
  has(run({}), 'error', 'name', /Missing/); has(run({}), 'error', 'image'); has(run({}), 'warning', 'description');
  has(run({}, '1155'), 'warning', 'image');
  has(run({ ...good, name: 5 }), 'error', 'name', /a number/); has(run({ ...good, name: ' ' }), 'error', 'name', /Empty/);
  has(run({ ...good, image: null }), 'error', 'image', /null/); has(run({ name: 'a', image_data: '<svg/>' }), 'warning', 'image', /image_data/);
});
test('unusable input', () => {
  assert.deepEqual(check('  ').issues, []);
  assert.match(check('{"a":1,}').issues[0].message, /comma before a closing/);
  assert.match(check('{\n"a": x}').issues[0].message, /not valid JSON/);
  assert.match(check('{“a”:1}').issues[0].message, /curly/);
  for (const t of ['[]', '3', 'null', '"x"']) assert.equal(check(t).data, null);
  assert.match(check(' '.repeat(MAX_CHARS) + '{}').issues[0].message, /1 million/);
  assert.match(run({ title: 'Asset Metadata', type: 'object', properties: { name: {} } })[0].message, /schema/);
});
test('links', () => {
  assert.ok(looksLikeCid(CID)); assert.ok(looksLikeCid(V1)); assert.ok(!looksLikeCid('hello'));
  assert.equal(inspectLink(`ipfs://${V1}/a b.png`).level, 'ok');
  assert.equal(inspectLink(`ipfs://${CID}`).url, `https://ipfs.io/ipfs/${CID}`);
  assert.match(inspectLink(`ipfs://ipfs/${CID}`).message, /repeats/);
  assert.equal(inspectLink('ipfs://mypicture.png').level, 'error');
  assert.match(inspectLink(`https://gateway.example/ipfs/${CID}/1.png`).message, new RegExp(`ipfs://${CID}/1.png`));
  assert.match(inspectLink('http://example.com/a.png').message, /not encrypted/);
  assert.equal(inspectLink('https://example.com/a.png').level, 'warning');
  assert.match(inspectLink(CID).message, /bare/);
  for (const x of ['javascript:alert(1)', 'images/1.png', '', 'https://', 'file:///a']) { const r = inspectLink(x); assert.equal(r.level, 'error', x); assert.equal(r.url, null, x); }
  assert.equal(inspectLink('data:image/png;base64,AA').level, 'ok');
});
test('{id} depends on the standard', () => {
  has(run({ ...good, image: 'ipfs://x/{id}.png' }, '721'), 'error', 'image', /\{id\}/);
  has(run({ ...good, image: 'ipfs://x/{id}.png' }, '1155'), 'ok', 'image');
});
test('decimals', () => {
  has(run({ ...good, decimals: 18 }, '721'), 'warning', 'decimals');
  for (const d of ['18', 1.5, -1, null]) has(run({ ...good, decimals: d }, '1155'), 'error', 'decimals');
  has(run({ ...good, decimals: 40 }, '1155'), 'warning', 'decimals');
});
test('attributes', () => {
  const at = (a) => run({ ...good, attributes: a });
  assert.deepEqual(bad(at([{ trait_type: 'Hat', value: 'Red' }, { trait_type: 'Level', value: 3, max_value: 5, display_type: 'number' }])), []);
  has(at({ Hat: 'Red' }), 'error', 'attributes', /list/);
  has(at(['x']), 'error', 'attributes[0]'); has(at([null]), 'error', 'attributes[0]', /null/);
  has(at([{ trait_type: 'a' }]), 'error', 'attributes[0]', /No value/); has(at([{ value: 1 }]), 'warning', 'attributes[0]');
  has(at([{ trait_type: 'a', value: {} }]), 'error', 'attributes[0]');
  has(at([{ trait_type: 'a', value: 1 }, { trait_type: 'a', value: 2 }]), 'warning', 'attributes[1]', /more than once/);
  has(at([{ trait_type: 'a', value: '5', display_type: 'number' }]), 'error', 'attributes[0]', /without quotes/);
  has(at([{ trait_type: 'a', value: 1700000000000, display_type: 'date' }]), 'warning', 'attributes[0]', /milliseconds/);
  has(at([{ trait_type: 'a', value: 9, max_value: 5 }]), 'warning', 'attributes[0]', /higher/);
  assert.ok(at(Array(5000).fill(1)).length < 110);
});
test('localization', () => {
  has(run({ ...good, localization: { uri: 'ipfs://x/a.json', default: 'en', locales: [] } }, '1155'), 'error', 'localization', /\{locale\}/);
});
