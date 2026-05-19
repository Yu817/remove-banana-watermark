'use strict';

// ── DOM refs ──────────────────────────────────────────────
var toggle        = document.getElementById('toggle');
var statusDot     = document.getElementById('statusDot');
var statusText    = document.getElementById('statusText');
var totalCount    = document.getElementById('totalCount');
var todayCount    = document.getElementById('todayCount');
var formatSelect  = document.getElementById('formatSelect');
var presetSelect  = document.getElementById('presetSelect');
var customRow     = document.getElementById('customRow');
var customW       = document.getElementById('customW');
var customH       = document.getElementById('customH');
var presetBadge   = document.getElementById('presetBadge');
var presetBadgeText = document.getElementById('presetBadgeText');
var c2paBadge     = document.getElementById('c2paBadge');
var versionText   = document.getElementById('versionText');

// ── Preset metadata ───────────────────────────────────────
var PRESET_LABELS = {
  original:       '不裁切（原始大小）',
  square:         '正方形 1:1',
  feed_portrait:  '直式 4:5',
  vertical:       '限動 9:16',
  link_preview:   '連結預覽',
  thumbnail_16x9: '橫式 16:9',
  pinterest:      'Pinterest 2:3',
  custom:         '自訂大小'
};

var PRESET_SIZES = {
  square:         '1080×1080',
  feed_portrait:  '1080×1350',
  vertical:       '1080×1920',
  link_preview:   '1200×628',
  thumbnail_16x9: '1280×720',
  pinterest:      '1000×1500'
};

// ── Init ──────────────────────────────────────────────────
applyVersion();
loadState();
bindToggle();
bindFormatSelect();
bindPresetSelect();
bindStorageUpdates();

// ── Version ───────────────────────────────────────────────
function applyVersion() {
  try {
    versionText.textContent = 'v' + chrome.runtime.getManifest().version;
  } catch (e) {
    versionText.textContent = 'v2.6.2';
  }
}

// ── Load State ────────────────────────────────────────────
function loadState() {
  chrome.storage.local.get(
    ['enabled', 'totalCleaned', 'todayCleaned', 'lastDate', 'outputFormat', 'activePreset', 'customW', 'customH'],
    function (data) {
      var isEnabled = data.enabled !== false;
      var today = new Date().toDateString();
      var isToday = data.lastDate === today;

      // Toggle
      toggle.checked = isEnabled;
      applyStatus(isEnabled);

      // Stats
      totalCount.textContent = data.totalCleaned || 0;
      todayCount.textContent = isToday ? (data.todayCleaned || 0) : 0;

      // C2PA badge
      if ((data.totalCleaned || 0) > 0) c2paBadge.hidden = false;

      // Format
      formatSelect.value = data.outputFormat || 'webp';

      // Preset
      var preset = data.activePreset || 'original';
      presetSelect.value = preset;
      if (data.customW) customW.value = data.customW;
      if (data.customH) customH.value = data.customH;
      customRow.hidden = preset !== 'custom';
      updatePresetBadge(preset, data.customW, data.customH);
    }
  );
}

// ── Toggle ────────────────────────────────────────────────
function bindToggle() {
  toggle.addEventListener('change', function () {
    var isEnabled = toggle.checked;
    chrome.storage.local.set({ enabled: isEnabled });
    try { chrome.runtime.sendMessage({ type: 'toggleChanged', enabled: isEnabled }); } catch(e) {}
    applyStatus(isEnabled);
  });
}

function applyStatus(isEnabled) {
  statusDot.className  = 'status-dot'  + (isEnabled ? '' : ' off');
  statusText.className = 'status-text' + (isEnabled ? '' : ' off');
  statusText.textContent = isEnabled ? '已啟用' : '已停用';
}

// ── Format ────────────────────────────────────────────────
function bindFormatSelect() {
  formatSelect.addEventListener('change', function () {
    var fmt = formatSelect.value;
    chrome.storage.local.set({ outputFormat: fmt });
    try { chrome.runtime.sendMessage({ type: 'formatChanged', format: fmt }); } catch(e) {}
  });
}

// ── Preset ────────────────────────────────────────────────
function bindPresetSelect() {
  presetSelect.addEventListener('change', function () {
    var preset = presetSelect.value;
    customRow.hidden = preset !== 'custom';
    chrome.storage.local.set({ activePreset: preset });
    chrome.storage.local.get(['customW', 'customH'], function (d) {
      updatePresetBadge(preset, d.customW, d.customH);
    });
    try { chrome.runtime.sendMessage({ type: 'presetChanged', preset: preset }); } catch(e) {}
  });

  function saveCustom() {
    var w = parseInt(customW.value, 10);
    var h = parseInt(customH.value, 10);
    if (w >= 16 && w <= 8192 && h >= 16 && h <= 8192) {
      chrome.storage.local.set({ customW: w, customH: h });
      updatePresetBadge('custom', w, h);
    }
  }
  customW.addEventListener('change', saveCustom);
  customH.addEventListener('change', saveCustom);
}

function updatePresetBadge(preset, cW, cH) {
  if (!preset || preset === 'original') {
    presetBadge.hidden = true;
    return;
  }
  presetBadge.hidden = false;
  var label = PRESET_LABELS[preset] || preset;
  var dims = '';
  if (preset === 'custom' && cW && cH) {
    dims = cW + '×' + cH + ' px';
  } else {
    dims = PRESET_SIZES[preset] ? PRESET_SIZES[preset] + ' px' : '';
  }
  presetBadgeText.textContent = label + (dims ? '  ' + dims : '');
}

// ── Live storage updates ──────────────────────────────────
function bindStorageUpdates() {
  chrome.storage.onChanged.addListener(function (changes) {
    if (changes.totalCleaned) {
      var val = changes.totalCleaned.newValue || 0;
      totalCount.textContent = val;
      if (val > 0) c2paBadge.hidden = false;
    }
    if (changes.todayCleaned) {
      todayCount.textContent = changes.todayCleaned.newValue || 0;
    }
  });
}
