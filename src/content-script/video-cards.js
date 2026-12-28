'use strict';

/* Find video cards on the page and decide where their download button goes */

import {
  titleContainerSelector,
  videoCardRootSelector,
  videoLinkSelector,
} from '../common/selectors.js';
import { parseVideoHref } from '../common/video-url.js';

function isElementVisible(element) {
  if (!element || !element.isConnected) return false;
  if (element.closest('template')) return false;
  let style = window.getComputedStyle(element);
  return style.display !== 'none' && style.visibility !== 'hidden';
}

export function getElementsForRoots(selector, roots = null) {
  if (!roots) return Array.from(document.querySelectorAll(selector));

  let elements = [];
  let seen = new Set();
  for (let root of roots) {
    if (!root?.isConnected && root !== document) continue;
    if (root instanceof Element && root.matches(selector) && !seen.has(root)) {
      seen.add(root);
      elements.push(root);
    }
    root.querySelectorAll?.(selector).forEach(element => {
      if (seen.has(element)) return;
      seen.add(element);
      elements.push(element);
    });
  }
  return elements;
}

export function getTitleContainers(roots = null) {
  let elements = getElementsForRoots(titleContainerSelector, roots);
  let videoNodes = [];
  let seenCards = new Set();
  for (let element of elements) {
    if (!isElementVisible(element)) continue;
    let cardRoot = getVideoCardRoot(element);
    if (!cardRoot || seenCards.has(cardRoot)) continue;

    let videoId = getVideoId(element);
    if (!videoId) continue;

    seenCards.add(cardRoot);
    videoNodes.push(element);
  }
  return videoNodes;
}

export function getVideoId(titleContainer) {
  return getVideoInfo(titleContainer)?.videoId;
}

function getVideoInfo(titleContainer) {
  return parseVideoHref(getNearestLink(titleContainer));
}

// video a card links to
export function getCardVideoInfo(element) {
  let link = element.closest(videoCardRootSelector)?.querySelector(videoLinkSelector);
  return parseVideoHref(link?.getAttribute('href'));
}

export function getVideoCardRoot(titleContainer) {
  if (!titleContainer) return null;
  if (titleContainer.taCardRoot) return titleContainer.taCardRoot;

  let cardRoot = titleContainer.closest(videoCardRootSelector);
  if (!cardRoot) {
    let parent = titleContainer.parentElement;
    while (parent && parent !== document.body) {
      let tag = parent.tagName.toLowerCase();
      if (
        (tag.includes('-renderer') || tag.includes('-view-model')) &&
        !tag.includes('comment') &&
        !tag.includes('post') &&
        !tag.includes('channel') &&
        !(tag.includes('playlist') && !tag.includes('playlist-video'))
      ) {
        cardRoot = parent;
        break;
      }
      parent = parent.parentElement;
    }
  }

  if (cardRoot) {
    titleContainer.taCardRoot = cardRoot;
  }
  return cardRoot;
}

function isShortsCardTitle(titleContainer) {
  return Boolean(getVideoInfo(titleContainer)?.isShorts);
}

export function getShortsGridButtonContainer(element) {
  let cardRoot = element?.closest(videoCardRootSelector);
  if (!cardRoot) return null;

  return (
    element.closest('.ytLockupViewModelHost') ||
    element.closest('[class*="ytLockupViewModelHost"]') ||
    cardRoot
  );
}

