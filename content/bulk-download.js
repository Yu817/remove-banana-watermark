// Banana Clean: 批次下載 Gemini 聊天室中的所有圖片
// MAIN world — 存取 DOM, fetch, Canvas。無 chrome.* API。
'use strict';

(function () {
  var MAX_CONCURRENT = 5;
  var MIN_SIZE = 256;
  var _createObjectURL = URL.createObjectURL.bind(URL);
  var _bulkState = {
    isRu: false,
    hasLicense: false,
    expiresAt: null,
    outputFormat: 'png'
  };

  // --- 獨立載入遮罩 (content.js 在其 IIFE 中保有自己的遮罩) ---
  var _bulkMasks = null;

  function bulkLoadMasks() {
    if (_bulkMasks) return Promise.resolve(_bulkMasks);
    return Promise.all([
      loadMaskImageData(BANANA_MASK_48_BASE64),
      loadMaskImageData(BANANA_MASK_96_BASE64)
    ]).then(function (masks) {
      _bulkMasks = { m48: masks[0], m96: masks[1] };
      return _bulkMasks;
    });
  }

  // --- 尋找所有 Gemini 圖片的下載按鈕 ---
  function collectDownloadButtons() {
    // Gemini 將操作按鈕置於每個回應旁。
    // 下載按鈕的 aria-label 或 mattooltip 包含 "Download" 或 "下載"
    var buttons = document.querySelectorAll('button[aria-label], button[mattooltip], button[data-tooltip]');
    var downloadBtns = [];

    for (var i = 0; i < buttons.length; i++) {
      var btn = buttons[i];
      var label = (btn.getAttribute('aria-label') || btn.getAttribute('mattooltip') || btn.getAttribute('data-tooltip') || '').toLowerCase();
      if (label.indexOf('download') !== -1 || label.indexOf('下載') !== -1) {
        downloadBtns.push(btn);
      }
    }

    return downloadBtns;
  }

  // --- 批次下載的檔名產生器 ---
  function bulkFilename(index, ext) {
    var idx = String(index + 1).padStart(3, '0');
    return 'gemini-bulk-' + idx + ext;
  }

  var FORMAT_EXT = { 'image/png': '.png', 'image/webp': '.webp', 'image/jpeg': '.jpg' };

  // --- 透過 blob URL + <a> 點擊下載單一檔案 ---
  function triggerDownload(blob, filename) {
    var url = _createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1000);
  }

  // --- 點擊下載按鈕並等待處理完成 ---
  function clickAndWaitForProcessed(btn, timeoutMs) {
    return new Promise(function (resolve) {
      var done = false;

      function onProcessed(e) {
        if (!e.data || e.data.type !== 'BANANA_CLEAN_PROCESSED') return;
        if (done) return;
        done = true;
        window.removeEventListener('message', onProcessed);
        console.log('[BananaClean] Download processed, moving to next'); // DEBUG
        resolve({ success: true });
      }

      window.addEventListener('message', onProcessed);

      // 捲動至按鈕並點擊
      btn.scrollIntoView({ behavior: 'instant', block: 'center' });
      setTimeout(function () {
        btn.click();
        console.log('[BananaClean] Clicked download button'); // DEBUG
      }, 300);

      // 逾時處理：若在 N 秒內未完成處理 — 繼續處理下一個
      setTimeout(function () {
        if (done) return;
        done = true;
        window.removeEventListener('message', onProcessed);
        console.log('[BananaClean] Download timeout, moving to next'); // DEBUG
        resolve({ success: false, error: 'timeout' });
      }, timeoutMs || 15000);
    });
  }

  // --- 具備限制最大併發數的佇列 ---
  function runQueue(tasks, concurrency) {
    var results = [];
    var queue = tasks.slice();
    var running = 0;

    return new Promise(function (resolve) {
      function next() {
        if (queue.length === 0 && running === 0) {
          resolve(results);
          return;
        }

        while (running < concurrency && queue.length > 0) {
          var task = queue.shift();
          running++;
          task().then(function (result) {
            results.push(result);
            running--;
            next();
          });
        }
      }

      next();
    });
  }

  // --- 從狀態獲取輸出格式 (預設為 png) ---
  function denyBulkDownload(reason) {
    var msgType = reason === 'subscription_expired'
      ? 'BANANA_CLEAN_SUBSCRIPTION_EXPIRED'
      : 'BANANA_CLEAN_TRIAL_BLOCKED';
    window.postMessage({ type: msgType }, '*');
    window.postMessage({
      type: 'BANANA_CLEAN_BULK_RESULT',
      total: 0,
      downloaded: 0,
      errors: 0,
      errorDetails: []
    }, '*');
  }

  window.addEventListener('message', function (e) {
    if (!e.data || e.data.source !== 'banana-clean-bridge') return;
    if (e.data.type === 'BANANA_CLEAN_STATE') {
      _bulkState.isRu = !!e.data.isRu;
      _bulkState.hasLicense = !!e.data.hasLicense;
      _bulkState.expiresAt = e.data.expiresAt || null;
      _bulkState.outputFormat = e.data.outputFormat || 'png';
    }
  });

  // --- 批次下載命令的主處理器 ---
  function handleBulkDownload() {
    var access = shouldAllowBulkDownload(_bulkState);
    if (!access.allowed) {
      denyBulkDownload(access.reason);
      return;
    }

    var buttons = collectDownloadButtons();
    console.log('[BananaClean] Bulk download: found', buttons.length, 'download buttons'); // DEBUG

    if (buttons.length === 0) {
      window.postMessage({
        type: 'BANANA_CLEAN_BULK_RESULT',
        total: 0,
        downloaded: 0,
        errors: 0,
        errorDetails: []
      }, '*');
      return;
    }

    // 回報已啟動
    window.postMessage({
      type: 'BANANA_CLEAN_BULK_STARTED',
      total: buttons.length
    }, '*');

    // 依序點擊下載按鈕，並設定適當延遲。
    // Google 處理每個下載可能需要較長時間。
    // content.js 將攔截 fetch、移除浮水印並設定精美檔名。
    function clickSequentially(btns, index, results) {
      if (index >= btns.length) return Promise.resolve(results);
      return clickAndWaitForProcessed(btns[index], 60000).then(function (result) {
        results.push(result);
        // 圖片之間暫停 2 秒，以便 UI 有時間更新
        return new Promise(function (r) { setTimeout(r, 2000); });
      }).then(function () {
        return clickSequentially(btns, index + 1, results);
      });
    }

    clickSequentially(buttons, 0, []).then(function (results) {
      var downloaded = 0;
      var errors = 0;
      var errorDetails = [];

      for (var i = 0; i < results.length; i++) {
        if (results[i].success) {
          downloaded++;
        } else {
          errors++;
          errorDetails.push({
            index: results[i].index,
            error: results[i].error
          });
        }
      }

      window.postMessage({
        type: 'BANANA_CLEAN_BULK_RESULT',
        total: buttons.length,
        downloaded: downloaded,
        errors: errors,
        errorDetails: errorDetails
      }, '*');
    }).catch(function (err) {
      window.postMessage({
        type: 'BANANA_CLEAN_BULK_RESULT',
        total: buttons.length,
        downloaded: 0,
        errors: urls.length,
        errorDetails: [{ index: -1, error: err.message }]
      }, '*');
    });
  }

  // --- 監聽來自 bridge.js 的命令 (popup → bridge → postMessage → 此處) ---
  window.addEventListener('message', function (e) {
    if (!e.data) return;
    if (e.data.type === 'BANANA_CLEAN_BULK_DOWNLOAD') {
      console.log('[BananaClean] Bulk download command received'); // DEBUG
      if (e.data.outputFormat) {
        _bulkState.outputFormat = e.data.outputFormat;
      }
      handleBulkDownload();
    }
  });
})();
