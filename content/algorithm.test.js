// reverse alpha blending 演算法測試
// 執行方式: node content/algorithm.test.js
'use strict';

var algo = require('./algorithm');

var passed = 0;
var failed = 0;

function assert(condition, msg) {
  if (!condition) { console.error('  FAIL:', msg); failed++; }
  else { console.log('  PASS:', msg); passed++; }
}

function approxEqual(a, b, eps) {
  if (typeof eps === 'undefined') eps = 0.001;
  return Math.abs(a - b) < eps;
}

// === calculateAlphaFromMask ===
console.log('\n--- calculateAlphaFromMask ---');

assert(algo.calculateAlphaFromMask(0, 0, 0) === 0,
  '(0,0,0) -> 0');

assert(algo.calculateAlphaFromMask(255, 255, 255) === 1.0,
  '(255,255,255) -> 1.0');

assert(approxEqual(algo.calculateAlphaFromMask(128, 50, 100), 128 / 255),
  '(128,50,100) -> 128/255 ≈ 0.502');

assert(algo.calculateAlphaFromMask(10, 204, 150) === 204 / 255,
  '(10,204,150) -> 204/255 = 0.8');

// === reverseAlphaBlendPixel ===
console.log('\n--- reverseAlphaBlendPixel ---');

assert(algo.reverseAlphaBlendPixel(200, 0) === 200,
  'alpha=0 -> 像素值不變');

assert(algo.reverseAlphaBlendPixel(200, 0.001) === 200,
  'alpha < 0.002 -> 像素值不變');

// 單向 round-trip: alpha=0.8, original=100
// forward: watermarked = original * (1 - alpha) + LOGO_VALUE * alpha
//        = 100 * 0.2 + 255 * 0.8 = 20 + 204 = 224
// reverse: original = (224 - 0.8 * 255) / (1 - 0.8) = (224 - 204) / 0.2 = 100
assert(algo.reverseAlphaBlendPixel(224, 0.8) === 100,
  'round-trip: alpha=0.8, watermarked=224 -> 100');

// 含四捨五入的 Round-trip: alpha=128/255, watermarked=178
// reverse: (178 - (128/255)*255) / (1 - 128/255) = (178 - 128) / (127/255)
//        = 50 / 0.498.. = 100.39.. -> round -> 100
assert(algo.reverseAlphaBlendPixel(178, 128 / 255) === 100,
  '含四捨五入的 round-trip: alpha=128/255, watermarked=178 -> 100');

// 負數 clamp: watermarked=10, alpha=128/255
// reverse: (10 - 128) / (127/255) = -118 / 0.498 = -236.9 -> clamp -> 0
assert(algo.reverseAlphaBlendPixel(10, 128 / 255) === 0,
  '負數 clamp: watermarked=10, alpha=128/255 -> 0');

// 完全透明: alpha=1.0 -> clamp 至 MAX_ALPHA=0.99，避免除以零
var fullAlphaResult = algo.reverseAlphaBlendPixel(200, 1.0);
assert(typeof fullAlphaResult === 'number' && !isNaN(fullAlphaResult) && isFinite(fullAlphaResult),
  'alpha=1.0 -> 無除以零錯誤，結果有效');

// === getWatermarkConfig ===
console.log('\n--- getWatermarkConfig ---');

assert(algo.getWatermarkConfig(1024, 1024).logoSize === 48,
  '1024x1024 -> logoSize=48 (嚴格大於 1024)');

assert(algo.getWatermarkConfig(1025, 1025).logoSize === 96,
  '1025x1025 -> logoSize=96');

assert(algo.getWatermarkConfig(2000, 800).logoSize === 48,
  '2000x800 -> logoSize=48 (高度高度不大於 1024)');

assert(algo.getWatermarkConfig(1536, 1536).marginRight === 64,
  '1536x1536 -> marginRight=64');

assert(algo.getWatermarkConfig(800, 600).marginRight === 32,
  '800x600 -> marginRight=32');

