import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { setupPage } from './helpers/dom.js';

setupPage({ url: 'https://www.youtube.com/watch?v=current' });
const { cleanButtons, ensureTALinks, getMutationInjectionRoots } =
  await import('../src/content-script/injection.js');

const $$ = selector => [...document.querySelectorAll(selector)];
const ids = () => $$('.ta-button').map(button => button.dataset.id);

beforeEach(() => (document.body.innerHTML = ''));

test('video cards get exactly one button, also after repeated runs', () => {
  document.body.innerHTML = `
    <ytd-video-renderer><h3><a id="video-title" href="/watch?v=one">One</a></h3></ytd-video-renderer>
    <ytd-video-renderer><h3><a id="video-title" href="/watch?v=two">Two</a></h3></ytd-video-renderer>
    <a href="/@channel">no video</a>`;
  ensureTALinks();
  ensureTALinks();
  assert.deepEqual(ids(), ['one', 'two']);
});

test('recycled card gets a button for the new video', () => {
  document.body.innerHTML =
    '<ytd-video-renderer><h3><a id="video-title" href="/watch?v=one">One</a></h3></ytd-video-renderer>';
  ensureTALinks();
  document.querySelector('#video-title').setAttribute('href', '/watch?v=two');
  ensureTALinks();
  assert.deepEqual(ids(), ['two']);
});

test('videos in the playlist navigation get a button', () => {
  document.body.innerHTML = `
    <ytd-playlist-panel-renderer><ytd-playlist-panel-video-renderer>
      <a id="wc-endpoint" href="/watch?v=one&list=PL1"><div id="meta"><h4><span id="video-title">One</span></h4></div></a>
    </ytd-playlist-panel-video-renderer></ytd-playlist-panel-renderer>`;
  ensureTALinks();
  assert.deepEqual(ids(), ['one']);
});

test('shorts tiles in a shelf get a button', () => {
  document.body.innerHTML = `
    <grid-shelf-view-model><ytm-shorts-lockup-view-model-v2><ytm-shorts-lockup-view-model>
      <a href="/shorts/one"></a><h3><a href="/shorts/one">One</a></h3>
    </ytm-shorts-lockup-view-model></ytm-shorts-lockup-view-model-v2></grid-shelf-view-model>`;
  ensureTALinks();
  ensureTALinks();
  assert.deepEqual(ids(), ['one']);
});

test('thumbnail overlay gets the button for regular videos', () => {
  document.body.innerHTML = `
    <yt-lockup-view-model>
      <a href="/watch?v=one"><yt-thumbnail-view-model>
        <yt-thumbnail-hover-overlay-toggle-actions-view-model></yt-thumbnail-hover-overlay-toggle-actions-view-model>
      </yt-thumbnail-view-model></a>
      <h3><a class="ytLockupMetadataViewModelTitle" href="/watch?v=one">One</a></h3>
    </yt-lockup-view-model>`;
  ensureTALinks();
  ensureTALinks();
  assert.equal($$('yt-thumbnail-hover-overlay-toggle-actions-view-model .ta-button').length, 1);
  assert.deepEqual(ids(), ['one']);
});

test('channel button is rebuilt when the container shows another channel', () => {
  document.body.innerHTML = '<div><div id="owner"><a href="/@first">First</a></div></div>';
  const handles = () => $$('.ta-channel-sub-button').map(button => button.dataset.id);
  ensureTALinks();
  ensureTALinks();
  assert.deepEqual(handles(), ['@first']);
  const link = document.querySelector('#owner a');
  link.setAttribute('href', '/@second');
  // same roots as for a real mutation
  ensureTALinks(getMutationInjectionRoots([{ type: 'attributes', target: link }]));
  assert.deepEqual(handles(), ['@second']);
});

test('subscribe button is added once the handle text arrives', () => {
  document.body.innerHTML = `<yt-page-header-renderer><div><span></span>
    <yt-flexible-actions-view-model class="ytPageHeaderViewModelFlexibleActions"></yt-flexible-actions-view-model>
    </div></yt-page-header-renderer>`;
  ensureTALinks();
  assert.equal($$('.ta-channel-sub-button').length, 0);
  const target = document.querySelector('span');
  target.textContent = '@late';
  const roots = getMutationInjectionRoots([
    { type: 'childList', target, addedNodes: [target.firstChild] },
  ]);
  assert.equal(roots.length, 1);
  ensureTALinks(roots);
  assert.equal(document.querySelector('.ta-channel-sub-button').dataset.id, '@late');
});

test('without a channel handle only the download button is shown', () => {
  document.body.innerHTML = '<div><div id="owner"></div></div>';
  ensureTALinks();
  assert.equal($$('.ta-channel-sub-button').length, 0);
  assert.equal(document.querySelector('.ta-channel-download-button').dataset.id, 'current');
});

for (const className of [
  'ytPageHeaderViewModelFlexibleActions',
  'yt-page-header-view-model__page-header-flexible-actions',
]) {
  test(`channel header is found by ${className}`, () => {
    document.body.innerHTML = `<div><span>@name</span>
      <yt-flexible-actions-view-model class="${className}"></yt-flexible-actions-view-model></div>`;
    ensureTALinks();
    assert.equal($$('.ta-channel-button').length, 1);
  });
}

test('shorts player gets its button when the action bar is rendered late', () => {
  window.history.pushState(null, '', '/shorts/short1');
  ensureTALinks();
  const bar = document.createElement('reel-action-bar-view-model');
  document.body.append(bar);
  ensureTALinks([bar]);
  ensureTALinks([bar]);
  assert.deepEqual(
    $$('.ta-shorts-button').map(button => button.dataset.id),
    ['short1'],
  );
  window.history.pushState(null, '', '/watch?v=current');
});

test('own DOM changes do not trigger another injection', () => {
  document.body.innerHTML =
    '<ytd-video-renderer><h3><a id="video-title" href="/watch?v=one">One</a></h3></ytd-video-renderer>';
  ensureTALinks();
  const added = node => [{ type: 'childList', target: node.parentNode, addedNodes: [node] }];
  const icon = document.querySelector('.ta-button svg');
  assert.deepEqual(getMutationInjectionRoots(added(icon)), []);
  const card = document.querySelector('ytd-video-renderer');
  assert.deepEqual(getMutationInjectionRoots(added(card.querySelector('h3'))), [card]);
});

test('cleanButtons removes everything', () => {
  document.body.innerHTML = `<div><div id="owner"><a href="/@first">First</a></div></div>
    <ytd-video-renderer><h3><a id="video-title" href="/watch?v=one">One</a></h3></ytd-video-renderer>`;
  ensureTALinks();
  cleanButtons();
  assert.equal($$('[class^="ta-"]').length, 0);
});
