'use strict';

// 支援的最大設定版本
var MAX_CONFIG_VERSION = 1;
// 允許的 pendingTimeout 範圍（毫秒）
var MIN_TIMEOUT = 5000;
var MAX_TIMEOUT = 120000;
// 最大的 urlPattern 長度以避免 ReDoS
var MAX_PATTERN_LENGTH = 500;

/**
 * 驗證並格式化自伺服器獲取的設定。
 * 包含無效值的欄位會設為 null，且不會拋出錯誤。
 * 若 version 缺失或超過 MAX_CONFIG_VERSION，則整個設定會被忽略。
 *
 * @param {object} raw — 自網路接收的原始物件
 * @returns {{ urlPattern, intentMarkers, pendingTimeout, announcement } | null}
 */
function validateRemoteConfig(raw) {
  if (!raw || typeof raw !== 'object') return null;

  // 版本為必填；未知版本的設定會被整份忽略
  if (typeof raw.version !== 'number' || raw.version > MAX_CONFIG_VERSION) return null;

  var result = {
    urlPattern: null,
    intentMarkers: null,
    pendingTimeout: null,
    announcement: null
  };

  // --- urlPattern ---
  if (typeof raw.urlPattern === 'string' && raw.urlPattern.length <= MAX_PATTERN_LENGTH) {
    try {
      new RegExp(raw.urlPattern); // 檢查正則表達式語法
      result.urlPattern = raw.urlPattern;
    } catch (e) {
      result.urlPattern = null; // 無效的正則表達式 → null
    }
  }

  // --- intentMarkers ---
  if (Array.isArray(raw.intentMarkers) && raw.intentMarkers.length > 0) {
    var allStrings = true;
    for (var i = 0; i < raw.intentMarkers.length; i++) {
      if (typeof raw.intentMarkers[i] !== 'string') {
        allStrings = false;
        break;
      }
    }
    result.intentMarkers = allStrings ? raw.intentMarkers : null;
  }

  // --- pendingTimeout：限制在允許範圍內 ---
  if (typeof raw.pendingTimeout === 'number' && raw.pendingTimeout > 0) {
    result.pendingTimeout = Math.max(MIN_TIMEOUT, Math.min(MAX_TIMEOUT, raw.pendingTimeout));
  }

  // --- announcement：需要有 id, type, en 欄位 ---
  if (raw.announcement && typeof raw.announcement === 'object') {
    var ann = raw.announcement;
    var hasId = typeof ann.id === 'string' && ann.id;
    var hasType = typeof ann.type === 'string';
    var hasEn = typeof ann.en === 'string' && ann.en;
    result.announcement = (hasId && hasType && hasEn) ? ann : null;
  }

  return result;
}

// 用於 Node.js 測試的 CommonJS 匯出；在瀏覽器中不直接使用此模組
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { validateRemoteConfig: validateRemoteConfig };
}
