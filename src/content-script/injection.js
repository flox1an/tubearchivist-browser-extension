'use strict';

/* Inject all TA buttons, throttled and limited to the changed parts of the page */

import { channelHeaderSelector, videoCardRootSelector } from '../common/selectors.js';
import { buildVideoButton, refreshVideoButtonState } from './button-factory.js';
import { ensureChannelButtons, ensureShortsPlayerButton } from './page-buttons.js';
import { throttled } from './throttled.js';
import {
  ensureShortsThumbnailFallbackButtons,
  ensureShortsVideoPreviewButtons,
  ensureThumbnailHoverOverlayButtons,
} from './thumbnail-buttons.js';
import {
  getTitleContainers,
  getVideoButtonPlacement,
  getVideoCardRoot,
  getVideoId,
  isUpcomingVideoCard,
} from './video-cards.js';

const injectThrottleMs = 120;
const taElementSelector = '.ta-button, .ta-channel-button, .ta-shorts-button-wrapper';

function prepareVideoButtonContainer(container, taButton) {
  if (taButton.classList.contains('ta-button-ghost-reveal')) {
    if (!container.style.position) {
      container.style.position = 'relative';
    }
    let playlistHost = container.closest('ytd-playlist-video-renderer');
    if (playlistHost && container.id === 'menu') {
      Object.assign(container.style, {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '8px',
      });
    }
    let hoverHost = playlistHost || container;
    if (!hoverHost.taHoverRevealListener) {
      hoverHost.addEventListener('mouseenter', () => {
        let currentBtn = hoverHost.querySelector('.ta-button');
        if (currentBtn) {
          currentBtn.classList.add('ta-visible');
          if (!currentBtn.isChecked) {
            refreshVideoButtonState(currentBtn);
          }
        }
      });
      hoverHost.addEventListener('mouseleave', () => {
        let currentBtn = hoverHost.querySelector('.ta-button');
        if (currentBtn) {
          currentBtn.classList.remove('ta-visible');
        }
      });
      hoverHost.taHoverRevealListener = true;
    }
    return;
  }

  if (taButton.classList.contains('ta-hover-action')) {
    return;
  }

  if (!container.style.position) {
    container.style.position = 'relative';
  }
  if (!container.hasListener) {
    container.classList.add('title-container');
    container.addEventListener('mouseenter', () => {
      let currentBtn = container.querySelector('.ta-button');
      if (currentBtn) {
        if (!currentBtn.isChecked) {
          refreshVideoButtonState(currentBtn);
        }
        currentBtn.classList.add('ta-visible');
      }
    });

    container.addEventListener('mouseleave', () => {
      let currentBtn = container.querySelector('.ta-button');
      if (currentBtn) {
        currentBtn.classList.remove('ta-visible');
      }
    });
    container.hasListener = true;
  }
}

function findExistingVideoButton(titleContainer, placement = null) {
  let videoId = getVideoId(titleContainer);
  if (!videoId) return null;

  let selector = `.ta-button[data-id="${CSS.escape(videoId)}"]`;
  return (
    placement?.container?.querySelector(selector) ||
    getVideoCardRoot(titleContainer)?.querySelector(selector) ||
    null
  );
}

function ensureTitleButtons(roots = null) {
  let titleContainerNodes = getTitleContainers(roots);
  for (let titleContainer of titleContainerNodes) {
    let placement = getVideoButtonPlacement(titleContainer);
    if (!placement) continue;

    let videoId = getVideoId(titleContainer);
    if (!videoId) continue;
    if (isUpcomingVideoCard(titleContainer)) continue;

    let existingInTarget = placement.container.querySelector('.ta-button');
    if (existingInTarget && existingInTarget.dataset.id !== videoId) {
      existingInTarget.remove();
      existingInTarget = null;
    }

    let existingButton = findExistingVideoButton(titleContainer, placement);

    if (existingInTarget) continue;
    if (existingButton && existingButton.parentElement === placement.container) continue;

    if (existingButton && existingButton.parentElement) {
      existingButton.remove();
    }

    let videoButton = buildVideoButton(videoId, titleContainer, placement.variant);
    if (videoButton == null) continue;

    prepareVideoButtonContainer(placement.container, videoButton);
    if (placement.insertBefore) {
      placement.container.insertBefore(videoButton, placement.insertBefore);
    } else {
      placement.container.appendChild(videoButton);
    }
  }
}

export function ensureTALinks(roots = null) {
  ensureThumbnailHoverOverlayButtons(roots);
  ensureShortsThumbnailFallbackButtons(roots);
  ensureShortsVideoPreviewButtons(roots);
  // always check the whole page: these containers are rendered late and get reused
  ensureShortsPlayerButton();
  ensureChannelButtons();
  ensureTitleButtons(roots);
}

let pendingFullInjection = false;
let pendingInjectionRoots = new Set();

function getInjectionRoot(element) {
  if (!(element instanceof Element)) return null;
  // never react to our own changes, that could end in an endless loop
  if (element.closest(taElementSelector)) return null;

  let videoPreview = element.closest('ytd-video-preview');
  if (videoPreview) return videoPreview;

  if (element.matches(videoCardRootSelector)) return element;

  let cardRoot = element.closest(videoCardRootSelector);
  if (cardRoot) return cardRoot;

  return element;
}

export function getMutationInjectionRoots(mutations) {
  let roots = new Set();
  for (let mutation of mutations) {
    if (mutation.type === 'attributes') {
      let root = getInjectionRoot(mutation.target);
      if (root) roots.add(root);
      continue;
    }

    if (mutation.type !== 'childList' || mutation.addedNodes.length === 0) continue;
    for (let node of mutation.addedNodes) {
      // the channel handle can arrive as plain text after the button was added
      let isHeaderText =
        !(node instanceof Element) && mutation.target.closest?.(channelHeaderSelector);
      let root = getInjectionRoot(isHeaderText ? mutation.target : node);
      if (root) roots.add(root);
    }
  }
  return Array.from(roots);
}

function flushScheduledTAInjection() {
  let roots = pendingFullInjection
    ? null
    : Array.from(pendingInjectionRoots).filter(root => root.isConnected);

  pendingFullInjection = false;
  pendingInjectionRoots.clear();
  if (roots?.length === 0) return;
  ensureTALinks(roots);
}

const ensureTALinksThrottled = throttled(flushScheduledTAInjection, injectThrottleMs);

export function scheduleTAInjection(roots = null) {
  if (!roots) {
    pendingFullInjection = true;
    pendingInjectionRoots.clear();
  } else if (!pendingFullInjection) {
    for (let root of roots) {
      if (root?.isConnected) pendingInjectionRoots.add(root);
    }
  }
  ensureTALinksThrottled();
}

export function cleanButtons() {
  document.querySelectorAll(taElementSelector).forEach(button => {
    if (button.parentElement) button.parentElement.hasTA = false;
    button.remove();
  });
}
