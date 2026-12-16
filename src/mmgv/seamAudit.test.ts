/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { MOBIUS_PRESETS } from '../math/presets';
import { buildGlueMap } from '../math/topology';
import {
  createMobiusRepresentationBus,
  createSplitSeamMobiusRepresentationBus,
} from './representationBus';
import { asMaterialNodeId } from './types';
import {
  auditMobiusSeam,
  buildMobiusSeamGlueTableFromBus,
} from './seamAudit';

const TEST_PARAMS = { ...MOBIUS_PRESETS[0].params, nu: 24, nv: 6 };

function applyRigidSE3Isometry(
  src: Float64Array,
  angleRad: number,
  translation: { x: number; y: number; z: number }
): Float64Array {
  // Rodrigues rotation around unit axis u = (1, 1, 0) / sqrt(2) + translation
  const invSqrt2 = 1 / Math.SQRT2;
  const ux = invSqrt2;
  const uy = invSqrt2;
  const uz = 0;
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const oneMinusC = 1 - c;

  const out = new Float64Array(src.length);
  for (let i = 0; i < src.length; i += 3) {
    const x = src[i];
    const y = src[i + 1];
    const z = src[i + 2];

    const uDotP = ux * x + uy * y + uz * z;
    const cx = uy * z - uz * y;
    const cy = uz * x - ux * z;
    const cz = ux * y - uy * x;

    out[i] = x * c + cx * s + ux * uDotP * oneMinusC + translation.x;
    out[i + 1] = y * c + cy * s + uy * uDotP * oneMinusC + translation.y;
    out[i + 2] = z * c + cz * s + uz * uDotP * oneMinusC + translation.z;
  }
  return out;
}

test('1. Closed canonical R2.1 Mobius strip passes all 5 seam audit groups with non-orientable normal reversal recognized', () => {
  const bus = createMobiusRepresentationBus(TEST_PARAMS);
  const seamGlueTable = buildMobiusSeamGlueTableFromBus(bus);

  const report = auditMobiusSeam({
    bus,
    seamMode: 'CLOSED_SEAM',
    seamGlueTable,
  });

  assert.equal(report.seamMode, 'CLOSED_SEAM');
  assert.equal(report.verificationStatus, 'PASSED');
  assert.equal(report.checkedPairCount, TEST_PARAMS.nv + 1);
  assert.equal(report.missingPairCount, 0);
  assert.equal(report.maxPositionGap, 0);
  assert.equal(report.meanPositionGap, 0);
  assert.ok(report.maxMaterialEdgeMismatch <= 1e-13);
  assert.ok(report.maxAreaMismatch <= 1e-13);
  assert.equal(report.orientationConsistency, true);
  assert.equal(report.normalConsistency, true);
  assert.equal(report.adjacentElementConsistency, true);

  assert.equal(report.groups.materialIdentity.status, 'PASSED');
  assert.equal(report.groups.materialIdentity.involutionValid, true);
  assert.equal(report.groups.spatialPosition.status, 'PASSED');
  assert.equal(report.groups.materialMetric.status, 'PASSED');
  assert.equal(report.groups.discreteElements.status, 'PASSED');
  assert.equal(report.groups.orientationAndGeometry.status, 'PASSED');
  assert.equal(report.groups.orientationAndGeometry.transverseInversionValid, true);
  assert.equal(report.groups.orientationAndGeometry.normalReversalCount, TEST_PARAMS.nv);

  // Provenance honesty: MMGV-SEAM-01 passes numerically, shares grid/params root -> PARTIAL
  assert.equal(report.provenance.entry.checkId, 'MMGV-SEAM-01');
  assert.equal(report.provenance.audit.verificationStatus, 'PASSED');
  assert.equal(report.provenance.audit.independenceVerdict, 'PARTIAL');
  assert.equal(report.provenance.audit.effectiveClass, 'CROSS_ORIGIN');
});

