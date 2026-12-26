import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v277 · segmentado real (.segmented) sin partir Oscuro/Sistema a texto grande', () => {
  const css = src('ios.css');
  assert.match(css, /\.segmented button\{[^}]*white-space:nowrap/);
  assert.match(css, /\.set-seg-inline \.segmented:has\(>button:nth-of-type\(3\)\)\{width:min\(248px,68vw\)/);
  assert.doesNotMatch(css, /\.seg button\{white-space:nowrap/);
});
