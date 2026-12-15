/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSliceProfile, compareCanonicalStates } from './geometryCompare';
import { MOBIUS_PRESETS } from '../math/presets';
import { buildCanonicalState } from '../math/canonicalState';

test('buildSliceProfile evaluates centerline curvature along u at v = 0 accurately', () => {
  const params = MOBIUS_PRESETS[0].params; // R=2, W=1, n=1
  const profile = buildSliceProfile(params, 'v', 0, 65);
  assert.ok(profile);
  assert.equal(profile.nodes.length, 65);

  const expectedK = -1 / (4 * params.R * params.R);
  for (const node of profile.nodes) {
    assert.ok(Math.abs(node.K - expectedK) < 1e-12);
    assert.ok(Math.abs(node.z) < 1e-12);
  }
});

test('buildSliceProfile evaluates transverse fiber along v at fixed u0', () => {
  const params = MOBIUS_PRESETS[0].params;
  const profile = buildSliceProfile(params, 'u', Math.PI, 33);
  assert.ok(profile);
  assert.equal(profile.nodes.length, 33);
  // At u = pi, sin(pi/2) = 1 -> z(v) = (W/2) * v * scaleZ = 0.5 * v
  assert.ok(Math.abs(profile.zMin - -0.5) < 1e-12);
  assert.ok(Math.abs(profile.zMax - 0.5) < 1e-12);
});

test('compareCanonicalStates detects exact zero delta for identical states and real delta for different W', () => {
  const refState = buildCanonicalState(MOBIUS_PRESETS[0].params);
  const sameCompare = compareCanonicalStates(refState, refState);
  assert.equal(sameCompare.areIdenticalConfig, true);
  assert.equal(sameCompare.areaDelta, 0);
  assert.equal(sameCompare.stateChanged, false);

  const touchState = buildCanonicalState(MOBIUS_PRESETS[1].params); // W = 4 (AXIS_TOUCH)
  const diffCompare = compareCanonicalStates(refState, touchState);
  assert.equal(diffCompare.areIdenticalConfig, false);
  assert.equal(diffCompare.stateChanged, true);
  assert.ok(diffCompare.areaDelta !== null && diffCompare.areaDelta > 30);
});
