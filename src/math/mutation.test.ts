import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateMobiusDerivatives, evaluateMobiusPosition, getCharacteristicLength } from './mobius';
import { buildGlueMap, buildQuotientMesh, inspectMeshTopology } from './topology';
import { createFlaredCylinderSurfaceEvaluator, createMobiusSurfaceEvaluator, evaluateCurveHolonomy } from './holonomy';
import { computeDiscreteMeshGeometry } from './discreteGeometry';
import { buildMobiusMeshGeometry } from './mesh';
import { MobiusParams } from '../types';

const CANONICAL_PARAMS: MobiusParams = {
  R: 2.0,
  W: 1.0,
  n: 1,
  nu: 32,
  nv: 6,
  scaleX: 1.0,
  scaleY: 1.0,
  scaleZ: 1.0,
  twistOffset: 0.0,
};

test('Mutation 1: flipping sign of analytical derivative ruv is caught by FD check and centerline curvature K', () => {
  const u = 1.1;
  const v = 0.0;
  const h2 = 1e-4;
  const L_char = getCharacteristicLength(CANONICAL_PARAMS);

  const ana = evaluateMobiusDerivatives(u, v, CANONICAL_PARAMS);
  // Deliberately inject bug: flip sign of ruv.z (affects torsion term f = ruv . N)
  const mutatedRuv = { x: ana.ruv.x, y: ana.ruv.y, z: -ana.ruv.z };

  const puvPP = evaluateMobiusPosition(u + h2, v + h2, CANONICAL_PARAMS);
  const puvPM = evaluateMobiusPosition(u + h2, v - h2, CANONICAL_PARAMS);
  const puvMP = evaluateMobiusPosition(u - h2, v + h2, CANONICAL_PARAMS);
  const puvMM = evaluateMobiusPosition(u - h2, v - h2, CANONICAL_PARAMS);
  const ruvFD = {
    x: (puvPP.x - puvPM.x - puvMP.x + puvMM.x) / (4 * h2 * h2),
    y: (puvPP.y - puvPM.y - puvMP.y + puvMM.y) / (4 * h2 * h2),
    z: (puvPP.z - puvPM.z - puvMP.z + puvMM.z) / (4 * h2 * h2),
  };

  const relErr =
    Math.hypot(mutatedRuv.x - ruvFD.x, mutatedRuv.y - ruvFD.y, mutatedRuv.z - ruvFD.z) / L_char;
  assert.ok(relErr > 1e-3, `Expected FD check to reject mutated derivative, got relErr=${relErr}`);

  // Also verify flipping sign of ruu destroys centerline mean curvature H(pi/2, 0)
  const anaPi2 = evaluateMobiusDerivatives(Math.PI / 2, 0, CANONICAL_PARAMS);
  const mutatedRuu = { x: -anaPi2.ruu.x, y: -anaPi2.ruu.y, z: -anaPi2.ruu.z };
  const N = {
    x: anaPi2.ru.y * anaPi2.rv.z - anaPi2.ru.z * anaPi2.rv.y,
    y: anaPi2.ru.z * anaPi2.rv.x - anaPi2.ru.x * anaPi2.rv.z,
    z: anaPi2.ru.x * anaPi2.rv.y - anaPi2.ru.y * anaPi2.rv.x,
  };
  const J = Math.hypot(N.x, N.y, N.z);
  const unitN = { x: N.x / J, y: N.y / J, z: N.z / J };
  const eMut = mutatedRuu.x * unitN.x + mutatedRuu.y * unitN.y + mutatedRuu.z * unitN.z;
  const fAna = anaPi2.ruv.x * unitN.x + anaPi2.ruv.y * unitN.y + anaPi2.ruv.z * unitN.z;
  const E = anaPi2.ru.x ** 2 + anaPi2.ru.y ** 2 + anaPi2.ru.z ** 2;
  const F = anaPi2.ru.x * anaPi2.rv.x + anaPi2.ru.y * anaPi2.rv.y + anaPi2.ru.z * anaPi2.rv.z;
  const G = anaPi2.rv.x ** 2 + anaPi2.rv.y ** 2 + anaPi2.rv.z ** 2;
  const HMut = (eMut * G - 2 * fAna * F) / (2 * (E * G - F * F));
  const expectedH = -Math.sin(Math.PI / 4) / (2 * CANONICAL_PARAMS.R);
  assert.ok(
    Math.abs(HMut - expectedH) > 0.1,
    `Expected centerline H check to catch mutated ruu, got HMut=${HMut} vs ${expectedH}`
  );
});

