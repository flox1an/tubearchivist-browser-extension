'use strict';

/* Download buttons placed on thumbnails, shorts tiles and inline previews */

import { videoCardRootSelector } from '../common/selectors.js';
import { parseShortsVideoId } from '../common/video-url.js';
import {
  captureDownloadButtonPointerEvents,
  createRoundedDownloadButton,
  refreshVideoButtonState,
  setButtonVideoId,
} from './button-factory.js';
import {
  getCardVideoInfo,
  getElementsForRoots,
  getShortsGridButtonContainer,
} from './video-cards.js';

export function ensureThumbnailHoverOverlayButtons(roots = null) {
  let overlays = getElementsForRoots('yt-thumbnail-hover-overlay-toggle-actions-view-model', roots);
  for (let overlay of overlays) {
    ensureThumbnailHoverOverlayButton(overlay);
  }
}

export function ensureShortsThumbnailFallbackButtons(roots = null) {
  let thumbnails = getElementsForRoots('yt-thumbnail-view-model', roots);
  for (let thumbnail of thumbnails) {
    let info = getCardVideoInfo(thumbnail);
    if (!info?.isShorts) continue;
    let { videoId } = info;

    let container = getShortsGridButtonContainer(thumbnail) || thumbnail.parentElement || thumbnail;

    let existingButton = [...container.querySelectorAll('.ta-button')].find(
      button => !button.closest('yt-thumbnail-hover-overlay-toggle-actions-view-model'),
    );
    if (existingButton) {
      existingButton.classList.remove(
        'ta-variant-default',
        'ta-variant-lockup',
        'ta-variant-lockup-menu-below',
        'ta-variant-playlist-menu-below',
        'ta-variant-thumbnail-hover-actions',
      );
      existingButton.classList.add('ta-variant-shorts-grid');
      if (existingButton.dataset.id !== videoId) {
        setButtonVideoId(existingButton, videoId);
        refreshVideoButtonState(existingButton);
      }
      if (existingButton.parentElement !== container) {
        container.appendChild(existingButton);
      }
      continue;
    }

    let lockupHost = thumbnail.closest('.ytLockupViewModelHost');
    let hasCompactMenuPlacement = Boolean(
      lockupHost?.querySelector(
        'yt-lockup-metadata-view-model.ytLockupMetadataViewModelCompact .ytLockupMetadataViewModelMenuButton',
      ),
    );
    if (hasCompactMenuPlacement) continue;

    if (!container.style.position) {
      container.style.position = 'relative';
    }

    let button = createRoundedDownloadButton(videoId, {
      asButton: true,
    });
    button.classList.add('ta-variant-shorts-grid');

    container.appendChild(button);
  }
}

function buildShortsPreviewButton(videoId) {
  let button = createRoundedDownloadButton(videoId, {
    asButton: true,
    deferStateRefresh: true,
  });
  button.classList.add('ta-variant-shorts-grid', 'ta-shorts-preview-button');
  button.addEventListener(
    'click',
    () => {
      syncShortsPreviewButtonVideoId(button);
    },
    true,
  );
  return button;
}

function getShortsVideoPreviewId(preview) {
  let link = preview?.querySelector('#media-container-link[href*="/shorts/"]');
  return parseShortsVideoId(link?.getAttribute('href'));
}

function syncShortsPreviewButtonVideoId(button) {
  let videoId = getShortsVideoPreviewId(button.closest('ytd-video-preview'));
  if (!videoId || button.dataset.id === videoId) return;

  setButtonVideoId(button, videoId);
}

export function ensureShortsVideoPreviewButtons(roots = null) {
  let previews = getElementsForRoots('ytd-video-preview', roots);
  for (let preview of previews) {
    let videoId = getShortsVideoPreviewId(preview);

    let existingButton = preview.querySelector('.ta-shorts-preview-button');
    if (!videoId) {
      existingButton?.remove();
      continue;
    }

    let container =
      preview.querySelector('#video-preview-container') ||
      preview.querySelector('#media-container') ||
      preview;
    if (!container.style.position) {
      container.style.position = 'relative';
    }

    if (existingButton) {
      if (existingButton.dataset.id !== videoId) {
        setButtonVideoId(existingButton, videoId);
        refreshVideoButtonState(existingButton);
      }
      if (existingButton.parentElement !== container) {
        container.appendChild(existingButton);
      }
      continue;
    }

    let button = buildShortsPreviewButton(videoId);
    container.appendChild(button);
    refreshVideoButtonState(button);
  }
}

function ensureThumbnailHoverOverlayButton(overlay) {
  if (!overlay) return false;

  let info = getCardVideoInfo(overlay);
  if (!info || info.isShorts) return false;
  let { videoId } = info;

  let existingButton = overlay.querySelector('.ta-button');
  if (existingButton) {
    if (existingButton.dataset.id !== videoId) {
      setButtonVideoId(existingButton, videoId);
      refreshVideoButtonState(existingButton);
    }
    return true;
  }

  let actionRow = document.createElement('div');
  actionRow.className = 'ytThumbnailHoverOverlayToggleActionsViewModelButton';
  actionRow.style.zIndex = 2018;
  actionRow.style.pointerEvents = 'auto';

  captureDownloadButtonPointerEvents(actionRow);

  let taButton = createRoundedDownloadButton(videoId, { asButton: true });
  actionRow.appendChild(taButton);
  overlay.appendChild(actionRow);

  return true;
}

export function ensureThumbnailHoverOverlayButtonNear(element) {
  if (!element) return;
  let origin =
    element instanceof Element ? element : element.parentElement || element.parentNode || null;
  if (!(origin instanceof Element)) return;

  let cardRoot = origin.closest(videoCardRootSelector);
  if (!cardRoot) return;

  let tryInject = () => {
    let overlay = cardRoot.querySelector('yt-thumbnail-hover-overlay-toggle-actions-view-model');
    if (!overlay) return false;
    return ensureThumbnailHoverOverlayButton(overlay);
  };

  if (tryInject()) return;
  requestAnimationFrame(() => {
    if (tryInject()) return;
    requestAnimationFrame(() => {
      tryInject();
    });
  });
}
