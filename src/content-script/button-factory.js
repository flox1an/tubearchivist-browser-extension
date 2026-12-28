'use strict';

import { downloadIcon, checkmarkIcon, queuedIcon } from '../common/icons.js';
import { sendMessage, checkVideoExists, t, videoExistsCache } from './api.js';

export function getDownloadButtonIconElement(button) {
  return button.querySelector('span');
}

export function stopYouTubeThumbnailEvent(event) {
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation?.();
}

export function captureDownloadButtonPointerEvents(element) {
  ['pointerdown', 'mousedown', 'mouseup', 'touchstart', 'touchend'].forEach(eventName => {
    element.addEventListener(eventName, stopYouTubeThumbnailEvent, true);
  });
}

export function createRoundedDownloadButton(videoId, options = {}) {
  let {
    title = `${t('download_video', 'TA download video')}: ${videoId}`,
    size = 32,
    iconSize = 16,
    ghostReveal = false,
    asButton = false,
    deferStateRefresh = false,
  } = options;

  let dlButton = document.createElement(asButton ? 'button' : 'a');
  dlButton.classList.add('ta-button', 'ta-button-rounded', 'ta-hover-action');
  if (ghostReveal) {
    dlButton.classList.add('ta-button-ghost-reveal');
  }
  if (asButton) {
    dlButton.type = 'button';
  } else {
    dlButton.href = '#';
  }
  dlButton.setAttribute('data-id', videoId);
  dlButton.setAttribute('data-type', 'video');
  dlButton.title = title;

  dlButton.style.width = `${size}px`;
  dlButton.style.height = `${size}px`;

  let dlIcon = document.createElement('span');
  dlIcon.innerHTML = downloadIcon;
  dlIcon.style.width = `${iconSize}px`;
  dlIcon.style.height = `${iconSize}px`;
  dlButton.appendChild(dlIcon);

  dlButton.addEventListener('click', e => {
    e.preventDefault();
    sendDownload(dlButton);
    e.stopPropagation();
  });

  captureDownloadButtonPointerEvents(dlButton);
  if (deferStateRefresh) {
    dlButton.isChecked = false;
  } else {
    refreshVideoButtonState(dlButton);
  }
  return dlButton;
}

export function buildVideoButton(videoId, titleContainer, variant = 'default') {
  // only visible while hovering the video
  let ghostReveal = [
    'lockup-menu-below',
    'playlist-menu-below',
    'playlist-panel',
    'shorts-grid',
  ].includes(variant);
  let usesRoundedDesign = ghostReveal || variant === 'thumbnail-hover-actions';
  let isLarge = variant === 'lockup-menu-below' || variant === 'playlist-menu-below';

  if (usesRoundedDesign) {
    let roundedButton = createRoundedDownloadButton(videoId, {
      title: `${t('download_video', 'TA download video')}: ${
        titleContainer.innerText
      } [${videoId}]`,
      size: isLarge ? 36 : 32,
      iconSize: isLarge ? 18 : 16,
      ghostReveal,
      asButton: variant === 'thumbnail-hover-actions' || variant === 'shorts-grid',
      deferStateRefresh: ghostReveal,
    });
    roundedButton.classList.add(`ta-variant-${variant}`);
    return roundedButton;
  }

  let dlButton = document.createElement('a');
  dlButton.classList.add('ta-button', 'ta-button-rect', `ta-variant-${variant}`);
  dlButton.href = '#';
  dlButton.setAttribute('data-id', videoId);
  dlButton.setAttribute('data-type', 'video');
  dlButton.title = `${t('download_video', 'TA download video')}: ${
    titleContainer.innerText
  } [${videoId}]`;

  let dlIcon = document.createElement('span');
  dlIcon.innerHTML = downloadIcon;
  dlIcon.style.width = '16px';
  dlIcon.style.height = '16px';
  dlButton.appendChild(dlIcon);

  dlButton.addEventListener('click', e => {
    e.preventDefault();
    sendDownload(dlButton);
    e.stopPropagation();
  });

  // Variable padding/styling for rectangular buttons
  captureDownloadButtonPointerEvents(dlButton);
  refreshVideoButtonState(dlButton);
  return dlButton;
}

export function styleChannelDownloadSegmentIcon(button) {
  if (!button.classList.contains('ta-channel-download-segment')) return;
  let iconWrapper = button.querySelector('.ta-channel-download-icon-wrap');
  if (!iconWrapper) {
    let icon = button.querySelector('svg');
    if (!icon) return;
    iconWrapper = document.createElement('span');
    iconWrapper.classList.add('ta-channel-download-icon-wrap');
    icon.replaceWith(iconWrapper);
    iconWrapper.appendChild(icon);
  }
}

export function setButtonDefaultState(button) {
  let buttonSpan = button.querySelector('span') || button;
  buttonSpan.innerHTML = downloadIcon;
  styleChannelDownloadSegmentIcon(button);
  buttonSpan.title = t('queue_download', 'Queue download');
  button.dataset.taState = 'download';
  delete button.dataset.openUrl;
}

export function setButtonQueuedState(button) {
  let buttonSpan = button.querySelector('span') || button;
  buttonSpan.innerHTML = queuedIcon;
  styleChannelDownloadSegmentIcon(button);
  buttonSpan.title = t('queued', 'Queued');
  button.dataset.taState = 'queued';
  delete button.dataset.openUrl;
}

export function setButtonOpenState(button, openUrl) {
  let buttonSpan = button.querySelector('span') || button;
  buttonSpan.innerHTML = checkmarkIcon;
  styleChannelDownloadSegmentIcon(button);
  buttonSpan.title = t('open_in_ta', 'Open in TA');
  button.dataset.taState = 'open';
  button.dataset.openUrl = openUrl;
}

