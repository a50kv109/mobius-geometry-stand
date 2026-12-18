import test from 'node:test';
import assert from 'node:assert/strict';
import type { MobiusParams, Point3D } from '../types';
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
} from './quadrature';
import {
  buildCanonicalState,
  buildSemanticId,
} from './canonicalState';
import {
  findPreimageSet,
  solveLocalInverseMap,
  wrapSurfaceDomain,
} from './inverseMap';
import { canonicalizePoint } from '../cutting/materialIdentity';
import { analyzeMobiusHolonomy } from './holonomy';
import { crossVerifyDiscreteVsAnalytical } from './crossVerification';
import { buildMobiusMeshGeometry } from './mesh';
import {
  buildQuotientMeshForTopology,
  inspectMeshTopology,
} from './topology';
import { createSurfaceTopologySpec } from './topologyMode';
import {
  createMobiusRepresentationBus,
} from '../mmgv/representationBus';
import {
  auditMobiusSeam,
} from '../mmgv/seamAudit';
import {
  buildMaterialReferenceFromMobiusParams,
} from '../mmgv/materialSpatialMetrics';

const BASE_PARAMS: MobiusParams = {
  R: 2,
  W: 1,
  n: 2,
  nu: 32,
  nv: 8,
  scaleX: 1,
  scaleY: 1,
  scaleZ: 1,
  twistOffset: 0,
  topologyMode: 'orientable-annulus',
};

function makeParams(
  ratio: number,
  overrides: Partial<MobiusParams> = {}
): MobiusParams {
  return {
    ...BASE_PARAMS,
    R: 2,
    W: 2 * ratio,
    ...overrides,
  };
}

function mod(value: number, modulus: number): number {
  const result = value % modulus;
  return result < 0 ? result + modulus : result;
}

function assertPointClose(actual: Point3D, expected: Point3D, tol = 1e-12): void {
  assert.ok(Math.abs(actual.x - expected.x) <= tol);
  assert.ok(Math.abs(actual.y - expected.y) <= tol);
  assert.ok(Math.abs(actual.z - expected.z) <= tol);
}

function assertVectorClose(
  actual: Point3D,
  expected: Point3D,
  tol = 1e-7
): void {
  assert.ok(Math.abs(actual.x - expected.x) <= tol);
  assert.ok(Math.abs(actual.y - expected.y) <= tol);
  assert.ok(Math.abs(actual.z - expected.z) <= tol);
}

function assertFinitePoint(point: Point3D): void {
  assert.ok(Number.isFinite(point.x));
  assert.ok(Number.isFinite(point.y));
  assert.ok(Number.isFinite(point.z));
}

test('n=2 validation requires explicit orientable-annulus mode and keeps n=4 unsupported', () => {
  assert.equal(validateInputs(BASE_PARAMS).status, 'OK');
  assert.equal(validateInputs({ ...BASE_PARAMS, topologyMode: undefined }).status, 'INVALID_DOMAIN');
  assert.equal(validateInputs({ ...BASE_PARAMS, topologyMode: 'mobius' }).status, 'INVALID_DOMAIN');
  assert.equal(validateInputs({ ...BASE_PARAMS, n: 4 }).status, 'INVALID_DOMAIN');
  assert.equal(validateInputs({ ...BASE_PARAMS, n: 1, topologyMode: undefined }).status, 'OK');
  assert.equal(validateInputs({ ...BASE_PARAMS, n: 3, topologyMode: undefined }).status, 'OK');
  assert.equal(validateInputs({ ...BASE_PARAMS, n: 3, topologyMode: 'orientable-annulus' }).status, 'INVALID_DOMAIN');
});

