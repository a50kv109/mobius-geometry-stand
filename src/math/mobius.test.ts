import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyGeometryState,
  computeGlobalStats,
  computeLocalMetrics,
  evaluateMobiusDerivatives,
  evaluateMobiusPosition,
  validateInputs,
} from './mobius';
import {
  computeGaussLegendreArea,
  computeGaussLegendreBendingEnergy,
  NT05_REFERENCE_AREA,
} from './quadrature';
import { findPreimageSet, solveLocalInverseMap } from './inverseMap';
import { MobiusParams } from '../types';

const CANONICAL_PARAMS: MobiusParams = {
  R: 2.0,
  W: 1.0,
  n: 1,
  nu: 120,
  nv: 24,
  scaleX: 1.0,
  scaleY: 1.0,
  scaleZ: 1.0,
  twistOffset: 0.0,
};

test('analytical derivatives match central finite differences accurately', () => {
  const h1 = 1e-6;
  const h2 = 1e-4;
  const u = 1.23;
  const v = -0.45;
  const ana = evaluateMobiusDerivatives(u, v, CANONICAL_PARAMS);

  const puP = evaluateMobiusPosition(u + h1, v, CANONICAL_PARAMS);
  const puM = evaluateMobiusPosition(u - h1, v, CANONICAL_PARAMS);
  const pvP = evaluateMobiusPosition(u, v + h1, CANONICAL_PARAMS);
  const pvM = evaluateMobiusPosition(u, v - h1, CANONICAL_PARAMS);

  assert.ok(Math.abs(ana.ru.x - (puP.x - puM.x) / (2 * h1)) < 1e-7);
  assert.ok(Math.abs(ana.rv.y - (pvP.y - pvM.y) / (2 * h1)) < 1e-7);

  const puvPP = evaluateMobiusPosition(u + h2, v + h2, CANONICAL_PARAMS);
  const puvPM = evaluateMobiusPosition(u + h2, v - h2, CANONICAL_PARAMS);
  const puvMP = evaluateMobiusPosition(u - h2, v + h2, CANONICAL_PARAMS);
  const puvMM = evaluateMobiusPosition(u - h2, v - h2, CANONICAL_PARAMS);
  const ruvFDx = (puvPP.x - puvPM.x - puvMP.x + puvMM.x) / (4 * h2 * h2);
  const ruvFDz = (puvPP.z - puvPM.z - puvMP.z + puvMM.z) / (4 * h2 * h2);

  assert.ok(Math.abs(ana.ruv.x - ruvFDx) < 1e-6, `ruv.x mismatch: ${ana.ruv.x} vs ${ruvFDx}`);
  assert.ok(Math.abs(ana.ruv.z - ruvFDz) < 1e-6, `ruv.z mismatch: ${ana.ruv.z} vs ${ruvFDz}`);
  assert.deepEqual(ana.rvv, { x: 0, y: 0, z: 0 });
});

test('centerline curvatures K(u,0) and H(u,0) match exact analytical formulas for n=1', () => {
  const R = CANONICAL_PARAMS.R;
  const expectedK = -1 / (4 * R * R);
  for (let i = 0; i < 8; i++) {
    const u = (i / 8) * 2 * Math.PI;
    const m = computeLocalMetrics(u, 0, CANONICAL_PARAMS);
    const expectedH = -Math.sin(u / 2) / (2 * R);
    assert.ok(Math.abs(m.K - expectedK) < 1e-13, `K mismatch at u=${u}: ${m.K} vs ${expectedK}`);
    assert.ok(Math.abs(m.H - expectedH) < 1e-13, `H mismatch at u=${u}: ${m.H} vs ${expectedH}`);
    assert.ok(Math.abs(m.g) < 1e-14);
  }
});

