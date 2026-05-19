// Banana Clean: 下載 Gemini 圖片的 URL 匹配器
// Google 在不同的地區/帳號使用不同的 CDN 網域：
//   lh3.googleusercontent.com (RU), work.fife.usercontent.google.com (EN-US),
//   lh3.google.com (中間節點)。我們捕獲所有包含 /rd-gg/ 的 *.google*.com 網址。
// 中間的 text/plain 節點會在 content.js 中依 content-type 過濾。
'use strict';

var GEMINI_DOWNLOAD_URL_RE = /^https:\/\/[a-z0-9.-]*google[a-z]*\.com\/rd-gg(?:-dl)?\/[^-]/;
var remoteUrlRegex = null;

function setRemoteUrlPattern(patternStr) {
  if (!patternStr) { remoteUrlRegex = null; return; }
  try {
    remoteUrlRegex = new RegExp(patternStr);
  } catch (e) {
    remoteUrlRegex = null;
  }
}

function isGeminiDownloadUrl(url) {
  if (typeof url !== 'string') return false;
  var re = remoteUrlRegex || GEMINI_DOWNLOAD_URL_RE;
  return re.test(url);
}

// 為了向下相容 — image URL = download URL
var isGeminiImageUrl = isGeminiDownloadUrl;

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    isGeminiImageUrl: isGeminiImageUrl,
    isGeminiDownloadUrl: isGeminiDownloadUrl,
    setRemoteUrlPattern: setRemoteUrlPattern
  };
}
