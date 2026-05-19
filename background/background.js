// Banana Clean: background service worker
// 計數器、徽章、分析
'use strict';

importScripts('product-metrics.js');

// --- 分析：端點 (為空則停用) ---
var ANALYTICS_URL = 'https://nanobanana-clean.ru/collect';

// --- 取得或建立匿名使用者 UUID ---
function getOrCreateUserId(callback) {
  chrome.storage.local.get(['userId'], function (data) {
    if (data.userId) return callback(data.userId);
    var uid = crypto.randomUUID();
    chrome.storage.local.set({ userId: uid }, function () {
      callback(uid);
    });
  });
}

// --- 使用者語言環境 (用於 RU/EN 區分) ---
var userLocale = chrome.i18n.getUILanguage() || 'en';

// --- 用於伺服器端試用的裝置指紋 (Fingerprint) ---
function computeFingerprint() {
  var raw = [
    navigator.userAgent,
    navigator.language,
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    navigator.hardwareConcurrency || 0
  ].join('|');
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)).then(function (buf) {
    return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  });
}

function syncTrialWithServer() {
  if (userLocale.indexOf('ru') === 0) return;
  computeFingerprint().then(function (fp) {
    chrome.storage.local.set({ deviceFingerprint: fp });
    fetch('https://banana-clean.app/api/trial-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fp: fp })
    })
    .then(function (res) { return res.json(); })
    .then(function (data) {
      if (typeof data.used === 'number') {
        chrome.storage.sync.get(['trialUsed'], function (sync) {
          var serverVal = data.used;
          var localVal = sync.trialUsed || 0;
          // 取最大值 — 伺服器記錄值不能小於實際值
          chrome.storage.sync.set({ trialUsed: Math.max(serverVal, localVal) });
        });
      }
    })
    .catch(function () {});
  });
}

function reportTrialUse() {
  // RU 使用者免費使用，有效訂閱者不屬於試用期 —
  // 伺服器試用計數器不應影響他們。
  if (userLocale && userLocale.indexOf('ru') === 0) return;
  chrome.storage.sync.get(['licenseKey', 'expiresAt'], function (sync) {
    var hasActive = !!sync.licenseKey && (!sync.expiresAt || new Date(sync.expiresAt) > new Date());
    if (hasActive) return;
    chrome.storage.local.get(['deviceFingerprint'], function (data) {
      if (!data.deviceFingerprint) return;
      fetch('https://banana-clean.app/api/trial-use', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fp: data.deviceFingerprint })
      })
      .then(function (res) { return res.json(); })
      .then(function (resp) {
        // 依伺服器同步本地計數。防堵重新安裝漏洞：
        // 重新安裝時本地 trialUsed = 0，但伺服器仍保有該裝置指紋 (fingerprint)
        // → 透過 Math.max 拉取伺服器端的數值 (離線安全)。
        if (!resp || typeof resp.used !== 'number') return;
        chrome.storage.sync.get(['trialUsed'], function (s) {
          var localVal = s.trialUsed || 0;
          var newVal = Math.max(resp.used, localVal);
          if (newVal !== localVal) chrome.storage.sync.set({ trialUsed: newVal });
        });
      })
      .catch(function () {});
    });
  });
}

// --- 傳送分析事件 ---
function sendAnalytics(eventType, source, properties) {
  if (!ANALYTICS_URL) return;
  getOrCreateUserId(function (uid) {
    fetch(ANALYTICS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(BananaProductMetrics.createAnalyticsPayload(
        uid,
        chrome.runtime.getManifest().version,
        eventType,
        source,
        properties,
        Date.now(),
        userLocale
      ))
    }).catch(function () {});
  });
}

function getStorageData(callback) {
  chrome.storage.local.get(null, callback);
}

function touchActivity(callback) {
  var now = Date.now();
  getStorageData(function (data) {
    var result = BananaProductMetrics.buildActivityMetrics(data, now);
    chrome.storage.local.set(result.patch, function () {
      callback(result);
    });
  });
}

function trackActiveDay(result) {
  if (!result.isNewActiveDay) return;
  sendAnalytics('active_day', 'system', {
    activeDays: result.patch.activeDays
  });
}

