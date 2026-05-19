'use strict';

var matcher = require('./download-url');

var passed = 0;
var failed = 0;

function assert(condition, msg) {
  if (!condition) {
    console.error('  FAIL:', msg);
    failed++;
    return;
  }
  console.log('  PASS:', msg);
  passed++;
}

console.log('\n--- isGeminiDownloadUrl ---');

// rd-gg/ googleusercontent.com — 舊網域
assert(
  matcher.isGeminiDownloadUrl('https://lh3.googleusercontent.com/rd-gg/AMW1TPqbjlg8_example=s1024-rj?alr=yes') === true,
  'rd-gg/ googleusercontent.com — 進行攔截'
);

// rd-gg/ google.com — 中間節點，但正則表達式可匹配（藉由 content.js 中的 content-type 過濾）
assert(
  matcher.isGeminiDownloadUrl('https://lh3.google.com/rd-gg/AMW1TPrdul3lv2Nr_SN_mhx_LH1x5w8R2xAwJGv0wPrUJuRvR0p47QZk') === true,
  'rd-gg/ google.com — 進行攔截（中間節點藉由 content-type 過濾）'
);

// rd-gg/ usercontent.google.com — EN-US CDN
assert(
  matcher.isGeminiDownloadUrl('https://work.fife.usercontent.google.com/rd-gg-dl/AOI_d_test123') === true,
  'rd-gg-dl/ usercontent.google.com — EN-US CDN，進行攔截'
);

// rd-gg-dl/ — 來自真實擴充功能記錄的下載網址格式。
// 現在 content.js 中的 downloadPending 應該可以避免在聊天室中的誤判。
assert(
  matcher.isGeminiDownloadUrl('https://lh3.googleusercontent.com/rd-gg-dl/AOI_d_example=s1024-rj') === true,
  'rd-gg-dl/ — 作為下載格式進行攔截'
);

// gg-dl/ — 生成時預先載入，顯示在聊天室中
assert(
  matcher.isGeminiDownloadUrl('https://lh3.googleusercontent.com/gg-dl/AOI_d_example=s1024-rj') === false,
  'gg-dl/ — 聊天室預先載入，不進行攔截'
);

// gg/ — 縮圖、頭像
assert(
  matcher.isGeminiDownloadUrl('https://lh3.googleusercontent.com/gg/AMW1TP_example=s1024-rj') === false,
  'gg/ — 縮圖，不進行攔截'
);

// 第三方網域
assert(
  matcher.isGeminiDownloadUrl('https://example.com/rd-gg/AMW1TP_example') === false,
  '第三方網域 — 不進行攔截'
);

// 頭像
assert(
  matcher.isGeminiDownloadUrl('https://lh3.googleusercontent.com/ogw/avatar=s32') === false,
  '頭像 — 不進行攔截'
);

// --- Remote regex ---
console.log('\n--- setRemoteUrlPattern ---');

matcher.setRemoteUrlPattern('^https:\\/\\/custom\\.cdn\\.com\\/download\\/');
assert(
  matcher.isGeminiDownloadUrl('https://custom.cdn.com/download/image123') === true,
  '遠端正則表達式匹配自訂 CDN'
);
assert(
  matcher.isGeminiDownloadUrl('https://lh3.googleusercontent.com/rd-gg/test123') === false,
  '遠端正則表達式不匹配舊規則（已被取代）'
);

matcher.setRemoteUrlPattern(null);
assert(
  matcher.isGeminiDownloadUrl('https://lh3.googleusercontent.com/rd-gg/test123') === true,
  '重設遠端正則表達式後 → 寫死的硬編碼正則表達式正常運作'
);

matcher.setRemoteUrlPattern('[invalid(');
assert(
  matcher.isGeminiDownloadUrl('https://lh3.googleusercontent.com/rd-gg/test123') === true,
  '無效的遠端正則表達式 → 降級使用寫死的主正則表達式'
);

console.log('\n=== 總計: ' + passed + ' passed, ' + failed + ' failed ===');
if (failed > 0) process.exit(1);
