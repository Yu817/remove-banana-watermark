// 用於移除浮水印的反向 alpha 混合 (reverse alpha blending) 演算法
// 遮罩 — 黑色背景上的 RGB PNG，亮度 = alpha
'use strict';

var LOGO_VALUE = 255;
var ALPHA_THRESHOLD = 0.002;
var MAX_ALPHA = 0.99;

// 視為已找到浮水印遮罩的最低分數門檻。
// 經驗值：遮罩正常運作時分數通常為 100+，不匹配時為 5-25。
var MATCH_SCORE_THRESHOLD = 30;

// 從遮罩的 RGB 像素計算 alpha（亮度 = 最大色道）
function calculateAlphaFromMask(r, g, b) {
  return Math.max(r, g, b) / 255;
}

// 單一像素色道的反向 alpha 混合
// 公式: original = (watermarked - alpha * LOGO_VALUE) / (1 - alpha)
function reverseAlphaBlendPixel(watermarked, alpha) {
  if (alpha < ALPHA_THRESHOLD) return watermarked;
  var clampedAlpha = Math.min(alpha, MAX_ALPHA);
  var original = (watermarked - clampedAlpha * LOGO_VALUE) / (1 - clampedAlpha);
  return Math.round(Math.min(255, Math.max(0, original)));
}

// 依圖片尺寸決定標誌大小與邊距
function getWatermarkConfig(imageWidth, imageHeight) {
  if (imageWidth > 1024 && imageHeight > 1024) {
    return { logoSize: 96, marginRight: 64, marginBottom: 64 };
  }
  return { logoSize: 48, marginRight: 32, marginBottom: 32 };
}

// 回傳用於多遮罩偵測的可能設定值陣列
// 對於大尺寸圖片，嘗試兩種選項：舊版 (96) 與新的地區版 (160)
function getWatermarkConfigs(imageWidth, imageHeight) {
  if (imageWidth > 1024 && imageHeight > 1024) {
    return [
      { logoSize: 96, marginRight: 64, marginBottom: 64, maskKey: '96' },
      { logoSize: 160, marginRight: 0, marginBottom: 0, maskKey: 'v2_160' }
    ];
  }
  return [
    { logoSize: 48, marginRight: 32, marginBottom: 32, maskKey: '48' }
  ];
}

// 評估該區域內含有浮水印的可能性
// 計算亮度顯著高於鄰近像素的像素數量
// 回傳評分 (0 = 無浮水印)
function detectWatermarkRegion(regionPixels, width, height) {
  var DETECT_THRESHOLD = 20;
  var NEIGHBOR_DIST = 3;
  var count = 0;
  for (var y = NEIGHBOR_DIST; y < height - NEIGHBOR_DIST; y++) {
    for (var x = NEIGHBOR_DIST; x < width - NEIGHBOR_DIST; x++) {
      var i = (y * width + x) * 4;
      var bright = (regionPixels[i] + regionPixels[i + 1] + regionPixels[i + 2]) / 3;
      var neighbors = [
        ((y - NEIGHBOR_DIST) * width + x) * 4,
        ((y + NEIGHBOR_DIST) * width + x) * 4,
        (y * width + (x - NEIGHBOR_DIST)) * 4,
        (y * width + (x + NEIGHBOR_DIST)) * 4
      ];
      var avg = 0;
      for (var n = 0; n < 4; n++) {
        avg += (regionPixels[neighbors[n]] + regionPixels[neighbors[n] + 1] + regionPixels[neighbors[n] + 2]) / 3;
      }
      avg /= 4;
      if (bright - avg > DETECT_THRESHOLD) count++;
    }
  }
  return count;
}

// 對所有像素套用反向 alpha 混合 (就地修改 in-place)
// imagePixels 與 maskPixels — RGBA 格式的 Uint8ClampedArray
function applyReverseAlphaBlend(imagePixels, maskPixels) {
  for (var i = 0; i < imagePixels.length; i += 4) {
    var alpha = calculateAlphaFromMask(maskPixels[i], maskPixels[i + 1], maskPixels[i + 2]);
    if (alpha < ALPHA_THRESHOLD) continue;
    imagePixels[i] = reverseAlphaBlendPixel(imagePixels[i], alpha);
    imagePixels[i + 1] = reverseAlphaBlendPixel(imagePixels[i + 1], alpha);
    imagePixels[i + 2] = reverseAlphaBlendPixel(imagePixels[i + 2], alpha);
  }
}

// 從 base64 載入遮罩，回傳 ImageData（僅瀏覽器環境）
function loadMaskImageData(base64Url) {
  return new Promise(function (resolve, reject) {
    var img = new Image();
    img.onload = function () {
      var canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      var ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      resolve(ctx.getImageData(0, 0, img.width, img.height));
    };
    img.onerror = function () { reject(new Error('無法載入遮罩')); };
    img.src = base64Url;
  });
}

