import assert from 'node:assert/strict';
import {
  DEFAULT_TRAINING_SUBTITLE,
  THEME_PRESETS,
  THEME_PRESET_IDS,
  TRAINING_THEME_TEMPLATES,
  isThemePresetId,
  normalizeThemePreset
} from '../src/lib/themes.ts';

assert.equal(THEME_PRESETS.length, THEME_PRESET_IDS.length);
assert.ok(THEME_PRESET_IDS.includes('teal'));
assert.ok(THEME_PRESET_IDS.includes('indigo'));
assert.ok(THEME_PRESET_IDS.includes('crimson'));
assert.equal(isThemePresetId('indigo'), true);
assert.equal(isThemePresetId('unknown'), false);
assert.equal(normalizeThemePreset('  OCEAN  '), 'ocean');
assert.equal(normalizeThemePreset('invalid'), 'teal');
assert.equal(normalizeThemePreset(null), 'teal');
assert.ok(DEFAULT_TRAINING_SUBTITLE.length >= 3 && DEFAULT_TRAINING_SUBTITLE.length <= 240);

for (const tpl of TRAINING_THEME_TEMPLATES) {
  assert.ok(isThemePresetId(tpl.themePreset), `Invalid template preset: ${tpl.id}`);
  assert.ok(tpl.trainingTitle.length >= 3 && tpl.trainingTitle.length <= 160);
  assert.ok(tpl.trainingSubtitle.length >= 3 && tpl.trainingSubtitle.length <= 240);
}

console.log('PASS: training theme presets and templates valid');