export function getVideoButtonPlacement(titleContainer) {
  let playlistRenderer = titleContainer.closest('ytd-playlist-video-renderer');
  if (playlistRenderer) {
    let menuContainer = playlistRenderer.querySelector('#menu');
    if (menuContainer) {
      return {
        container: menuContainer,
        variant: 'playlist-menu-below',
      };
    }
  }

  let playlistPanelItem = titleContainer.closest('ytd-playlist-panel-video-renderer');
  if (playlistPanelItem) {
    return { container: playlistPanelItem, variant: 'playlist-panel' };
  }

  if (isShortsCardTitle(titleContainer)) {
    let container = getShortsGridButtonContainer(titleContainer);
    if (!container) return null;
    return { container, variant: 'shorts-grid' };
  }

  let hoverActionsContainer = getThumbnailHoverActionsContainer(titleContainer);
  if (hoverActionsContainer) {
    return {
      container: hoverActionsContainer,
      variant: 'thumbnail-hover-actions',
    };
  }

  let lockupContainer = titleContainer.closest(
    'yt-lock-up-metadata-view-model, yt-lockup-metadata-view-model',
  );
  if (lockupContainer) {
    let host =
      lockupContainer.closest('.ytLockupViewModelHost') ||
      lockupContainer.closest('[class*="ytLockupViewModelHost"]');
    let isHorizontalLockup =
      host?.classList?.contains('ytLockupViewModelHorizontal') ||
      host?.className?.includes('Horizontal');
    if (
      isHorizontalLockup &&
      lockupContainer.classList.contains('ytLockupMetadataViewModelCompact')
    ) {
      return {
        container: lockupContainer,
        variant: 'lockup-menu-below',
      };
    }

    if (lockupContainer.classList.contains('ytLockupMetadataViewModelCompact')) {
      return null;
    }
    if (isHorizontalLockup) {
      return null;
    }
    return {
      container: lockupContainer,
      insertBefore:
        lockupContainer.querySelector('[class*="MenuButton"]') ||
        lockupContainer.querySelector('.ytLockupMetadataViewModelMenuButton'),
      variant: 'lockup',
    };
  }

  let container = getTitleOverlayContainer(titleContainer);
  if (!container) return null;
  return { container, variant: 'default' };
}

function getThumbnailHoverActionsContainer(titleContainer) {
  let cardRoot = getVideoCardRoot(titleContainer);
  if (!cardRoot) return null;
  return cardRoot.querySelector('yt-thumbnail-hover-overlay-toggle-actions-view-model');
}

export function isUpcomingVideoCard(titleContainer) {
  const cardRoot = getVideoCardRoot(titleContainer);
  if (!cardRoot) return false;

  return Boolean(
    cardRoot.querySelector(
      'lockup-attachments-view-model yt-flexible-actions-view-model toggle-button-view-model',
    ),
  );
}

function getNearestLink(element) {
  if (!element) return null;
  if (element.matches(videoLinkSelector)) {
    return element.getAttribute('href');
  }

  let closestLink = element.closest(videoLinkSelector);
  if (closestLink) {
    return closestLink.getAttribute('href');
  }

  let cardRoot = getVideoCardRoot(element);
  let cardLink = cardRoot?.querySelector(videoLinkSelector);
  if (cardLink) {
    return cardLink.getAttribute('href');
  }

  let sibling = element;
  while (sibling) {
    sibling = sibling.previousElementSibling;
    if (sibling && sibling.tagName === 'A' && sibling.getAttribute('href') !== '#') {
      return sibling.getAttribute('href');
    }
  }

  sibling = element;
  while (sibling) {
    sibling = sibling.nextElementSibling;
    if (sibling && sibling.tagName === 'A' && sibling.getAttribute('href') !== '#') {
      return sibling.getAttribute('href');
    }
  }

  for (let i = 0; i < 5 && element && element !== document; i++) {
    if (element.tagName === 'A' && element.getAttribute('href') !== '#') {
      return element.getAttribute('href');
    }
    element = element.parentNode;
  }
  return null;
}

function getTitleOverlayContainer(titleContainer) {
  let titleWrapper = titleContainer?.closest('#title-wrapper');
  if (titleWrapper) return titleWrapper;

  let element = titleContainer;
  for (let i = 0; i < 5 && element && element !== document; i++) {
    if (element.tagName === 'H3') {
      return element;
    }
    element = element.parentNode;
  }

  let parent = titleContainer?.parentElement;
  if (parent && parent.tagName !== 'A') return parent;

  parent = titleContainer?.parentElement?.parentElement;
  if (parent && parent.tagName !== 'A') return parent;

  return null;
}
