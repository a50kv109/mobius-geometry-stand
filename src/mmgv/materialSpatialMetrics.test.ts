/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { MOBIUS_PRESETS } from '../math/presets';
import { computeGaussLegendreArea } from '../math/quadrature';
import {
  buildMaterialReferenceFromMesh,
  buildMaterialReferenceFromMobiusParams,
  computeMaterialChannelMetrics,
  computeSpatialChannelMetrics,
  createIsometricHingeFoldStrip,
  evaluateMaterialAndSpatialChannels,
} from './materialSpatialMetrics';

test('1. Reference configuration produces zero material strain (E=0, J=1) on unit triangle and R2.1 Mobius mesh', () => {
  // Unit right triangle
  const triPos = new Float64Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const triFaces: Array<[number, number, number]> = [[0, 1, 2]];
  const triRef = buildMaterialReferenceFromMesh(triPos, triFaces);
  const triMat = computeMaterialChannelMetrics(triRef, triPos);

  assert.equal(triMat.diagnosticStatus, 'OK');
  assert.equal(triMat.value.elements.length, 1);
  const el = triMat.value.elements[0];
  assert.ok(el.value.strainFrobeniusNorm <= 1e-14);
  assert.ok(Math.abs(el.value.areaRatioJ - 1) <= 1e-14);
  assert.ok(el.value.maxAbsEdgeStrain <= 1e-14);
  assert.ok(el.value.generalizedInvariantDiff <= 1e-14);

  // Canonical R2.1 Mobius mesh
  const params = { ...MOBIUS_PRESETS[0].params, nu: 48, nv: 12 };
  const mobRef = buildMaterialReferenceFromMobiusParams(params);
  const { materialChannel, spatialChannel } = evaluateMaterialAndSpatialChannels(
    mobRef,
    mobRef.referencePositions
  );

  assert.equal(materialChannel.diagnosticStatus, 'OK');
  assert.equal(spatialChannel.diagnosticStatus, 'OK');
  assert.ok(materialChannel.value.maxStrainFrobeniusNorm <= 1e-13);
  assert.ok(materialChannel.value.maxAbsEdgeStrain <= 1e-13);
  assert.ok(materialChannel.value.maxAbsAngleDeltaRad <= 1e-13);
  assert.ok(materialChannel.value.maxAbsAreaRatioDeviation <= 1e-13);
  assert.equal(spatialChannel.value.maxNormalDeviationFromRefRad, 0);
  assert.equal(spatialChannel.value.maxDihedralAngleDeltaFromRefRad, 0);
  assert.equal(spatialChannel.value.maxVertexDisplacementFromRef, 0);
});

test('2. Single-edge stretch and compression are detected accurately along that edge', () => {
  const refPos = new Float64Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const faces: Array<[number, number, number]> = [[0, 1, 2]];
  const ref = buildMaterialReferenceFromMesh(refPos, faces);

  // Stretch edge (0,1) by +20%: x1 = (1.2, 0, 0), leaving (0,2) = (0,1,0)
  const stretchedPos = new Float64Array([0, 0, 0, 1.2, 0, 0, 0, 1, 0]);
  const stretchMat = computeMaterialChannelMetrics(ref, stretchedPos);
  const sEl = stretchMat.value.elements[0];

  assert.ok(Math.abs(sEl.value.edgeRelativeStrains[0] - 0.2) < 1e-13);
  assert.ok(Math.abs(sEl.value.edgeRelativeStrains[2] - 0) < 1e-13);
  const expectedE00Stretch = 0.5 * (1.2 * 1.2 - 1); // 0.22
  assert.ok(Math.abs(sEl.value.greenLagrangeE[0][0] - expectedE00Stretch) < 1e-13);
  assert.ok(Math.abs(sEl.value.greenLagrangeE[1][1]) < 1e-13);
  assert.ok(Math.abs(sEl.value.areaRatioJ - 1.2) < 1e-13);
  assert.ok(sEl.value.generalizedInvariantDiff < 1e-13);

  // Compress edge (0,1) by -15%: x1 = (0.85, 0, 0)
  const compressedPos = new Float64Array([0, 0, 0, 0.85, 0, 0, 0, 1, 0]);
  const compMat = computeMaterialChannelMetrics(ref, compressedPos);
  const cEl = compMat.value.elements[0];

  assert.ok(Math.abs(cEl.value.edgeRelativeStrains[0] + 0.15) < 1e-13);
  const expectedE00Comp = 0.5 * (0.85 * 0.85 - 1);
  assert.ok(Math.abs(cEl.value.greenLagrangeE[0][0] - expectedE00Comp) < 1e-13);
  assert.ok(Math.abs(cEl.value.areaRatioJ - 0.85) < 1e-13);
});

