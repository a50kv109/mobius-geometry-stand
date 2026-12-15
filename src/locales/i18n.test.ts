/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LOCALE,
  DICTIONARIES,
  SUPPORTED_LOCALES,
  formatTemplate,
  getDictionary,
  isLocaleCode,
} from './index';
import { EXPERIMENTAL_PRESETS, MOBIUS_PRESETS } from '../math/presets';
import { runGoldenTests } from '../math/verification';

function collectLeafKeys(obj: unknown, prefix = ''): Map<string, string> {
  const map = new Map<string, string>();
  if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
    for (const [key, val] of Object.entries(obj)) {
      const nextKey = prefix ? `${prefix}.${key}` : key;
      if (typeof val === 'string') {
        map.set(nextKey, val);
      } else {
        for (const [k, v] of collectLeafKeys(val, nextKey)) {
          map.set(k, v);
        }
      }
    }
  }
  return map;
}

test('DEFAULT_LOCALE is Russian and all 3 locales are supported', () => {
  assert.equal(DEFAULT_LOCALE, 'ru');
  assert.deepEqual([...SUPPORTED_LOCALES], ['ru', 'en', 'uk']);
  assert.equal(isLocaleCode('ru'), true);
  assert.equal(isLocaleCode('en'), true);
  assert.equal(isLocaleCode('uk'), true);
  assert.equal(isLocaleCode('de'), false);
});

test('EN, RU, and UK dictionaries have identical key structure and non-empty strings', () => {
  const enLeaves = collectLeafKeys(DICTIONARIES.en);
  const ruLeaves = collectLeafKeys(DICTIONARIES.ru);
  const ukLeaves = collectLeafKeys(DICTIONARIES.uk);

  assert.equal(ruLeaves.size, enLeaves.size);
  assert.equal(ukLeaves.size, enLeaves.size);

  for (const [key, enVal] of enLeaves.entries()) {
    assert.ok(enVal.trim().length > 0, `Empty EN string at ${key}`);
    const ruVal = ruLeaves.get(key);
    const ukVal = ukLeaves.get(key);
    assert.ok(ruVal && ruVal.trim().length > 0, `Missing/empty RU string at ${key}`);
    assert.ok(ukVal && ukVal.trim().length > 0, `Missing/empty UK string at ${key}`);
  }
});

test('All presets and Golden Tests GT-01..GT-14 have localized entries in EN, RU, UK', () => {
  const allPresets = [...MOBIUS_PRESETS, ...EXPERIMENTAL_PRESETS];
  const goldenIds = runGoldenTests(MOBIUS_PRESETS[0].params).map((g) => g.id);

  for (const loc of SUPPORTED_LOCALES) {
    const dict = getDictionary(loc);
    for (const preset of allPresets) {
      assert.ok(dict.presets[preset.id]?.name, `Missing preset name for ${preset.id} in ${loc}`);
      assert.ok(dict.presets[preset.id]?.description, `Missing preset description for ${preset.id} in ${loc}`);
    }
    for (const gid of goldenIds) {
      assert.ok(dict.goldenTests[gid]?.name, `Missing Golden Test name for ${gid} in ${loc}`);
      assert.ok(dict.goldenTests[gid]?.description, `Missing Golden Test description for ${gid} in ${loc}`);
    }
  }
});

test('formatTemplate substitutes placeholders cleanly', () => {
  const formatted = formatTemplate(DICTIONARIES.ru.console.verification.summaryPattern, {
    passed: 14,
    failed: 0,
    pending: 0,
    total: 14,
    activePassed: 13,
    activeTotal: 13,
    standPassed: 1,
    standTotal: 1,
  });
  assert.ok(formatted.includes('14 PASSED'));
  assert.ok(formatted.includes('13/13'));
  assert.ok(!formatted.includes('{'));
});
