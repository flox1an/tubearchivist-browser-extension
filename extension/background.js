/*
extension background script listening for events
*/

'use strict';

console.log('running background.js');

let browserType = getBrowser();

// boilerplate to dedect browser type api
function getBrowser() {
  if (typeof chrome !== 'undefined') {
    if (typeof browser !== 'undefined') {
      return browser;
    } else {
      return chrome;
    }
  } else {
    console.log('failed to detect browser');
    throw 'browser detection error';
  }
}

// send get request to API backend
async function sendGet(path) {
  let access = await getAccess();
  const url = `${access.url}:${access.port}/${path}`;
  console.log('GET: ' + url);

  const rawResponse = await fetch(url, {
    method: 'GET',
    credentials: 'omit',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: 'Token ' + access.apiKey,
    },
  });

  const content = await rawResponse.json();
  return content;
}

// send post/put request to API backend
async function sendData(path, payload, method) {
  let access = await getAccess();
  const url = `${access.url}:${access.port}/${path}`;
  console.log(`${method}: ${url}`);
  if (!path.endsWith('cookie/')) console.log(`${method}: ${JSON.stringify(payload)}`);

  try {
    const rawResponse = await fetch(url, {
      method: method,
      credentials: 'omit',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: 'Token ' + access.apiKey,
      },
      body: JSON.stringify(payload),
    });
    const content = await rawResponse.json();
    return content;
  } catch (e) {
    console.error(e);
    return null;
  }
}

// read access details from storage.local
async function getAccess() {
  let storage = await browserType.storage.local.get('access');

  return storage.access;
}

// check if cookie is valid
async function getCookieState() {
  const path = 'api/appsettings/cookie/';
  let response = await sendGet(path);
  console.log('cookie state: ' + JSON.stringify(response));

  return response;
}

async function getDownloadsPage(page) {
  const path = `api/download/?filter=pending&page=${page}`;
  let response = await sendGet(path);
  return await attachBaseUrl(response);
}

async function getArchiveVideosPage(
  page,
  query = '',
  sort = 'downloaded',
  order = 'desc',
  videoType = ''
) {
  const sortField = sort === 'published' ? 'published' : 'downloaded';
  const sortOrder = order === 'asc' ? 'asc' : 'desc';
  const typeFilter =
    videoType === 'videos' || videoType === 'shorts' || videoType === 'streams' ? videoType : '';

  if (!query) {
    let params = new URLSearchParams();
    params.set('sort', sortField);
    params.set('order', sortOrder);
    params.set('page', String(page));
    if (typeFilter) {
      params.set('type', typeFilter);
    }
    const path = `api/video/?${params.toString()}`;
    let response = await sendGet(path);
    return await attachBaseUrl(response);
  }

  const searchParams = new URLSearchParams();
  searchParams.set('query', `video:${query}`);
  let searchResponse = await sendGet(`api/search/?${searchParams.toString()}`);
  let allItems = Array.isArray(searchResponse?.results?.video_results)
    ? searchResponse.results.video_results
    : [];
  if (typeFilter) {
    allItems = allItems.filter(item => item?.vid_type === typeFilter);
  }
  allItems.sort((a, b) => {
    let left;
    let right;

    if (sortField === 'published') {
      left = Date.parse(a?.published || '') || 0;
      right = Date.parse(b?.published || '') || 0;
    } else {
      left = Number(a?.date_downloaded || 0);
      right = Number(b?.date_downloaded || 0);
    }

    return sortOrder === 'asc' ? left - right : right - left;
  });

  const pageSize = 30;
  const pageFrom = Math.max(0, (Number(page) - 1) * pageSize);
  const pageItems = allItems.slice(pageFrom, pageFrom + pageSize);
  const lastPage = Math.max(1, Math.ceil(allItems.length / pageSize));

  return await attachBaseUrl({
    data: pageItems,
    paginate: {
      total_hits: allItems.length,
      page_size: pageSize,
      page_from: pageFrom,
      current_page: Number(page),
      last_page: lastPage,
      max_hits: false,
      prev_pages: null,
      next_pages: null,
      params: '',
    },
  });
}

async function getDownloadHistStats() {
  return await sendGet('api/stats/downloadhist/');
}

async function getDownloadStats() {
  return await sendGet('api/stats/download/');
}