test('3. Changing angle between material directions produces pure shear E_12 != 0 even when edge lengths l01, l02 stay fixed', () => {
  const refPos = new Float64Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const faces: Array<[number, number, number]> = [[0, 1, 2]];
  const ref = buildMaterialReferenceFromMesh(refPos, faces);

  const gamma = 0.25; // shear angle in radians
  const shearedPos = new Float64Array([
    0,
    0,
    0,
    1,
    0,
    0,
    Math.sin(gamma),
    Math.cos(gamma),
    0,
  ]);
  const mat = computeMaterialChannelMetrics(ref, shearedPos);
  const el = mat.value.elements[0];

  // Edges (0,1) and (2,0) keep length 1, angle at v0 shrinks by gamma, and E_12 = 0.5 * sin(gamma)
  assert.ok(Math.abs(el.value.edgeRelativeStrains[0]) < 1e-13);
  assert.ok(Math.abs(el.value.edgeRelativeStrains[2]) < 1e-13);
  assert.ok(Math.abs(el.value.angleDeltas[0] + gamma) < 1e-13);
  assert.ok(Math.abs(el.value.greenLagrangeE[0][0]) < 1e-13);
  assert.ok(Math.abs(el.value.greenLagrangeE[1][1]) < 1e-13);
  assert.ok(Math.abs(el.value.greenLagrangeE[0][1] - 0.5 * Math.sin(gamma)) < 1e-13);
  assert.ok(Math.abs(el.value.areaRatioJ - Math.cos(gamma)) < 1e-13);
});

test('4. Area change calculates exact Area Ratio J and agrees with generalized metric G_0^{-1} G', () => {
  const refPos = new Float64Array([0, 0, 0, 2, 0, 0, 0.5, 1.5, 0]);
  const faces: Array<[number, number, number]> = [[0, 1, 2]];
  const ref = buildMaterialReferenceFromMesh(refPos, faces);

  // Anisotropic scaling in plane: sx = 1.5, sy = 2.0 => J = 3.0
  const scaledPos = new Float64Array([
    0,
    0,
    0,
    2 * 1.5,
    0,
    0,
    0.5 * 1.5,
    1.5 * 2.0,
    0,
  ]);
  const mat = computeMaterialChannelMetrics(ref, scaledPos);
  const el = mat.value.elements[0];

  assert.ok(Math.abs(el.value.areaRatioJ - 3.0) < 1e-13);
  assert.ok(Math.abs(mat.value.globalAreaRatio - 3.0) < 1e-13);
  assert.ok(el.value.generalizedInvariantDiff < 1e-12);
});

