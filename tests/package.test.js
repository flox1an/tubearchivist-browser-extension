import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

const read = path => fs.readFileSync(new URL(`../extension/${path}`, import.meta.url), 'utf8');
const chromeManifest = JSON.parse(read('manifest-chrome.json'));
const firefoxManifest = JSON.parse(read('manifest-firefox.json'));

test('manifests only differ where the browsers do', () => {
  assert.deepEqual(chromeManifest.background, { service_worker: 'background.js' });
  // Firefox does not support service workers for extensions
  assert.deepEqual(firefoxManifest.background, { scripts: ['background.js'] });
  for (const key of ['version', 'permissions', 'host_permissions', 'content_scripts', 'icons']) {
    assert.deepEqual(firefoxManifest[key], chromeManifest[key], key);
  }
});

test('all locales have the same keys', () => {
  const keys = locale => Object.keys(JSON.parse(read(`_locales/${locale}/messages.json`))).sort();
  assert.deepEqual(keys('de'), keys('en'));
});
