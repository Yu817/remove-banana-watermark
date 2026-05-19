'use strict';

var intent = require('./download-intent');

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

console.log('\n--- isDownloadIntentText ---');

assert(
  intent.isDownloadIntentText('Download full image') === true,
  'English download label arms interception'
);

assert(
  intent.isDownloadIntentText('下載完整圖片') === true,
  'Traditional Chinese download label arms interception'
);

assert(
  intent.isDownloadIntentText('Describe this image') === false,
  'Unrelated action does not arm interception'
);

assert(
  intent.isDownloadIntentText('') === false,
  'Empty text does not arm interception'
);

console.log('\n--- shouldArmDownloadFromEvent (textContent limit) ---');

// Mock composedPath: element with short textContent "Download" -> should arm
(function () {
  var smallNode = {
    nodeType: 1,
    getAttribute: function () { return ''; },
    textContent: 'Download full image'
  };
  var event = {
    composedPath: function () { return [smallNode]; }
  };
  assert(
    intent.shouldArmDownloadFromEvent(event) === true,
    '小元素含 "Download" 應觸發攔截'
  );
})();

// Mock composedPath: body with huge textContent containing "下載" -> should NOT arm
(function () {
  var bigText = 'x'.repeat(5000) + '下載圖片' + 'y'.repeat(5000);
  var bodyNode = {
    nodeType: 1,
    getAttribute: function () { return ''; },
    textContent: bigText
  };
  var event = {
    composedPath: function () { return [bodyNode]; }
  };
  assert(
    intent.shouldArmDownloadFromEvent(event) === false,
    '大元素 (body) 僅在 textContent 包含 "下載" 不應觸發攔截'
  );
})();

// aria-label on large element still works
(function () {
  var bigNode = {
    nodeType: 1,
    getAttribute: function (name) { return name === 'aria-label' ? '下載圖片' : ''; },
    textContent: 'x'.repeat(10000)
  };
  var event = {
    composedPath: function () { return [bigNode]; }
  };
  assert(
    intent.shouldArmDownloadFromEvent(event) === true,
    '即使在大元素上，aria-label 包含 "下載" 仍應觸發攔截'
  );
})();

console.log('\n=== 總計: ' + passed + ' passed, ' + failed + ' failed ===');
if (failed > 0) process.exit(1);