test('2. Closed Mobius strip under exact isometric R3 motion passes all seam checks despite large R3 normal & position changes', () => {
  const refBus = createMobiusRepresentationBus(TEST_PARAMS);
  const refPos = refBus.getRepresentation('MATERIAL')!.reference.referencePositions;
  const isoPos = applyRigidSE3Isometry(refPos, (72 * Math.PI) / 180, {
    x: 0.45,
    y: -0.3,
    z: 0.25,
  });

  const isoBus = createMobiusRepresentationBus(TEST_PARAMS, isoPos);
  const spaReport = isoBus.getSpatialChannelReport()!;
  assert.ok((spaReport.value.maxNormalDeviationFromRefRad ?? 0) > 0.9);
  assert.ok((spaReport.value.maxVertexDisplacementFromRef ?? 0) > 0.5);

  const report = auditMobiusSeam({
    bus: isoBus,
    seamMode: 'CLOSED_SEAM',
  });

  assert.equal(report.verificationStatus, 'PASSED');
  assert.equal(report.maxPositionGap, 0);
  assert.ok(report.maxMaterialEdgeMismatch <= 1e-13);
  assert.ok(report.maxAreaMismatch <= 1e-13);
  assert.equal(report.orientationConsistency, true);
  assert.equal(report.normalConsistency, true);
  assert.equal(report.adjacentElementConsistency, true);
});

test('3. Local spatial displacement of one seam side vertex detects positional gap in CLOSED_SEAM mode', () => {
  // Construct dual-sided seam mesh where one vertex on seam-u2pi side is pulled out of alignment by 0.08
  const stride = TEST_PARAMS.nv + 1;
  const baseSplit = createSplitSeamMobiusRepresentationBus(TEST_PARAMS);
  const refPos = baseSplit.getRepresentation('MATERIAL')!.reference.referencePositions;
  const perturbed = new Float64Array(refPos);

  const targetVisIdx = TEST_PARAMS.nu * stride + 2; // i = nu, j = 2 on seam-u2pi side
  perturbed[targetVisIdx * 3 + 2] += 0.08;

  const gappedBus = createSplitSeamMobiusRepresentationBus(TEST_PARAMS, {
    customSpatialPositions: perturbed,
  });

  const report = auditMobiusSeam({
    bus: gappedBus,
    seamMode: 'CLOSED_SEAM',
  });

  assert.equal(report.verificationStatus, 'FAILED');
  assert.equal(report.groups.materialIdentity.status, 'PASSED');
  assert.equal(report.groups.spatialPosition.status, 'FAILED');
  assert.equal(report.groups.spatialPosition.unexpectedGapCount, 1);
  assert.ok(Math.abs(report.maxPositionGap - 0.08) < 1e-12);
  assert.ok(
    report.diagnostics.some(
      (d) => d.group === 'SPATIAL_POSITION' && d.code === 'UNEXPECTED_POSITION_GAP'
    )
  );
});

test('4. Altering a seam boundary edge length detects material metric mismatch', () => {
  const baseBus = createMobiusRepresentationBus(TEST_PARAMS);
  const refPos = baseBus.getRepresentation('MATERIAL')!.reference.referencePositions;
  const stretched = new Float64Array(refPos);

  // Displace seam vertex (i=0, j=2) radially + transversely so seam edge (j=1..2 and j=2..3) lengths change
  const vSeamIdx = 2;
  stretched[vSeamIdx * 3] += 0.14;
  stretched[vSeamIdx * 3 + 1] += 0.09;

  const stretchedBus = createMobiusRepresentationBus(TEST_PARAMS, stretched);
  const report = auditMobiusSeam({
    bus: stretchedBus,
    seamMode: 'CLOSED_SEAM',
  });

  assert.equal(report.verificationStatus, 'FAILED');
  assert.equal(report.groups.materialMetric.status, 'FAILED');
  assert.ok(report.maxMaterialEdgeMismatch > 0.05);
  assert.ok(report.maxAreaMismatch > 1e-3);
  assert.ok(
    report.diagnostics.some(
      (d) =>
        d.group === 'MATERIAL_METRIC' &&
        (d.code === 'MATERIAL_EDGE_LENGTH_MISMATCH' || d.code === 'SEAM_ADJACENT_AREA_MISMATCH')
    )
  );
});

