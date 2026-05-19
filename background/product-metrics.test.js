'use strict';

var metrics = require('./product-metrics');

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

console.log('\n--- buildActivityMetrics ---');

var firstActivity = metrics.buildActivityMetrics({}, 1000);
assert(firstActivity.patch.activeDays === 1, '首次活動應建立 activeDays = 1');
assert(firstActivity.isNewActiveDay === true, '首次活動應視為新的活動日');

var sameDayActivity = metrics.buildActivityMetrics({
  activeDays: 1,
  lastActiveDate: firstActivity.patch.lastActiveDate
}, 2000);
assert(sameDayActivity.patch.activeDays === 1, '同一天活動 activeDays 不應增加');
assert(sameDayActivity.isNewActiveDay === false, '同一天活動時，新活動日標記應為 false');

var nextDayActivity = metrics.buildActivityMetrics({
  activeDays: 1,
  lastActiveDate: 'Mon Mar 02 2026'
}, new Date('2026-03-03T10:00:00Z').getTime());
assert(nextDayActivity.patch.activeDays === 2, '隔天活動時 activeDays 應增加');
assert(nextDayActivity.isNewActiveDay === true, '隔天活動時，新活動日標記應為 true');

console.log('\n--- buildCleanMetrics ---');

var firstClean = metrics.buildCleanMetrics({}, 'download', new Date('2026-03-03T09:00:00Z').getTime());
assert(firstClean.totalCleaned === 1, '首次清除應增加 totalCleaned');
assert(firstClean.todayCleaned === 1, '首次清除應建立 todayCleaned = 1');
assert(firstClean.downloadCount === 1, '下載類清除應增加 downloadCount');
assert(firstClean.cleanDays === 1, '首次清除應建立 cleanDays = 1');
assert(firstClean.firstCleanAt === firstClean.lastCleanAt, '首次清除應正確設定 firstCleanAt 與 lastCleanAt');

var sameDayClean = metrics.buildCleanMetrics({
  totalCleaned: 1,
  todayCleaned: 1,
  downloadCount: 1,
  cleanDays: 1,
  lastDate: firstClean.lastDate,
  lastCleanDate: firstClean.lastCleanDate,
  firstCleanAt: firstClean.firstCleanAt
}, 'download', new Date('2026-03-03T11:00:00Z').getTime());
assert(sameDayClean.todayCleaned === 2, '同一天清除時 todayCleaned 應增加');
assert(sameDayClean.cleanDays === 1, '同一天清除時 cleanDays 不應增加');

var nextDayClean = metrics.buildCleanMetrics({
  totalCleaned: 2,
  todayCleaned: 2,
  downloadCount: 2,
  cleanDays: 1,
  lastDate: 'Mon Mar 02 2026',
  lastCleanDate: 'Mon Mar 02 2026',
  firstCleanAt: 123
}, 'download', new Date('2026-03-03T11:00:00Z').getTime());
assert(nextDayClean.todayCleaned === 1, '隔天清除時 todayCleaned 應重設為 1');
assert(nextDayClean.cleanDays === 2, '隔天清除時 cleanDays 應增加');

console.log('\n--- buildPopupMetrics ---');

var popupMetrics = metrics.buildPopupMetrics({ popupOpenCount: 2 }, 3000);
assert(popupMetrics.popupOpenCount === 3, 'popupOpenCount 應增加 1');
assert(popupMetrics.lastPopupOpenAt === 3000, 'lastPopupOpenAt 應更新');

console.log('\n--- buildToggleMetrics ---');

var toggleOn = metrics.buildToggleMetrics({}, true, 4000);
assert(toggleOn.toggleChangeCount === 1, '首次切換應增加 toggleChangeCount');
assert(toggleOn.toggleOnCount === 1, '啟用應增加 toggleOnCount');
assert(toggleOn.toggleOffCount === 0, '啟用不應影響 toggleOffCount');

var toggleOff = metrics.buildToggleMetrics(toggleOn, false, 5000);
assert(toggleOff.toggleChangeCount === 2, '再次切換應增加 toggleChangeCount');
assert(toggleOff.toggleOffCount === 1, '停用應增加 toggleOffCount');
assert(toggleOff.lastToggleState === false, 'lastToggleState 應記錄最後狀態');

console.log('\n--- buildProInterestMetrics ---');

var popupInterest = metrics.buildProInterestMetrics({}, 'popup', 7000);
assert(popupInterest.proInterestCount === 1, '首次表達興趣應增加總數');
assert(popupInterest.proInterestPopupCount === 1, '由彈出視窗表達興趣應增加 proInterestPopupCount');
assert(popupInterest.proInterestLandingCount === 0, '由彈出視窗表達興趣不應影響 proInterestLandingCount');
assert(popupInterest.lastProInterestSurface === 'popup', '表達興趣的來源應正確儲存');

var landingInterest = metrics.buildProInterestMetrics(popupInterest, 'landing', 8000);
assert(landingInterest.proInterestCount === 2, '再次表達興趣應增加總數');
assert(landingInterest.proInterestLandingCount === 1, '由落地頁表達興趣應增加 proInterestLandingCount');
assert(landingInterest.lastProInterestSurface === 'landing', '表達興趣的最後來源應更新');
assert(landingInterest.lastProInterestAt === 8000, 'lastProInterestAt 應更新');

console.log('\n--- createAnalyticsPayload ---');

var payload = metrics.createAnalyticsPayload('uid-1', '1.0.0', 'popup_open', 'system', { a: 1 }, 6000);
assert(payload.uid === 'uid-1', 'payload 應包含 uid');
assert(payload.event === 'popup_open', 'payload 應包含 event');
assert(payload.properties.a === 1, 'payload 應包含 properties');

console.log('\n=== 總計: ' + passed + ' passed, ' + failed + ' failed ===');
if (failed > 0) process.exit(1);
