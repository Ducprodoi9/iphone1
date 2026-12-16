const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function setup(language, fetcher) {
  const storage = new Map([['ui_lang', language]]);
  const module = { exports: {} };
  const source = fs.readFileSync(path.join(__dirname, '../src/api.ts'), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const context = { module, exports: module.exports, URL, AbortController, fetch: fetcher,
    localStorage: { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) },
    window: { setTimeout: (fn, ms) => setTimeout(fn, ms < 1000 ? 0 : ms), clearTimeout } };
  vm.runInNewContext(compiled, context);
  return module.exports;
}

test('German login network errors explain retry without exposing raw WebKit Load failed', async () => {
  let calls = 0;
  const { api } = setup('de', async () => { calls++; throw new TypeError('Load failed'); });
  await assert.rejects(api('login.php', { method: 'POST', body: '{}' }), e => e.message.includes('Verbindung zum Server') && !e.message.includes('Load failed'));
  assert.equal(calls, 3);
});

test('Vietnamese login network errors follow the selected app language', async () => {
  const { api } = setup('vi', async () => { throw new TypeError('Load failed'); });
  await assert.rejects(api('login.php', { method: 'POST', body: '{}' }), /Không thể kết nối máy chủ/);
});

test('credential rejection remains a server authentication error and is not retried', async () => {
  let calls = 0;
  const { api, isAuthError } = setup('de', async () => {
    calls++;
    return { ok: false, status: 401, json: async () => ({ success: false, message: 'Sai tài khoản hoặc mật khẩu' }) };
  });
  await assert.rejects(api('login.php', { method: 'POST', body: '{}' }), e => isAuthError(e) && e.status === 401 && e.message.includes('mật khẩu'));
  assert.equal(calls, 1);
});
