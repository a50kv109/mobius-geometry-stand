/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { MOBIUS_PRESETS } from '../math/presets';
import { evaluateMobiusPosition } from '../math/mobius';
import { canonicalizePoint } from '../cutting/materialIdentity';
import {
  asMaterialFaceId,
  asMaterialNodeId,
  asMeshFaceId,
  asSpatialVertexId,
} from './types';
import {
  createMobiusRepresentationBus,
  createSplitSeamMobiusRepresentationBus,
  GeometryRepresentationBus,
} from './representationBus';

const TEST_PARAMS = { ...MOBIUS_PRESETS[0].params, nu: 24, nv: 6 };

test('1. Maps analytical (u, v) and R3 points to MaterialAddress with honest EXACT vs APPROXIMATE precision', () => {
  const bus = createMobiusRepresentationBus(TEST_PARAMS);

  // 1a. Exact mesh vertex (i=4, j=2)
  const uVertex = (4 / TEST_PARAMS.nu) * 2 * Math.PI;
  const vVertex = -1 + (2 / TEST_PARAMS.nv) * 2;
  const exactRes = bus.resolveAnalyticalPoint({ u: uVertex, v: vVertex });

  assert.equal(exactRes.status, 'RESOLVED');
  assert.equal(exactRes.precision, 'EXACT');
  assert.equal(exactRes.residual, 0);
  assert.ok(exactRes.data);
  assert.equal(exactRes.data.analyticalAddress.kind, 'AnalyticalPointAddress');
  assert.equal(
    exactRes.data.nearestMaterialNodeId,
    asMaterialNodeId(`mesh-vertex::mobius::nu24-nv6::u4_v2`)
  );
  assert.equal(
    exactRes.data.materialAddress.canonicalPoint.materialUuid,
    canonicalizePoint(uVertex, vVertex, TEST_PARAMS.n).materialUuid
  );

  // 1b. Interior triangle point -> APPROXIMATE with non-zero residual against smooth R2.1
  const uMid = ((4 + 0.37) / TEST_PARAMS.nu) * 2 * Math.PI;
  const vMid = -1 + ((2 + 0.29) / TEST_PARAMS.nv) * 2;
  const approxRes = bus.resolveAnalyticalPoint({ u: uMid, v: vMid });

  assert.equal(approxRes.status, 'RESOLVED');
  assert.equal(approxRes.precision, 'APPROXIMATE');
  assert.ok((approxRes.residual ?? 0) > 1e-7);
  assert.ok(approxRes.data);
  assert.equal(approxRes.data.nearestMaterialNodeId, undefined);
  assert.ok(approxRes.data.materialAddress.simplicialCharts.length >= 1);
  assert.equal(approxRes.data.materialAddress.simplicialCharts[0].chartDomain, 'triangle-interior');

  // 1c. Inverse R3 -> AnalyticalPointAddress -> MaterialAddress (always APPROXIMATE)
  const targetR3 = evaluateMobiusPosition(uMid, vMid, TEST_PARAMS);
  const invRes = bus.resolveAnalyticalPoint({
    positionR3: targetR3,
    seedUV: { u: uMid + 0.02, v: vMid - 0.02 },
  });
  assert.equal(invRes.status, 'RESOLVED');
  assert.equal(invRes.precision, 'APPROXIMATE');
  assert.ok((invRes.residual ?? Infinity) < 1e-8);
  assert.ok(invRes.data);
  assert.ok(Math.abs(invRes.data.analyticalAddress.u - uMid) < 1e-7);
  assert.ok(Math.abs(invRes.data.analyticalAddress.v - vMid) < 1e-7);

  // 1d. Out-of-domain v > 1 -> OUT_OF_DOMAIN
  const oobRes = bus.resolveAnalyticalPoint({ u: 0.5, v: 1.5 });
  assert.equal(oobRes.status, 'OUT_OF_DOMAIN');
  assert.equal(oobRes.precision, 'NOT_RESOLVED');
  assert.equal(oobRes.data, null);
});

