'use strict';

var PRESETS = {
  original:      null,
  square:        { w: 1080, h: 1080, labelKey: 'presetSquare' },
  feed_portrait: { w: 1080, h: 1350, labelKey: 'presetFeedPortrait' },
  vertical:      { w: 1080, h: 1920, labelKey: 'presetVertical' },
  link_preview:  { w: 1200, h: 628,  labelKey: 'presetLinkPreview' },
  thumbnail_16x9:{ w: 1280, h: 720,  labelKey: 'presetThumbnail' },
  pinterest:     { w: 1000, h: 1500, labelKey: 'presetPinterest' },
  custom:        { w: null, h: null, labelKey: 'presetCustom' }
};

var PRESET_ORDER = ['original', 'square', 'feed_portrait', 'vertical', 'link_preview', 'thumbnail_16x9', 'pinterest', 'custom'];

function getPresetDimensions(presetId, customW, customH) {
  if (!presetId || presetId === 'original') return null;
  if (presetId === 'custom') {
    var v = validateCustomSize(customW, customH);
    return v;
  }
  var p = PRESETS[presetId];
  if (!p) return null;
  return { w: p.w, h: p.h };
}

function validateCustomSize(w, h) {
  w = Number(w);
  h = Number(h);
  if (!w || !h || w !== w || h !== h) return null;
  if (w < 16 || h < 16 || w > 8192 || h > 8192) return null;
  if (w < 0 || h < 0) return null;
  return { w: Math.round(w), h: Math.round(h) };
}

function computeCoverCrop(sourceW, sourceH, targetW, targetH) {
  var scale = Math.max(targetW / sourceW, targetH / sourceH);
  var drawW = Math.round(sourceW * scale);
  var drawH = Math.round(sourceH * scale);
  var dx = Math.round((targetW - drawW) / 2);
  var dy = Math.round((targetH - drawH) / 2);
  return { drawW: drawW, drawH: drawH, dx: dx, dy: dy, scale: scale };
}

function applyPresetCrop(sourceCanvas, presetId, customW, customH) {
  var dims = getPresetDimensions(presetId, customW, customH);
  if (!dims) return sourceCanvas;

  var crop = computeCoverCrop(sourceCanvas.width, sourceCanvas.height, dims.w, dims.h);
  var target = document.createElement('canvas');
  target.width = dims.w;
  target.height = dims.h;
  var ctx = target.getContext('2d');
  ctx.drawImage(sourceCanvas, crop.dx, crop.dy, crop.drawW, crop.drawH);
  return target;
}

if (typeof window !== 'undefined') {
  window.applyPresetCrop = applyPresetCrop;
  window.PRESETS = PRESETS;
  window.PRESET_ORDER = PRESET_ORDER;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    PRESETS: PRESETS,
    PRESET_ORDER: PRESET_ORDER,
    getPresetDimensions: getPresetDimensions,
    validateCustomSize: validateCustomSize,
    computeCoverCrop: computeCoverCrop,
    applyPresetCrop: applyPresetCrop
  };
}