test('n=2 position, derivatives, normals, and seam are analytically consistent', () => {
  const params = makeParams(1.25, {
    twistOffset: 0.37,
    scaleX: 1.7,
    scaleY: 0.6,
    scaleZ: 2.3,
  });
  const u = 0.73;
  const v = 0.41;
  const h1 = 1e-6;
  const h2 = 1e-4;
  const analytical = evaluateMobiusDerivatives(u, v, params);

  const p = (uu: number, vv: number) => evaluateMobiusPosition(uu, vv, params);
  const ruFD = {
    x: (p(u + h1, v).x - p(u - h1, v).x) / (2 * h1),
    y: (p(u + h1, v).y - p(u - h1, v).y) / (2 * h1),
    z: (p(u + h1, v).z - p(u - h1, v).z) / (2 * h1),
  };
  const rvFD = {
    x: (p(u, v + h1).x - p(u, v - h1).x) / (2 * h1),
    y: (p(u, v + h1).y - p(u, v - h1).y) / (2 * h1),
    z: (p(u, v + h1).z - p(u, v - h1).z) / (2 * h1),
  };
  const ruuFD = {
    x: (p(u + h2, v).x - 2 * p(u, v).x + p(u - h2, v).x) / (h2 * h2),
    y: (p(u + h2, v).y - 2 * p(u, v).y + p(u - h2, v).y) / (h2 * h2),
    z: (p(u + h2, v).z - 2 * p(u, v).z + p(u - h2, v).z) / (h2 * h2),
  };
  const rvvFD = {
    x: (p(u, v + h2).x - 2 * p(u, v).x + p(u, v - h2).x) / (h2 * h2),
    y: (p(u, v + h2).y - 2 * p(u, v).y + p(u, v - h2).y) / (h2 * h2),
    z: (p(u, v + h2).z - 2 * p(u, v).z + p(u, v - h2).z) / (h2 * h2),
  };
  const ruvFD = {
    x:
      (p(u + h2, v + h2).x - p(u + h2, v - h2).x -
        p(u - h2, v + h2).x + p(u - h2, v - h2).x) /
      (4 * h2 * h2),
    y:
      (p(u + h2, v + h2).y - p(u + h2, v - h2).y -
        p(u - h2, v + h2).y + p(u - h2, v - h2).y) /
      (4 * h2 * h2),
    z:
      (p(u + h2, v + h2).z - p(u + h2, v - h2).z -
        p(u - h2, v + h2).z + p(u - h2, v - h2).z) /
      (4 * h2 * h2),
  };

  assertVectorClose(analytical.ru, ruFD);
  assertVectorClose(analytical.rv, rvFD);
  assertVectorClose(analytical.ruu, ruuFD, 2e-5);
  assertVectorClose(analytical.ruv, ruvFD, 2e-5);
  assertVectorClose(analytical.rvv, rvvFD, 2e-5);

  const seam0 = evaluateMobiusDerivatives(0, v, params);
  const seam2pi = evaluateMobiusDerivatives(2 * Math.PI, v, params);
  assertPointClose(seam0.p0, seam2pi.p0, 1e-12);
  assertVectorClose(seam0.ru, seam2pi.ru, 1e-12);
  assertVectorClose(seam0.rv, seam2pi.rv, 1e-12);

  const metrics0 = computeLocalMetrics(0, v, params);
  const metrics2pi = computeLocalMetrics(2 * Math.PI, v, params);
  assert.equal(metrics0.isRegular, true);
  assert.equal(metrics2pi.isRegular, true);
  assertPointClose(metrics0.normal, metrics2pi.normal, 1e-12);
  assert.ok(Math.hypot(metrics0.normal.x, metrics0.normal.y, metrics0.normal.z) > 0.999999);
  assert.ok(Math.abs(metrics0.K) > 0);
  assert.ok(metrics0.K < 0);
});

test('n=2 classification uses the annulus thresholds and does not transfer W/R=4 self-contact', () => {
  const below = makeParams(1.99);
  const boundary = makeParams(2);
  const above = makeParams(2.5);
  const atFour = makeParams(4);

  assert.equal(classifyGeometryState(below), 'VALID');
  assert.equal(classifyGeometryState(boundary), 'AXIS_TOUCH');
  assert.equal(classifyGeometryState(above), 'SELF_INTERSECTING');
  assert.equal(classifyGeometryState(atFour), 'SELF_INTERSECTING');
  assert.equal(classifyGeometryState({ ...above, twistOffset: 0.37 }), 'SELF_INTERSECTING');
  assert.equal(classifyGeometryState({ ...above, topologyMode: undefined }), 'NOT_EVALUATED');
  assert.equal(classifyGeometryState({ ...above, n: 4 }), 'NOT_EVALUATED');
  assert.equal(classifyGeometryState(above, true), 'DEGENERATE');
});

