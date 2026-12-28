import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../../extension/background.js', import.meta.url), 'utf8');

/** Run background.js in a sandbox with a fake browser API and TA server. */
export function loadBackground({ storage = {}, respond = () => ({}), cookies = [] } = {}) {
  const store = {
    access: { url: 'http://ta.local', port: '8000', apiKey: 'secret' },
    ...storage,
  };
  const listeners = {};
  const requests = [];
  const logs = [];
  const timers = [];
  const event = name => ({ addListener: callback => (listeners[name] = callback) });
  const log = (...args) => logs.push(args.map(arg => JSON.stringify(arg)).join(' '));

  const context = vm.createContext({
    URL,
    URLSearchParams,
    console: { log, error: log },
    setTimeout: callback => timers.push(callback),
    fetch: async (url, options) => {
      const request = { url, ...options, body: options.body && JSON.parse(options.body) };
      requests.push(request);
      const { status = 200, body = {} } = (await respond(request)) ?? {};
      return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => (typeof body === 'string' ? JSON.parse(body) : body),
      };
    },
    chrome: {
      storage: {
        local: {
          get: async keys =>
            Object.fromEntries([keys].flat().flatMap(k => (k in store ? [[k, store[k]]] : []))),
        },
        onChanged: event('storage'),
      },
      runtime: { onMessage: event('message') },
      cookies: {
        onChanged: event('cookie'),
        getAllCookieStores: async () => [{ id: '0' }],
        getAll: async () => cookies,
      },
    },
  });
  vm.runInContext(source, context);

  return {
    store,
    listeners,
    requests,
    logs,
    runTimers: () => timers.splice(0).forEach(callback => callback()),
    // spread to get rid of the sandbox prototypes
    send: message => new Promise(resolve => listeners.message(message, {}, r => resolve({ ...r }))),
  };
}
