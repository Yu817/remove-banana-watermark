// Banana Clean: MAIN ↔ ISOLATED 區塊的橋接器
// ISOLATED 區塊僅用於 chrome.* API
'use strict';

(function () {
  var toastShown = false;
  var trialBlockedCount = 0;
  var TRIAL_REMINDER_INTERVAL = 5;

  function sendState(state) {
    window.postMessage({
      source: 'banana-clean-bridge',
      type: 'BANANA_CLEAN_STATE',
      enabled: state.enabled,
      isRu: state.isRu,
      hasLicense: state.hasLicense,
      trialUsed: state.trialUsed,
      expiresAt: state.expiresAt,
      licensePlan: state.licensePlan,
      outputFormat: state.outputFormat,
      activePreset: state.activePreset,
      customW: state.customW,
      customH: state.customH
    }, '*');
  }

  function getFullState(callback) {
    var isRu = (chrome.i18n.getUILanguage() || '').indexOf('ru') === 0;
    chrome.storage.local.get(['enabled', 'outputFormat', 'activePreset', 'customW', 'customH'], function (local) {
      chrome.storage.sync.get(['licenseKey', 'trialUsed', 'expiresAt', 'licensePlan'], function (sync) {
        callback({
          enabled: local.enabled !== false,
          isRu: isRu,
          hasLicense: !!sync.licenseKey,
          trialUsed: sync.trialUsed || 0,
          expiresAt: sync.expiresAt || null,
          licensePlan: sync.licensePlan || null,
          outputFormat: local.outputFormat || 'webp',
          activePreset: local.activePreset || 'original',
          customW: local.customW || null,
          customH: local.customH || null
        });
      });
    });
  }

  // --- 試用版受限時的 Toast 提示 ---
  function msg(key) { return chrome.i18n.getMessage(key) || key; }

  function showTrialToast() {
    if (toastShown) return;
    toastShown = true;

    var host = document.createElement('div');
    host.id = 'banana-clean-toast-host';
    var shadow = host.attachShadow({ mode: 'closed' });

    shadow.innerHTML = '<style>' +
      ':host { all: initial; position: fixed; bottom: 24px; right: 24px; z-index: 2147483647; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }' +
      '.toast { background: #1a1a2e; color: #fff; border-radius: 12px; padding: 16px 20px; max-width: 320px; box-shadow: 0 8px 32px rgba(0,0,0,0.3); animation: slideIn 0.3s ease-out; display: flex; flex-direction: column; gap: 8px; }' +
      '@keyframes slideIn { from { transform: translateY(20px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }' +
      '@keyframes slideOut { from { transform: translateY(0); opacity: 1; } to { transform: translateY(20px); opacity: 0; } }' +
      '.header { display: flex; align-items: center; justify-content: space-between; }' +
      '.title { font-size: 14px; font-weight: 600; color: #FFD700; }' +
      '.close { background: none; border: none; color: #888; cursor: pointer; font-size: 18px; padding: 0 0 0 8px; line-height: 1; }' +
      '.close:hover { color: #fff; }' +
      '.body { font-size: 13px; color: #ccc; line-height: 1.4; }' +
      '.cta { display: block; width: 100%; padding: 10px; background: #FFD700; color: #1a1a2e; border: none; border-radius: 8px; font-size: 14px; font-weight: 600; cursor: pointer; text-align: center; margin-top: 4px; }' +
      '.cta:hover { background: #FFC800; }' +
      '.cta-secondary { display: block; width: 100%; padding: 8px; background: transparent; color: #B0B0B0; border: 1px solid #444; border-radius: 8px; font-size: 12px; font-weight: 600; cursor: pointer; text-align: center; margin-top: 4px; }' +
      '.cta-secondary:hover { border-color: #666; color: #ddd; }' +
      '.divider { text-align: center; margin: 2px 0; font-size: 11px; color: #555; }' +
    '</style>' +
    '<div class="toast">' +
      '<div class="header">' +
        '<span class="title">' + msg('trialEnded') + '</span>' +
        '<button class="close" aria-label="Close">&times;</button>' +
      '</div>' +
      '<div class="body">' + msg('toastTrialBody') + '</div>' +
      '<button class="cta" data-method="stripe">' + msg('unlockSubscription') + '</button>' +
      '<div class="divider">or</div>' +
      '<button class="cta-secondary" data-method="stars">' + msg('unlockStars') + '</button>' +
    '</div>';

    document.body.appendChild(host);

    var toastEl = shadow.querySelector('.toast');

    function dismiss() {
      toastEl.style.animation = 'slideOut 0.3s ease-in forwards';
      setTimeout(function () { host.remove(); }, 300);
    }

    shadow.querySelector('.close').addEventListener('click', dismiss);

    shadow.querySelector('.cta').addEventListener('click', function () {
      chrome.runtime.sendMessage({ type: 'unlockClicked', surface: 'toast', method: 'stripe' });
      chrome.runtime.sendMessage({ type: 'openPricing' });
      dismiss();
    });

    shadow.querySelector('.cta-secondary').addEventListener('click', function () {
      chrome.runtime.sendMessage({ type: 'unlockClicked', surface: 'toast', method: 'stars' });
      chrome.runtime.sendMessage({ type: 'openTelegramBot' });
      dismiss();
    });

    // 12 秒後自動隱藏
    setTimeout(dismiss, 12000);
  }

  // --- 清除 10 次後的評價提示 ---
  var CWS_REVIEW_URL = 'https://chromewebstore.google.com/detail/kodhinmeeokhkhelmmpnflnhapifgfah/reviews';

  function maybeShowReviewToast(cleanCount) {
    if (cleanCount < 10) return;
    chrome.storage.local.get(['reviewPromptShown'], function (data) {
      if (data.reviewPromptShown) return;
      chrome.storage.local.set({ reviewPromptShown: true });
      chrome.runtime.sendMessage({ type: 'reviewPromptShown', cleanCount: cleanCount });
      showReviewToast(cleanCount);
    });
  }

  function showReviewToast(cleanCount) {
    if (toastShown) return;
    toastShown = true;

    var host = document.createElement('div');
    host.id = 'banana-clean-toast-host';
    var shadow = host.attachShadow({ mode: 'closed' });

    var bodyText = (chrome.i18n.getMessage('reviewToastBody', [String(cleanCount)]) || 'You\'ve cleaned ' + cleanCount + ' images! A quick review helps others find this tool.');

    shadow.innerHTML = '<style>' +
      ':host { all: initial; position: fixed; bottom: 24px; right: 24px; z-index: 2147483647; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }' +
      '.toast { background: #1a1a2e; color: #fff; border-radius: 12px; padding: 16px 20px; max-width: 320px; box-shadow: 0 8px 32px rgba(0,0,0,0.3); animation: slideIn 0.3s ease-out; display: flex; flex-direction: column; gap: 8px; }' +
      '@keyframes slideIn { from { transform: translateY(20px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }' +
      '@keyframes slideOut { from { transform: translateY(0); opacity: 1; } to { transform: translateY(20px); opacity: 0; } }' +
      '.header { display: flex; align-items: center; justify-content: space-between; }' +
      '.title { font-size: 14px; font-weight: 600; color: #FFD700; }' +
      '.close { background: none; border: none; color: #888; cursor: pointer; font-size: 18px; padding: 0 0 0 8px; line-height: 1; }' +
      '.close:hover { color: #fff; }' +
      '.body { font-size: 13px; color: #ccc; line-height: 1.4; }' +
      '.cta { display: block; width: 100%; padding: 10px; background: #FFD700; color: #1a1a2e; border: none; border-radius: 8px; font-size: 14px; font-weight: 600; cursor: pointer; text-align: center; margin-top: 4px; }' +
      '.cta:hover { background: #FFC800; }' +
      '.later { display: block; width: 100%; padding: 8px; background: transparent; color: #888; border: none; font-size: 12px; cursor: pointer; text-align: center; }' +
      '.later:hover { color: #ccc; }' +
    '</style>' +
    '<div class="toast">' +
      '<div class="header">' +
        '<span class="title">' + msg('reviewToastTitle') + '</span>' +
        '<button class="close" aria-label="Close">&times;</button>' +
      '</div>' +
      '<div class="body">' + bodyText + '</div>' +
      '<button class="cta">' + msg('reviewToastRate') + '</button>' +
      '<button class="later">' + msg('reviewToastLater') + '</button>' +
    '</div>';

    document.body.appendChild(host);
    var toastEl = shadow.querySelector('.toast');

    function dismiss() {
      toastEl.style.animation = 'slideOut 0.3s ease-in forwards';
      setTimeout(function () { host.remove(); toastShown = false; }, 300);
    }

    shadow.querySelector('.close').addEventListener('click', dismiss);
    shadow.querySelector('.later').addEventListener('click', dismiss);

    shadow.querySelector('.cta').addEventListener('click', function () {
      chrome.runtime.sendMessage({ type: 'reviewClicked' });
      window.open(CWS_REVIEW_URL, '_blank');
      dismiss();
    });

    setTimeout(dismiss, 15000);
  }

  // --- 訂閱過期時的 Toast 提示 ---
  function showSubscriptionExpiredToast() {
    if (toastShown) return;
    toastShown = true;

    var host = document.createElement('div');
    host.id = 'banana-clean-toast-host';
    var shadow = host.attachShadow({ mode: 'closed' });

    shadow.innerHTML = '<style>' +
      ':host { all: initial; position: fixed; bottom: 24px; right: 24px; z-index: 2147483647; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }' +
      '.toast { background: #1a1a2e; color: #fff; border-radius: 12px; padding: 16px 20px; max-width: 320px; box-shadow: 0 8px 32px rgba(0,0,0,0.3); animation: slideIn 0.3s ease-out; display: flex; flex-direction: column; gap: 8px; }' +
      '@keyframes slideIn { from { transform: translateY(20px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }' +
      '@keyframes slideOut { from { transform: translateY(0); opacity: 1; } to { transform: translateY(20px); opacity: 0; } }' +
      '.header { display: flex; align-items: center; justify-content: space-between; }' +
      '.title { font-size: 14px; font-weight: 600; color: #FFD700; }' +
      '.close { background: none; border: none; color: #888; cursor: pointer; font-size: 18px; padding: 0 0 0 8px; line-height: 1; }' +
      '.close:hover { color: #fff; }' +
      '.body { font-size: 13px; color: #ccc; line-height: 1.4; }' +
      '.cta { display: block; width: 100%; padding: 10px; background: #FFD700; color: #1a1a2e; border: none; border-radius: 8px; font-size: 14px; font-weight: 600; cursor: pointer; text-align: center; margin-top: 4px; }' +
      '.cta:hover { background: #FFC800; }' +
    '</style>' +
    '<div class="toast">' +
      '<div class="header">' +
        '<span class="title">' + msg('subscriptionExpired') + '</span>' +
        '<button class="close" aria-label="Close">&times;</button>' +
      '</div>' +
      '<div class="body">' + msg('subscriptionExpiredBody') + '</div>' +
      '<button class="cta">' + msg('renewSubscription') + '</button>' +
    '</div>';

    document.body.appendChild(host);
    var toastEl = shadow.querySelector('.toast');

    function dismiss() {
      toastEl.style.animation = 'slideOut 0.3s ease-in forwards';
      setTimeout(function () { host.remove(); }, 300);
    }

    shadow.querySelector('.close').addEventListener('click', dismiss);
    shadow.querySelector('.cta').addEventListener('click', function () {
      chrome.runtime.sendMessage({ type: 'openPricing' });
      dismiss();
    });

    // 12 秒後自動隱藏
    setTimeout(dismiss, 12000);
  }

  // 傳送初始狀態
  getFullState(function (state) { sendState(state); });

  // --- 遠端設定：自 storage 讀取並傳送至 MAIN 區塊 ---
  function sendRemoteConfig(config) {
    if (!config) return;
    window.postMessage({
      source: 'banana-clean-bridge',
      type: 'BANANA_CLEAN_CONFIG',
      config: config
    }, '*');
  }

  chrome.storage.local.get(['remoteConfig'], function (data) {
    sendRemoteConfig(data.remoteConfig);
  });

  // 監聽 storage 變更
  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area === 'local' && (changes.enabled || changes.outputFormat || changes.activePreset || changes.customW || changes.customH)) {
      getFullState(function (state) { sendState(state); });
    }
    if (area === 'sync' && (changes.licenseKey || changes.trialUsed || changes.expiresAt || changes.licensePlan)) {
      getFullState(function (state) { sendState(state); });
    }
    if (area === 'local' && changes.remoteConfig) {
      sendRemoteConfig(changes.remoteConfig.newValue);
    }
  });

  // 監聽來自 MAIN 區塊的訊息
  window.addEventListener('message', function (e) {
    if (!e.data) return;

    // 清除已完成 — 增加試用計數 + 顯示評價提示
    if (e.data.type === 'BANANA_CLEAN_PROCESSED') {
      chrome.runtime.sendMessage({
        type: 'imageProcessed',
        source: e.data.source || 'download',
        fetchDelta: e.data.fetchDelta || 0
      });
      // 在 sync 儲存區中增加 trialUsed 計數
      chrome.storage.sync.get(['trialUsed'], function (data) {
        var newCount = (data.trialUsed || 0) + 1;
        chrome.storage.sync.set({ trialUsed: newCount });
        maybeShowReviewToast(newCount);
      });
    }

    // 試用計數已滿並阻擋下載 — 每 N 次嘗試顯示 toast + badge 徽章
    if (e.data.type === 'BANANA_CLEAN_TRIAL_BLOCKED') {
      trialBlockedCount++;
      if (trialBlockedCount === 1 || trialBlockedCount % TRIAL_REMINDER_INTERVAL === 0) {
        toastShown = false;
        showTrialToast();
      }
      chrome.runtime.sendMessage({ type: 'trialBlocked' });
    }

    // 訂閱已過期 — 顯示 toast + 通知 background
    if (e.data.type === 'BANANA_CLEAN_SUBSCRIPTION_EXPIRED') {
      showSubscriptionExpiredToast();
      chrome.runtime.sendMessage({ type: 'subscriptionExpired' });
    }

    // 下載時進行檔案重新命名
    if (e.data.type === 'BANANA_CLEAN_RENAME') {
      chrome.runtime.sendMessage({
        type: 'renameDownload',
        filename: e.data.filename
      });
    }

    // 授權憑證檢查請求
    if (e.data.type === 'BANANA_CLEAN_VERIFY_KEY') {
      chrome.storage.sync.set({ licenseKey: e.data.key });
    }

    // 透過 chrome.downloads 下載單一圖片 (background)
    if (e.data.type === 'BANANA_CLEAN_BULK_DOWNLOAD_ONE') {
      chrome.runtime.sendMessage({
        type: 'bulkDownloadOne',
        url: e.data.url,
        filename: e.data.filename
      });
    }

    // 批次下載結果 → 傳送至 background 以進行分析
    if (e.data.type === 'BANANA_CLEAN_BULK_RESULT') {
      chrome.runtime.sendMessage({
        type: 'bulkDownloadResult',
        count: e.data.downloaded || 0,
        errors: e.data.errors
      });
    }

    // 遙測：遮罩未生效 — 是否有新的地區浮水印？
    if (e.data.type === 'BANANA_CLEAN_MASK_FAILED') {
      chrome.runtime.sendMessage({
        type: 'maskMatchFailed',
        width: Number(e.data.width) || 0,
        height: Number(e.data.height) || 0,
        matchScore: Number(e.data.matchScore) || 0,
        configKey: e.data.configKey || 'unknown',
        attemptedMasks: Array.isArray(e.data.attemptedMasks) ? e.data.attemptedMasks.join(',') : ''
      });
    }
  });

  // 監聽來自 popup 的訊息 (透過 chrome.runtime) 並轉發至 MAIN 區塊
  chrome.runtime.onMessage.addListener(function (msg) {
    if (msg && msg.type === 'bulkDownload') {
      window.postMessage({
        type: 'BANANA_CLEAN_BULK_DOWNLOAD',
        outputFormat: msg.outputFormat || 'webp'
      }, '*');
    }
  });

  // 圖片 fetch 代理：MAIN 區塊無法 fetch lh3 網域 (CORS限制)。
  // 轉發至 background service worker (具有 host_permissions，不受 CORS限制)。
  window.addEventListener('message', function (e) {
    if (!e.data || e.data.type !== 'BANANA_CLEAN_FETCH_IMAGE') return;

    var url = e.data.url;
    var requestId = e.data.requestId;


    // 直接從 ISOLATED 區塊進行 fetch：
    // - 擴充功能的 host_permissions = 無 CORS
    // - 頁面 cookies = Google 憑證認證
    fetch(url)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.blob();
      })
      .then(function (blob) {
        var reader = new FileReader();
        reader.onload = function () {
          window.postMessage({
            source: 'banana-clean-bridge',
            type: 'BANANA_CLEAN_IMAGE_DATA',
            requestId: requestId,
            dataUrl: reader.result
          }, '*');
        };
        reader.readAsDataURL(blob);
      })
      .catch(function (err) {
        window.postMessage({
          source: 'banana-clean-bridge',
          type: 'BANANA_CLEAN_IMAGE_DATA',
          requestId: requestId,
          error: err.message
        }, '*');
      });
  });
})();
