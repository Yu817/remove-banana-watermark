'use strict';
var trial = require('./trial');
var assert = require('assert');
var passed = 0;
var failed = 0;

function test(name, fn) {
  try { fn(); passed++; console.log('  OK: ' + name); }
  catch (e) { failed++; console.error('  FAIL: ' + name + ' — ' + e.message); }
}

console.log('trial.js tests');

test('isRuLocale — ru', function () {
  assert.strictEqual(trial.isRuLocale('ru'), true);
});
test('isRuLocale — ru-RU', function () {
  assert.strictEqual(trial.isRuLocale('ru-RU'), true);
});
test('isRuLocale — en', function () {
  assert.strictEqual(trial.isRuLocale('en'), false);
});
test('isRuLocale — en-US', function () {
  assert.strictEqual(trial.isRuLocale('en-US'), false);
});

test('shouldAllowClean — RU locale always true', function () {
  var r = trial.shouldAllowClean({ isRu: true, hasLicense: false, trialUsed: 999 });
  assert.strictEqual(r.allowed, true);
  assert.strictEqual(r.reason, 'ru');
});

test('shouldAllowClean — lifetime license (no expiresAt)', function () {
  var r = trial.shouldAllowClean({ isRu: false, hasLicense: true, trialUsed: 999 });
  assert.strictEqual(r.allowed, true);
  assert.strictEqual(r.reason, 'licensed');
});

test('shouldAllowClean — lifetime license (expiresAt=null)', function () {
  var r = trial.shouldAllowClean({ isRu: false, hasLicense: true, expiresAt: null, trialUsed: 999 });
  assert.strictEqual(r.allowed, true);
  assert.strictEqual(r.reason, 'licensed');
});

test('shouldAllowClean — active subscription', function () {
  var future = new Date(Date.now() + 86400000).toISOString();
  var r = trial.shouldAllowClean({ isRu: false, hasLicense: true, expiresAt: future });
  assert.strictEqual(r.allowed, true);
  assert.strictEqual(r.reason, 'subscribed');
  assert.strictEqual(r.expiresAt, future);
});

test('shouldAllowClean — expired subscription', function () {
  var past = new Date(Date.now() - 86400000).toISOString();
  var r = trial.shouldAllowClean({ isRu: false, hasLicense: true, expiresAt: past });
  assert.strictEqual(r.allowed, false);
  assert.strictEqual(r.reason, 'subscription_expired');
});

test('shouldAllowClean — trial not exhausted', function () {
  var r = trial.shouldAllowClean({ isRu: false, hasLicense: false, trialUsed: 5 });
  assert.strictEqual(r.allowed, true);
  assert.strictEqual(r.reason, 'trial');
  assert.strictEqual(r.remaining, 10);
});

test('shouldAllowClean — trial exhausted', function () {
  var r = trial.shouldAllowClean({ isRu: false, hasLicense: false, trialUsed: 15 });
  assert.strictEqual(r.allowed, false);
  assert.strictEqual(r.reason, 'trial_ended');
});

test('shouldAllowBulkDownload — RU locale always true', function () {
  var r = trial.shouldAllowBulkDownload({ isRu: true, hasLicense: false, trialUsed: 999 });
  assert.strictEqual(r.allowed, true);
  assert.strictEqual(r.reason, 'ru');
});

test('shouldAllowBulkDownload — active lifetime license', function () {
  var r = trial.shouldAllowBulkDownload({ isRu: false, hasLicense: true, expiresAt: null });
  assert.strictEqual(r.allowed, true);
  assert.strictEqual(r.reason, 'licensed');
});

test('shouldAllowBulkDownload — active subscription', function () {
  var future = new Date(Date.now() + 86400000).toISOString();
  var r = trial.shouldAllowBulkDownload({ isRu: false, hasLicense: true, expiresAt: future });
  assert.strictEqual(r.allowed, true);
  assert.strictEqual(r.reason, 'subscribed');
  assert.strictEqual(r.expiresAt, future);
});