test('2. Links MaterialNodeID <-> SpatialVertexID bidirectionally with discrete curvature', () => {
  const bus = createMobiusRepresentationBus(TEST_PARAMS);
  const nodeId = asMaterialNodeId('mesh-vertex::mobius::nu24-nv6::u6_v3');

  const fwd = bus.resolveSpatialPoint(nodeId);
  assert.equal(fwd.status, 'RESOLVED');
  assert.equal(fwd.precision, 'EXACT');
  assert.ok(fwd.data);
  assert.equal(fwd.data.spatialBindings.length, 1);
  assert.equal(fwd.data.discreteCurvature.length, 1);
  assert.ok(Number.isFinite(fwd.data.discreteCurvature[0].gaussianCurvature));
  assert.ok(Number.isFinite(fwd.data.discreteCurvature[0].absMeanCurvature));

  const svId = fwd.data.spatialBindings[0].spatialVertexId;
  const back = bus.resolveSpatialPoint(svId);
  assert.equal(back.status, 'RESOLVED');
  assert.equal(back.precision, 'EXACT');
  assert.equal(back.data?.materialNodeId, nodeId);
  assert.equal(
    back.data?.materialAddress?.canonicalPoint.materialUuid,
    fwd.data.materialAddress?.canonicalPoint.materialUuid
  );
});

test('3. Links MaterialFaceID <-> MeshFaceID <-> MaterialEdgeID and computes topological adjacency', () => {
  const bus = createMobiusRepresentationBus(TEST_PARAMS);
  const matFaceId = asMaterialFaceId(
    bus.getRepresentation('MATERIAL')!.reference.elements[10].materialFaceId
  );

  const fromMat = bus.resolveMeshElement(matFaceId);
  assert.equal(fromMat.status, 'RESOLVED');
  assert.equal(fromMat.data?.elementKind, 'FACE');
  assert.ok(fromMat.data?.meshFaceId);
  assert.equal(fromMat.data?.materialEdgeIds.length, 3);
  assert.equal(fromMat.data?.meshEdgeIds.length, 3);

  const fromMesh = bus.resolveMeshElement(fromMat.data!.meshFaceId!);
  assert.equal(fromMesh.status, 'RESOLVED');
  assert.equal(fromMesh.data?.materialFaceId, matFaceId);

  // MaterialEdge lookup -> MeshEdge
  const edgeRes = bus.resolveMeshElement(fromMat.data!.materialEdgeIds[0]);
  assert.equal(edgeRes.status, 'RESOLVED');
  assert.equal(edgeRes.data?.elementKind, 'EDGE');
  assert.ok((edgeRes.data?.incidentMeshFaceIds.length ?? 0) >= 1);

  // Interior face adjacency has 3 neighbors, 3 shared edges, 3 dihedral records
  const adjRes = bus.getAdjacentElements(matFaceId);
  assert.equal(adjRes.status, 'RESOLVED');
  assert.ok(adjRes.data);
  assert.equal(adjRes.data.adjacentMaterialFaceIds.length, 3);
  assert.equal(adjRes.data.adjacentMeshFaceIds.length, 3);
  assert.equal(adjRes.data.sharedMaterialEdgeIds.length, 3);
  assert.equal(adjRes.data.dihedralEdges.length, 3);
});