test('n=2 global statistics use periodic seam and converge on denser grids', () => {
  const cases = [
    { ratio: 1.99, state: 'VALID' },
    { ratio: 2, state: 'AXIS_TOUCH' },
    { ratio: 2.5, state: 'SELF_INTERSECTING' },
  ] as const;

  for (const entry of cases) {
    const params = makeParams(entry.ratio);
    const area = computeGaussLegendreArea(params, 32);
    const bending = computeGaussLegendreBendingEnergy(params);
    const result = computeGlobalStats(params, area, bending, true);
    assert.equal(result.stats.state, entry.state);
    assert.equal(result.stats.isOrientable, true);
    assert.equal(result.stats.isRegular, true);
    assert.ok(result.stats.seamMaxResidual < 1e-12);
    assert.equal(result.numericalCondition, 'WELL_CONDITIONED');
  }

  const coarse = makeParams(1.99, { nu: 32, nv: 8 });
  const fine = makeParams(1.99, { nu: 64, nv: 16 });
  const coarseArea = computeGaussLegendreArea(coarse, 32);
  const fineArea = computeGaussLegendreArea(fine, 32);
  const coarseStats = computeGlobalStats(
    coarse,
    coarseArea,
    computeGaussLegendreBendingEnergy(coarse),
    true
  ).stats;
  const fineStats = computeGlobalStats(
    fine,
    fineArea,
    computeGaussLegendreBendingEnergy(fine),
    true
  ).stats;
  assert.ok(Math.abs(coarseStats.surfaceArea - fineStats.surfaceArea) / fineStats.surfaceArea < 0.005);
});

test('n=2 E-02B witnesses reproduce axis and horizontal intersections', () => {
  const R = 2;
  const W = 5;
  const w = W / 2;
  const phi = 0.37;
  const scaleX = 1.7;
  const scaleY = 0.6;
  const scaleZ = 2.3;
  const params = makeParams(W / (2 * R), {
    W,
    twistOffset: phi,
    scaleX,
    scaleY,
    scaleZ,
  });

  const z = 0.75;
  const theta0 = Math.atan(-z / (scaleZ * R));
  const u0 = mod(theta0 - phi, 2 * Math.PI);
  const u1 = mod(theta0 + Math.PI - phi, 2 * Math.PI);
  const v0 = -R / (w * Math.cos(theta0));
  const v1 = -R / (w * Math.cos(theta0 + Math.PI));
  const axis0 = evaluateMobiusPosition(u0, v0, params);
  const axis1 = evaluateMobiusPosition(u1, v1, params);
  assertPointClose(axis0, { x: 0, y: 0, z }, 2e-12);
  assertPointClose(axis1, { x: 0, y: 0, z }, 2e-12);
  assert.equal(computeLocalMetrics(u0, v0, params).isRegular, true);
  assert.equal(computeLocalMetrics(u1, v1, params).isRegular, true);

  const delta = 0.25;
  const horizontalU1 = mod(-phi, Math.PI);
  const horizontalU2 = horizontalU1 + Math.PI;
  const horizontalSL = Math.cos(horizontalU1 + phi);
  const horizontalV1 = horizontalSL * (-R - delta) / w;
  const horizontalV2 = (-1) * horizontalSL * (-R + delta) / w;
  const horizontal1 = evaluateMobiusPosition(horizontalU1, horizontalV1, params);
  const horizontal2 = evaluateMobiusPosition(horizontalU2, horizontalV2, params);
  const expectedHorizontal = {
    x: -scaleX * delta * Math.cos(horizontalU1),
    y: -scaleY * delta * Math.sin(horizontalU1),
    z: 0,
  };
  assertPointClose(horizontal1, expectedHorizontal, 2e-12);
  assertPointClose(horizontal2, expectedHorizontal, 2e-12);

  const normal1 = computeLocalMetrics(horizontalU1, horizontalV1, params).normal;
  const normal2 = computeLocalMetrics(horizontalU2, horizontalV2, params).normal;
  const crossNorm = Math.hypot(
    normal1.y * normal2.z - normal1.z * normal2.y,
    normal1.z * normal2.x - normal1.x * normal2.z,
    normal1.x * normal2.y - normal1.y * normal2.x
  );
  assert.ok(crossNorm > 1e-12);

  const contactParams = makeParams(2, {
    twistOffset: phi,
    scaleX,
    scaleY,
    scaleZ,
  });
  const contactU0 = mod(-phi, 2 * Math.PI);
  const contactU1 = mod(Math.PI - phi, 2 * Math.PI);
  assertPointClose(
    evaluateMobiusPosition(contactU0, -1, contactParams),
    { x: 0, y: 0, z: 0 },
    1e-12
  );
  assertPointClose(
    evaluateMobiusPosition(contactU1, 1, contactParams),
    { x: 0, y: 0, z: 0 },
    1e-12
  );

  const atFourParams = makeParams(4, {
    twistOffset: phi,
    scaleX,
    scaleY,
    scaleZ,
  });
  const atFourDelta = R;
  const atFourSL = Math.cos(horizontalU1 + phi);
  const atFourV1 =
    atFourSL * (-R - atFourDelta) / (atFourParams.W / 2);
  const atFourV2 =
    (-1) * atFourSL * (-R + atFourDelta) / (atFourParams.W / 2);
  assert.equal(atFourV1, 1);
  assert.equal(atFourV2, 0);
  assertPointClose(
    evaluateMobiusPosition(horizontalU1, atFourV1, atFourParams),
    evaluateMobiusPosition(horizontalU2, atFourV2, atFourParams),
    2e-12
  );
});

