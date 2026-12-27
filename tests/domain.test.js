import test from 'node:test';
import assert from 'node:assert/strict';
import { Post } from '../src/blog/domain/post.js';
import { NotFoundError, ValidationError } from '../src/shared/domain/errors.js';
import { clientNetwork } from '../src/identity/infrastructure/supabase-login-throttle.js';
import { renderMarkdown } from '../public/js/markdown.js';

const valid = { id: 'a', title: 'Hola', date: '2026-12-27', status: 'draft' };

test('Post normalitza títol i etiquetes', () => {
  const post = new Post({ ...valid, title: '  Hola   món ', tags: [' Docker', 'docker', ''] });
  assert.equal(post.title, 'Hola món');
  assert.deepEqual([...post.tags], ['docker']);
});

test('Post rebutja dades invàlides', () => {
  const invalid = [
    { title: '   ' }, { title: 'x'.repeat(121) }, { title: { a: 1 } }, { title: 'a\u0000b' }, { title: '\ud800' },
    { date: '2026-02-31' }, { date: '2026-2-1' }, { date: '0000-01-01' }, { date: undefined },
    { tags: 'docker' }, { tags: ['a,b'] }, { tags: Array(11).fill('x') },
    { status: undefined }, { status: 'public' }, { content: 'x'.repeat(100_001) },
  ];
  for (const change of invalid) {
    assert.throws(() => new Post({ ...valid, ...change }), ValidationError, JSON.stringify(change).slice(0, 60));
  }
});

test('els límits compten punts de codi, com Postgres', () => {
  assert.equal([...new Post({ ...valid, title: '🚀'.repeat(120) }).title].length, 120);
});

test('un id mal format no pot arribar a la consulta', () => {
  for (const id of ['', 'A', 'a&status=eq.draft', '../x', 'a'.repeat(65)]) {
    assert.throws(() => new Post({ ...valid, id }), NotFoundError);
  }
});

test('el límit de login agrupa les adreces IPv6 per /64', () => {
  assert.equal(clientNetwork('2001:db8:1:2:aaaa::1'), clientNetwork('2001:0db8:1:2:bbbb:0:0:9'));
  assert.notEqual(clientNetwork('2001:db8:1:2::1'), clientNetwork('2001:db8:1:3::1'));
  assert.equal(clientNetwork('203.0.113.7'), '203.0.113.7');
});

test('el Markdown no deixa passar HTML ni enllaços javascript:', () => {
  const html = renderMarkdown('<img src=x onerror=alert(1)> [a](javascript:alert(1)) [b](https://x.cat/"onclick="y)');
  assert.ok(!/<img|href="javascript|"onclick/.test(html), html);
});

test('el Markdown no formata dins del codi ni de les URL', () => {
  assert.equal(renderMarkdown('`a*b*c`'), '<p><code>a*b*c</code></p>');
  assert.match(renderMarkdown('[x](https://x.cat/*a*)'), /href="https:\/\/x\.cat\/\*a\*"/);
  assert.equal(renderMarkdown('**usa `x`**'), '<p><strong>usa <code>x</code></strong></p>');
});
