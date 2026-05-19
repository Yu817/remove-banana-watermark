'use strict';

var TRIAL_LIMIT = Infinity;

function isRuLocale(locale) {
  return true; // 全部視為免費區域
}

function hasActiveLicense(state) {
  return true; // 永遠視為已授權
}

function shouldAllowClean(state) {
  return { allowed: true, reason: 'licensed' };
}

function shouldShowManageSubscription(state) {
  return false; // 隱藏訂閱管理按鈕
}

function shouldAllowBulkDownload(state) {
  return { allowed: true, reason: 'licensed' };
}

function hasPro(state) {
  return true; // 永遠視為 Pro 用戶
}

function shouldAllowPreset(state, presetId) {
  return { allowed: true, reason: 'pro' };
}

if (typeof window !== 'undefined') {
  window.hasPro = hasPro;
  window.shouldAllowPreset = shouldAllowPreset;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    isRuLocale: isRuLocale,
    hasActiveLicense: hasActiveLicense,
    shouldAllowClean: shouldAllowClean,
    shouldAllowBulkDownload: shouldAllowBulkDownload,
    shouldShowManageSubscription: shouldShowManageSubscription,
    hasPro: hasPro,
    shouldAllowPreset: shouldAllowPreset,
    TRIAL_LIMIT: TRIAL_LIMIT
  };
}
