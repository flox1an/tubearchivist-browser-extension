'use strict';

/* Content script entry point: wires page events to button injection and auto queue */

import { browserApi } from './api.js';
import { getCurrentPlaybackVideoId } from './dom-helpers.js';
import { cleanButtons, getMutationInjectionRoots, scheduleTAInjection } from './injection.js';
import {
  isLikeButton,
  loadLikeAutoQueuePreference,
  resetLikeQueueState,
  setLikeAutoQueueEnabled,
  trackLikedVideoState,
} from './like-tracker.js';
import { attachPlaybackListeners } from './playback.js';
import { throttled } from './throttled.js';
import {
  ensureShortsVideoPreviewButtons,
  ensureThumbnailHoverOverlayButtonNear,
} from './thumbnail-buttons.js';
import {
  loadWatchAutoQueuePreference,
  resetWatchProgressState,
  setWatchAutoQueueEnabled,
  trackWatchProgress,
} from './watch-progress.js';

const trackerRefreshThrottleMs = 250;
const watchAutoQueuePollMs = 1000;

let oldHref = document.location.href;
let navigationRefreshTimer = null;

const handleLikeButtonClick = throttled(() => {
  window.setTimeout(trackLikedVideoState, 50);
  window.setTimeout(trackLikedVideoState, 250);
}, 200);

const refreshTrackers = throttled(() => {
  attachPlaybackListeners();
  trackLikedVideoState();
}, trackerRefreshThrottleMs);

// pointerenter fires for every element on the way, check previews only once per frame
let previewCheckPending = false;

function schedulePreviewCheck() {
  if (previewCheckPending) return;
  previewCheckPending = true;
  requestAnimationFrame(() => {
    ensureShortsVideoPreviewButtons();
    requestAnimationFrame(() => {
      previewCheckPending = false;
      ensureShortsVideoPreviewButtons();
    });
  });
}

function handleHoverOverlayPointer(event) {
  ensureThumbnailHoverOverlayButtonNear(event.target);
  schedulePreviewCheck();
}

let observer = new MutationObserver(list => {
  const currentHref = document.location.href;
  if (currentHref !== oldHref) {
    scheduleNavigationRefresh();
  }
  let injectionRoots = getMutationInjectionRoots(list);
  if (injectionRoots.length > 0) {
    scheduleTAInjection(injectionRoots);
    refreshTrackers();
  }
});

observer.observe(document.body, {
  attributes: true,
  attributeFilter: ['href'],
  childList: true,
  subtree: true,
});

function scheduleNavigationRefresh(delay = 0) {
  if (navigationRefreshTimer) {
    window.clearTimeout(navigationRefreshTimer);
  }
  navigationRefreshTimer = window.setTimeout(() => {
    navigationRefreshTimer = null;
    handleHistoryNavigationRefresh();
  }, delay);
}

function handleHistoryNavigationRefresh() {
  const currentHref = document.location.href;
  if (currentHref === oldHref) {
    scheduleTAInjection();
    return;
  }
  cleanButtons();
  oldHref = currentHref;
  resetWatchProgressState(getCurrentPlaybackVideoId());
  resetLikeQueueState(getCurrentPlaybackVideoId());
  scheduleTAInjection();
  attachPlaybackListeners();
  trackLikedVideoState();
}

window.addEventListener('popstate', () => {
  scheduleNavigationRefresh();
});

window.addEventListener('pageshow', event => {
  if (event.persisted) {
    scheduleNavigationRefresh();
  }
});

document.addEventListener('yt-navigate-finish', () => {
  scheduleNavigationRefresh();
});

document.addEventListener(
  'click',
  event => {
    let button = event.target?.closest?.('button');
    if (!button || !isLikeButton(button)) return;
    handleLikeButtonClick();
  },
  true,
);
document.addEventListener('pointerenter', handleHoverOverlayPointer, true);

browserApi.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;

  if (changes.watchAutoQueue) {
    const newVal = changes.watchAutoQueue.newValue?.checked === true;
    setWatchAutoQueueEnabled(newVal);
    if (!newVal) {
      resetWatchProgressState(getCurrentPlaybackVideoId());
    } else {
      trackWatchProgress();
    }
  }

  if (changes.likeAutoQueue) {
    const newVal = changes.likeAutoQueue.newValue?.checked === true;
    setLikeAutoQueueEnabled(newVal);
    if (!newVal) {
      resetLikeQueueState(getCurrentPlaybackVideoId());
    } else {
      trackLikedVideoState();
    }
  }

  attachPlaybackListeners();
});

Promise.all([loadWatchAutoQueuePreference(), loadLikeAutoQueuePreference()]).then(() => {
  resetWatchProgressState(getCurrentPlaybackVideoId());
  resetLikeQueueState(getCurrentPlaybackVideoId());
  scheduleTAInjection();
  attachPlaybackListeners();
  window.setInterval(trackWatchProgress, watchAutoQueuePollMs);
  window.setInterval(trackLikedVideoState, watchAutoQueuePollMs);
});