test('NT-05 area and 16/32/64 GL bending energy quadrature convergence with regularity guard', () => {
  const nt05Params: MobiusParams = {
    ...CANONICAL_PARAMS,
    R: 2.0,
    W: 0.8,
  };
  const glArea = computeGaussLegendreArea(nt05Params, 32);
  assert.ok(Math.abs(glArea - NT05_REFERENCE_AREA) < 1e-12, `GL area=${glArea}`);

  const bending = computeGaussLegendreBendingEnergy(nt05Params, 1e-8);
  assert.equal(bending.isRegular, true);
  assert.equal(bending.converged, true);
  assert.equal(bending.epistemicTag, 'VERIFIED-NUM');
  assert.ok(bending.diff32to64 < 1e-10, `Expected diff32to64 < 1e-10, got ${bending.diff32to64}`);

  const { stats } = computeGlobalStats(nt05Params, glArea, bending, false);
  assert.ok(Math.abs(stats.surfaceArea - NT05_REFERENCE_AREA) < 1e-4);
  assert.ok(Math.abs(stats.quadratureBendingEnergy - bending.order64) < 1e-14);
  assert.ok(Number.isFinite(stats.sampledMinK) && Number.isFinite(stats.sampledMaxK));
  assert.equal(stats.sampleGridNu, 120);
  assert.equal(stats.sampleGridNv, 24);

  // Regularity loss inside quadrature must return diagnostic error, never silently skip
  const singularParams: MobiusParams = { ...CANONICAL_PARAMS, scaleX: 1e-20, scaleY: 1e-20, scaleZ: 1e-20 };
  // Construct genuine Jacobian collapse via degenerate anisotropic scale while R/W stay O(1)
  const degenerateAniso: MobiusParams = { ...CANONICAL_PARAMS, scaleY: 1e-15, scaleZ: 1e-15 };
  const singularEnergy = computeGaussLegendreBendingEnergy(degenerateAniso, 1e-8);
  assert.equal(singularEnergy.isRegular, false);
  assert.equal(singularEnergy.converged, false);
  assert.equal(singularEnergy.epistemicTag, 'OPEN-QUESTION');
  assert.ok(typeof singularEnergy.diagnosticError === 'string' && singularEnergy.diagnosticError.length > 0);
});

test('5 classical states, experimental twistOffset isolation, and invalid domain NOT_EVALUATED', () => {
  assert.equal(classifyGeometryState({ ...CANONICAL_PARAMS, R: 2, W: 1 }), 'VALID');
  assert.equal(classifyGeometryState({ ...CANONICAL_PARAMS, R: 2, W: 4 }), 'AXIS_TOUCH');
  assert.equal(classifyGeometryState({ ...CANONICAL_PARAMS, R: 2, W: 6 }), 'AXIS_CROSSED_EMBEDDED');
  assert.equal(classifyGeometryState({ ...CANONICAL_PARAMS, R: 2, W: 8 }), 'SELF_CONTACT');
  assert.equal(classifyGeometryState({ ...CANONICAL_PARAMS, R: 2, W: 10 }), 'SELF_INTERSECTING');

  // Experimental n != 1 or twistOffset != 0 must return UNCLASSIFIED_EXPERIMENTAL
  assert.equal(classifyGeometryState({ ...CANONICAL_PARAMS, n: 3 }), 'UNCLASSIFIED_EXPERIMENTAL');
  assert.equal(classifyGeometryState({ ...CANONICAL_PARAMS, n: 1, twistOffset: 0.1 }), 'UNCLASSIFIED_EXPERIMENTAL');

  // Invalid domain must return NOT_EVALUATED from classifyGeometryState and INVALID_DOMAIN from validateInputs
  assert.equal(classifyGeometryState({ ...CANONICAL_PARAMS, W: 0 }), 'NOT_EVALUATED');
  const invalid = validateInputs({ ...CANONICAL_PARAMS, W: 0 });
  assert.equal(invalid.status, 'INVALID_DOMAIN');
});

test('inverse projection handles seam crossing and reports non-exhaustive candidate status', () => {
  const target = evaluateMobiusPosition(2 * Math.PI - 0.03, 0.7, CANONICAL_PARAMS);
  const solved = solveLocalInverseMap(target, { u: 0.04, v: -0.65 }, CANONICAL_PARAMS, 25);
  assert.equal(solved.converged, true);
  assert.ok(solved.residual < 1e-11);
  assert.ok(solved.seamWraps >= 1);

  // At W = 4R, r(0, -1) == r(pi, 0) = (-R, 0, 0)
  const contactParams: MobiusParams = { ...CANONICAL_PARAMS, R: 2, W: 8 };
  const contactPt = evaluateMobiusPosition(0, -1, contactParams);
  const search = findPreimageSet(contactPt, contactParams, 16, 5);
  assert.equal(search.status, 'FOUND_CANDIDATES');
  assert.equal(search.isExhaustiveProof, false);
  assert.ok(search.candidates.length >= 2, `Expected >=2 candidates at self-contact, got ${search.candidates.length}`);

  // Distant unreachable point must return NO_CANDIDATE_FOUND with non-exhaustive guarantee
  const emptySearch = findPreimageSet({ x: 500, y: 500, z: 500 }, CANONICAL_PARAMS, 6, 3);
  assert.equal(emptySearch.status, 'NO_CANDIDATE_FOUND');
  assert.equal(emptySearch.isExhaustiveProof, false);
  assert.equal(emptySearch.candidates.length, 0);
});