test('shouldAllowBulkDownload — expired subscription', function () {
  var past = new Date(Date.now() - 86400000).toISOString();
  var r = trial.shouldAllowBulkDownload({ isRu: false, hasLicense: true, expiresAt: past });
  assert.strictEqual(r.allowed, false);
  assert.strictEqual(r.reason, 'subscription_expired');
});

test('shouldAllowBulkDownload — trial is not enough', function () {
  var r = trial.shouldAllowBulkDownload({ isRu: false, hasLicense: false, trialUsed: 0 });
  assert.strictEqual(r.allowed, false);
  assert.strictEqual(r.reason, 'pro_required');
});

test('shouldAllowClean — trial at limit', function () {
  var r = trial.shouldAllowClean({ isRu: false, hasLicense: false, trialUsed: 14 });
  assert.strictEqual(r.allowed, true);
  assert.strictEqual(r.remaining, 1);
});

test('TRIAL_LIMIT is 15', function () {
  assert.strictEqual(trial.TRIAL_LIMIT, 15);
});

// --- shouldShowManageSubscription ---

test('shouldShowManageSubscription — no state → false', function () {
  assert.strictEqual(trial.shouldShowManageSubscription(null), false);
  assert.strictEqual(trial.shouldShowManageSubscription(undefined), false);
});

test('shouldShowManageSubscription — no license → false', function () {
  assert.strictEqual(trial.shouldShowManageSubscription({ hasLicense: false, plan: 'monthly' }), false);
});

test('shouldShowManageSubscription — lifetime → false', function () {
  assert.strictEqual(trial.shouldShowManageSubscription({ hasLicense: true, plan: 'lifetime' }), false);
});

test('shouldShowManageSubscription — stars_30d → false', function () {
  assert.strictEqual(trial.shouldShowManageSubscription({ hasLicense: true, plan: 'stars_30d' }), false);
});

test('shouldShowManageSubscription — missing plan → false', function () {
  assert.strictEqual(trial.shouldShowManageSubscription({ hasLicense: true }), false);
});

test('shouldShowManageSubscription — monthly → true', function () {
  assert.strictEqual(trial.shouldShowManageSubscription({ hasLicense: true, plan: 'monthly' }), true);
});

test('shouldShowManageSubscription — yearly → true', function () {
  assert.strictEqual(trial.shouldShowManageSubscription({ hasLicense: true, plan: 'yearly' }), true);
});

// --- hasPro ---

var futureDate = new Date(Date.now() + 86400000).toISOString();
var pastDate = new Date(Date.now() - 86400000).toISOString();

test('hasPro — active license', function () {
  assert.strictEqual(trial.hasPro({ hasLicense: true, expiresAt: futureDate }), true);
});
test('hasPro — expired', function () {
  assert.strictEqual(trial.hasPro({ hasLicense: true, expiresAt: pastDate }), false);
});
test('hasPro — lifetime (no expiresAt)', function () {
  assert.strictEqual(trial.hasPro({ hasLicense: true }), true);
});
test('hasPro — no license', function () {
  assert.strictEqual(trial.hasPro({ hasLicense: false }), false);
});

// --- shouldAllowPreset ---

test('shouldAllowPreset — original always allowed', function () {
  var r = trial.shouldAllowPreset({ isRu: false, hasLicense: false }, 'original');
  assert.strictEqual(r.allowed, true);
});
test('shouldAllowPreset — PRO user allowed', function () {
  var r = trial.shouldAllowPreset({ isRu: false, hasLicense: true, expiresAt: futureDate }, 'square');
  assert.strictEqual(r.allowed, true);
});
test('shouldAllowPreset — non-PRO EN blocked upgrade', function () {
  var r = trial.shouldAllowPreset({ isRu: false, hasLicense: false }, 'square');
  assert.strictEqual(r.reason, 'upgrade_required');
});
test('shouldAllowPreset — RU blocked waitlist', function () {
  var r = trial.shouldAllowPreset({ isRu: true, hasLicense: false }, 'square');
  assert.strictEqual(r.reason, 'ru_waitlist');
});
test('shouldAllowPreset — RU PRO allowed', function () {
  var r = trial.shouldAllowPreset({ isRu: true, hasLicense: true }, 'square');
  assert.strictEqual(r.allowed, true);
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed > 0) process.exit(1);