function updateCounter(tabId, source, callback) {
  var now = Date.now();
  getStorageData(function (data) {
    var patch = BananaProductMetrics.buildCleanMetrics(data, source, now);
    chrome.storage.local.set(patch, function () {
      showBadge(tabId);
      if (callback) callback(patch);
    });
  });
}

function trackPopupOpen(callback) {
  var now = Date.now();
  getStorageData(function (data) {
    var patch = BananaProductMetrics.buildPopupMetrics(data, now);
    chrome.storage.local.set(patch, function () {
      if (callback) callback(patch, data);
    });
  });
}

function trackToggleChange(isEnabled, callback) {
  var now = Date.now();
  getStorageData(function (data) {
    var patch = BananaProductMetrics.buildToggleMetrics(data, isEnabled, now);
    chrome.storage.local.set(patch, function () {
      if (callback) callback(patch);
    });
  });
}

function trackProInterest(surface, callback) {
  var now = Date.now();
  getStorageData(function (data) {
    var patch = BananaProductMetrics.buildProInterestMetrics(data, surface, now);
    chrome.storage.local.set(patch, function () {
      if (callback) callback(patch);
    });
  });
}

function handleImageProcessed(tabId, source, fetchDelta) {
  touchActivity(function (activityResult) {
    trackActiveDay(activityResult);
    updateCounter(tabId, source, function (patch) {
      var props = {
        totalCleaned: patch.totalCleaned,
        cleanDays: patch.cleanDays
      };
      if (fetchDelta > 0) props.fetchDelta = fetchDelta;
      sendAnalytics('clean', source, props);
    });
  });
  reportTrialUse();
}

function handlePopupOpened() {
  touchActivity(function (activityResult) {
    trackActiveDay(activityResult);
    trackPopupOpen(function (patch, data) {
      sendAnalytics('popup_open', 'system', {
        popupOpenCount: patch.popupOpenCount,
        totalCleaned: data.totalCleaned || 0
      });
    });
  });
}

function handleToggleChanged(isEnabled) {
  touchActivity(function (activityResult) {
    trackActiveDay(activityResult);
    trackToggleChange(isEnabled, function (patch) {
      sendAnalytics('toggle_changed', 'system', {
        enabled: !!isEnabled,
        toggleChangeCount: patch.toggleChangeCount
      });
    });
  });
}

function handleProInterestClicked(surface) {
  touchActivity(function (activityResult) {
    trackActiveDay(activityResult);
    trackProInterest(surface, function (patch) {
      sendAnalytics('pro_interest_clicked', surface, {
        proInterestCount: patch.proInterestCount,
        surface: patch.lastProInterestSurface
      });
    });
  });
}

// --- 試用期結束時的徽章 "!" (全域，無 tabId) ---
function showTrialExpiredBadge() {
  chrome.action.setBadgeText({ text: '!' });
  chrome.action.setBadgeBackgroundColor({ color: '#FF4444' });
}

function clearTrialBadge() {
  chrome.action.setBadgeText({ text: '' });
}

// 檢查試用狀態並新增/移除徽章
function checkTrialBadge() {
  var isRu = (chrome.i18n.getUILanguage() || '').indexOf('ru') === 0;
  if (isRu) { clearTrialBadge(); return; }
  chrome.storage.sync.get(['licenseKey', 'trialUsed', 'expiresAt'], function (data) {
    var hasValidLicense = data.licenseKey && (!data.expiresAt || new Date(data.expiresAt) > new Date());
    if (hasValidLicense) { clearTrialBadge(); return; }
    if ((data.trialUsed || 0) >= 15) {
      showTrialExpiredBadge();
    }
  });
}

// --- 下載檔案的重新命名 ---
var pendingRename = null;

chrome.downloads.onDeterminingFilename.addListener(function (item, suggest) {
  if (pendingRename && item.filename &&
      item.filename.indexOf('Gemini_Generated_Image') !== -1) {
    var newName = pendingRename;
    pendingRename = null;
    suggest({ filename: newName });
    return true;
  }
  suggest();
  return true;
});

