import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffJson, lineDiff, sortKeysDeep } from '../diff.js';

test('identical → no diffs', () => {
  assert.deepEqual(diffJson({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 }), []);
});

test('added / removed / changed / type', () => {
  const d = diffJson({ a: 1, b: 2, c: 'x', d: [1] }, { a: 1, b: 3, c: 5, e: true, d: [1, 2] });
  const by = Object.fromEntries(d.map((x) => [x.path, x.type]));
  assert.deepEqual(by, { b: 'changed', c: 'type', 'd[1]': 'added', e: 'added' });
  assert.equal(diffJson({ z: 1 }, {})[0].type, 'removed');
});

test('weird keys quoted in path', () => {
  assert.equal(diffJson({ 'a b': 1 }, { 'a b': 2 })[0].path, '["a b"]');
  assert.equal(diffJson({ x: { y: [0, { z: 1 }] } }, { x: { y: [0, { z: 2 }] } })[0].path, 'x.y[1].z');
});

test('ignoreArrayOrder', () => {
  assert.equal(diffJson([1, 2, 3], [3, 1, 2]).length, 3);
  assert.deepEqual(diffJson([1, { a: 1, b: 2 }], [{ b: 2, a: 1 }, 1], { ignoreArrayOrder: true }), []);
  const d = diffJson([1, 2], [2, 3], { ignoreArrayOrder: true });
  assert.deepEqual(d.map((x) => x.type).sort(), ['added', 'removed']);
});

test('ignoreCase', () => {
  assert.deepEqual(diffJson({ a: 'Foo' }, { a: 'foo' }, { ignoreCase: true }), []);
});

test('root primitives', () => {
  assert.equal(diffJson(1, 2)[0].path, '(root)');
});

test('sortKeysDeep + lineDiff', () => {
  assert.deepEqual(Object.keys(sortKeysDeep({ b: 1, a: { d: 1, c: 2 } })), ['a', 'b']);
  const rows = lineDiff(['a', 'b', 'c'], ['a', 'x', 'c', 'd']);
  assert.deepEqual(rows.map((r) => r.kind), ['same', 'mod', 'same', 'add']);
});
