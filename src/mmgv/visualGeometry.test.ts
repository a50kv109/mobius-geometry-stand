/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { MOBIUS_PRESETS } from '../math/presets';
import { buildMaterialReferenceFromMobiusParams } from './materialSpatialMetrics';
import {
  buildVisualGeometryBundle,
  computeVisualFaceColors,
  getFaceRenderHighlight,
  getVisualColorChannel,
  resolveMaterialFaceIdToIndex,
  resolvePointToFaceIndex,
} from './visualGeometry';

test('Stage 5: VisualGeometryBundle shares exact 1-to-1 topology with MMGV MaterialReferenceModel', () => {
  const params = { ...MOBIUS_PRESETS[0].params, nu: 24, nv: 6 };
  const ref = buildMaterialReferenceFromMobiusParams(params);
  const bundle = buildVisualGeometryBundle(params, 'canonical');

  assert.equal(bundle.faceCount, ref.elements.length);
  assert.equal(bundle.faceCount, 2 * params.nu * params.nv);
  assert.equal(bundle.vertexCount, ref.nodeRefs.length);
  assert.equal(bundle.positions.length, bundle.faceCount * 9);
  assert.equal(bundle.seamAudit.seamMode, 'CLOSED_SEAM');
  assert.equal(bundle.seamAudit.verificationStatus, 'PASSED');
  assert.ok(bundle.seamEdgePositions.length > 0);
  assert.ok(bundle.regularEdgePositions.length > 0);

  for (let f = 0; f < bundle.faceCount; f++) {
    assert.equal(bundle.faceMaterialIds[f], ref.elements[f].materialFaceId);
  }
});

test('Stage 5: Canonical R2.1 renders completely undeformed across all Material Deformation maps', () => {
  const params = { ...MOBIUS_PRESETS[0].params, nu: 20, nv: 6 };
  const bundle = buildVisualGeometryBundle(params, 'canonical');

  for (const mode of ['edge_strain', 'green_lagrange', 'area_ratio', 'shear_strain'] as const) {
    assert.equal(getVisualColorChannel(mode), 'MATERIAL');
    const result = computeVisualFaceColors(bundle, mode);
    assert.equal(result.legend.isUniformZero, true, `Expected uniform zero for canonical ${mode}`);

    // Все треугольники имеют строго идентичный нейтральный цвет
    const r0 = result.colors[0];
    const g0 = result.colors[1];
    const b0 = result.colors[2];
    for (let f = 1; f < bundle.faceCount; f++) {
      assert.equal(result.colors[f * 9], r0);
      assert.equal(result.colors[f * 9 + 1], g0);
      assert.equal(result.colors[f * 9 + 2], b0);
    }
  }
});

test('Stage 5: Spatial radial_pull and shear_twist produce non-zero Material strain and separated Spatial geometry signals', () => {
  const params = { ...MOBIUS_PRESETS[0].params, nu: 24, nv: 6 };
  const radial = buildVisualGeometryBundle(params, 'radial_pull');
  const shear = buildVisualGeometryBundle(params, 'shear_twist');

  const greenLagrange = computeVisualFaceColors(radial, 'green_lagrange');
  assert.equal(greenLagrange.legend.isUniformZero, false);
  assert.ok(greenLagrange.legend.max > 0.01);

  const areaRatio = computeVisualFaceColors(radial, 'area_ratio');
  assert.equal(areaRatio.legend.zeroAnchor, 1.0);
  assert.ok(areaRatio.legend.max > 1.0);

  const shearMap = computeVisualFaceColors(shear, 'shear_strain');
  assert.equal(shearMap.legend.isUniformZero, false);
  assert.ok(shearMap.legend.max > 0.01);

  const normalDev = computeVisualFaceColors(radial, 'normal_deviation');
  assert.equal(getVisualColorChannel('normal_deviation'), 'SPATIAL_R3');
  assert.ok(normalDev.legend.max > 1.0);

  const discGauss = computeVisualFaceColors(radial, 'discrete_gaussian');
  assert.equal(getVisualColorChannel('discrete_gaussian'), 'SPATIAL_R3');
  const finiteGauss = Array.from(discGauss.values).filter(Number.isFinite);
  assert.equal(finiteGauss.length, radial.faceCount);
});

test('Stage 5: Intentional seam cut splits spatial edges while preserving MaterialNodeID identity and Seam Audit', () => {
  const params = { ...MOBIUS_PRESETS[0].params, nu: 20, nv: 6 };
  const cutBundle = buildVisualGeometryBundle(params, 'intentional_cut');

  assert.equal(cutBundle.seamAudit.seamMode, 'INTENTIONAL_CUT');
  assert.equal(cutBundle.seamAudit.verificationStatus, 'PASSED');
  assert.equal(cutBundle.seamAudit.groups.spatialPosition.intentionalCutGapObserved, true);

  // Два берега шва дают в 2 раза больше пространственных рёбер шва (seam-u0 и seam-u2pi)
  const closedBundle = buildVisualGeometryBundle(params, 'canonical');
  assert.equal(cutBundle.seamEdgePositions.length, closedBundle.seamEdgePositions.length * 2);
});

test('Stage 5: Element selection returns ElementInspectorPassport, neighbors (across seam), and bidirectional 2D <-> 3D sync', () => {
  const params = { ...MOBIUS_PRESETS[0].params, nu: 24, nv: 6 };
  const bundle = buildVisualGeometryBundle(params, 'canonical');

  // Выбираем граничный по шву треугольник i = 0, j = 2 -> f = 2 * 2 = 4
  const seamFaceIdx = 4;
  const highlight = getFaceRenderHighlight(bundle, seamFaceIdx);
  assert.ok(highlight);
  assert.equal(highlight.faceIndex, seamFaceIdx);
  assert.equal(highlight.neighborFaceIndices.length, 3);
  assert.ok(highlight.passport);
  assert.equal(highlight.passport.materialPassport?.materialFaceId, highlight.materialFaceId);
  assert.equal(highlight.passport.materialPassport?.materialNodeIds.length, 3);
  assert.equal(highlight.passport.spatialPassport?.spatialVertexBindings.length, 3);
  assert.ok(highlight.passport.provenance.entries.some((e) => e.checkId === 'MMGV-BUS-02'));

  // Переход к соседу по MaterialFaceID
  const neighborId = highlight.neighborMaterialFaceIds[0];
  assert.equal(
    resolveMaterialFaceIdToIndex(bundle, neighborId),
    highlight.neighborFaceIndices[0]
  );

  // 2D -> 3D обратная синхронизация через Bus
  const resolvedBack = resolvePointToFaceIndex(
    bundle,
    highlight.centroidUV.u,
    highlight.centroidUV.v
  );
  assert.equal(resolvedBack, seamFaceIdx);
});