test('4. Supports 1 -> N spatial representations of a single MaterialNodeID on split seam', () => {
  const bus = createSplitSeamMobiusRepresentationBus(TEST_PARAMS);
  const seamNodeId = asMaterialNodeId('mesh-vertex::mobius::nu24-nv6::u0_v1');

  const multiRes = bus.resolveSpatialPoint(seamNodeId);
  assert.equal(multiRes.status, 'AMBIGUOUS_MULTI_TARGET');
  assert.equal(multiRes.precision, 'EXACT');
  assert.equal(multiRes.targetIds.length, 2);
  assert.ok(multiRes.data);
  assert.equal(multiRes.data.spatialBindings.length, 2);

  const sideTags = multiRes.data.spatialBindings.map((b) => b.sideTag).sort();
  assert.deepEqual(sideTags, ['seam-u0', 'seam-u2pi']);

  // Both distinct SpatialVertexIDs map back to the exact same MaterialNodeID and MaterialAddress
  for (const b of multiRes.data.spatialBindings) {
    const rev = bus.resolveSpatialPoint(b.spatialVertexId);
    assert.equal(rev.status, 'RESOLVED');
    assert.equal(rev.data?.materialNodeId, seamNodeId);
    assert.equal(
      rev.data?.materialAddress?.canonicalPoint.materialUuid,
      multiRes.data.materialAddress?.canonicalPoint.materialUuid
    );
  }
});

test('5. Returns complete ElementInspectorPassport across all 4 representations and Provenance', () => {
  const bus = createMobiusRepresentationBus(TEST_PARAMS);
  const matFaceId = asMaterialFaceId(
    bus.getRepresentation('MATERIAL')!.reference.elements[15].materialFaceId
  );
  const matNodeId = asMaterialNodeId('mesh-vertex::mobius::nu24-nv6::u3_v2');

  const faceInspector = bus.getElementRepresentations({ materialFaceId: matFaceId });
  assert.equal(faceInspector.status, 'RESOLVED');
  assert.ok(faceInspector.data);
  const fp = faceInspector.data;
  assert.ok(fp.materialPassport?.referenceElement);
  assert.ok(fp.materialPassport?.deformationResult);
  assert.equal(fp.materialPassport?.materialAddresses.length, 4); // 3 nodes + centroid
  assert.equal(fp.spatialPassport?.spatialVertexBindings.length, 3);
  assert.ok(fp.spatialPassport?.spatialElement);
  assert.equal(fp.spatialPassport?.discreteVertexCurvature.length, 3);
  assert.ok(fp.discretePassport?.meshFaceId);
  assert.equal(fp.discretePassport?.topologyConformance, 'CONFORMS_MOBIUS');
  assert.ok(fp.analyticalPassport);
  assert.equal(fp.analyticalPassport.addresses.length, 4);
  assert.ok(fp.adjacentElements.adjacentMaterialFaceIds.length >= 2);
  assert.ok(fp.provenance.entries.some((e) => e.checkId === 'MMGV-BUS-01'));
  assert.ok(fp.provenance.entries.some((e) => e.checkId === 'MMGV-BUS-02'));
  assert.ok(fp.provenance.entries.some((e) => e.checkId === 'MMGV-MAT-01'));
  assert.ok(fp.provenance.entries.some((e) => e.checkId === 'MMGV-SPA-01'));

  // Provenance honesty: MMGV-BUS-01 / MMGV-BUS-02 share mesh/params root so must NOT falsely get PROVEN_INDEPENDENT
  const bus02Audit = fp.provenance.audits.find((a) => a.checkId === 'MMGV-BUS-02');
  assert.ok(bus02Audit);
  assert.equal(bus02Audit.verificationStatus, 'PASSED');
  assert.equal(bus02Audit.independenceVerdict, 'PARTIAL');

  const nodeInspector = bus.getElementRepresentations({ materialNodeId: matNodeId });
  assert.equal(nodeInspector.status, 'RESOLVED');
  assert.equal(nodeInspector.data?.materialPassport?.materialNodeIds[0], matNodeId);
  assert.equal(nodeInspector.data?.analyticalPassport?.addresses.length, 1);
  assert.ok((nodeInspector.data?.adjacentElements.adjacentMaterialFaceIds.length ?? 0) >= 4);
});