// 透過 object URL 將 Blob 轉換為 Image（僅瀏覽器環境）
// createObjectURL 作為參數傳遞 — 攔截前的原始函數
function blobToImage(blob, createObjectURL) {
  return new Promise(function (resolve, reject) {
    var url = createObjectURL(blob);
    var img = new Image();
    img.onload = function () { resolve(img); };
    img.onerror = function () { reject(new Error('無法載入圖片')); };
    img.src = url;
  });
}

// 格式對應 → 用於 canvas.toBlob 的 MIME 類型與品質
var FORMAT_MAP = {
  png:  { mime: 'image/png' },
  webp: { mime: 'image/webp', quality: 0.90 },
  jpeg: { mime: 'image/jpeg', quality: 0.92 }
};

// 主要的圖片處理函數（僅瀏覽器環境）
// 將 blob 載入為 Image，確定設定並套用反向混合
// masks = { '48': ImageData, '96': ImageData, 'v2_160': ImageData }
// outputFormat: 'png' | 'webp' | 'jpeg' (預設為原始格式)
// 回傳 Promise<{ blob, matchScore, configKey, matched }>
function processImage(blob, masks, createObjectURL, outputFormat, presetConfig) {
  return blobToImage(blob, createObjectURL).then(function (img) {
    var configs = getWatermarkConfigs(img.width, img.height);

    var canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    var ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);

    // 計算每個設定的評分 — 即使只有一個。這在遙測中是必要的。
    var bestConfig = null;
    var bestScore = -1;
    var attemptedConfigKeys = [];
    for (var ci = 0; ci < configs.length; ci++) {
      var c = configs[ci];
      if (img.width < c.logoSize + c.marginRight || img.height < c.logoSize + c.marginBottom) continue;
      if (!masks[c.maskKey]) continue;
      attemptedConfigKeys.push(c.maskKey);
      var rx = img.width - c.logoSize - c.marginRight;
      var ry = img.height - c.logoSize - c.marginBottom;
      var rd = ctx.getImageData(rx, ry, c.logoSize, c.logoSize);
      var score = detectWatermarkRegion(rd.data, c.logoSize, c.logoSize);
      if (score > bestScore) {
        bestScore = score;
        bestConfig = c;
      }
    }

    // 若完全沒有符合的設定（無遮罩/圖片尺寸太小）— 回傳原圖
    if (!bestConfig) {
      return {
        blob: blob,
        width: img.width,
        height: img.height,
        matchScore: 0,
        configKey: 'none',
        matched: false,
        attemptedConfigKeys: attemptedConfigKeys
      };
    }

    var matched = bestScore >= MATCH_SCORE_THRESHOLD;

    var logoSize = bestConfig.logoSize;
    var marginRight = bestConfig.marginRight;
    var marginBottom = bestConfig.marginBottom;

    var x = img.width - logoSize - marginRight;
    var y = img.height - logoSize - marginBottom;
    var regionData = ctx.getImageData(x, y, logoSize, logoSize);
    var maskData = masks[bestConfig.maskKey];

    // 僅在 matched 為真時套用遮罩。否則保持圖片不變 — 避免
    // 使用者因套用錯誤的遮罩而產生不自然的痕跡。
    if (matched && maskData) {
      applyReverseAlphaBlend(regionData.data, maskData.data);
      ctx.putImageData(regionData, x, y);
    }

    // Preset crop 總是套用 (與浮水印無關)
    if (presetConfig && presetConfig.activePreset && presetConfig.activePreset !== 'original' && typeof applyPresetCrop === 'function') {
      canvas = applyPresetCrop(canvas, presetConfig.activePreset, presetConfig.customW, presetConfig.customH);
    }

    var fmt = FORMAT_MAP[outputFormat] || { mime: blob.type };
    return new Promise(function (resolve) {
      canvas.toBlob(function (resultBlob) {
        resolve({
          blob: resultBlob,
          width: img.width,
          height: img.height,
          matchScore: bestScore,
          configKey: bestConfig.maskKey,
          matched: matched,
          attemptedConfigKeys: attemptedConfigKeys
        });
      }, fmt.mime, fmt.quality);
    });
  });
}

// 匯出以在 content script 檔案之間共用存取 (ISOLATED world)
if (typeof window !== 'undefined') {
  window.loadMaskImageData = loadMaskImageData;
  window.processImage = processImage;
  window.getWatermarkConfigs = getWatermarkConfigs;
  window.detectWatermarkRegion = detectWatermarkRegion;
}

// 匯出以在 Node.js 中進行測試
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    reverseAlphaBlendPixel: reverseAlphaBlendPixel,
    calculateAlphaFromMask: calculateAlphaFromMask,
    getWatermarkConfig: getWatermarkConfig,
    getWatermarkConfigs: getWatermarkConfigs,
    detectWatermarkRegion: detectWatermarkRegion,
    applyReverseAlphaBlend: applyReverseAlphaBlend
  };
}