test('5. Isometric bend keeps Material Strain ~0 and Area Ratio ~1 while changing Spatial Normals, Dihedral Angles & Curvature', () => {
  const strip = createIsometricHingeFoldStrip(12, 2.0, 0.8, Math.PI / 2, 2);
  const ref = buildMaterialReferenceFromMesh(strip.referencePositions, strip.faces, {
    modelId: 'isometric-hinge-strip',
    nodeIds: strip.nodeIds,
    faceIds: strip.faceIds,
  });

  const { materialChannel, spatialChannel, provenanceReport } =
    evaluateMaterialAndSpatialChannels(ref, strip.bentPositions);

  // Material channel: zero deformation
  assert.equal(materialChannel.diagnosticStatus, 'OK');
  assert.ok(
    materialChannel.value.maxStrainFrobeniusNorm <= 1e-13,
    `Expected zero strain, got ${materialChannel.value.maxStrainFrobeniusNorm}`
  );
  assert.ok(materialChannel.value.maxAbsEdgeStrain <= 1e-13);
  assert.ok(materialChannel.value.maxAbsAngleDeltaRad <= 1e-13);
  assert.ok(materialChannel.value.maxAbsAreaRatioDeviation <= 1e-13);
  assert.ok(Math.abs(materialChannel.value.globalAreaRatio - 1.0) <= 1e-13);

  // Spatial channel: strong R3 orientation, dihedral, displacement, and mean curvature changes
  assert.equal(spatialChannel.diagnosticStatus, 'OK');
  assert.ok((spatialChannel.value.maxVertexDisplacementFromRef ?? 0) > 0.5);
  assert.ok((spatialChannel.value.maxNormalDeviationFromRefRad ?? 0) > 1.4); // ~pi/2 rad
  assert.ok((spatialChannel.value.maxDihedralAngleDeltaFromRefRad ?? 0) > 0.1);
  assert.ok(spatialChannel.value.discreteGeometry.summary.isValid);
  // Developable bend: interior K_disc ~ 0 while |H_disc| > 0
  assert.ok(Math.abs(spatialChannel.value.discreteGeometry.summary.sampledMaxDiscreteK) < 1e-10);
  assert.ok(spatialChannel.value.discreteGeometry.summary.sampledMaxDiscreteAbsH > 0.2);

  // Provenance integration: MMGV-ISO-01 passes computation and is CROSS_ORIGIN + PARTIAL (shared topology)
  const isoAudit = provenanceReport.audits.get('MMGV-ISO-01');
  assert.ok(isoAudit);
  assert.equal(isoAudit.verificationStatus, 'PASSED');
  assert.equal(isoAudit.independenceVerdict, 'PARTIAL');
  assert.equal(isoAudit.effectiveClass, 'CROSS_ORIGIN');
});

test('6. MaterialNodeID, MaterialFaceID, and MaterialAddress persist under spatial deformation and ignore non-adjacent chords', () => {
  const params = { ...MOBIUS_PRESETS[0].params, nu: 24, nv: 6 };
  const ref = buildMaterialReferenceFromMobiusParams(params);
  const originalNodeIds = ref.nodeRefs.map((n) => n.materialNodeId);
  const originalFaceIds = ref.elements.map((e) => e.materialFaceId);
  const originalNodeUuids = ref.nodeRefs.map((n) => n.materialAddress?.canonicalPoint.materialUuid);

  // Displace vertex 0 spatially in R3 (this affects ONLY triangles incident to vertex 0)
  const deformed = new Float64Array(ref.referencePositions);
  deformed[0] += 0.25;
  deformed[1] -= 0.15;
  deformed[2] += 0.1;

  const mat = computeMaterialChannelMetrics(ref, deformed);

  // Reference IDs and canonical material addresses remain strictly invariant
  for (let v = 0; v < ref.nodeRefs.length; v++) {
    assert.equal(ref.nodeRefs[v].materialNodeId, originalNodeIds[v]);
    assert.equal(ref.nodeRefs[v].materialAddress?.canonicalPoint.materialUuid, originalNodeUuids[v]);
  }
  for (let f = 0; f < mat.value.elements.length; f++) {
    const el = mat.value.elements[f];
    assert.equal(el.elementId, originalFaceIds[f]);
    const tri = ref.faces[f];
    const touchesV0 = tri[0] === 0 || tri[1] === 0 || tri[2] === 0;
    if (touchesV0) {
      assert.ok(el.value.strainFrobeniusNorm > 1e-3);
    } else {
      // Non-adjacent chords across the Mobius strip never pollute untouched triangles
      assert.ok(el.value.strainFrobeniusNorm <= 1e-13);
    }
  }
});