test('6. Detects missing, dangling, contradictory, and non-finite representation links', () => {
  // 6a. Empty bus -> missing representations
  const emptyBus = new GeometryRepresentationBus();
  const emptyReport = emptyBus.validateRepresentationConsistency();
  assert.equal(emptyReport.isConsistent, false);
  assert.equal(
    emptyReport.issues.filter((i) => i.code === 'MISSING_REPRESENTATION').length,
    3
  );

  // 6b. Valid bus -> isConsistent = true
  const validBus = createMobiusRepresentationBus(TEST_PARAMS);
  const validReport = validBus.validateRepresentationConsistency();
  assert.equal(validReport.isConsistent, true);
  assert.equal(validReport.hasSplitBoundaries, false);
  assert.equal(validReport.issues.length, 0);

  // 6c. Dangling SpatialVertexId / MaterialNodeID removal
  const danglingBus = createMobiusRepresentationBus(TEST_PARAMS);
  danglingBus.removeSpatialBindingForTest(asSpatialVertexId('spatial-v::mobius::5'));
  const danglingReport = danglingBus.validateRepresentationConsistency();
  assert.equal(danglingReport.isConsistent, false);
  assert.ok(
    danglingReport.issues.some(
      (i) => i.code === 'DANGLING_MATERIAL_NODE_LINK' || i.code === 'DANGLING_SPATIAL_VERTEX_LINK'
    )
  );

  // 6d. Contradictory face binding
  const corruptFaceBus = createMobiusRepresentationBus(TEST_PARAMS);
  corruptFaceBus.injectCorruptedFaceBinding(
    asMeshFaceId('mesh-face::f0'),
    asMaterialFaceId('mat-face::non-existent::f99999')
  );
  const corruptReport = corruptFaceBus.validateRepresentationConsistency();
  assert.equal(corruptReport.isConsistent, false);
  assert.ok(corruptReport.issues.some((i) => i.code === 'FACE_BINDING_MISMATCH'));
  const brokenLookup = corruptFaceBus.resolveMeshElement(asMeshFaceId('mesh-face::f0'));
  assert.equal(brokenLookup.status, 'INCONSISTENT');

  // 6e. Non-finite spatial coordinate
  const refBus = createMobiusRepresentationBus(TEST_PARAMS);
  const refPositions = refBus.getRepresentation('MATERIAL')!.reference.referencePositions;
  const nanPositions = new Float64Array(refPositions);
  nanPositions[0] = Number.NaN;
  const nanBus = createMobiusRepresentationBus(TEST_PARAMS, nanPositions);
  const nanReport = nanBus.validateRepresentationConsistency();
  assert.equal(nanReport.isConsistent, false);
  assert.ok(nanReport.issues.some((i) => i.code === 'NON_FINITE_SPATIAL_COORD'));
});

test('7. Spatial deformation preserves MaterialNodeID, MaterialFaceID, and MaterialAddress while MaterialChannel detects strain', () => {
  const baseBus = createMobiusRepresentationBus(TEST_PARAMS);
  const baseMat = baseBus.getRepresentation('MATERIAL')!;
  const deformedPositions = new Float64Array(baseMat.reference.referencePositions);

  // Pull vertex 10 radially in R3
  const vTarget = 10;
  deformedPositions[vTarget * 3] += 0.32;
  deformedPositions[vTarget * 3 + 2] -= 0.18;

  const defBus = createMobiusRepresentationBus(TEST_PARAMS, deformedPositions);
  assert.equal(defBus.validateRepresentationConsistency().isConsistent, true);

  const nodeId = asMaterialNodeId(baseMat.reference.nodeRefs[vTarget].materialNodeId);
  const baseNodeInfo = baseBus.resolveSpatialPoint(nodeId);
  const defNodeInfo = defBus.resolveSpatialPoint(nodeId);

  // Material identity and canonical MaterialAddress are invariant
  assert.equal(defNodeInfo.data?.materialNodeId, baseNodeInfo.data?.materialNodeId);
  assert.equal(
    defNodeInfo.data?.materialAddress?.canonicalPoint.materialUuid,
    baseNodeInfo.data?.materialAddress?.canonicalPoint.materialUuid
  );
  assert.ok((defNodeInfo.data?.spatialBindings[0].displacementFromRef ?? 0) > 0.35);

  // Material channel detects strain exclusively on incident faces, zero on untouched faces
  const defMatReport = defBus.getMaterialChannelReport()!;
  assert.ok(defMatReport.value.maxStrainFrobeniusNorm > 1e-2);
  for (let f = 0; f < baseMat.reference.faces.length; f++) {
    const tri = baseMat.reference.faces[f];
    const touchesTarget = tri[0] === vTarget || tri[1] === vTarget || tri[2] === vTarget;
    const fId = asMaterialFaceId(baseMat.reference.elements[f].materialFaceId);
    assert.equal(defBus.getRepresentation('MATERIAL')!.faceById.has(fId), true);
    const strain = defMatReport.value.elements[f].value.strainFrobeniusNorm;
    if (touchesTarget) {
      assert.ok(strain > 1e-3);
    } else {
      assert.ok(strain <= 1e-13);
    }
  }
});

