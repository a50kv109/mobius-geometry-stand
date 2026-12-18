import test from 'node:test';
import assert from 'node:assert/strict';
import { createMobiusChartAdapter } from '../cutting/chartAdapter';
import { canonicalizePoint } from '../cutting/materialIdentity';
import { createMobiusSurfaceEvaluator } from './holonomy';
import { findPreimageSet, wrapSurfaceDomain } from './inverseMap';
import { evaluateMobiusPosition } from './mobius';
import { buildMobiusMeshGeometry } from './mesh';
import { buildCanonicalState, buildSemanticId } from './canonicalState';
import {
  createMobiusRepresentationBus,
} from '../mmgv/representationBus';
import {
  auditMobiusSeam,
  buildMobiusSeamGlueTableFromBus,
} from '../mmgv/seamAudit';
import {
  buildMaterialReferenceFromMobiusParams,
} from '../mmgv/materialSpatialMetrics';
import {
  buildVisualGeometryBundle,
} from '../mmgv/visualGeometry';
import {
  buildGlueMap,
  buildGlueMapForTopology,
  buildQuotientMesh,
  buildQuotientMeshForTopology,
  inspectMeshTopology,
} from './topology';
import {
  createSurfaceTopologySpec,
  resolveTopologyMode,
  SurfaceTopologySpec,
} from './topologyMode';

const BASE_PARAMS = {
  R: 2,
  W: 1,
  nu: 32,
  nv: 8,
  scaleX: 1,
  scaleY: 1,
  scaleZ: 1,
  twistOffset: 0,
};

function assertTopologySpec(
  spec: SurfaceTopologySpec,
  expected: {
    mode: 'mobius' | 'orientable-annulus';
    mapV: number;
    sign: 1 | -1;
    boundaryComponents: 1 | 2;
    orientable: boolean;
    semanticId: string;
  }
): void {
  assert.equal(spec.mode, expected.mode);
  assert.equal(spec.mapV(0.25), expected.mapV);
  assert.equal(spec.vGlueJacobianSign, expected.sign);
  assert.equal(spec.boundaryComponents, expected.boundaryComponents);
  assert.equal(spec.orientable, expected.orientable);
  assert.equal(spec.semanticId, expected.semanticId);
}

test('TopologySpec resolves n=1,2,3,4,5 into distinct mathematical classes', () => {
  assertTopologySpec(createSurfaceTopologySpec(1), {
    mode: 'mobius',
    mapV: -0.25,
    sign: -1,
    boundaryComponents: 1,
    orientable: false,
    semanticId: 'mobius-stand::surface::classical-mobius-n1',
  });
  assertTopologySpec(createSurfaceTopologySpec(2), {
    mode: 'orientable-annulus',
    mapV: 0.25,
    sign: 1,
    boundaryComponents: 2,
    orientable: true,
    semanticId: 'mobius-stand::surface::orientable-annulus',
  });
  assertTopologySpec(createSurfaceTopologySpec(3), {
    mode: 'mobius',
    mapV: -0.25,
    sign: -1,
    boundaryComponents: 1,
    orientable: false,
    semanticId: 'mobius-stand::surface::experimental-mobius-n3',
  });
  assertTopologySpec(createSurfaceTopologySpec(4), {
    mode: 'orientable-annulus',
    mapV: 0.25,
    sign: 1,
    boundaryComponents: 2,
    orientable: true,
    semanticId: 'mobius-stand::surface::orientable-annulus',
  });
  assertTopologySpec(createSurfaceTopologySpec(5), {
    mode: 'mobius',
    mapV: -0.25,
    sign: -1,
    boundaryComponents: 1,
    orientable: false,
    semanticId: 'mobius-stand::surface::experimental-mobius-n5',
  });
});

test('TopologySpec rejects invalid n values explicitly', () => {
  for (const n of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => resolveTopologyMode(n), RangeError);
  }
  assert.throws(
    () => createSurfaceTopologySpec(2, 'mobius'),
    RangeError
  );
});

test('TopologySpec combinatorial kinds preserve classical Möbius and orientable annulus glue maps', () => {
  const mobiusTopology = createSurfaceTopologySpec(1);
  const annulusTopology = createSurfaceTopologySpec(2);

  const mobiusGlue = buildGlueMap(32, 8, mobiusTopology.combinatorialKind);
  assert.equal(mobiusGlue.kind, 'mobius');
  assert.equal(mobiusGlue.seamPairs[0].jMapped, 8);
  assert.equal(mobiusGlue.seamPairs[8].jMapped, 0);

  const annulusGlue = buildGlueMap(32, 8, annulusTopology.combinatorialKind);
  assert.equal(annulusGlue.kind, 'cylinder');
  assert.equal(annulusGlue.seamPairs[0].jMapped, 0);
  assert.equal(annulusGlue.seamPairs[8].jMapped, 8);

  const annulusMesh = buildQuotientMesh(32, 8, annulusTopology.combinatorialKind);
  const topology = inspectMeshTopology(annulusMesh.vertexCount, annulusMesh.faces);
  assert.equal(topology.meshValidation, 'OK');
  assert.equal(topology.signature.b, 2);
  assert.equal(topology.signature.omega, 0);
  assert.equal(topology.signature.isManifold, true);
});

