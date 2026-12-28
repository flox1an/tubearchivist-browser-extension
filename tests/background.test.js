import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadBackground } from './helpers/background.js';
import { settle } from './helpers/dom.js';

const on = { checked: true };
const notFound = { status: 404, body: { error: 'video not found' } };
const invalidToken = { status: 401, body: { detail: 'Invalid token.' } };

for (const [storage, query] of [
  [{}, ''],
  [{ fastAdd: on }, '?flat=true'],
  [{ autostart: on }, '?autostart=true'],
  [{ autostart: on, fastAdd: on }, '?autostart=true&flat=true'],
]) {
  test(`download uses query "${query}"`, async () => {
    const bg = loadBackground({ storage });
    assert.equal((await bg.send({ type: 'download', url: 'abc' })).success, true);
    const [request] = bg.requests;
    assert.equal(request.url, `http://ta.local:8000/api/download/${query}`);
    assert.equal(request.method, 'POST');
    assert.equal(request.headers.Authorization, 'Token secret');
    assert.deepEqual(request.body, { data: [{ youtube_id: 'abc', status: 'pending' }] });
  });
}

test('videoExists returns the TA link and caches it', async () => {
  const bg = loadBackground({ respond: () => ({ body: { youtube_id: 'abc' } }) });
  const expected = { success: true, value: 'http://ta.local:8000/video/abc/' };
  assert.deepEqual(await bg.send({ type: 'videoExists', videoId: 'abc' }), expected);
  assert.deepEqual(await bg.send({ type: 'videoExists', videoId: 'abc' }), expected);
  assert.equal(bg.requests.length, 1);
});

test('videoExists is false for unknown videos', async () => {
  const bg = loadBackground({ respond: () => notFound });
  assert.deepEqual(await bg.send({ type: 'videoExists', videoId: 'abc' }), {
    success: true,
    value: false,
  });
});

test('videoExists reports auth errors instead of an existing video, and does not cache them', async () => {
  let response = invalidToken;
  const bg = loadBackground({ respond: () => response });
  assert.deepEqual(await bg.send({ type: 'videoExists', videoId: 'abc' }), {
    success: false,
    value: 'Invalid token.',
  });
  response = notFound;
  assert.equal((await bg.send({ type: 'videoExists', videoId: 'abc' })).value, false);
});

test('changing the server clears cached lookups', async () => {
  const bg = loadBackground({ respond: () => notFound });
  await bg.send({ type: 'videoExists', videoId: 'abc' });
  bg.listeners.storage({ access: {} }, 'local');
  await bg.send({ type: 'videoExists', videoId: 'abc' });
  assert.equal(bg.requests.length, 2);
});

test('non-JSON error pages are reported with their status', async () => {
  const bg = loadBackground({ respond: () => ({ status: 502, body: '<html>' }) });
  assert.deepEqual(await bg.send({ type: 'download', url: 'abc' }), {
    success: false,
    value: 'Request failed (502)',
  });
});

for (const message of ['Failed to fetch', 'NetworkError when attempting to fetch resource.']) {
  test(`connection error is readable: ${message}`, async () => {
    const bg = loadBackground({
      respond: () => {
        throw new Error(message);
      },
    });
    assert.equal((await bg.send({ type: 'verify' })).value, 'Could not connect to server');
  });
}

test('missing connection settings are reported', async () => {
  const bg = loadBackground({ storage: { access: undefined } });
  assert.equal((await bg.send({ type: 'verify' })).value, 'No connection configured');
});

test('unsubscribe resolves the handle to a channel id', async () => {
  const bg = loadBackground({ respond: () => ({ body: { channel_id: 'UC1' } }) });
  await bg.send({ type: 'unsubscribe', url: '@name' });
  assert.deepEqual(bg.requests[1].body, {
    data: [{ channel_id: 'UC1', channel_subscribed: false }],
  });
});

test('unsubscribe fails for unknown channels without sending an update', async () => {
  const bg = loadBackground({ respond: () => notFound });
  assert.equal((await bg.send({ type: 'unsubscribe', url: '@name' })).success, false);
  assert.equal(bg.requests.length, 1);
});

test('rejected cookies are reported as error', async () => {
  const bg = loadBackground({
    respond: () => ({ status: 400, body: { error: 'import failed, not valid' } }),
  });
  assert.deepEqual(await bg.send({ type: 'sendCookie' }), {
    success: false,
    value: 'import failed, not valid',
  });
});

test('cookie sync ignores other sites and never logs cookie values', async () => {
  const bg = loadBackground({ storage: { continuousSync: on } });
  await bg.listeners.cookie({ cookie: { domain: '.example.com', name: 'a', value: 'hunter2' } });
  assert.equal(bg.requests.length, 0);
  await bg.listeners.cookie({ cookie: { domain: '.youtube.com', name: 'a', value: 'hunter2' } });
  assert.equal(bg.requests.length, 1);
  assert.ok(!bg.logs.join('\n').includes('hunter2'));
});

test('cookie sync is off by default', async () => {
  const bg = loadBackground();
  await bg.listeners.cookie({ cookie: { domain: '.youtube.com' } });
  assert.equal(bg.requests.length, 0);
});

test('cookie sync is throttled, sends late changes and survives errors', async () => {
  const bg = loadBackground({
    storage: { continuousSync: on },
    respond: () => {
      throw new Error('Failed to fetch');
    },
  });
  const change = { cookie: { domain: '.youtube.com' } };
  await bg.listeners.cookie(change);
  await bg.listeners.cookie(change);
  await bg.listeners.cookie(change);
  assert.equal(bg.requests.length, 1);
  bg.runTimers();
  await settle();
  assert.equal(bg.requests.length, 2);
  bg.runTimers();
  await settle();
  assert.equal(bg.requests.length, 2);
});
