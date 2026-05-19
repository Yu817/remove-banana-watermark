'use strict';
var rc = require('./remote-config');
var passed = 0;
var failed = 0;

function assert(condition, msg) {
  if (!condition) { console.error('  FAIL:', msg); failed++; return; }
  console.log('  PASS:', msg); passed++;
}

console.log('\n--- validateRemoteConfig ---');

var valid = rc.validateRemoteConfig({
  version: 1,
  urlPattern: '^https:\\/\\/example\\.com',
  intentMarkers: ['download', '下載'],
  pendingTimeout: 30000,
  announcement: null
});
assert(valid.urlPattern === '^https:\\/\\/example\\.com', '有效的 urlPattern 已接受');
assert(valid.pendingTimeout === 30000, '有效的 pendingTimeout 已接受');
assert(valid.intentMarkers.length === 2, '有效的 intentMarkers 已接受');
assert(valid.announcement === null, 'announcement null 已接受');

var badRegex = rc.validateRemoteConfig({ version: 1, urlPattern: '[invalid(' });
assert(badRegex.urlPattern === null, '無效的正則表達式 → null');

var longPattern = 'a'.repeat(501);
var tooLong = rc.validateRemoteConfig({ version: 1, urlPattern: longPattern });
assert(tooLong.urlPattern === null, 'urlPattern > 500 字元 → null');

var futureVersion = rc.validateRemoteConfig({ version: 999 });
assert(futureVersion === null, 'version > MAX → null (整份設定被忽略)');

var lowTimeout = rc.validateRemoteConfig({ version: 1, pendingTimeout: 1000 });
assert(lowTimeout.pendingTimeout === 5000, 'timeout < 5000 → 限制在 5000');
var highTimeout = rc.validateRemoteConfig({ version: 1, pendingTimeout: 999999 });
assert(highTimeout.pendingTimeout === 120000, 'timeout > 120000 → 限制在 120000');

var badMarkers = rc.validateRemoteConfig({ version: 1, intentMarkers: 'string' });
assert(badMarkers.intentMarkers === null, 'intentMarkers 不是陣列 → null');

var withAnn = rc.validateRemoteConfig({
  version: 1,
  announcement: { id: 'test-1', type: 'warning', en: 'Fix coming' }
});
assert(withAnn.announcement !== null, '包含 id + type + en 的 announcement 已接受');
assert(withAnn.announcement.id === 'test-1', 'announcement id 已儲存');

var noId = rc.validateRemoteConfig({
  version: 1,
  announcement: { type: 'warning', en: 'text' }
});
assert(noId.announcement === null, '缺乏 id 的 announcement → null');

var noEn = rc.validateRemoteConfig({
  version: 1,
  announcement: { id: 'x', type: 'warning' }
});
assert(noEn.announcement === null, '缺乏 en 文字的 announcement → null');

var empty = rc.validateRemoteConfig({});
assert(empty === null, '缺乏 version → null');

var minimal = rc.validateRemoteConfig({ version: 1 });
assert(minimal.urlPattern === null, '缺失 urlPattern → null');
assert(minimal.intentMarkers === null, '缺失 intentMarkers → null');
assert(minimal.pendingTimeout === null, '缺失 pendingTimeout → null');

console.log('\n=== 總計: ' + passed + ' passed, ' + failed + ' failed ===');
if (failed > 0) process.exit(1);
