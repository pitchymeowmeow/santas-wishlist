const test = require('node:test');
const assert = require('node:assert');
const { randomDerangement, uniqueSecretNumbers } = require('../lib/derangement');
const v = require('../lib/validation');
const { isPrivateIp, extract } = require('../lib/preview');

test('derangement: valid for n = 2..60, never self-assigns, every receiver used once', () => {
  for (let n = 2; n <= 60; n++) {
    for (let k = 0; k < 100; k++) {
      const p = randomDerangement(n);
      assert.strictEqual(new Set(p).size, n);
      assert.ok(p.every((r, i) => r !== i && r >= 0 && r < n));
    }
  }
  assert.throws(() => randomDerangement(1));
});

test('derangement is not biased to a single outcome (n=3 yields both 3-cycles)', () => {
  const seen = new Set();
  for (let i = 0; i < 200; i++) seen.add(randomDerangement(3).join(','));
  assert.deepStrictEqual([...seen].sort(), ['1,2,0', '2,0,1']);
});

test('secret numbers are unique', () => {
  const n = uniqueSecretNumbers(500);
  assert.strictEqual(new Set(n).size, 500);
});

test('name validation + case-insensitive key', () => {
  assert.strictEqual(v.validateName('  JOHN   Doe ').key, v.validateName('john doe').key);
  assert.strictEqual(v.validateName('John   Doe').value, 'John Doe');
  assert.ok(v.validateName('John').error);
  assert.ok(v.validateName('J0hn D03').error);
  assert.ok(v.validateName('').error);
  assert.ok(v.validateName("Mary-Ann O'Neil Jr.").value);
});

test('gmail validation + normalisation', () => {
  assert.strictEqual(v.validateGmail('  John.Doe99@GMAIL.com ').value, 'john.doe99@gmail.com');
  assert.strictEqual(v.validateGmail('john.doe99@gmail.com').key, v.validateGmail('johndoe99@gmail.com').key);
  for (const bad of ['', 'a@gmail.com', 'john@yahoo.com', 'john..doe@gmail.com', 'john doe@gmail.com', 'johndoe@gmail.co']) assert.ok(v.validateGmail(bad).error, bad);
});

test('item validation: name required, max 3 links, url rules, dedupe', () => {
  assert.ok(v.validateItemInput({ name: '', links: [] }).error);
  assert.ok(v.validateItemInput({ name: 'x', links: Array(4).fill({ url: 'https://a.com/1' }).map((l, i) => ({ url: l.url + i })) }).error);
  assert.ok(v.validateItemInput({ name: 'x', links: [{ url: 'javascript:alert(1)' }] }).error);
  assert.strictEqual(v.validateItemInput({ name: 'x', links: [{ url: 'https://a.com/p' }, { url: 'https://a.com/p' }, { url: '' }] }).links.length, 1);
  assert.strictEqual(v.validateItemInput({ name: 'Headphones' }).links.length, 0);
});

test('SSRF guard rejects private addresses', () => {
  for (const ip of ['127.0.0.1', '10.0.0.5', '192.168.1.1', '172.16.0.1', '169.254.169.254', '::1', 'fd00::1', '::ffff:127.0.0.1']) assert.ok(isPrivateIp(ip), ip);
  for (const ip of ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111']) assert.ok(!isPrivateIp(ip), ip);
});

test('og:image extraction with relative URLs', () => {
  const html = `<html><head><meta property="og:image" content="/img/p.jpg?a=1&amp;b=2"><meta property="og:title" content="Nice"></head></html>`;
  assert.strictEqual(extract(html, 'https://shop.example.com/item/1').image, 'https://shop.example.com/img/p.jpg?a=1&b=2');
  assert.strictEqual(extract('<html></html>', 'https://x.com').image, null);
});
