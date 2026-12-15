import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeMobiusHolonomy,
  createCylinderSurfaceEvaluator,
  createFlaredCylinderSurfaceEvaluator,
  createMobiusSurfaceEvaluator,
  evaluateCurveHolonomy,
} from './holonomy';
import { computeDiscreteMeshGeometry } from './discreteGeometry';
import { crossVerifyDiscreteVsAnalytical } from './crossVerification';
import { buildQuotientMesh } from './topology';
import { buildCanonicalState, buildGeometryPassport } from './canonicalState';
import { computeGlobalStats } from './mobius';
import {
  computeGaussLegendreArea,
  computeGaussLegendreBendingEnergy,
  computeSimpsonArea,
  NT05_REFERENCE_AREA,
} from './quadrature';
import { runGoldenTests } from './verification';
import { MobiusParams } from '../types';

const CANONICAL_PARAMS: MobiusParams = {
  R: 2.0,
  W: 1.0,
  n: 1,
  nu: 64,
  nv: 16,
  scaleX: 1.0,
  scaleY: 1.0,
  scaleZ: 1.0,
  twistOffset: 0.0,
};

test('A1: holonomy separates normal reversal, Levi-Civita curvature rotation, and O(2) loop holonomy across 2pi vs 4pi (720 deg)', () => {
  const hol = analyzeMobiusHolonomy(CANONICAL_PARAMS);
  assert.equal(hol.isRegular, true);
  assert.equal(hol.passesTwoTurnNonOrientability, true);

  // 1) Centerline 2pi: reverses normal and yields orientation-reversing O(2) holonomy (det = -1)
  assert.ok(Math.abs(hol.centerline2Pi.seamNormalDot + 1) < 1e-14);
  assert.ok(Math.abs(hol.centerline2Pi.continuousNormalDot + 1) < 1e-14);
  assert.equal(hol.centerline2Pi.holonomyDeterminant, -1);

  // 2) Centerline 4pi (720 deg): restores ambient normal (+1) and returns tangent frame to identity (det = +1)
  assert.ok(Math.abs(hol.centerline4Pi.continuousNormalDot - 1) < 1e-14);
  assert.equal(hol.centerline4Pi.holonomyDeterminant, 1);
  assert.ok(hol.centerline4Pi.identityRestorationResidual < 1e-12);

  // 3) Offset 4pi loop (v=0.5): closes with det=+1 AND non-zero curvature parallel transport rotation
  assert.equal(hol.offset4Pi.isClosedOnQuotient, true);
  assert.equal(hol.offset4Pi.holonomyDeterminant, 1);
  assert.ok(Math.abs(hol.offset4Pi.intrinsicTransportAngleRad) > 0.1);

  // 4) Flat orientable control cylinder: det=+1 and zero intrinsic parallel transport rotation along v=0
  assert.equal(hol.controlCylinder2Pi.holonomyDeterminant, 1);
  assert.ok(Math.abs(hol.controlCylinder2Pi.seamNormalDot - 1) < 1e-14);
  assert.ok(Math.abs(hol.controlCylinder2Pi.intrinsicTransportAngleRad) < 1e-12);

  // 5) Flared orientable cylinder (K != 0): non-zero curvature rotation MUST still have det = +1 (orientable!)
  const flared = evaluateCurveHolonomy(
    createFlaredCylinderSurfaceEvaluator(CANONICAL_PARAMS.R, CANONICAL_PARAMS.W, 0.35),
    0.5,
    '2pi',
    512
  );
  assert.equal(flared.holonomyDeterminant, 1);
  assert.ok(Math.abs(flared.intrinsicTransportAngleRad) > 0.5);

  // 6) Verify discrete Levi-Civita convergence on offset4Pi angle across step refinement
  const mobSurf = createMobiusSurfaceEvaluator(CANONICAL_PARAMS);
  const ang256 = evaluateCurveHolonomy(mobSurf, 0.5, '4pi', 256).intrinsicTransportAngleRad;
  const ang512 = evaluateCurveHolonomy(mobSurf, 0.5, '4pi', 512).intrinsicTransportAngleRad;
  const ang1024 = evaluateCurveHolonomy(mobSurf, 0.5, '4pi', 1024).intrinsicTransportAngleRad;
  assert.ok(Math.abs(ang1024 - ang512) < Math.abs(ang512 - ang256));
  assert.ok(Math.abs(ang1024 - ang512) < 1e-4);
});

