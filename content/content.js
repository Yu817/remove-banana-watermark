// Banana Clean: 透過下載按鈕下載時攔截 fetch
// 攔截 rd-gg/ 與 rd-gg-dl/ 的下載變體
// gg-dl/ 與 gg/ 仍保留為系統服務 URL，而聊天室會切斷 downloadPending
'use strict';

(function () {
  var enabled = true;
  var isRu = false;
  var hasLicense = false;
  var trialUsed = 0;
  var expiresAt = null;
  var outputFormat = 'png';
  var activePreset = 'original';
  var customW = null;
  var customH = null;
  var masks = {};
  var masksReady = false;
  var downloadIndex = 0;

  var _fetch = window.fetch;
  var _createObjectURL = URL.createObjectURL.bind(URL);

  // 辨識網站以選擇攔截策略
  var currentSite = (function() {
    var href = window.location.href;
    if (href.indexOf('aistudio.google.com') !== -1) return 'aistudio';
    if (href.indexOf('gemini.google.com') !== -1) return 'gemini';
    return null;
  })();

  // 在 Zone.js 進行 patch 前儲存原生的計時器
  var _setTimeout = setTimeout;
  var _clearTimeout = clearTimeout;
  var downloadPending = false;
  // 攔截視窗逾時時間 (毫秒) (可透過遠端設定更新)
  var pendingTimeoutMs = 30000;

  // 僅在明確的下載意圖 (download-intent) 後才開啟攔截視窗。
  // 這能保護試用版，避免對聊天室的一般點擊產生誤判。
  var pendingTimer = null;
  var lastArmTime = 0;
  function armDownload(event) {
    if (!shouldArmDownloadFromEvent(event)) return;
    downloadPending = true;
    lastArmTime = Date.now();
    _clearTimeout(pendingTimer);
    pendingTimer = _setTimeout(function () { downloadPending = false; }, pendingTimeoutMs);
  }
  ['mousedown', 'pointerdown', 'touchstart', 'keydown'].forEach(function (evt) {
    window.addEventListener(evt, armDownload, true);
  });

  function notifyProcessed(source) {
    var fetchDelta = lastArmTime ? Date.now() - lastArmTime : 0;
    window.postMessage({ type: 'BANANA_CLEAN_PROCESSED', source: source, fetchDelta: fetchDelta }, '*');
  }

  function canClean() {
    return shouldAllowClean({ isRu: isRu, hasLicense: hasLicense, trialUsed: trialUsed, expiresAt: expiresAt }).allowed;
  }

  function getRequestUrl(args) {
    if (typeof args[0] === 'string') return args[0];
    if (args[0] && args[0].url) return args[0].url;
    return '';
  }

  // --- 產生檔名 ---
  var FORMAT_EXT = { 'image/png': '.png', 'image/webp': '.webp', 'image/jpeg': '.jpg' };

  function generateFilename(ext) {
    downloadIndex++;
    var now = new Date();
    var date = now.getFullYear() + '-' +
      String(now.getMonth() + 1).padStart(2, '0') + '-' +
      String(now.getDate()).padStart(2, '0');
    var idx = String(downloadIndex).padStart(3, '0');
    return 'gemini-' + date + '-' + idx + ext;
  }

  // --- 含有無浮水印圖片的 Response ---
  function createCleanResponse(response, cleanBlob) {
    var headers = new Headers(response.headers);
    headers.delete('content-length');
    headers.set('content-type', cleanBlob.type);

    return new Response(cleanBlob, {
      status: response.status,
      statusText: response.statusText,
      headers: headers
    });
  }

  function processDownloadResponse(response) {
    if (!response.ok) return response;

    var fallback = response.clone();

    return response.blob().then(function (blob) {
      if (!blob.type || !blob.type.startsWith('image/')) return fallback;

      // 檢查預設裁剪的存取權限 (防止被篡改儲存區的最後防線)
      var presetState = { isRu: isRu, hasLicense: hasLicense, trialUsed: trialUsed, expiresAt: expiresAt };
      var presetAllowed = typeof shouldAllowPreset === 'function'
        ? shouldAllowPreset(presetState, activePreset)
        : { allowed: true };
      var effectivePreset = presetAllowed.allowed ? activePreset : 'original';

      return processImage(blob, masks, _createObjectURL, outputFormat, {
        activePreset: effectivePreset,
        customW: customW,
        customH: customH
      })
        .then(function (result) {
          var cleanBlob = result.blob;

          // 遙測：遮罩未生效 — 傳送至分析模組以偵測新的地區版本
          if (!result.matched) {
            window.postMessage({
              type: 'BANANA_CLEAN_MASK_FAILED',
              width: result.width,
              height: result.height,
              matchScore: result.matchScore,
              configKey: result.configKey,
              attemptedMasks: result.attemptedConfigKeys
            }, '*');
          }

          var ext = FORMAT_EXT[cleanBlob.type] || '.png';
          var filename = generateFilename(ext);

          window.postMessage({
            type: 'BANANA_CLEAN_RENAME',
            filename: filename
          }, '*');

          // 清除成功後重設 downloadPending，
          // 以防切換聊天室時加載圖片被判定為清除行為。
          // text/plain 節點已在 fetch 處理器中過濾，不會進入此處。
          downloadPending = false;
          _clearTimeout(pendingTimer);
          pendingTimer = null;

          notifyProcessed('download');
          return createCleanResponse(response, cleanBlob);
        });
    }).catch(function () {
      return fallback;
    });
  }

  window.fetch = function () {
    var args = Array.prototype.slice.call(arguments);
    var url = getRequestUrl(args);

    // AI Studio: 下載時 fetch(blob:...) 或 fetch(data:image/...)。Gemini: fetch(/rd-gg/...)
    var isDownload = isGeminiDownloadUrl(url) ||
      (currentSite === 'aistudio' && (url.indexOf('blob:') === 0 || url.indexOf('data:image/') === 0));

    if (!enabled || !masksReady || !downloadPending || !isDownload) {
      return _fetch.apply(window, args);
    }
    // downloadPending 會在 processDownloadResponse 清除成功後或透過計時器 (30 秒) 重設。
    // text/plain 節點會在上方被過濾，不會消耗此標記。

    if (!canClean()) {
      var reason = shouldAllowClean({
        isRu: isRu, hasLicense: hasLicense, trialUsed: trialUsed, expiresAt: expiresAt
      }).reason;
      var msgType = reason === 'subscription_expired'
        ? 'BANANA_CLEAN_SUBSCRIPTION_EXPIRED'
        : 'BANANA_CLEAN_TRIAL_BLOCKED';
      window.postMessage({ type: msgType }, '*');
      return _fetch.apply(window, args);
    }

    return _fetch.apply(window, args).then(function (response) {
      var ct = (response.headers.get('content-type') || '').toLowerCase();
      if (ct.indexOf('text/') !== -1) {
        // 中間節點 (text/plain) — 直接跳過不處理
        return response;
      }
      return processDownloadResponse(response);
    });
  };

  Promise.all([
    loadMaskImageData(BANANA_MASK_48_BASE64),
    loadMaskImageData(BANANA_MASK_96_BASE64),
    loadMaskImageData(BANANA_MASK_V2_160_BASE64)
  ]).then(function (loaded) {
    masks['48'] = loaded[0];
    masks['96'] = loaded[1];
    masks['v2_160'] = loaded[2];
    masksReady = true;

    // AI Studio: fetch(blob:...) 與 fetch(data:image/...) 會在上方 window.fetch 中被攔截
  });

  window.addEventListener('message', function (e) {
    if (!e.data || e.data.source !== 'banana-clean-bridge') return;
    if (e.data.type === 'BANANA_CLEAN_STATE') {
      enabled = e.data.enabled;
      isRu = !!e.data.isRu;
      hasLicense = !!e.data.hasLicense;
      trialUsed = e.data.trialUsed || 0;
      expiresAt = e.data.expiresAt || null;
      outputFormat = e.data.outputFormat || 'png';
      activePreset = e.data.activePreset || 'original';
      customW = e.data.customW || null;
      customH = e.data.customH || null;
    }
    // 套用遠端設定：URL 樣式、意圖標記、逾時設定
    if (e.data.type === 'BANANA_CLEAN_CONFIG' && e.data.config) {
      var validated = validateRemoteConfig(e.data.config);
      if (!validated) return;
      if (validated.urlPattern) setRemoteUrlPattern(validated.urlPattern);
      if (validated.intentMarkers) setRemoteIntentMarkers(validated.intentMarkers);
      if (typeof validated.pendingTimeout === 'number') {
        _clearTimeout(pendingTimer);
        pendingTimer = null;
        pendingTimeoutMs = validated.pendingTimeout;
      }
    }
  });
})();