test('n=2 inverse mapping, canonicalization, deduplication, and holonomy stay periodic', () => {
  const params = makeParams(1.25);
  const target = evaluateMobiusPosition(0.73, 0.41, params);
  const solved = solveLocalInverseMap(target, { u: 0.75, v: 0.39 }, params);
  assert.equal(solved.converged, true);
  assert.ok(solved.residual < 1e-11);

  const preimages = findPreimageSet(target, params, 16, 5);
  assert.equal(preimages.status, 'FOUND_CANDIDATES');
  assert.equal(preimages.candidates.length, 1);

  const aboveThreshold = makeParams(2.5);
  const aboveTarget = evaluateMobiusPosition(0.73, 0.41, aboveThreshold);
  const abovePreimages = findPreimageSet(aboveTarget, aboveThreshold, 16, 5);
  assert.equal(abovePreimages.status, 'FOUND_CANDIDATES');
  assert.equal(abovePreimages.candidates.length, 1);

  const wrapped = wrapSurfaceDomain(2 * Math.PI + 0.1, 0.4, 2);
  assert.ok(Math.abs(wrapped.u - 0.1) < 1e-12);
  assert.ok(Math.abs(wrapped.v - 0.4) < 1e-12);
  const canonical = canonicalizePoint(2 * Math.PI, 0.4, 2);
  assert.ok(Math.abs(canonical.vExact - 0.4) < 1e-12);

  const holonomy = analyzeMobiusHolonomy(params);
  assert.equal(holonomy.isRegular, true);
  assert.equal(holonomy.centerline2Pi.seamNormalDot, 1);
  assert.equal(holonomy.centerline2Pi.holonomyDeterminant, 1);
  assert.equal(holonomy.passesTwoTurnNonOrientability, false);
});

test('n=2 canonical state, quotient topology, mesh, and MMGV seam integration', () => {
  const params = makeParams(2.5);
  const state = buildCanonicalState(params);
  assert.equal(state.inputValidation, 'OK');
  assert.equal(state.geometryState, 'SELF_INTERSECTING');
  assert.equal(state.identity.semanticId, 'mobius-stand::surface::orientable-annulus');
  assert.equal(buildSemanticId(params), 'mobius-stand::surface::orientable-annulus');
  assert.equal(state.topologySignature?.b, 2);
  assert.equal(state.topologySignature?.omega, 0);
  assert.equal(state.topologySignature?.chi, 0);
  assert.equal(state.topologySignature?.isManifold, true);
  assert.ok((state.stats?.seamMaxResidual ?? Infinity) < 1e-12);

  const topology = createSurfaceTopologySpec(2, 'orientable-annulus');
  const quotient = buildQuotientMeshForTopology(params.nu, params.nv, topology);
  const inspected = inspectMeshTopology(quotient.vertexCount, quotient.faces);
  assert.equal(inspected.signature.b, 2);
  assert.equal(inspected.signature.omega, 0);
  assert.equal(inspected.signature.chi, 0);

  const mesh = buildMobiusMeshGeometry(params);
  assert.equal(mesh.glueMap.surfaceTopologyMode, 'orientable-annulus');
  assert.equal(mesh.glueMap.surfaceSemanticId, 'mobius-stand::surface::orientable-annulus');

  const cross = crossVerifyDiscreteVsAnalytical(params);
  assert.equal(cross.discrete.isValid, true);
  assert.equal(cross.comparison.epistemicTag, 'VERIFIED-NUM');

  const bus = createMobiusRepresentationBus(params);
  const audit = auditMobiusSeam({ bus, seamMode: 'CLOSED_SEAM' });
  assert.equal(audit.verificationStatus, 'PASSED');
  const materialRef = buildMaterialReferenceFromMobiusParams(params);
  assert.equal(
    materialRef.modelId.startsWith('material-ref::mobius-stand::surface::orientable-annulus::'),
    true
  );
});
