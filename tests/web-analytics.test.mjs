import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const source = readFileSync(new URL('../public/web-analytics.js', import.meta.url), 'utf8');

function load(raw = 'https://gymquest-woad.vercel.app/download/?utm_source=reddit#preview', privacy = {}, optOut = false) {
  const location = new URL(raw);
  const window = {};
  const scripts = [];
  const document = {
    querySelector() { return null; },
    createElement() { return {}; },
    head: { appendChild(script) { scripts.push(script); } },
  };
  const localStorage = { getItem: () => optOut ? '1' : null };
  vm.runInNewContext(source, { URL, location, window, document, navigator: privacy, localStorage });
  return { scripts, filter: window.vaq?.[0]?.[1] };
}

test('only production web routes load the first-party script', () => {
  assert.equal(load().scripts[0].src, '/_vercel/insights/script.js');
  for (const url of [
    'http://localhost:5173/',
    'https://some-preview.vercel.app/',
    'https://gymquest-woad.vercel.app/mobile.html',
    'https://gymquest-woad.vercel.app/other',
    'file:///GymQuest.html',
  ]) assert.equal(load(url).scripts.length, 0, url);
});
test('allow only canonical anonymous page views; strip query and fragment; count once per document', () => {
  const { filter } = load();
  assert.equal(filter({ type: 'event', url: 'https://gymquest-woad.vercel.app/' }), null);
  assert.equal(filter({ type: 'pageview', url: 'https://gymquest-woad.vercel.app/private' }), null);
  assert.equal(filter({ type: 'pageview', url: 'https://other.example/' }), null);
  assert.equal(filter({ type: 'pageview', url: 'https://gymquest-woad.vercel.app/#access_token=fixture' }), null);
  assert.equal(filter({ type: 'pageview', url: 'https://gymquest-woad.vercel.app/download?user=fixture#chat/fixture' }).url, 'https://gymquest-woad.vercel.app/download/');
  assert.equal(filter({ type: 'pageview', url: 'https://gymquest-woad.vercel.app/download/' }), null);
  assert.equal(load('https://gymquest-woad.vercel.app/#chat/fixture').filter({type:'pageview',url:'https://gymquest-woad.vercel.app/#chat/fixture'}).url,'https://gymquest-woad.vercel.app/');
});
test('respect browser privacy preferences and auth callbacks before any script load', () => {
  assert.equal(load(undefined, {globalPrivacyControl:true}).scripts.length,0);
  assert.equal(load(undefined, {doNotTrack:'1'}).scripts.length,0);
  assert.equal(load(undefined, {}, true).scripts.length,0);
  assert.equal(load('https://gymquest-woad.vercel.app/?code=fixture').scripts.length,0);
});