// --- 處理來自 bridge.js 和 popup 的訊息 ---
chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || !msg.type) return;

  if (msg.type === 'getFingerprint') {
    chrome.storage.local.get(['deviceFingerprint'], function (data) {
      if (data.deviceFingerprint) {
        sendResponse({ fingerprint: data.deviceFingerprint });
      } else {
        // 若裝置指紋尚未計算 — 立即計算並儲存
        computeFingerprint().then(function (fp) {
          chrome.storage.local.set({ deviceFingerprint: fp });
          sendResponse({ fingerprint: fp });
        });
      }
    });
    return true; // async response
  }

  if (msg.type === 'imageProcessed') {
    handleImageProcessed(sender.tab && sender.tab.id, msg.source || 'download', msg.fetchDelta || 0);
    return;
  }

  if (msg.type === 'popupOpened') {
    handlePopupOpened();
    return;
  }

  if (msg.type === 'toggleChanged') {
    handleToggleChanged(msg.enabled !== false);
    return;
  }

  if (msg.type === 'proInterestClicked') {
    handleProInterestClicked(msg.surface || 'popup');
    return;
  }

  if (msg.type === 'unlockClicked') {
    sendAnalytics('unlock_clicked', msg.surface || 'popup', {
      method: msg.method || 'unknown'
    });
    return;
  }

  if (msg.type === 'trialBlocked') {
    showTrialExpiredBadge();
    sendAnalytics('trial_blocked', 'system', {});
    return;
  }

  if (msg.type === 'formatChanged') {
    sendAnalytics('format_changed', 'popup', {
      format: msg.format || 'png'
    });
    return;
  }

  if (msg.type === 'presetClickBlocked') {
    sendAnalytics('preset_click_blocked', 'popup', {
      reason: msg.reason || 'unknown',
      preset: msg.preset || 'unknown'
    });
    return;
  }

  if (msg.type === 'waitlistModalOpened') {
    sendAnalytics('waitlist_modal_opened', 'popup', {
      source: msg.source || 'preset'
    });
    return;
  }

  if (msg.type === 'waitlistSubmitted') {
    sendAnalytics('waitlist_submitted', 'popup', {
      contactType: msg.contactType || 'unknown',
      alreadyInWaitlist: !!msg.alreadyInWaitlist
    });
    return;
  }

  if (msg.type === 'keyActivated') {
    sendAnalytics('key_activated', 'popup', {
      plan: msg.plan || 'unknown',
      hasExpiry: !!msg.hasExpiry
    });
    return;
  }

  if (msg.type === 'keyActivationFailed') {
    sendAnalytics('key_activation_failed', 'popup', {
      reason: msg.reason || 'unknown'
    });
    return;
  }

  if (msg.type === 'renewClicked') {
    sendAnalytics('renew_clicked', msg.surface || 'popup', {
      method: msg.method || 'stripe',
      plan: msg.plan || 'monthly'
    });
    return;
  }

  if (msg.type === 'planToggleChanged') {
    sendAnalytics('plan_toggle_changed', 'popup', {
      plan: msg.plan || 'monthly'
    });
    return;
  }

  if (msg.type === 'announcementDismissed') {
    sendAnalytics('announcement_dismissed', 'popup', {
      id: msg.id || 'unknown'
    });
    return;
  }

  if (msg.type === 'reviewPromptShown') {
    sendAnalytics('review_prompt_shown', 'toast', {
      cleanCount: Number(msg.cleanCount) || 0
    });
    return;
  }

  if (msg.type === 'reviewClicked') {
    sendAnalytics('review_clicked', 'toast', {});
    return;
  }

  if (msg.type === 'renameDownload') {
    pendingRename = msg.filename || null;
    return;
  }

  if (msg.type === 'openTelegramBot') {
    chrome.tabs.create({ url: 'https://t.me/BananaCleanBot?start=pay' });
  }

  if (msg.type === 'openPricing') {
    chrome.tabs.create({ url: 'https://banana-clean.app/pricing' });
    return;
  }

  if (msg.type === 'subscriptionExpired') {
    sendAnalytics('subscription_expired', 'system', {});
    return;
  }

  if (msg.type === 'bulkDownloadResult') {
    sendAnalytics('bulk_download', 'system', {
      count: msg.count || 0,
      errors: msg.errors || 0
    });
    return;
  }

  // 批次下載：透過 chrome.downloads 下載單一圖片
  if (msg.type === 'bulkDownloadOne' && msg.url) {
    chrome.downloads.download({
      url: msg.url,
      filename: msg.filename || undefined
    });
    return;
  }

  // 批次下載：透過 service worker 擷取圖片 (繞過 CORS，舊版功能)
  if (msg.type === 'bulkFetchImage' && msg.url) {
    fetch(msg.url)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.arrayBuffer();
      })
      .then(function (buffer) {
        var bytes = new Uint8Array(buffer);
        var binary = '';
        for (var i = 0; i < bytes.length; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        sendResponse({ dataUrl: 'data:image/png;base64,' + btoa(binary) });
      })
      .catch(function (err) {
        sendResponse({ error: err.message });
      });
    return true; // async sendResponse
  }

  if (msg.type === 'reportIssue') {
    chrome.storage.local.get(['remoteConfig', 'enabled', 'todayCleaned'], function (data) {
      var configVersion = (data.remoteConfig && data.remoteConfig.version) || 0;
      sendAnalytics('report_issue', 'popup', {
        version: chrome.runtime.getManifest().version,
        configVersion: configVersion,
        todayCleaned: data.todayCleaned || 0,
        extensionEnabled: data.enabled !== false
      });
    });
    sendResponse({ ok: true });
    return true;
  }

  if (msg.type === 'openBillingPortal') {
    chrome.storage.sync.get(['licenseKey'], function (sync) {
      if (!sync.licenseKey) {
        sendResponse({ ok: false, error: 'no_license' });
        return;
      }
      fetch('https://banana-clean.app/api/create-portal-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: sync.licenseKey })
      }).then(function (r) { return r.json(); })
        .then(function (data) {
          if (data && data.url) {
            chrome.tabs.create({ url: data.url });
            sendAnalytics('billing_portal_opened', 'popup', {});
            sendResponse({ ok: true });
          } else {
            sendResponse({ ok: false, error: (data && data.error) || 'unknown' });
          }
        })
        .catch(function (err) {
          sendResponse({ ok: false, error: err.message });
        });
    });
    return true;
  }

  if (msg.type === 'maskMatchFailed') {
    sendAnalytics('mask_match_failed', 'system', {
      width: Number(msg.width) || 0,
      height: Number(msg.height) || 0,
      matchScore: Number(msg.matchScore) || 0,
      configKey: msg.configKey || 'unknown',
      attemptedMasks: msg.attemptedMasks || ''
    });
    return;
  }
});