test('5. Intentional cut prevents false CLOSED_SEAM error while rejecting unregistered gaps', () => {
  const offset = { x: 0, y: 0, z: 0.4 };
  const cutBus = createSplitSeamMobiusRepresentationBus(TEST_PARAMS, {
    seamOpeningOffsetR3: offset,
  });

  // Under CLOSED_SEAM, the open cut MUST fail (no false PASS!)
  const closedCheck = auditMobiusSeam({
    bus: cutBus,
    seamMode: 'CLOSED_SEAM',
  });
  assert.equal(closedCheck.verificationStatus, 'FAILED');
  assert.equal(closedCheck.groups.spatialPosition.status, 'FAILED');

  // Under INTENTIONAL_CUT, the registered open cut passes cleanly
  const cutCheck = auditMobiusSeam({
    bus: cutBus,
    seamMode: 'INTENTIONAL_CUT',
  });
  assert.equal(cutCheck.seamMode, 'INTENTIONAL_CUT');
  assert.equal(cutCheck.verificationStatus, 'PASSED');
  assert.equal(cutCheck.groups.materialIdentity.status, 'PASSED');
  assert.equal(cutCheck.groups.spatialPosition.status, 'PASSED');
  assert.equal(cutCheck.groups.spatialPosition.cutExplicitlyRegistered, true);
  assert.equal(cutCheck.groups.spatialPosition.intentionalCutGapObserved, true);
  assert.ok(Math.abs(cutCheck.maxPositionGap - 0.4) < 1e-12);
  assert.equal(cutCheck.groups.materialMetric.status, 'PASSED');
  assert.equal(cutCheck.groups.discreteElements.status, 'PASSED');
  assert.equal(cutCheck.groups.orientationAndGeometry.status, 'PASSED');

  // Conversely, claiming INTENTIONAL_CUT on an unsplit canonical closed mesh without cut registration fails
  const unsplitBus = createMobiusRepresentationBus(TEST_PARAMS);
  const fakeCutReport = auditMobiusSeam({
    bus: unsplitBus,
    seamMode: 'INTENTIONAL_CUT',
  });
  assert.equal(fakeCutReport.verificationStatus, 'FAILED');
  assert.equal(fakeCutReport.groups.spatialPosition.cutExplicitlyRegistered, false);
  assert.ok(
    fakeCutReport.diagnostics.some((d) => d.code === 'UNREGISTERED_INTENTIONAL_CUT')
  );
});

test('6. Separated spatial seam sides preserve MaterialNodeID and MaterialAddress', () => {
  const splitBus = createSplitSeamMobiusRepresentationBus(TEST_PARAMS, {
    seamOpeningOffsetR3: { x: 0.15, y: -0.2, z: 0.3 },
  });

  const report = auditMobiusSeam({
    bus: splitBus,
    seamMode: 'INTENTIONAL_CUT',
  });

  assert.equal(report.verificationStatus, 'PASSED');
  assert.equal(report.groups.materialIdentity.nodeIdMismatchCount, 0);
  assert.equal(report.groups.materialIdentity.addressMismatchCount, 0);
  assert.equal(report.groups.materialIdentity.transverseMappingMismatchCount, 0);
  assert.ok(report.maxPositionGap > 0.35);

  // Spot check via Bus directly that separated sides resolve to identical MaterialNodeID
  const nodeId = asMaterialNodeId(`mesh-vertex::mobius::nu${TEST_PARAMS.nu}-nv${TEST_PARAMS.nv}::u0_v3`);
  const spaRes = splitBus.resolveSpatialPoint(nodeId);
  assert.equal(spaRes.status, 'AMBIGUOUS_MULTI_TARGET');
  assert.equal(spaRes.data?.spatialBindings.length, 2);
});

