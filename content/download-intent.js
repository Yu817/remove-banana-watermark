'use strict';

var DEFAULT_INTENT_MARKERS = [
  'download',
  '下載'
];

var DOWNLOAD_INTENT_MARKERS = DEFAULT_INTENT_MARKERS;

function setRemoteIntentMarkers(markers) {
  if (Array.isArray(markers) && markers.length > 0) {
    DOWNLOAD_INTENT_MARKERS = markers;
  } else {
    DOWNLOAD_INTENT_MARKERS = DEFAULT_INTENT_MARKERS;
  }
}

function isDownloadIntentText(text) {
  if (typeof text !== 'string') return false;
  var normalized = text.trim().toLowerCase();
  if (!normalized) return false;
  for (var i = 0; i < DOWNLOAD_INTENT_MARKERS.length; i++) {
    if (normalized.indexOf(DOWNLOAD_INTENT_MARKERS[i]) !== -1) {
      return true;
    }
  }
  return false;
}

function shouldArmDownloadFromEvent(event) {
  if (!event || typeof event.composedPath !== 'function') return false;
  var path = event.composedPath();
  for (var i = 0; i < path.length; i++) {
    var node = path[i];
    if (!node || node.nodeType !== 1 || typeof node.getAttribute !== 'function') {
      continue;
    }
    var candidates = [
      node.getAttribute('aria-label') || '',
      node.getAttribute('mattooltip') || '',
      node.getAttribute('data-tooltip') || '',
      node.getAttribute('title') || ''
    ];
    // textContent 僅適用於小元素（少於 200 字元），
    // 否則 body/html 會比對到子按鈕中的 "download"
    var tc = node.textContent || '';
    if (tc.length <= 200) {
      candidates.push(tc);
    }
    for (var j = 0; j < candidates.length; j++) {
      if (isDownloadIntentText(candidates[j])) {
        return true;
      }
    }
  }
  return false;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    isDownloadIntentText: isDownloadIntentText,
    shouldArmDownloadFromEvent: shouldArmDownloadFromEvent,
    setRemoteIntentMarkers: setRemoteIntentMarkers
  };
}
