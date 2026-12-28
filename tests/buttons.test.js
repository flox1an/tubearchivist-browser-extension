import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { setupPage, settle } from './helpers/dom.js';

// German labels, state handling must not depend on the English texts
const { chrome, sent } = setupPage({
  messages: { subscribe: 'Abonnieren', unsubscribe: 'Deabonnieren', success: 'Erfolgreich' },
});
const { videoExistsCache } = await import('../src/content-script/api.js');
const { buildChannelSubButton, createRoundedDownloadButton } =
  await import('../src/content-script/button-factory.js');

beforeEach(() => {
  sent.length = 0;
  videoExistsCache.clear();
  window.open = () => assert.fail('must not open a tab');
});

test('download button shows queued after a click, and does not link anywhere', async () => {
  chrome.runtime.respond = ({ type }) => (type === 'videoExists' ? false : { task_id: '1' });
  const button = createRoundedDownloadButton('abc');
  await settle();
  assert.equal(button.dataset.taState, 'download');
  button.click();
  await settle();
  assert.deepEqual(sent.at(-1), { type: 'download', url: 'abc' });
  assert.equal(button.dataset.taState, 'queued');
  assert.equal(button.dataset.openUrl, undefined);
  assert.equal(videoExistsCache.has('abc'), false);
});

test('archived video opens in TA', async () => {
  chrome.runtime.respond = () => 'http://ta.local/video/abc/';
  const button = createRoundedDownloadButton('abc');
  await settle();
  let opened;
  window.open = url => (opened = url);
  button.click();
  assert.equal(opened, 'http://ta.local/video/abc/');
  assert.equal(sent.length, 1);
});

test('failed download is marked as error', async () => {
  chrome.runtime.respond = ({ type }) => {
    if (type === 'videoExists') return false;
    throw new Error('Invalid token.');
  };
  const button = createRoundedDownloadButton('abc');
  await settle();
  button.click();
  await settle();
  assert.equal(button.dataset.taState, 'error');
});

test('subscribe button toggles with localized labels', async t => {
  chrome.runtime.respond = ({ type }) => (type === 'getChannel' ? false : {});
  const button = buildChannelSubButton('@name');
  await settle();
  assert.equal(button.textContent, 'Abonnieren');

  t.mock.timers.enable({ apis: ['setTimeout'] });
  button.click();
  await settle();
  assert.deepEqual(sent.at(-1), { type: 'subscribe', url: '@name' });
  assert.equal(button.textContent, 'Erfolgreich');
  button.click();
  assert.equal(sent.filter(({ type }) => type === 'subscribe').length, 1);
  t.mock.timers.tick(2000);
  assert.equal(button.textContent, 'Deabonnieren');
  button.click();
  await settle();
  assert.deepEqual(sent.at(-1), { type: 'unsubscribe', url: '@name' });
});

test('subscribe button does nothing when the lookup failed', async () => {
  chrome.runtime.respond = () => {
    throw new Error('Could not connect to server');
  };
  const button = buildChannelSubButton('@name');
  await settle();
  button.click();
  await settle();
  assert.equal(button.dataset.taState, 'error');
  assert.equal(sent.length, 1);
});