test('TopologySpec is used by topology-aware glue map and quotient mesh', () => {
  const mobiusTopology = createSurfaceTopologySpec(1);
  const annulusTopology = createSurfaceTopologySpec(2);

  const mobiusGlue = buildGlueMapForTopology(32, 8, mobiusTopology);
  assert.equal(mobiusGlue.surfaceTopologyMode, 'mobius');
  assert.equal(mobiusGlue.surfaceSemanticId, mobiusTopology.semanticId);
  assert.equal(mobiusGlue.seamPairs[0].jMapped, 8);

  const annulusGlue = buildGlueMapForTopology(32, 8, annulusTopology);
  assert.equal(annulusGlue.surfaceTopologyMode, 'orientable-annulus');
  assert.equal(annulusGlue.surfaceSemanticId, 'mobius-stand::surface::orientable-annulus');
  assert.equal(annulusGlue.meshVertexIds[0].startsWith('mesh-vertex::orientable-annulus::'), true);
  assert.equal(annulusGlue.seamPairs[0].jMapped, 0);

  const annulusMesh = buildQuotientMeshForTopology(32, 8, annulusTopology);
  const annulusTopologyResult = inspectMeshTopology(
    annulusMesh.vertexCount,
    annulusMesh.faces
  );
  assert.equal(annulusTopologyResult.signature.b, 2);
  assert.equal(annulusTopologyResult.signature.omega, 0);

  const annulusMeshGeometry = buildMobiusMeshGeometry({
    ...BASE_PARAMS,
    n: 2,
  });
  assert.equal(annulusMeshGeometry.glueMap.surfaceTopologyMode, 'orientable-annulus');
  assert.equal(
    annulusMeshGeometry.glueMap.surfaceSemanticId,
    'mobius-stand::surface::orientable-annulus'
  );
});

test('TopologySpec drives seam wrapping, canonicalization, holonomy, and chart adapter', () => {
  const oddWrap = wrapSurfaceDomain(2 * Math.PI + 0.1, 0.4, 1);
  assert.ok(Math.abs(oddWrap.u - 0.1) < 1e-12);
  assert.ok(Math.abs(oddWrap.v + 0.4) < 1e-12);

  const evenWrap = wrapSurfaceDomain(2 * Math.PI + 0.1, 0.4, 2);
  assert.ok(Math.abs(evenWrap.u - 0.1) < 1e-12);
  assert.ok(Math.abs(evenWrap.v - 0.4) < 1e-12);

  const oddCanonical = canonicalizePoint(2 * Math.PI, 0.4, 1);
  const evenCanonical = canonicalizePoint(2 * Math.PI, 0.4, 2);
  assert.ok(Math.abs(oddCanonical.vExact + 0.4) < 1e-12);
  assert.ok(Math.abs(evenCanonical.vExact - 0.4) < 1e-12);

  const oddHolonomy = createMobiusSurfaceEvaluator({ ...BASE_PARAMS, n: 1 });
  const evenHolonomy = createMobiusSurfaceEvaluator({ ...BASE_PARAMS, n: 2 });
  assert.equal(oddHolonomy.seamGluing.mapV(0.25), -0.25);
  assert.equal(evenHolonomy.label, 'OrientableAnnulus(n=2)');
  assert.equal(evenHolonomy.seamGluing.mapV(0.25), 0.25);
  assert.equal(evenHolonomy.seamGluing.vGlueJacobianSign, 1);

  const evenChart = createMobiusChartAdapter({ ...BASE_PARAMS, n: 2 });
  assert.equal(evenChart.label, 'OrientableAnnulusChart(n=2)');
  assert.equal(evenChart.seamSign, 1);
  assert.equal(evenChart.wrapDomain(2 * Math.PI + 0.1, 0.4, 2).v, 0.4);

  const evenParams = { ...BASE_PARAMS, n: 2 };
  const evenTarget = evaluateMobiusPosition(0, 0.4, evenParams);
  const evenPreimages = findPreimageSet(evenTarget, evenParams, 16, 5);
  assert.equal(evenPreimages.status, 'FOUND_CANDIDATES');
  assert.equal(evenPreimages.candidates.length, 1);
});

test('Canonical state selects annulus topology without enabling even-n input validation', () => {
  const params = {
    ...BASE_PARAMS,
    n: 2,
    topologyMode: 'orientable-annulus' as const,
  };
  const state = buildCanonicalState(params);
  assert.equal(buildSemanticId(params), 'mobius-stand::surface::orientable-annulus');
  assert.equal(state.inputValidation, 'OK');
  assert.equal(state.topologySignature?.b, 2);
  assert.equal(state.topologySignature?.omega, 0);
  assert.equal(state.geometryState, 'VALID');

  const implicitParams = { ...BASE_PARAMS, n: 2 };
  assert.equal(buildSemanticId(implicitParams), 'mobius-stand::surface::invalid-domain');
  assert.equal(buildCanonicalState(implicitParams).inputValidation, 'INVALID_DOMAIN');
});

test('Representation bus and seam audit use the same annulus seam contract', () => {
  const params = {
    ...BASE_PARAMS,
    n: 2,
    topologyMode: 'orientable-annulus' as const,
  };
  const bus = createMobiusRepresentationBus(params);
  const audit = auditMobiusSeam({ bus, seamMode: 'CLOSED_SEAM' });
  assert.equal(audit.seamMode, 'CLOSED_SEAM');
  assert.equal(audit.verificationStatus, 'PASSED');
  assert.equal(buildMobiusSeamGlueTableFromBus(bus).seamSign, 1);

  const materialRef = buildMaterialReferenceFromMobiusParams(params);
  assert.equal(
    materialRef.modelId.startsWith('material-ref::mobius-stand::surface::orientable-annulus::'),
    true
  );

  const visualBundle = buildVisualGeometryBundle(params);
  assert.equal(visualBundle.params.n, 2);
  assert.equal(visualBundle.seamAudit.verificationStatus, 'PASSED');
});
