import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseVideoHref } from '../src/common/video-url.js';

const base = 'https://www.youtube.com/feed/subscriptions';

for (const [href, expected] of [
  ['/watch?v=abc', { videoId: 'abc', isShorts: false }],
  ['/watch?list=PL1&v=abc&index=2', { videoId: 'abc', isShorts: false }],
  ['https://www.youtube.com/watch?v=abc', { videoId: 'abc', isShorts: false }],
  ['/shorts/abc?feature=share', { videoId: 'abc', isShorts: true }],
  ['/watch', null],
  ['/shorts/', null],
  ['/@channel', null],
  ['https://example.com/watch?v=abc', null],
  ['https://notyoutube.com/watch?v=abc', null],
  ['http://[', null],
  ['', null],
  [null, null],
]) {
  test(`parseVideoHref(${href})`, () => assert.deepEqual(parseVideoHref(href, base), expected));
}