export function refreshVideoButtonState(button) {
  if (!button || button.dataset.type !== 'video' || !button.dataset.id) return;

  setButtonDefaultState(button);
  button.isChecked = false;
  checkVideoExists(button, setButtonOpenState, setButtonDefaultState);
}

export function buttonError(button) {
  button.dataset.taState = 'error';
}

export function setButtonVideoId(button, videoId) {
  button.dataset.id = videoId;
  button.title = `${t('download_video', 'TA download video')}: ${videoId}`;
  button.isChecked = false;
  delete button.dataset.openUrl;
  delete button.dataset.taState;
}

export function setSubscribeState(button, subscribed) {
  button.dataset.taSubscribed = String(subscribed);
  delete button.dataset.taState;
  button.textContent = subscribed ? t('unsubscribe', 'Unsubscribe') : t('subscribe', 'Subscribe');
}

export async function sendUrl(url, action, button, onSuccess) {
  try {
    let response = await sendMessage({ type: action, url });
    if (!response) throw new Error('empty response');
    onSuccess(button);
  } catch (e) {
    console.error(`${action} failed for ${url}`, e);
    buttonError(button);
  }
}

export function sendDownload(button) {
  if (button.dataset.taState === 'open' && button.dataset.openUrl) {
    let win = window.open(button.dataset.openUrl, '_blank');
    win?.focus?.();
    return;
  }
  let url = button.dataset.id;
  if (!url) return;
  sendUrl(url, 'download', button, () => {
    // look it up again next time, it may be archived by then
    videoExistsCache.delete(url);
    setButtonQueuedState(button);
  });
}

export async function checkChannelSubscribed(channelSubButton) {
  try {
    let channel = await sendMessage({
      type: 'getChannel',
      channelHandle: channelSubButton.dataset.id,
    });
    // unknown channels resolve to false
    setSubscribeState(channelSubButton, channel?.channel_subscribed === true);
  } catch (e) {
    buttonError(channelSubButton);
    channelSubButton.textContent = t('error', 'Error');
    console.error('error', e);
  }
}

function toggleSubscription(channelSubButton) {
  let { id: channelHandle, taSubscribed } = channelSubButton.dataset;
  // still checking or lookup failed
  if (!taSubscribed) return;

  let subscribed = taSubscribed === 'true';
  sendUrl(channelHandle, subscribed ? 'unsubscribe' : 'subscribe', channelSubButton, button => {
    // ignore clicks until the new state is shown
    delete button.dataset.taSubscribed;
    button.textContent = t('success', 'Success');
    setTimeout(() => setSubscribeState(button, !subscribed), 2000);
  });
}

export function buildSpacer() {
  let spacer = document.createElement('span');
  spacer.setAttribute('aria-hidden', 'true');
  spacer.classList.add('ta-channel-button-spacer');
  return spacer;
}

export function buildChannelSubButton(channelHandle) {
  let channelSubButton = document.createElement('span');
  channelSubButton.classList.add('ta-channel-sub-button');
  channelSubButton.textContent = t('checking', 'Checking...');
  channelSubButton.title = `${t('subscribe_to', 'TA Subscribe')}: ${channelHandle}`;
  channelSubButton.setAttribute('data-id', channelHandle);
  channelSubButton.setAttribute('data-type', 'channel');

  channelSubButton.addEventListener('click', e => {
    e.preventDefault();
    toggleSubscription(channelSubButton);
    e.stopPropagation();
  });

  checkChannelSubscribed(channelSubButton);
  return channelSubButton;
}

export function buildChannelDownloadButton() {
  let channelDownloadButton = document.createElement('span');
  channelDownloadButton.classList.add('ta-channel-download-segment', 'ta-channel-download-button');
  let currentLocation = window.location.href;
  let urlObj = new URL(currentLocation);

  if (urlObj.pathname.startsWith('/watch')) {
    let params = new URLSearchParams(document.location.search);
    let videoId = params.get('v');
    channelDownloadButton.setAttribute('data-type', 'video');
    channelDownloadButton.setAttribute('data-id', videoId);
    channelDownloadButton.title = `${t('download_video', 'TA download video')}: ${videoId}`;
  } else {
    channelDownloadButton.setAttribute('data-id', currentLocation);
    channelDownloadButton.setAttribute('data-type', 'channel');
    channelDownloadButton.title = `${t(
      'download_channel',
      'TA download channel',
    )}: ${currentLocation}`;
  }
  channelDownloadButton.innerHTML = downloadIcon;
  styleChannelDownloadSegmentIcon(channelDownloadButton);
  channelDownloadButton.addEventListener('click', e => {
    e.preventDefault();
    console.log(`download: ${currentLocation}`);
    sendDownload(channelDownloadButton);
    e.stopPropagation();
  });

  if (channelDownloadButton.dataset.type === 'video') {
    refreshVideoButtonState(channelDownloadButton);
  }

  return channelDownloadButton;
}

export function buildChannelButtonDiv() {
  let buttonDiv = document.createElement('div');
  buttonDiv.classList.add('ta-channel-button', 'ta-channel-button-container');
  let isWatchPage = window.location.pathname.startsWith('/watch');
  if (isWatchPage) {
    buttonDiv.classList.add('ta-on-watch-page');
  }
  return buttonDiv;
}

export function buildChannelButton(channelHandle) {
  let container = buildChannelButtonDiv();
  container.dataset.channelHandle = channelHandle || '';
  // YouTube may not have rendered the handle yet
  if (channelHandle) {
    container.append(buildChannelSubButton(channelHandle), buildSpacer());
  }
  container.appendChild(buildChannelDownloadButton());
  return container;
}