test('7. Degenerate reference and collapsed spatial triangles are handled without crashes or fabricated normals', () => {
  // Degenerate reference (collinear vertices)
  const degRefPos = new Float64Array([0, 0, 0, 1, 0, 0, 2, 0, 0]);
  const faces: Array<[number, number, number]> = [[0, 1, 2]];
  const degRef = buildMaterialReferenceFromMesh(degRefPos, faces);
  assert.equal(degRef.degenerateElementsCount, 1);
  assert.equal(degRef.elements[0].diagnosticStatus, 'DEGENERATE_REFERENCE_ELEMENT');

  const degMatFromRef = computeMaterialChannelMetrics(degRef, degRefPos);
  assert.equal(degMatFromRef.diagnosticStatus, 'DEGENERATE_REFERENCE_ELEMENT');
  assert.ok(Number.isNaN(degMatFromRef.value.elements[0].value.strainFrobeniusNorm));

  // Valid reference -> collapsed spatial triangle (area = 0)
  const validRefPos = new Float64Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const validRef = buildMaterialReferenceFromMesh(validRefPos, faces);
  const collapsedSpatial = new Float64Array([0, 0, 0, 1, 0, 0, 0.5, 0, 0]);

  const { materialChannel, spatialChannel } = evaluateMaterialAndSpatialChannels(
    validRef,
    collapsedSpatial
  );
  assert.equal(materialChannel.diagnosticStatus, 'DEGENERATE_SPATIAL_ELEMENT');
  assert.equal(materialChannel.value.elements[0].diagnosticStatus, 'DEGENERATE_SPATIAL_ELEMENT');
  assert.equal(materialChannel.value.elements[0].value.areaRatioJ, 0);
  assert.ok(Number.isNaN(materialChannel.value.elements[0].value.angleDeltas[0]));

  assert.equal(spatialChannel.diagnosticStatus, 'DEGENERATE_SPATIAL_ELEMENT');
  assert.equal(spatialChannel.value.elements[0].diagnosticStatus, 'DEGENERATE_SPATIAL_ELEMENT');
  assert.ok(Number.isNaN(spatialChannel.value.elements[0].value.normal.x));
  assert.equal(spatialChannel.value.discreteGeometry.summary.isValid, false);
});

test('8. Multi-resolution stability across R2.1 Mobius meshes and isometric bend resolutions', () => {
  const baseParams = MOBIUS_PRESETS[0].params;
  const glArea = computeGaussLegendreArea(baseParams, 32);
  const resolutions: Array<[number, number]> = [
    [24, 6],
    [48, 12],
    [96, 18],
  ];

  const areaErrors: number[] = [];
  for (const [nu, nv] of resolutions) {
    const p = { ...baseParams, nu, nv };
    const ref = buildMaterialReferenceFromMobiusParams(p);
    const { materialChannel, spatialChannel } = evaluateMaterialAndSpatialChannels(
      ref,
      ref.referencePositions
    );

    assert.equal(materialChannel.diagnosticStatus, 'OK');
    assert.equal(spatialChannel.diagnosticStatus, 'OK');
    assert.ok(materialChannel.value.maxStrainFrobeniusNorm <= 1e-13);

    // Orientation-aligned dihedral angles across all edges (including the non-orientable seam!) remain smooth
    assert.ok(spatialChannel.value.maxDihedralAngleRad < 0.35);
    assert.ok(
      spatialChannel.value.dihedralEdges.some((e) => e.value.orientationTransitionSign === -1),
      'Mobius seam must record orientationTransitionSign = -1 while keeping dihedral angle smooth'
    );

    areaErrors.push(Math.abs(spatialChannel.value.totalSpatialArea - glArea) / glArea);
  }

  assert.ok(areaErrors[1] < areaErrors[0] * 0.35);
  assert.ok(areaErrors[2] < areaErrors[1] * 0.55);

  // Multi-resolution isometric hinge strip stability
  for (const segs of [8, 16, 32]) {
    const strip = createIsometricHingeFoldStrip(segs, 2.0, 0.8, Math.PI / 2, 2);
    const ref = buildMaterialReferenceFromMesh(strip.referencePositions, strip.faces, {
      nodeIds: strip.nodeIds,
      faceIds: strip.faceIds,
    });
    const { materialChannel, spatialChannel } = evaluateMaterialAndSpatialChannels(
      ref,
      strip.bentPositions
    );
    assert.ok(materialChannel.value.maxStrainFrobeniusNorm <= 1e-13);
    assert.ok(Math.abs(materialChannel.value.globalAreaRatio - 1) <= 1e-13);
    assert.ok((spatialChannel.value.maxNormalDeviationFromRefRad ?? 0) > 1.4);
  }
});