function createInitialState(now) {
  var activityResult = BananaProductMetrics.buildActivityMetrics({}, now);
  return Object.assign({}, activityResult.patch, {
    enabled: true,
    totalCleaned: 0,
    todayCleaned: 0,
    downloadCount: 0,
    chatCount: 0,
    popupOpenCount: 0,
    toggleChangeCount: 0,
    toggleOnCount: 0,
    toggleOffCount: 0,
    proInterestCount: 0,
    proInterestPopupCount: 0,
    proInterestLandingCount: 0,
    cleanDays: 0,
    lastDate: activityResult.patch.lastActiveDate
  });
}

function initializeInstallState() {
  var now = Date.now();
  getOrCreateUserId(function () {
    chrome.storage.local.set(createInitialState(now), function () {
      sendAnalytics('install', 'system', {});
    });
  });
}

function handleStartup() {
  touchActivity(function (activityResult) {
    trackActiveDay(activityResult);
    sendAnalytics('startup', 'system', {
      activeDays: activityResult.patch.activeDays
    });
  });
  checkSubscriptionValidity();
  fetchRemoteConfig();
  checkTrialBadge();
  syncTrialWithServer();
}

// --- 顯示 "+1" 徽章 ---
function showBadge(tabId) {
  if (!tabId) return;
  chrome.action.setBadgeText({ text: '+1', tabId: tabId });
  chrome.action.setBadgeBackgroundColor({ color: '#FFD700', tabId: tabId });
  setTimeout(function () {
    chrome.action.setBadgeText({ text: '', tabId: tabId });
  }, 2000);
}

// --- 透過 chrome.alarms 每日檢查訂閱有效性 ---
chrome.alarms.get('checkSubscription', function (alarm) {
  if (!alarm) chrome.alarms.create('checkSubscription', { periodInMinutes: 1440 });
});

