import { JSDOM } from 'jsdom';

/**
 * Set up a YouTube-like page plus extension API as globals.
 * Import content script modules dynamically after calling this, they need `chrome` on load.
 */
export function setupPage({ url = 'https://www.youtube.com/', messages = {} } = {}) {
  const dom = new JSDOM('<!doctype html><body></body>', { url, pretendToBeVisual: true });
  const { window } = dom;
  window.CSS ??= { escape: value => value };
  // jsdom has no layout and therefore no innerText
  Object.defineProperty(window.HTMLElement.prototype, 'innerText', {
    configurable: true,
    get() {
      return this.textContent;
    },
    set(value) {
      this.textContent = value;
    },
  });

  const sent = [];
  const chrome = {
    i18n: { getMessage: key => messages[key] || '' },
    storage: { local: { get: async () => ({}) }, onChanged: { addListener() {} } },
    runtime: {
      respond: () => false,
      async sendMessage(message) {
        sent.push(message);
        try {
          return { success: true, value: await chrome.runtime.respond(message) };
        } catch (e) {
          return { success: false, value: e.message };
        }
      },
    },
  };

  Object.assign(globalThis, {
    window,
    document: window.document,
    location: window.location,
    Element: window.Element,
    CSS: window.CSS,
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
    chrome,
  });
  return { dom, chrome, sent };
}

export const settle = () => new Promise(resolve => setImmediate(resolve));