test('8. Preserves material identity across open/separated boundary seam sides in R3', () => {
  const offset = { x: 0, y: 0, z: 0.4 };
  const splitBus = createSplitSeamMobiusRepresentationBus(TEST_PARAMS, {
    seamOpeningOffsetR3: offset,
  });

  const report = splitBus.validateRepresentationConsistency();
  assert.equal(report.isConsistent, true);
  assert.equal(report.hasSplitBoundaries, true);
  assert.equal(report.splitMaterialNodeCount, TEST_PARAMS.nv + 1);
  assert.equal(splitBus.getRepresentation('DISCRETE_MESH')!.topology.meshValidation, 'OK');

  // Verify every seam node (j = 0..nv) has two spatially separated vertices (by 0.4 in R3)
  // that still resolve back to the exact same MaterialNodeID and MaterialAddress
  for (let j = 0; j <= TEST_PARAMS.nv; j++) {
    const matNodeId = asMaterialNodeId(`mesh-vertex::mobius::nu24-nv6::u0_v${j}`);
    const spaRes = splitBus.resolveSpatialPoint(matNodeId);
    assert.equal(spaRes.status, 'AMBIGUOUS_MULTI_TARGET');
    assert.equal(spaRes.data?.spatialBindings.length, 2);

    const b0 = spaRes.data!.spatialBindings.find((b) => b.sideTag === 'seam-u0')!;
    const b1 = spaRes.data!.spatialBindings.find((b) => b.sideTag === 'seam-u2pi')!;
    assert.ok(b0 && b1);

    const sep = Math.hypot(
      b1.positionR3.x - b0.positionR3.x,
      b1.positionR3.y - b0.positionR3.y,
      b1.positionR3.z - b0.positionR3.z
    );
    assert.ok(Math.abs(sep - 0.4) < 1e-12, `Expected seam separation 0.4, got ${sep}`);

    const back0 = splitBus.resolveSpatialPoint(b0.spatialVertexId);
    const back1 = splitBus.resolveSpatialPoint(b1.spatialVertexId);
    assert.equal(back0.data?.materialNodeId, matNodeId);
    assert.equal(back1.data?.materialNodeId, matNodeId);
    assert.equal(
      back0.data?.materialAddress?.canonicalPoint.materialUuid,
      back1.data?.materialAddress?.canonicalPoint.materialUuid
    );

    // Note: u=0 and u=2pi correspond to v and -v (with half-twist n=1), so the canonical points match!
    const u0Pos = canonicalizePoint(0, -1 + (j / TEST_PARAMS.nv) * 2, TEST_PARAMS.n);
    assert.equal(back0.data?.materialAddress?.canonicalPoint.materialUuid, u0Pos.materialUuid);
  }
});
