import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v287 · banda superior siempre opaca y hit-testeable', () => {
  const ios = read('ios.css');
  const band = ios.match(/html\[data-standalone="1"\] #top-edge\{([^}]*)\}/);
  assert.ok(band, 'banda standalone presente');
  assert.match(band[1], /position:fixed;top:0;left:0;right:0/);
  assert.match(band[1], /height:max\(env\(safe-area-inset-top\),12px\)/);
  assert.match(band[1], /background:var\(--bg\)/);
  assert.match(band[1], /pointer-events:auto/);
  assert.match(band[1], /visibility:visible/);
  assert.match(band[1], /opacity:1/);
  assert.match(band[1], /transform:none/);
  assert.doesNotMatch(ios, /#top-edge\{[^}]*opacity:\.76/);
  assert.doesNotMatch(ios, /body\.nav-animating #top-edge/);
});

test('v287 · html y body comparten fondo opaco de página', () => {
  const ios = read('ios.css');
  assert.match(ios, /html,body\{[^}]*background:var\(--bg\)/);
});

test('v287 · sin black-translucent en runtime', () => {
  for (const f of ['index.html', 'theme-boot.js', 'app.js']) {
    assert.doesNotMatch(read(f), /content\s*=\s*['"]black-translucent|content="black-translucent"/, f);
  }
  assert.match(read('index.html'), /apple-mobile-web-app-status-bar-style" content="default"/);
});
