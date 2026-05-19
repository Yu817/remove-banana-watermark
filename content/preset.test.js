'use strict';
var assert = require('assert');
function test(desc, fn) {
  try { fn(); console.log('PASS:', desc); }
  catch (e) { console.log('FAIL:', desc, e.message); process.exitCode = 1; }
}

var preset = require('./preset');

console.log('--- getPresetDimensions ---');
test('square -> 1080x1080', function() {
  var d = preset.getPresetDimensions('square');
  assert.strictEqual(d.w, 1080);
  assert.strictEqual(d.h, 1080);
});
test('feed_portrait -> 1080x1350', function() {
  var d = preset.getPresetDimensions('feed_portrait');
  assert.strictEqual(d.w, 1080);
  assert.strictEqual(d.h, 1350);
});
test('vertical -> 1080x1920', function() {
  var d = preset.getPresetDimensions('vertical');
  assert.strictEqual(d.w, 1080);
  assert.strictEqual(d.h, 1920);
});
test('link_preview -> 1200x628', function() {
  var d = preset.getPresetDimensions('link_preview');
  assert.strictEqual(d.w, 1200);
  assert.strictEqual(d.h, 628);
});
test('thumbnail_16x9 -> 1280x720', function() {
  var d = preset.getPresetDimensions('thumbnail_16x9');
  assert.strictEqual(d.w, 1280);
  assert.strictEqual(d.h, 720);
});
test('pinterest -> 1000x1500', function() {
  var d = preset.getPresetDimensions('pinterest');
  assert.strictEqual(d.w, 1000);
  assert.strictEqual(d.h, 1500);
});
test('original -> null', function() {
  assert.strictEqual(preset.getPresetDimensions('original'), null);
});
test('unknown -> null', function() {
  assert.strictEqual(preset.getPresetDimensions('nonexistent'), null);
});
test('custom with valid size -> passed dimensions', function() {
  var d = preset.getPresetDimensions('custom', 800, 600);
  assert.strictEqual(d.w, 800);
  assert.strictEqual(d.h, 600);
});
test('custom without size -> null', function() {
  assert.strictEqual(preset.getPresetDimensions('custom'), null);
});

console.log('\n--- validateCustomSize ---');
test('valid 800x600 -> {w:800, h:600}', function() {
  var r = preset.validateCustomSize(800, 600);
  assert.deepStrictEqual(r, {w: 800, h: 600});
});
test('too small -> null', function() {
  assert.strictEqual(preset.validateCustomSize(10, 600), null);
});
test('too large -> null', function() {
  assert.strictEqual(preset.validateCustomSize(9000, 600), null);
});
test('NaN -> null', function() {
  assert.strictEqual(preset.validateCustomSize(NaN, 600), null);
});
test('negative -> null', function() {
  assert.strictEqual(preset.validateCustomSize(-100, 600), null);
});
test('string -> null', function() {
  assert.strictEqual(preset.validateCustomSize('abc', 600), null);
});

console.log('\n--- PRESET_ORDER ---');
test('PRESET_ORDER has 8 entries', function() {
  assert.strictEqual(preset.PRESET_ORDER.length, 8);
});
test('first is original', function() {
  assert.strictEqual(preset.PRESET_ORDER[0], 'original');
});
test('last is custom', function() {
  assert.strictEqual(preset.PRESET_ORDER[preset.PRESET_ORDER.length - 1], 'custom');
});

console.log('\n--- computeCoverCrop ---');
test('1024x1024 -> square 1080x1080 crop', function() {
  var c = preset.computeCoverCrop(1024, 1024, 1080, 1080);
  assert.strictEqual(c.drawW, 1080);
  assert.strictEqual(c.drawH, 1080);
  assert.strictEqual(c.dx, 0);
  assert.strictEqual(c.dy, 0);
});
test('1024x1024 -> 1080x1350 portrait crop (centered)', function() {
  var c = preset.computeCoverCrop(1024, 1024, 1080, 1350);
  assert.ok(c.dx < 0, 'dx should be negative for landscape source -> portrait target');
  assert.strictEqual(c.dy, 0);
});
test('1920x1080 -> 1080x1080 square (landscape source)', function() {
  var c = preset.computeCoverCrop(1920, 1080, 1080, 1080);
  assert.ok(c.dx < 0, 'dx negative — sides cropped');
  assert.strictEqual(c.dy, 0);
});