test('B1: discreteGeometry.ts is strictly isolated from mobius.ts and converges independently under refinement', () => {
  // Structural isolation check: discreteGeometry.ts must not import analytical mobius/quadrature/holonomy modules
  const discreteSrc = fs.readFileSync(path.join(process.cwd(), 'src/math/discreteGeometry.ts'), 'utf8');
  assert.equal(/from\s+['"]\.\/(mobius|quadrature|holonomy|inverseMap)['"]/.test(discreteSrc), false);

  // Flat cylinder intrinsic test (K = 0 everywhere on interior, Gauss-Bonnet sum = 2*pi*0 = 0)
  const cylSurf = createCylinderSurfaceEvaluator(2.0, 1.0);
  const nuC = 32;
  const nvC = 8;
  const cylQuotient = buildQuotientMesh(nuC, nvC, 'cylinder');
  const cylPos = new Float64Array(cylQuotient.vertexCount * 3);
  for (let i = 0; i < nuC; i++) {
    const u = (i / nuC) * 2 * Math.PI;
    for (let j = 0; j <= nvC; j++) {
      const v = -1 + (j / nvC) * 2;
      const idx = i * (nvC + 1) + j;
      const sample = cylSurf.evaluate(u, v);
      cylPos[idx * 3] = sample.pos.x;
      cylPos[idx * 3 + 1] = sample.pos.y;
      cylPos[idx * 3 + 2] = sample.pos.z;
    }
  }
  const cylDisc = computeDiscreteMeshGeometry(cylPos, cylQuotient.faces);
  assert.equal(cylDisc.summary.isValid, true);
  assert.ok(cylDisc.summary.gaussBonnetResidual < 1e-11);
  assert.ok(Math.abs(cylDisc.summary.sampledMaxDiscreteK) < 1e-11);
  assert.ok(Math.abs(cylDisc.summary.sampledMinDiscreteK) < 1e-11);

  // Mobius discrete vs analytical cross-verification and O(h^2) grid refinement decay
  const b1 = crossVerifyDiscreteVsAnalytical({ ...CANONICAL_PARAMS, nu: 32, nv: 8 });
  const b2 = crossVerifyDiscreteVsAnalytical({ ...CANONICAL_PARAMS, nu: 64, nv: 16 });
  const b3 = crossVerifyDiscreteVsAnalytical({ ...CANONICAL_PARAMS, nu: 128, nv: 32 });

  assert.ok(b1.discrete.gaussBonnetResidual < 1e-11);
  assert.ok(b2.discrete.gaussBonnetResidual < 1e-11);
  assert.ok(b3.discrete.gaussBonnetResidual < 1e-11);

  assert.ok(b1.comparison.l2ErrorK / b2.comparison.l2ErrorK > 2.5);
  assert.ok(b2.comparison.l2ErrorK / b3.comparison.l2ErrorK > 2.5);
  assert.ok(b1.comparison.l2ErrorAbsH / b2.comparison.l2ErrorAbsH > 2.5);
  assert.ok(b2.comparison.l2ErrorAbsH / b3.comparison.l2ErrorAbsH > 2.5);
  assert.ok(b3.comparison.meanVectorMismatch < 1e-6);
});

test('E1: exact grid fidelity (no silent 64x16 clamping), invalid-grid guard, and 14 Golden Tests scope separation', async () => {
  // Small valid grid (32x8) MUST report sampleGridNu=32, sampleGridNv=8 (not silently clamped to 64x16)
  const smallParams: MobiusParams = { ...CANONICAL_PARAMS, nu: 32, nv: 8 };
  const area = computeGaussLegendreArea(smallParams, 32);
  const bend = computeGaussLegendreBendingEnergy(smallParams);
  const { stats } = computeGlobalStats(smallParams, area, bend, false);
  assert.equal(stats.sampleGridNu, 32);
  assert.equal(stats.sampleGridNv, 8);

  // Invalid grid (odd nv) must fail mesh validation and leave discreteComparison null
  const badGridState = buildCanonicalState({ ...CANONICAL_PARAMS, nv: 7 });
  assert.equal(badGridState.meshValidation, 'INVALID_GRID_PARAMS');
  assert.equal(badGridState.discreteComparison, null);
  assert.equal(badGridState.stats?.sampleGridNu, 0);

  // All 14 Golden Tests pass on canonical state with explicit testScope counters in Passport
  const fullState = buildCanonicalState(CANONICAL_PARAMS);
  const tests = runGoldenTests(CANONICAL_PARAMS);
  assert.equal(tests.length, 14);
  for (const t of tests) {
    assert.equal(t.status, 'PASSED', `Expected ${t.id} to pass, got ${t.status}: ${t.details || t.description}`);
  }
  assert.equal(tests.some((t) => t.testScope === 'STAND_INVARIANT'), true);
  assert.equal(tests.some((t) => t.testScope === 'ACTIVE_CONFIG'), true);
  assert.equal(tests.some((t) => t.testScope === 'HYBRID'), true);

  const passport = await buildGeometryPassport(fullState, tests, fullState.identity.configurationId);
  assert.equal(passport.verificationSummary.status, 'VERIFIED');
  assert.equal(passport.verificationSummary.total, 14);
  assert.equal(passport.holonomySummary?.passesTwoTurnNonOrientability, true);
  assert.ok(passport.discreteCrossCheck && passport.discreteCrossCheck.meanVectorMismatch < 1e-4);
});

test('B1 Area Investigation: 3-method area agreement and O(h^2) convergence on 32x8..256x64 for W=0.8 (NT-05) and W=1.0', () => {
  // Calling crossVerifyDiscreteVsAnalytical without quadratureArea must still compute real GL difference (never 0 fallback)
  const implicitRef = crossVerifyDiscreteVsAnalytical({ ...CANONICAL_PARAMS, nu: 32, nv: 8 });
  assert.ok(implicitRef.comparison.areaRelativeDiff > 1e-3);

  for (const [W, expectedExact] of [
    [0.8, NT05_REFERENCE_AREA],
    [1.0, 12.599643167717728],
  ] as const) {
    const base: MobiusParams = { ...CANONICAL_PARAMS, W };
    const areaGL32 = computeGaussLegendreArea(base, 32);
    const areaSimpson = computeSimpsonArea(base, 256, 64);

    assert.ok(Math.abs(areaGL32 - expectedExact) < 1e-12);
    assert.ok(Math.abs(areaSimpson - expectedExact) < 1e-8);

    const grids: Array<[number, number]> = [
      [32, 8],
      [64, 16],
      [128, 32],
      [256, 64],
    ];
    const results = grids.map(([nu, nv]) => crossVerifyDiscreteVsAnalytical({ ...base, nu, nv }, areaGL32));

    for (let i = 0; i < results.length; i++) {
      assert.equal(results[i].discrete.isValid, true);
      assert.ok(results[i].discrete.gaussBonnetResidual < 1e-11);
      if (i > 0) {
        // Verify O(h^2) ~ 4x decay for area AND >= 2.5x decay for K and |H| all the way to 256x64
        const areaRatio = results[i - 1].comparison.areaRelativeDiff / results[i].comparison.areaRelativeDiff;
        const kRatio = results[i - 1].comparison.l2ErrorK / results[i].comparison.l2ErrorK;
        const hRatio = results[i - 1].comparison.l2ErrorAbsH / results[i].comparison.l2ErrorAbsH;
        assert.ok(areaRatio > 3.9, `Expected ~4x area decay at step ${i}, got ${areaRatio}`);
        assert.ok(kRatio > 2.5, `Expected >2.5x L2(K) decay at step ${i}, got ${kRatio}`);
        assert.ok(hRatio > 2.5, `Expected >2.5x L2(|H|) decay at step ${i}, got ${hRatio}`);
      }
    }
    assert.ok(results[3].comparison.areaRelativeDiff < 1e-4);

    // GT-14 must pass cleanly for both W=0.8 (NT-05) and W=1.0 (canonical)
    const gt14 = runGoldenTests({ ...base, nu: 120, nv: 24 }).find((t) => t.id === 'GT-14');
    assert.equal(gt14?.status, 'PASSED');
  }
});
