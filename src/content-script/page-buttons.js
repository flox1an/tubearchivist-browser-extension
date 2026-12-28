'use strict';

/* Buttons that exist once per page: channel header, video owner and shorts player */

import { downloadIcon } from '../common/icons.js';
import { channelContainerSelector } from '../common/selectors.js';
import { t } from './api.js';
import {
  buildChannelButton,
  captureDownloadButtonPointerEvents,
  refreshVideoButtonState,
  sendDownload,
} from './button-factory.js';

function adjustOwner(channelContainer) {
  return (
    channelContainer.querySelector('.ytFlexibleActionsViewModelActionRow') ||
    channelContainer.querySelector('#buttons') ||
    channelContainer
  );
}

function getChannelHandle(channelContainer) {
  function findHandleString(container) {
    let result = null;

    function recursiveTraversal(element) {
      for (let child of element.children) {
        if (child.tagName === 'A' && child.hasAttribute('href')) {
          const href = child.getAttribute('href');
          const match = href.match(/\/@[^/]+/);
          if (match) {
            result = match[0].substring(1);
            return;
          }
        }

        if (child.children.length === 0 && child.textContent.trim().startsWith('@')) {
          result = child.textContent.trim();
          return;
        }

        recursiveTraversal(child);
        if (result) return;
      }
    }

    recursiveTraversal(container);
    return result;
  }

  let channelHandle = findHandleString(channelContainer.parentElement);
  return channelHandle;
}

function buildShortsButton() {
  let videoId = window.location.pathname.split('/')[2];
  if (!videoId) return null;

  let wrapper = document.createElement('div');
  wrapper.classList.add('ta-shorts-button-wrapper');

  let btn = document.createElement('button');
  btn.setAttribute('data-id', videoId);
  btn.setAttribute('data-type', 'video');
  btn.title = `${t('download_video', 'TA download video')}: ${videoId}`;
  btn.classList.add('ta-shorts-button', 'ta-hover-action');

  let iconSpan = document.createElement('span');
  iconSpan.innerHTML = downloadIcon;
  iconSpan.classList.add('ta-shorts-button-icon');
  btn.appendChild(iconSpan);

  btn.addEventListener('click', e => {
    e.preventDefault();
    sendDownload(btn);
    e.stopPropagation();
  });

  captureDownloadButtonPointerEvents(btn);

  let label = document.createElement('div');
  label.innerText = 'TA';
  label.style.setProperty('color', 'white', 'important');
  label.style.fontSize = '12px';
  label.style.fontWeight = '500';

  wrapper.appendChild(btn);
  wrapper.appendChild(label);

  return { wrapper, btn };
}

function getShortsContainer() {
  if (!window.location.pathname.startsWith('/shorts/')) return null;
  return document.querySelector('reel-action-bar-view-model');
}

export function ensureShortsPlayerButton() {
  let shortsContainer = getShortsContainer();
  if (shortsContainer) {
    if (shortsContainer.hasTA && !shortsContainer.querySelector('.ta-shorts-button')) {
      shortsContainer.hasTA = false;
    }
    if (!shortsContainer.hasTA) {
      let result = buildShortsButton();
      if (result) {
        let { wrapper, btn } = result;
        shortsContainer.insertBefore(wrapper, shortsContainer.firstElementChild);
        shortsContainer.hasTA = true;
        refreshVideoButtonState(btn);
      }
    }
  }
}

export function ensureChannelButtons() {
  let channelContainerNodes = document.querySelectorAll(channelContainerSelector);

  for (let channelContainer of channelContainerNodes) {
    channelContainer = adjustOwner(channelContainer);
    let channelHandle = getChannelHandle(channelContainer) || '';
    let existingButton = channelContainer.querySelector('.ta-channel-button');
    if (existingButton?.dataset.channelHandle === channelHandle) continue;

    // YouTube reuses the container when navigating to another channel
    existingButton?.remove();
    channelContainer.appendChild(buildChannelButton(channelHandle));
  }
}