// === applyReverseAlphaBlend ===
console.log('\n--- applyReverseAlphaBlend ---');

// 遮罩值為零的像素 — 像素值不變
var imgData1 = new Uint8ClampedArray([100, 150, 200, 255]);
var maskData1 = new Uint8ClampedArray([0, 0, 0, 255]);
algo.applyReverseAlphaBlend(imgData1, maskData1);
assert(imgData1[0] === 100 && imgData1[1] === 150 && imgData1[2] === 200,
  '零值遮罩 -> 像素值不變');

// 遮罩為 alpha=0.8 的像素 (R=204, G=204, B=204 -> max=204, alpha=204/255=0.8)
// forward: original=100 -> watermarked = 100*0.2 + 255*0.8 = 224
var imgData2 = new Uint8ClampedArray([224, 224, 224, 255]);
var maskData2 = new Uint8ClampedArray([204, 204, 204, 255]);
algo.applyReverseAlphaBlend(imgData2, maskData2);
assert(imgData2[0] === 100 && imgData2[1] === 100 && imgData2[2] === 100,
  '遮罩 alpha=0.8 -> 反向混合正確');

// 連續兩個像素 — 驗證迭代處理
var imgData3 = new Uint8ClampedArray([224, 224, 224, 255, 100, 150, 200, 255]);
var maskData3 = new Uint8ClampedArray([204, 204, 204, 255, 0, 0, 0, 255]);
algo.applyReverseAlphaBlend(imgData3, maskData3);
assert(imgData3[0] === 100 && imgData3[4] === 100,
  '兩個像素：第一個已被處理，第二個（零遮罩值）未改變');

// === getWatermarkConfigs (multi-config) ===
console.log('\n--- getWatermarkConfigs ---');

var configs2048 = algo.getWatermarkConfigs(2048, 2048);
assert(Array.isArray(configs2048), '2048x2048 -> 回傳陣列');
assert(configs2048.length === 2, '2048x2048 -> 2 個設定值 (舊版 + 新版)');
assert(configs2048[0].logoSize === 96, '第一個設定 — 舊版 96px');
assert(configs2048[0].marginRight === 64, '第一個設定 marginRight=64');
assert(configs2048[0].maskKey === '96', '第一個設定 maskKey=96');
assert(configs2048[1].logoSize === 160, '第二個設定 — 新版 160px');
assert(configs2048[1].marginRight === 0, '第二個設定 marginRight=0');
assert(configs2048[1].maskKey === 'v2_160', '第二個設定 maskKey=v2_160');

var configs800 = algo.getWatermarkConfigs(800, 600);
assert(configs800.length === 1, '800x600 -> 1 個設定值 (小)');
assert(configs800[0].logoSize === 48, '小尺寸設定 logoSize=48');
assert(configs800[0].maskKey === '48', '小尺寸設定 maskKey=48');

// === detectWatermarkRegion ===
console.log('\n--- detectWatermarkRegion ---');

// 中央有明亮像素區塊 — 模擬浮水印
var fakeRegion = new Uint8ClampedArray(16 * 16 * 4);
for (var fi = 0; fi < fakeRegion.length; fi += 4) {
  fakeRegion[fi] = 50; fakeRegion[fi + 1] = 50; fakeRegion[fi + 2] = 50; fakeRegion[fi + 3] = 255;
}
for (var dy = 6; dy <= 10; dy++) {
  for (var dx = 6; dx <= 10; dx++) {
    var bi = (dy * 16 + dx) * 4;
    fakeRegion[bi] = 200; fakeRegion[bi + 1] = 200; fakeRegion[bi + 2] = 200;
  }
}
var score = algo.detectWatermarkRegion(fakeRegion, 16, 16);
assert(score > 0, '明亮像素區塊 -> 正數評分 (' + score + ')');