test('7. Missing seam pair triggers diagnostic error in Material Identity and Discrete Elements', () => {
  const bus = createMobiusRepresentationBus(TEST_PARAMS);
  const glue = buildGlueMap(TEST_PARAMS.nu, TEST_PARAMS.nv, 'mobius');

  // Drop pair j = 3 from descriptors
  const truncatedDescriptors = [];
  for (let j = 0; j <= TEST_PARAMS.nv; j++) {
    if (j === 3) continue;
    const sp = glue.seamPairs.find((p) => p.jMapped === j)!;
    truncatedDescriptors.push({
      pairIndex: j,
      j,
      jMapped: sp.j,
      u0NodeId: asMaterialNodeId(glue.meshVertexIds[sp.targetVisualIndex]),
      u2piNodeId: asMaterialNodeId(glue.meshVertexIds[sp.canonicalIndex]),
      v0Expected: -1 + (j / TEST_PARAMS.nv) * 2,
      v2piExpected: -1 + (sp.j / TEST_PARAMS.nv) * 2,
      expectedOrientationSign: -1 as const,
    });
  }

  const report = auditMobiusSeam({
    bus,
    seamMode: 'CLOSED_SEAM',
    seamDescriptors: truncatedDescriptors,
  });

  assert.equal(report.verificationStatus, 'FAILED');
  assert.equal(report.missingPairCount, 1);
  assert.equal(report.groups.materialIdentity.status, 'FAILED');
  assert.equal(report.groups.discreteElements.status, 'FAILED');
  assert.ok(
    report.diagnostics.some(
      (d) => d.group === 'MATERIAL_IDENTITY' && d.code === 'MISSING_SEAM_PAIR'
    )
  );
});

test('8. Incorrect transverse coordinate correspondence (v -> +v instead of -v) is detected', () => {
  const bus = createMobiusRepresentationBus(TEST_PARAMS);
  // Corrupt Mobius seam pairs to map (nu, j) ~ (0, j) (v -> +v) while keeping real Mobius vertex IDs
  const corruptedGlue = buildGlueMap(TEST_PARAMS.nu, TEST_PARAMS.nv, 'mobius');
  corruptedGlue.seamPairs = corruptedGlue.seamPairs.map((sp) => ({
    ...sp,
    jMapped: sp.j,
    targetVisualIndex: sp.j,
    canonicalIndex: sp.j,
  }));

  const report = auditMobiusSeam({
    bus,
    seamMode: 'CLOSED_SEAM',
    glueMap: corruptedGlue,
  });

  assert.equal(report.verificationStatus, 'FAILED');
  assert.equal(report.groups.materialIdentity.status, 'FAILED');
  assert.ok(report.groups.materialIdentity.transverseMappingMismatchCount > 0);
  assert.equal(report.orientationConsistency, false);
  assert.equal(report.groups.orientationAndGeometry.transverseInversionValid, false);
  assert.ok(
    report.diagnostics.some((d) => d.code === 'WRONG_TRANSVERSE_MAPPING')
  );
});

test('9. Non-finite R3 coordinates on seam vertices are caught cleanly without crashing or NaN masking', () => {
  const baseBus = createMobiusRepresentationBus(TEST_PARAMS);
  const refPos = baseBus.getRepresentation('MATERIAL')!.reference.referencePositions;
  const nanPos = new Float64Array(refPos);
  nanPos[1 * 3 + 1] = Number.NaN; // Seam vertex (i=0, j=1) y-coordinate becomes NaN

  const nanBus = createMobiusRepresentationBus(TEST_PARAMS, nanPos);
  const report = auditMobiusSeam({
    bus: nanBus,
    seamMode: 'CLOSED_SEAM',
  });

  assert.equal(report.verificationStatus, 'FAILED');
  assert.equal(report.groups.spatialPosition.status, 'FAILED');
  assert.ok(report.groups.spatialPosition.nonFiniteCount >= 1);
  assert.equal(report.groups.materialMetric.status, 'FAILED');
  assert.equal(report.groups.orientationAndGeometry.status, 'FAILED');
  assert.ok(
    report.diagnostics.some(
      (d) => d.group === 'SPATIAL_POSITION' && d.code === 'NON_FINITE_SPATIAL_COORD'
    )
  );
});
