/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { canonicalizePoint, createMaterialAddress, transitionChartAcrossEdge, isSameMaterialPoint } from './materialIdentity';
import { MobiusSeamGlueTable } from './seamGlue';
import { createMobiusChartAdapter } from './chartAdapter';
import { solveLocalInverseMap } from '../math/inverseMap';
import type { MobiusParams } from '../types';

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

console.log('Running Stage C1.1 Independent Verification Tests...');

const defaultParams: MobiusParams = {
  R: 2.0,
  W: 0.8,
  n: 1,
  nu: 16,
  nv: 4,
  scaleX: 1.0,
  scaleY: 1.0,
  scaleZ: 1.0,
  twistOffset: 0.0,
};

// 1. Canonicalization, Seam Wrapping & Bucket Quantization vs Strict Identity
const twoPi = 2 * Math.PI;
const pSeam1 = canonicalizePoint(twoPi, 0.5, 1);
const pSeam2 = canonicalizePoint(0, -0.5, 1);
assert(pSeam1.candidateBucketKey === pSeam2.candidateBucketKey, 'Seam candidate bucket key matches');
assert(Math.abs(pSeam1.uExact - pSeam2.uExact) < 1e-14, 'Seam exact u matches');
assert(Math.abs(pSeam1.vExact - pSeam2.vExact) < 1e-14, 'Seam exact v matches');
assert(pSeam1.materialUuid === pSeam2.materialUuid, 'Seam material UUID matches');

// Test distinct points falling into the same candidate quantization bucket (e.g. delta = 1e-13)
const pClose1 = canonicalizePoint(1.0, 0.5, 1);
const pClose2 = canonicalizePoint(1.0 + 1e-13, 0.5, 1);
const addr1 = createMaterialAddress(1.0, 0.5, 1, []);
const addr2 = createMaterialAddress(1.0 + 1e-13, 0.5, 1, []);

assert(pClose1.candidateBucketKey === pClose2.candidateBucketKey, 'Same candidate quantization bucket');
assert(isSameMaterialPoint(addr1, addr2, 1e-14) === false, 'Strict material identity distinguishes points closer than 1e-14');
console.log('✓ C1.1-01: Material Identity & Quantization separation passed.');

// 2. Simplicial Charts & Neighbor Transitions
const charts = [
  { f0: 10, lambda0: [0.5, 0.5, 0.0] as [number, number, number], chartDomain: 'shared-edge' as const },
  { f0: 11, lambda0: [0.0, 0.5, 0.5] as [number, number, number], chartDomain: 'shared-edge' as const },
];
const address = createMaterialAddress(1.23, 0.45, 1, charts);
assert(address.simplicialCharts.length === 2, 'Multiple simplicial charts stored');

const initialChart = {
  f0: 5,
  lambda0: [1.0, 0.0, 0.0] as [number, number, number],
  chartDomain: 'triangle-interior' as const,
};
const transitioned = transitionChartAcrossEdge(initialChart, 6, [0.0, 1.0, 0.0], 'shared-edge');
assert(transitioned.f0 === 6, 'Transitioned base triangle f0 matches');
assert(transitioned.lambda0[1] === 1.0, 'Transitioned barycentric coordinate matches');
console.log('✓ C1.1-02: Simplicial Charts & Neighbor Transitions passed.');

// 3. Dynamic Seam Glue Table with Multiple Sequential Subdivisions & Active vs Historical Records
const glueTable = new MobiusSeamGlueTable(2 * Math.PI, 1.0, -1);
glueTable.addEdgePair(0, 100, 0.0, 1.0, 2 * Math.PI, -1.0, -1);
glueTable.addEdgePair(1, 101, 0.0, 0.5, 2 * Math.PI, -0.5, -1);
assert(glueTable.verifyInvolution() === true, 'DynamicSeamGlueTable involution verified');

// First subdivision
glueTable.subdivideSeamEdge(0, 1, 10, 110, Math.PI, 0.75, Math.PI, -0.75);
let activePairs = glueTable.getActivePairs();
let historicalPairs = glueTable.getHistoricalPairs();
assert(historicalPairs.length === 10, 'Historical records preserved (4 initial records + 6 new records)');
assert(activePairs.length === 6, 'Active records count correct after 1st subdivision');

// Second sequential subdivision on sub-edge (0, 10)
glueTable.subdivideSeamEdge(0, 10, 20, 120, Math.PI * 0.5, 0.85, Math.PI * 0.5, -0.85);
activePairs = glueTable.getActivePairs();
historicalPairs = glueTable.getHistoricalPairs();
assert(historicalPairs.length === 16, 'Historical records preserved after 2nd subdivision');
assert(glueTable.verifyInvolution() === true, 'Involution holds across multiple sequential subdivisions');
assert(activePairs.length === 8, 'Active records correct after 2nd subdivision');
console.log('✓ C1.1-03: Sequential Subdivisions & Active vs Historical Records passed.');

// 4. Cross-check against solveLocalInverseMap from src/math/inverseMap.ts as independent oracle
const adapter = createMobiusChartAdapter(defaultParams);
const testU = 1.5;
const testV = -0.2;
const target3D = adapter.evaluatePosition(testU, testV, defaultParams);
const solved = solveLocalInverseMap(target3D, { u: testU + 0.05, v: testV - 0.02 }, defaultParams, 25);
assert(solved.converged, 'Inverse map solver converged for test point');
const solvedCanonical = canonicalizePoint(solved.point2D.u, solved.point2D.v, defaultParams.n);
const expectedCanonical = canonicalizePoint(testU, testV, defaultParams.n);
assert(solvedCanonical.candidateBucketKey === expectedCanonical.candidateBucketKey, 'Solved candidate bucket matches expected canonical bucket');
assert(Math.abs(solvedCanonical.uExact - expectedCanonical.uExact) < 1e-10, 'Solved exact u matches expected canonical u');
assert(Math.abs(solvedCanonical.vExact - expectedCanonical.vExact) < 1e-10, 'Solved exact v matches expected canonical v');
console.log('✓ C1.1-04: Cross-check against inverseMap oracle passed.');

console.log('ALL STAGE C1.1 VERIFICATION TESTS PASSED SUCCESSFULLY!');
