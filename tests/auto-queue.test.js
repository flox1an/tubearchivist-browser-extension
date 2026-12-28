import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setupPage } from './helpers/dom.js';

const { chrome, sent } = setupPage();
const { isLikeButton } = await import('../src/content-script/like-tracker.js');
const { getWatchAutoQueueTargetSeconds, maybeAutoQueueVideo } =
  await import('../src/content-script/watch-progress.js');

for (const [html, expected] of [
  ['<button aria-label="like this video along with 5 others"></button>', true],
  ['<button aria-label="Mag ich"></button>', true],
  ['<button aria-label="Dislike this video"></button>', false],
  ['<button aria-label="Mag ich nicht"></button>', false],
  ['<dislike-button-view-model><button title="like"></button></dislike-button-view-model>', false],
  ['<ytd-comments><button aria-label="Like this comment"></button></ytd-comments>', false],
  ['<button aria-label="Share"></button>', false],
]) {
  test(`isLikeButton is ${expected} for ${html}`, () => {
    document.body.innerHTML = html;
    assert.equal(isLikeButton(document.querySelector('button')), expected);
  });
}

for (const [duration, target] of [
  [30, 24],
  [60, 48],
  [120, 60],
  [1000, 200],
  [36000, 600],
]) {
  test(`${duration}s video is queued after ${target}s`, () =>
    assert.equal(getWatchAutoQueueTargetSeconds(duration), target));
}

const newState = () => ({ videoId: 'abc', queued: false, lastQueueAttemptAt: 0 });

test('auto queue skips archived videos', async () => {
  sent.length = 0;
  chrome.runtime.respond = () => 'http://ta.local/video/abc/';
  const state = newState();
  await maybeAutoQueueVideo('abc', state, 'test');
  assert.equal(state.queued, true);
  assert.deepEqual(
    sent.map(m => m.type),
    ['videoExists'],
  );
});

test('auto queue stays open for a retry when the server fails', async () => {
  chrome.runtime.respond = () => {
    throw new Error('Invalid token.');
  };
  const state = newState();
  assert.equal(await maybeAutoQueueVideo('abc', state, 'test'), false);
  assert.equal(state.queued, false);
  assert.equal(state.queueAttemptInFlight, false);
});
