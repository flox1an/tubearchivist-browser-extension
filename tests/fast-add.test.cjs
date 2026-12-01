const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

(async () => {
  let options = {};
  let requestUrl;
  const chrome = {
    storage: { local: { get: async key => key === 'access'
      ? { access: { url: 'http://localhost', port: '8000', apiKey: 'test' } }
      : options } },
    runtime: { onMessage: { addListener() {} } },
    cookies: { onChanged: { addListener() {} } },
  };
  const context = vm.createContext({ chrome, URLSearchParams, console, fetch: async url => {
    requestUrl = url;
    return { json: async () => ({}) };
  } });
  vm.runInContext(fs.readFileSync('extension/background.js', 'utf8'), context);
  for (const [settings, query] of [
    [{}, ''],
    [{ fastAdd: { checked: true } }, '?flat=true'],
    [{ autostart: { checked: true } }, '?autostart=true'],
    [{ autostart: { checked: true }, fastAdd: { checked: true } }, '?autostart=true&flat=true'],
  ]) {
    options = settings;
    await context.download('video-id');
    assert.equal(requestUrl, `http://localhost:8000/api/download/${query}`);
  }
  console.log('Fast Add download options: OK');
})().catch(error => { console.error(error); process.exitCode = 1; });