function arrayBufferToBase64(arrayBuffer) {
  let bytes = new Uint8Array(arrayBuffer);
  let chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    let slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

const thumbnailResizeWidth = 160;
const thumbnailResizeQuality = 0.7;
const thumbnailResizedCache = new Map();

// Caches for video exists checks (optimizing performance & collapsing concurrent requests)
const videoExistsCache = new Map();
const videoExistsInflight = new Map();

async function resizeImageToWebpDataUrl(arrayBuffer) {
  let sourceBlob = new Blob([arrayBuffer]);
  let bitmap = await createImageBitmap(sourceBlob);

  let sourceWidth = bitmap.width || thumbnailResizeWidth;
  let sourceHeight = bitmap.height || Math.round((sourceWidth * 9) / 16);
  let targetWidth = Math.min(thumbnailResizeWidth, sourceWidth);
  let targetHeight = Math.max(1, Math.round((sourceHeight * targetWidth) / sourceWidth));

  let canvas = new OffscreenCanvas(targetWidth, targetHeight);
  let ctx = canvas.getContext('2d', { alpha: false });
  ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
  bitmap.close();

  let webpBlob = await canvas.convertToBlob({
    type: 'image/webp',
    quality: thumbnailResizeQuality,
  });
  let webpBuffer = await webpBlob.arrayBuffer();
  let base64 = arrayBufferToBase64(webpBuffer);
  return {
    contentType: 'image/webp',
    base64,
  };
}

async function getThumbnailBytes(thumbPath) {
  if (!thumbPath) return null;

  let access = await getAccess();
  let baseUrl = `${access.url}:${access.port}/`;
  let thumbUrl = new URL(thumbPath, baseUrl).href;
  if (thumbnailResizedCache.has(thumbUrl)) {
    return thumbnailResizedCache.get(thumbUrl);
  }

  let response = await fetch(thumbUrl, {
    method: 'GET',
    credentials: 'omit',
    headers: {
      Authorization: 'Token ' + access.apiKey,
    },
  });

  if (!response.ok) {
    throw new Error(`Thumbnail request failed (${response.status})`);
  }

  let buffer = await response.arrayBuffer();
  try {
    let resized = await resizeImageToWebpDataUrl(buffer);
    thumbnailResizedCache.set(thumbUrl, resized);
    return resized;
  } catch (error) {
    console.log('thumbnail resize failed, falling back to original', error);
    let contentType = response.headers.get('content-type') || 'image/jpeg';
    let base64 = arrayBufferToBase64(buffer);
    let originalPayload = {
      contentType,
      base64,
    };
    thumbnailResizedCache.set(thumbUrl, originalPayload);
    return originalPayload;
  }
}

async function attachBaseUrl(response) {
  if (!Array.isArray(response?.data)) return response;

  let access = await getAccess();
  let baseUrl = `${access.url}:${access.port}/`;
  response.data = response.data.map(item => ({
    ...item,
    ta_base_url: baseUrl,
  }));

  return response;
}

// send ping to server
async function verifyConnection() {
  const path = 'api/ping/';
  let message = await sendGet(path);
  console.log('verify connection: ' + JSON.stringify(message));

  if (message?.response === 'pong') {
    return true;
  } else if (message?.detail) {
    throw new Error(message.detail);
  } else {
    throw new Error(`got unknown message ${JSON.stringify(message)}`);
  }
}

// send youtube link from injected buttons
async function download(url) {
  // Clear any cached non-existence for this video ID
  videoExistsCache.delete(url);

  let options = await browserType.storage.local.get(['autostart', 'fastAdd']);
  let params = new URLSearchParams();
  if (options.autostart?.checked) params.set('autostart', 'true');
  if (options.fastAdd?.checked) params.set('flat', 'true');
  let query = params.toString();
  let apiURL = `api/download/${query ? `?${query}` : ''}`;
  return await sendData(
    apiURL,
    {
      data: [
        {
          youtube_id: url,
          status: 'pending',
        },
      ],
    },
    'POST'
  );
}

async function subscribe(url, subscribed) {
  return await sendData(
    'api/channel/',
    {
      data: [
        {
          channel_id: url,
          channel_subscribed: subscribed,
        },
      ],
    },
    'POST'
  );
}

async function videoExists(id) {
  // Check memory cache first
  if (videoExistsCache.has(id)) {
    const entry = videoExistsCache.get(id);
    if (entry.expiresAt > Date.now()) {
      return entry.value;
    }
    videoExistsCache.delete(id);
  }

  // Check if there is an in-flight request for this video ID
  if (videoExistsInflight.has(id)) {
    return videoExistsInflight.get(id);
  }

  const promise = (async () => {
    try {
      const path = `api/video/${id}/`;
      let response = await sendGet(path);
      let value = false;
      let ttl = 2 * 60 * 1000; // Negative TTL: 2 minutes if it doesn't exist

      if (response && !response.error) {
        let access = await getAccess();
        value = new URL(`video/${id}/`, `${access.url}:${access.port}/`).href;
        ttl = 24 * 60 * 60 * 1000; // Positive TTL: 24 hours if it exists
      }

      videoExistsCache.set(id, { value, expiresAt: Date.now() + ttl });
      return value;
    } finally {
      videoExistsInflight.delete(id);
    }
  })();

  videoExistsInflight.set(id, promise);
  return promise;
}

async function getChannel(channelHandle) {
  const path = `api/channel/search/?q=${channelHandle}`;
  try {
    return await sendGet(path);
  } catch {
    return false;
  }
}

async function cookieStr(cookieLines) {
  const path = 'api/appsettings/cookie/';
  let payload = {
    cookie: cookieLines.join('\n'),
  };
  let response = await sendData(path, payload, 'PUT');

  return response;
}

function buildCookieLine(cookie) {
  // 2nd argument controls subdomains, and must match leading dot in domain
  let includeSubdomains = cookie.domain.startsWith('.') ? 'TRUE' : 'FALSE';

  return [
    cookie.domain,
    includeSubdomains,
    cookie.path,
    cookie.httpOnly.toString().toUpperCase(),
    Math.trunc(cookie.expirationDate) || 0,
    cookie.name,
    cookie.value,
  ].join('\t');
}

async function getCookieLines() {
  const acceptableDomains = ['.youtube.com', 'youtube.com', 'www.youtube.com'];
  let cookieStores = await browserType.cookies.getAllCookieStores();
  let cookieLines = [
    '# Netscape HTTP Cookie File',
    '# https://curl.haxx.se/rfc/cookie_spec.html',
    '# This is a generated file! Do not edit.\n',
  ];
  for (let i = 0; i < cookieStores.length; i++) {
    const cookieStore = cookieStores[i];
    let allCookiesStore = await browserType.cookies.getAll({
      domain: '.youtube.com',
      storeId: cookieStore['id'],
    });
    for (let j = 0; j < allCookiesStore.length; j++) {
      const cookie = allCookiesStore[j];
      if (acceptableDomains.includes(cookie.domain)) {
        cookieLines.push(buildCookieLine(cookie));
      }
    }
  }
  return cookieLines;
}

async function sendCookies() {
  console.log('function sendCookies');
  let cookieLines = await getCookieLines();
  let response = cookieStr(cookieLines);

  return response;
}

let listenerEnabled = false;
let isThrottled = false;

async function handleContinuousCookie(checked) {
  listenerEnabled = checked === true;
  console.log(`Cookie listener ${listenerEnabled ? 'enabled' : 'disabled'}`);
}

async function onCookieChange(changeInfo) {
  let continuousSync = listenerEnabled;

  if (!continuousSync) {
    let data = await browserType.storage.local.get('continuousSync');
    continuousSync = data?.continuousSync?.checked === true;
    listenerEnabled = continuousSync;
  }

  if (!continuousSync) {
    return;
  }

  if (!isThrottled) {
    isThrottled = true;

    console.log('Cookie event detected:', changeInfo);

    await sendCookies();

    setTimeout(() => {
      isThrottled = false;
    }, 10000);
  }
}

/*
process and return message if needed
the following messages are supported:
type Message =
  | { type: 'verify' }
  | { type: 'cookieState' }
  | { type: 'sendCookie' }
  | { type: 'getCookieLines' }
  | { type: 'getDownloadsPage', page: number }
  | { type: 'getArchiveVideosPage', page: number, query?: string, sort?: string, order?: string, videoType?: string }
  | { type: 'getDownloadHistStats' }
  | { type: 'getDownloadStats' }
  | { type: 'getThumbnailBytes', thumbPath: string }
  | { type: 'continuousSync', checked: boolean }
  | { type: 'download', url: string }
  | { type: 'subscribe', url: string }
  | { type: 'unsubscribe', url: string }
  | { type: 'videoExists', id: string }
  | { type: 'getChannel', url: string }
*/
function handleMessage(request, sender, sendResponse) {
  console.log('message background.js listener got message', request);

  // this function must return the value `true` in chrome to signal the response will be async;
  // it cannot return a promise
  // so in order to use async/await, we need a wrapper
  (async () => {
    switch (request.type) {
      case 'verify': {
        return await verifyConnection();
      }
      case 'cookieState': {
        return await getCookieState();
      }
      case 'sendCookie': {
        return await sendCookies();
      }
      case 'getCookieLines': {
        return await getCookieLines();
      }
      case 'getDownloadsPage': {
        return await getDownloadsPage(request.page);
      }
      case 'getArchiveVideosPage': {
        return await getArchiveVideosPage(
          request.page,
          request.query || '',
          request.sort || 'downloaded',
          request.order || 'desc',
          request.videoType || ''
        );
      }
      case 'getDownloadHistStats': {
        return await getDownloadHistStats();
      }
      case 'getDownloadStats': {
        return await getDownloadStats();
      }
      case 'getThumbnailBytes': {
        return await getThumbnailBytes(request.thumbPath);
      }
      case 'continuousSync': {
        return await handleContinuousCookie(request.checked);
      }
      case 'download': {
        return await download(request.url);
      }
      case 'subscribe': {
        return await subscribe(request.url, true);
      }
      case 'unsubscribe': {
        let channel = await getChannel(request.url);
        return await subscribe(channel.channel_id, false);
      }
      case 'videoExists': {
        return await videoExists(request.videoId);
      }
      case 'getChannel': {
        return await getChannel(request.channelHandle);
      }
      default: {
        let err = new Error(`unknown message type ${JSON.stringify(request.type)}`);
        console.log(err);
        throw err;
      }
    }
  })()
    .then(value => sendResponse({ success: true, value }))
    .catch(e => {
      console.log(e);
      let message = e?.message ?? e;
      if (message === 'Failed to fetch') {
        // chrome's error message for failed `fetch` is not very user-friendly
        message = 'Could not connect to server';
      }
      sendResponse({ success: false, value: message });
    });
  return true;
}

browserType.runtime.onMessage.addListener(handleMessage);
browserType.cookies.onChanged.addListener(onCookieChange);
