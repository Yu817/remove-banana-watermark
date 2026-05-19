// Banana Clean: 本地產品指標與分析承載資料 (payload)
'use strict';

function getDayKey(now) {
  return new Date(now).toDateString();
}

function buildActivityMetrics(data, now) {
  var dayKey = getDayKey(now);
  var isNewActiveDay = data.lastActiveDate !== dayKey;

  return {
    patch: {
      installedAt: data.installedAt || now,
      lastActiveAt: now,
      lastActiveDate: dayKey,
      activeDays: isNewActiveDay ? (data.activeDays || 0) + 1 : (data.activeDays || 0)
    },
    isNewActiveDay: isNewActiveDay
  };
}

function buildCleanMetrics(data, source, now) {
  var dayKey = getDayKey(now);
  var isNewDay = data.lastDate !== dayKey;
  var isNewCleanDay = data.lastCleanDate !== dayKey;

  return {
    totalCleaned: (data.totalCleaned || 0) + 1,
    todayCleaned: isNewDay ? 1 : (data.todayCleaned || 0) + 1,
    downloadCount: (isNewDay ? 0 : (data.downloadCount || 0)) + (source === 'download' ? 1 : 0),
    chatCount: (isNewDay ? 0 : (data.chatCount || 0)) + (source === 'chat' ? 1 : 0),
    lastDate: dayKey,
    firstCleanAt: data.firstCleanAt || now,
    lastCleanAt: now,
    lastCleanDate: dayKey,
    cleanDays: isNewCleanDay ? (data.cleanDays || 0) + 1 : (data.cleanDays || 0)
  };
}

function buildPopupMetrics(data, now) {
  return {
    popupOpenCount: (data.popupOpenCount || 0) + 1,
    lastPopupOpenAt: now
  };
}

function buildToggleMetrics(data, isEnabled, now) {
  return {
    toggleChangeCount: (data.toggleChangeCount || 0) + 1,
    toggleOnCount: (data.toggleOnCount || 0) + (isEnabled ? 1 : 0),
    toggleOffCount: (data.toggleOffCount || 0) + (isEnabled ? 0 : 1),
    lastToggleAt: now,
    lastToggleState: !!isEnabled
  };
}

function buildProInterestMetrics(data, surface, now) {
  var s = surface || 'popup';

  return {
    proInterestCount: (data.proInterestCount || 0) + 1,
    proInterestPopupCount: (data.proInterestPopupCount || 0) + (s === 'popup' ? 1 : 0),
    proInterestLandingCount: (data.proInterestLandingCount || 0) + (s === 'landing' ? 1 : 0),
    proInterestToastCount: (data.proInterestToastCount || 0) + (s === 'toast' ? 1 : 0),
    lastProInterestAt: now,
    lastProInterestSurface: s
  };
}

function createAnalyticsPayload(uid, version, eventType, source, properties, now, locale) {
  var payload = {
    uid: uid,
    event: eventType,
    source: source,
    ts: now,
    v: version,
    properties: properties || {}
  };
  if (locale) payload.locale = locale;
  return payload;
}

var BananaProductMetrics = {
  buildActivityMetrics: buildActivityMetrics,
  buildCleanMetrics: buildCleanMetrics,
  buildPopupMetrics: buildPopupMetrics,
  buildToggleMetrics: buildToggleMetrics,
  buildProInterestMetrics: buildProInterestMetrics,
  createAnalyticsPayload: createAnalyticsPayload
};

if (typeof self !== 'undefined') {
  self.BananaProductMetrics = BananaProductMetrics;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = BananaProductMetrics;
}