chrome.alarms.onAlarm.addListener(function (alarm) {
  if (alarm.name === 'checkSubscription') {
    checkSubscriptionValidity();
  }
  if (alarm.name === 'configCheck') {
    fetchRemoteConfig();
  }
});

function checkSubscriptionValidity() {
  chrome.storage.sync.get(['licenseKey', 'expiresAt'], function (data) {
    if (!data.licenseKey || !data.expiresAt) return;
    fetch('https://banana-clean.app/api/verify-key', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: data.licenseKey })
    })
      .then(function (res) { return res.json(); })
      .then(function (result) {
        if (result.valid) {
          var patch = {};
          if (result.expiresAt) patch.expiresAt = result.expiresAt;
          if (result.plan) patch.licensePlan = result.plan;
          if (Object.keys(patch).length) {
            chrome.storage.sync.set(patch);
          }
        } else {
          chrome.storage.sync.set({ expiresAt: '1970-01-01T00:00:00Z' });
        }
      })
      .catch(function () {});
  });
}

// --- 將 trialUsed 自 local 轉移至 sync (v1.4.1) ---
function migrateTrialToSync() {
  chrome.storage.local.get(['trialUsed'], function (local) {
    if (!local.trialUsed) return;
    chrome.storage.sync.get(['trialUsed'], function (sync) {
      var merged = Math.max(local.trialUsed || 0, sync.trialUsed || 0);
      chrome.storage.sync.set({ trialUsed: merged }, function () {
        chrome.storage.local.remove('trialUsed');
      });
    });
  });
}

// --- 更新至 v2.1.3+ 時重設被灌水的 trialUsed ---
// 臭蟲：rd-gg(?:-dl)? 正規表達式在聊天室中攔截了圖片的展示，
// 導致 trialUsed 被灌水數十倍。將其重設以確保試用公平性。
function resetInflatedTrial() {
  chrome.storage.local.get(['trialResetDone'], function (data) {
    if (data.trialResetDone) return;
    chrome.storage.sync.set({ trialUsed: 0 }, function () {
      chrome.storage.local.set({ trialResetDone: true });
    });
  });
}

// --- 安裝時的初始化處理 ---
chrome.runtime.onInstalled.addListener(function (details) {
  if (details.reason === 'update') {
    migrateTrialToSync();
    resetInflatedTrial();
    fetchRemoteConfig();
    checkTrialBadge();
    return;
  }
  if (details.reason !== 'install') return;
  initializeInstallState();
  fetchRemoteConfig();
  syncTrialWithServer();
});

// 當授權憑證、試用或訂閱變更時更新徽章
chrome.storage.onChanged.addListener(function (changes, area) {
  if (area === 'sync' && (changes.licenseKey || changes.expiresAt || changes.trialUsed)) {
    checkTrialBadge();
  }
  if (area === 'local' && changes.activePreset &&
      changes.activePreset.newValue !== changes.activePreset.oldValue) {
    sendAnalytics('preset_changed', 'popup', {
      preset: changes.activePreset.newValue || 'original',
      previous: changes.activePreset.oldValue || 'original'
    });
  }
});

// --- 遠端設定：每小時擷取一次 ---
var CONFIG_URL = 'https://banana-clean.app/api/extension-config';
var CONFIG_FETCH_INTERVAL = 5 * 60 * 1000; // 5 分鐘 — 避免高頻率擷取

function fetchRemoteConfig() {
  chrome.storage.local.get(['lastConfigFetchTime'], function (data) {
    if (data.lastConfigFetchTime && Date.now() - data.lastConfigFetchTime < CONFIG_FETCH_INTERVAL) return;
    fetch(CONFIG_URL)
      .then(function (res) { return res.json(); })
      .then(function (config) {
        chrome.storage.local.set({
          remoteConfig: config,
          lastConfigFetchTime: Date.now()
        });
      })
      .catch(function () {});
  });
}

chrome.alarms.get('configCheck', function (alarm) {
  if (!alarm) chrome.alarms.create('configCheck', { periodInMinutes: 60 });
});

// --- 分析：啟動時 ping 伺服器 (DAU) ---
chrome.runtime.onStartup.addListener(function () {
  handleStartup();
});