// 均勻的暗色背景 — 無浮水印
var darkRegion = new Uint8ClampedArray(16 * 16 * 4);
for (var di = 0; di < darkRegion.length; di += 4) {
  darkRegion[di] = 50; darkRegion[di + 1] = 50; darkRegion[di + 2] = 50; darkRegion[di + 3] = 255;
}
var darkScore = algo.detectWatermarkRegion(darkRegion, 16, 16);
assert(darkScore === 0, '均勻的暗色背景 -> 評分為 0');

// --- Task 1: processImage 返回匹配度指標 ---

// assert.strictEqual 與 assert.ok 用於 async-測試
var assert2 = {
  strictEqual: function (a, b, msg) {
    if (a !== b) { console.error('  FAIL:', msg || (String(a) + ' !== ' + String(b))); failed++; }
    else { console.log('  PASS:', msg || (String(a) + ' === ' + String(b))); passed++; }
  },
  ok: function (val, msg) {
    if (!val) { console.error('  FAIL:', msg || 'expected truthy'); failed++; }
    else { console.log('  PASS:', msg || 'truthy'); passed++; }
  }
};

console.log('\n--- Task 1: processImage 匹配度指標 ---');

(async function () {
  // 測試 1: processImage 回傳包含 blob, matchScore, configKey, matched 的物件
  if (typeof document === 'undefined') {
    console.log('SKIP: processImage 回傳包含 blob, matchScore, configKey, matched 的物件 (無 DOM 環境)');
    console.log('SKIP: 當所有評分皆低於門檻時，processImage: matched=false (無 DOM 環境)');
  } else {
    // Тест 1
    (function () {
      var canvas = document.createElement('canvas');
      canvas.width = 1200; canvas.height = 1200;
      return new Promise(function (r) { canvas.toBlob(r); }).then(function (blob) {
        var masks = { '96': new ImageData(96, 96), 'v2_160': new ImageData(160, 160) };
        return processImage(blob, masks, URL.createObjectURL);
      }).then(function (result) {
        assert2.strictEqual(typeof result, 'object', '結果為物件');
        assert2.ok('blob' in result, '包含 blob');
        assert2.ok('matchScore' in result, '包含 matchScore');
        assert2.ok('configKey' in result, '包含 configKey');
        assert2.ok('matched' in result, '包含 matched');
        assert2.ok('width' in result, '包含 width');
        assert2.ok('height' in result, '包含 height');
        assert2.strictEqual(result.width, 1200, 'width === 1200');
        assert2.strictEqual(result.height, 1200, 'height === 1200');
        assert2.ok('attemptedConfigKeys' in result, '包含 attemptedConfigKeys');
        assert2.ok(Array.isArray(result.attemptedConfigKeys), 'attemptedConfigKeys 為陣列');
      });
    })();

    // Тест 2: matched=false когда все scores ниже порога
    await (function () {
      var canvas = document.createElement('canvas');
      canvas.width = 1200; canvas.height = 1200;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 1200, 1200);
      return new Promise(function (r) { canvas.toBlob(r); }).then(function (blob) {
        var masks = { '96': new ImageData(96, 96), 'v2_160': new ImageData(160, 160) };
        return processImage(blob, masks, URL.createObjectURL);
      }).then(function (result) {
        assert2.strictEqual(result.matched, false, 'score=0 → matched=false');
        assert2.ok(result.matchScore < 30, 'matchScore < MATCH_SCORE_THRESHOLD');
        assert2.strictEqual(result.width, 1200, 'width === 1200');
        assert2.strictEqual(result.height, 1200, 'height === 1200');
        assert2.ok('attemptedConfigKeys' in result, '包含 attemptedConfigKeys');
        assert2.ok(Array.isArray(result.attemptedConfigKeys), 'attemptedConfigKeys 為陣列');
      });
    })();
  }

  // === 總計 ===
  console.log('\n=== 總計: ' + passed + ' passed, ' + failed + ' failed ===');
  if (failed > 0) process.exit(1);
})();
