'use strict';

/**
 * Parse a YouTube /watch or /shorts/ link.
 * Returns { videoId, isShorts } or null for everything else.
 */
export function parseVideoHref(href, base = window.location.href) {
  if (!href) return null;

  let url;
  try {
    url = new URL(href, base);
  } catch {
    return null;
  }
  if (url.hostname !== 'youtube.com' && !url.hostname.endsWith('.youtube.com')) return null;

  let isShorts = url.pathname.startsWith('/shorts/');
  let videoId = null;
  if (isShorts) {
    videoId = url.pathname.split('/')[2];
  } else if (url.pathname === '/watch') {
    videoId = url.searchParams.get('v');
  }
  return videoId ? { videoId, isShorts } : null;
}

export function parseShortsVideoId(href) {
  let info = parseVideoHref(href);
  return info?.isShorts ? info.videoId : null;
}
