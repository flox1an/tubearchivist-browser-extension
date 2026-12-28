'use strict';

/* Forward events of the active player to the auto queue trackers */

import { getPlaybackPlayer } from './dom-helpers.js';
import { likeAutoQueueEnabled, trackLikedVideoState } from './like-tracker.js';
import { trackWatchProgress, watchAutoQueueEnabled } from './watch-progress.js';

const playbackEvents = [
  'timeupdate',
  'play',
  'playing',
  'pause',
  'loadedmetadata',
  'durationchange',
  'seeking',
  'seeked',
];

let activePlayer = null;

function handlePlaybackEvent() {
  trackWatchProgress();
  trackLikedVideoState();
}

function detachPlaybackListeners() {
  playbackEvents.forEach(name => activePlayer?.removeEventListener(name, handlePlaybackEvent));
  activePlayer = null;
}

export function attachPlaybackListeners() {
  if (!watchAutoQueueEnabled && !likeAutoQueueEnabled) {
    detachPlaybackListeners();
    return;
  }

  let player = getPlaybackPlayer();
  if (player === activePlayer) return;

  detachPlaybackListeners();
  activePlayer = player;
  playbackEvents.forEach(name => activePlayer?.addEventListener(name, handlePlaybackEvent));
}