test('Mutation 2: corrupting GlueMap seam rule is detected by MESH-03 Basic topology inspector', () => {
  const nu = 24;
  const nv = 6;
  const stride = nv + 1;
  const glue = buildGlueMap(nu, nv, 'mobius');

  // Deliberately corrupt seam identification: replace Mobius twist (0, nv - j) with untwisted (0, j)
  const corruptedVisToCan = new Int32Array(glue.visualToCanonical);
  for (let j = 0; j <= nv; j++) {
    corruptedVisToCan[nu * stride + j] = j;
  }

  const faces: Array<[number, number, number]> = [];
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const row1 = i * stride;
      const row2 = (i + 1) * stride;
      const a = corruptedVisToCan[row1 + j];
      const b = corruptedVisToCan[row1 + j + 1];
      const c = corruptedVisToCan[row2 + j + 1];
      const d = corruptedVisToCan[row2 + j];
      faces.push([a, b, d]);
      faces.push([b, c, d]);
    }
  }

  const corruptedTopo = inspectMeshTopology(glue.canonicalVertexCount, faces);
  assert.notEqual(corruptedTopo.topologyConformance, 'CONFORMS_MOBIUS');
  assert.equal(corruptedTopo.signature.omega, 0);
  assert.equal(corruptedTopo.signature.b, 2);

  // Also test corrupting a single seam vertex mapping to create a non-manifold edge/pinch
  corruptedVisToCan[nu * stride + 1] = 0;
  const nonManifoldFaces: Array<[number, number, number]> = [];
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const row1 = i * stride;
      const row2 = (i + 1) * stride;
      const a = corruptedVisToCan[row1 + j];
      const b = corruptedVisToCan[row1 + j + 1];
      const c = corruptedVisToCan[row2 + j + 1];
      const d = corruptedVisToCan[row2 + j];
      if (a !== b && b !== d && a !== d) nonManifoldFaces.push([a, b, d]);
      if (b !== c && c !== d && b !== d) nonManifoldFaces.push([b, c, d]);
    }
  }
  const pinchedTopo = inspectMeshTopology(glue.canonicalVertexCount, nonManifoldFaces);
  assert.equal(pinchedTopo.meshValidation, 'NON_MANIFOLD_TOPOLOGY');
});

test('Mutation 3: A1 holonomy catches corrupted seam gluing and distinguishes curvature rotation from non-orientability', () => {
  const baseSurf = createMobiusSurfaceEvaluator(CANONICAL_PARAMS);
  // Deliberately mutate seam gluing rule to untwisted cylinder mapV(v) = +v
  const mutatedSurf = {
    ...baseSurf,
    seamGluing: {
      mapV: (v: number) => v,
      vGlueJacobianSign: 1 as const,
    },
  };
  const mutated2Pi = evaluateCurveHolonomy(mutatedSurf, 0.5, '2pi', 256);
  // At v0 = 0.5 on Mobius parameterization, (2pi, +0.5) != (0, +0.5), so seamNormalDot deviates ~8e-3 from -1 (violating 1e-9 GT-12 tolerance)
  const seamErr = Math.abs(mutated2Pi.seamNormalDot + 1);
  assert.ok(seamErr > 1e-3, `Expected mutated seam mapV to violate 1e-9 seamNormalDot tolerance, got err=${seamErr}`);

  // Even-twist surface (n = 2) is orientable: 2pi holonomy must return det = +1 and seamNormalDot = +1
  const evenTwist2Pi = evaluateCurveHolonomy(
    createMobiusSurfaceEvaluator({ ...CANONICAL_PARAMS, n: 2 }),
    0.0,
    '2pi',
    256
  );
  assert.equal(evenTwist2Pi.holonomyDeterminant, 1);
  assert.ok(Math.abs(evenTwist2Pi.seamNormalDot - 1) < 1e-12);

  // Confirm an orientable curved surface with strong parallel-transport rotation STILL yields det(H) = +1
  const flared = evaluateCurveHolonomy(
    createFlaredCylinderSurfaceEvaluator(CANONICAL_PARAMS.R, CANONICAL_PARAMS.W, 0.5),
    0.6,
    '2pi',
    256
  );
  assert.ok(Math.abs(flared.intrinsicTransportAngleRad) > 0.5);
  assert.equal(flared.holonomyDeterminant, 1);
});

test('Mutation 4: B1 discrete geometry detects inverted triangle/vertex perturbation via Gauss-Bonnet & curvature spike', () => {
  const params: MobiusParams = { ...CANONICAL_PARAMS, nu: 48, nv: 12 };
  const meshGeo = buildMobiusMeshGeometry(params);
  const quotient = buildQuotientMesh(params.nu, params.nv, 'mobius');
  const canonicalCount = quotient.vertexCount;
  const positions = new Float64Array(canonicalCount * 3);
  for (let c = 0; c < canonicalCount; c++) {
    positions[c * 3] = meshGeo.vertices[c * 3];
    positions[c * 3 + 1] = meshGeo.vertices[c * 3 + 1];
    positions[c * 3 + 2] = meshGeo.vertices[c * 3 + 2];
  }

  const clean = computeDiscreteMeshGeometry(positions, quotient.faces);
  assert.equal(clean.summary.isValid, true);

  // Inject localized geometric spike at one interior vertex (i=10, j=6)
  const mutatedIdx = 10 * (params.nv + 1) + 6;
  positions[mutatedIdx * 3 + 2] += 0.35;
  const spiked = computeDiscreteMeshGeometry(positions, quotient.faces);
  assert.equal(spiked.summary.isValid, true);
  // Intrinsic Gauss-Bonnet sum STILL holds topologically, while local angle-defect curvature spikes!
  assert.ok(spiked.summary.gaussBonnetResidual < 1e-11);
  assert.ok(
    Math.abs(spiked.gaussianCurvature[mutatedIdx] - clean.gaussianCurvature[mutatedIdx]) > 5.0,
    'Expected discrete angle-defect K to expose localized mesh spike'
  );
});
