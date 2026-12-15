/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSliceProfile,
  compareCanonicalStates,
  computeChartCursorParamFromSvgX,
  findNearestSliceNodeIndex,
  findSelectedNodeIndexOnSlice,
  formatFixedNoNegZero,
  getSectionChartLabels,
  mapSliceParamToPoint2D,
} from './geometryCompare';
import { MOBIUS_PRESETS } from '../math/presets';
import { buildCanonicalState } from '../math/canonicalState';
import { computeLocalMetrics } from '../math/mobius';
import { DICTIONARIES, SUPPORTED_LOCALES } from '../locales';

test('buildSliceProfile evaluates centerline curvature along u at v = 0 accurately', () => {
  const params = MOBIUS_PRESETS[0].params; // R=2, W=1, n=1
  const profile = buildSliceProfile(params, 'v', 0, 65);
  assert.ok(profile);
  assert.equal(profile.nodes.length, 65);

  const expectedK = -1 / (4 * params.R * params.R);
  for (const node of profile.nodes) {
    assert.ok(Math.abs(node.K - expectedK) < 1e-12);
    assert.ok(Math.abs(node.z) < 1e-12);
    assert.equal(node.v, 0);
    assert.ok(Math.abs(node.u - node.param) < 1e-12);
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
  for (const node of profile.nodes) {
    assert.ok(Math.abs(node.u - Math.PI) < 1e-12);
    assert.ok(Math.abs(node.v - node.param) < 1e-12);
  }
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

test('formatFixedNoNegZero eliminates -0.000 without distorting real negative values', () => {
  assert.equal(formatFixedNoNegZero(-0, 3), '0.000');
  assert.equal(formatFixedNoNegZero(-1e-16, 3), '0.000');
  assert.equal(formatFixedNoNegZero(-0.0004, 3), '0.000');
  assert.equal(formatFixedNoNegZero(-0.0006, 3), '-0.001');
  assert.equal(formatFixedNoNegZero(-0.0000001, 6), '0.000000');
  assert.equal(formatFixedNoNegZero(-0.1, 0), '0');
  assert.equal(formatFixedNoNegZero(1.2345, 2), '1.23');

  // Verify normal at canonical (pi, 0) formats without "-0.000" while keeping math intact
  const m = computeLocalMetrics(Math.PI, 0, MOBIUS_PRESETS[0].params);
  assert.equal(formatFixedNoNegZero(m.normal.x, 3), '-1.000');
  assert.equal(formatFixedNoNegZero(m.normal.y, 3), '0.000');
  assert.equal(formatFixedNoNegZero(m.normal.z, 3), '0.000');
});

test('getSectionChartLabels resolves dynamic variable labels for both u and v modes in RU, EN, UK', () => {
  for (const loc of SUPPORTED_LOCALES) {
    const sections = DICTIONARIES[loc].console.sections;

    const uLabels = getSectionChartLabels('u', sections);
    assert.ok(uLabels.zTitle.includes('z(v)'), `${loc} u-mode zTitle missing z(v): ${uLabels.zTitle}`);
    assert.ok(uLabels.kTitle.includes('K(v)'), `${loc} u-mode kTitle missing K(v): ${uLabels.kTitle}`);
    assert.ok(uLabels.hTitle.includes('|H|(v)'), `${loc} u-mode hTitle missing |H|(v): ${uLabels.hTitle}`);
    assert.equal(uLabels.axisLabel, sections.axisV);

    const vLabels = getSectionChartLabels('v', sections);
    assert.ok(vLabels.zTitle.includes('z(u)'), `${loc} v-mode zTitle missing z(u): ${vLabels.zTitle}`);
    assert.ok(vLabels.kTitle.includes('K(u)'), `${loc} v-mode kTitle missing K(u): ${vLabels.kTitle}`);
    assert.ok(vLabels.hTitle.includes('|H|(u)'), `${loc} v-mode hTitle missing |H|(u): ${vLabels.hTitle}`);
    assert.equal(vLabels.axisLabel, sections.axisU);
  }
});

test('interactive profile cursor helpers map pointer coordinates and sync selectedPoint for both slice directions', () => {
  const params = MOBIUS_PRESETS[0].params;

  // u = const mode (u0 = 1.25, v in [-1, 1])
  const uProfile = buildSliceProfile(params, 'u', 1.25, 65)!;
  const paramLeft = computeChartCursorParamFromSvgX(100, 100, 340, 340, 10, 'u');
  const paramMid = computeChartCursorParamFromSvgX(270, 100, 340, 340, 10, 'u');
  const paramRight = computeChartCursorParamFromSvgX(440, 100, 340, 340, 10, 'u');
  assert.equal(paramLeft, -1);
  assert.ok(Math.abs(paramMid) < 1e-12);
  assert.equal(paramRight, 1);

  assert.equal(findNearestSliceNodeIndex(uProfile.nodes, paramLeft), 0);
  assert.equal(findNearestSliceNodeIndex(uProfile.nodes, paramMid), 32);
  assert.equal(findNearestSliceNodeIndex(uProfile.nodes, paramRight), 64);

  const pickedOnU = mapSliceParamToPoint2D('u', uProfile.fixedValue, uProfile.nodes[48].param);
  assert.equal(pickedOnU.u, 1.25);
  assert.ok(Math.abs(pickedOnU.v - 0.5) < 1e-12);
  const syncedU = findSelectedNodeIndexOnSlice(pickedOnU, uProfile);
  assert.equal(syncedU.isOnSlice, true);
  assert.equal(syncedU.index, 48);

  // Off-slice point must NOT falsely bind to u-slice
  const offSliceU = findSelectedNodeIndexOnSlice({ u: 2.5, v: 0.5 }, uProfile);
  assert.equal(offSliceU.isOnSlice, false);
  assert.equal(offSliceU.index, null);

  // v = const mode (v0 = -0.5, u in [0, 2pi])
  const vProfile = buildSliceProfile(params, 'v', -0.5, 65)!;
  const uStart = computeChartCursorParamFromSvgX(100, 100, 340, 340, 10, 'v');
  const uMid = computeChartCursorParamFromSvgX(270, 100, 340, 340, 10, 'v');
  const uEnd = computeChartCursorParamFromSvgX(440, 100, 340, 340, 10, 'v');
  assert.equal(uStart, 0);
  assert.ok(Math.abs(uMid - Math.PI) < 1e-12);
  assert.ok(Math.abs(uEnd - 2 * Math.PI) < 1e-12);

  const pickedOnV = mapSliceParamToPoint2D('v', vProfile.fixedValue, vProfile.nodes[16].param);
  assert.ok(Math.abs(pickedOnV.u - Math.PI / 2) < 1e-12);
  assert.equal(pickedOnV.v, -0.5);
  const syncedV = findSelectedNodeIndexOnSlice(pickedOnV, vProfile);
  assert.equal(syncedV.isOnSlice, true);
  assert.equal(syncedV.index, 16);
});
