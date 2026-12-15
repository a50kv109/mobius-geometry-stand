import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGlueMap, buildQuotientMesh, inspectMeshTopology, validateGridParams } from './topology';
import { buildCanonicalState, buildConfigurationId, buildGeometryPassport, buildSemanticId } from './canonicalState';
import { runGoldenTests } from './verification';
import { MobiusParams } from '../types';

const CANONICAL_PARAMS: MobiusParams = {
  R: 2.0,
  W: 1.0,
  n: 1,
  nu: 64,
  nv: 12,
  scaleX: 1.0,
  scaleY: 1.0,
  scaleZ: 1.0,
  twistOffset: 0.0,
};

test('MESH-03 Basic verifies Mobius invariants (c=1, chi=0, beta1=1, b=1, omega=1)', () => {
  const qMobius = buildQuotientMesh(64, 12, 'mobius');
  const res = inspectMeshTopology(qMobius.vertexCount, qMobius.faces);
  assert.equal(res.meshValidation, 'OK');
  assert.equal(res.topologyConformance, 'CONFORMS_MOBIUS');
  assert.equal(res.signature.c, 1);
  assert.equal(res.signature.chi, 0);
  assert.equal(res.signature.beta1, 1);
  assert.equal(res.signature.beta1Status, 'COMPUTED');
  assert.equal(res.signature.b, 1);
  assert.equal(res.signature.omega, 1);
  assert.equal(res.signature.isManifold, true);
});

test('MESH-03 Basic distinguishes control Cylinder (b=2, omega=0)', () => {
  const qCyl = buildQuotientMesh(32, 8, 'cylinder');
  const res = inspectMeshTopology(qCyl.vertexCount, qCyl.faces);
  assert.equal(res.meshValidation, 'OK');
  assert.equal(res.topologyConformance, 'CYLINDER_TOPOLOGY');
  assert.equal(res.signature.c, 1);
  assert.equal(res.signature.chi, 0);
  assert.equal(res.signature.beta1, 1);
  assert.equal(res.signature.beta1Status, 'COMPUTED');
  assert.equal(res.signature.b, 2);
  assert.equal(res.signature.omega, 0);
});

test('MESH-03 Basic restricts beta1=1-chi to c=1 and leaves disconnected complexes PENDING', () => {
  // Build two disjoint connected components (each a 2-manifold triangle with boundary)
  const disconnectedFaces: Array<[number, number, number]> = [
    [0, 1, 2],
    [3, 4, 5],
  ];
  const res = inspectMeshTopology(6, disconnectedFaces);
  assert.equal(res.signature.c, 2);
  assert.equal(res.signature.isManifold, true);
  assert.equal(res.signature.beta1, null);
  assert.equal(res.signature.beta1Status, 'PENDING');
  assert.equal(res.topologyConformance, 'NON_CONFORMING');
  assert.equal(res.signature.errorCode, 'DISCONNECTED_COMPLEX_BETA1_PENDING');
});

test('MESH-03 Basic rejects odd nv and pinched non-manifold vertices', () => {
  const oddGrid = validateGridParams({ ...CANONICAL_PARAMS, nv: 11 });
  assert.equal(oddGrid.status, 'INVALID_GRID_PARAMS');

  const pinchedFaces: Array<[number, number, number]> = [
    [0, 1, 2],
    [0, 3, 4],
  ];
  const res = inspectMeshTopology(5, pinchedFaces);
  assert.equal(res.meshValidation, 'NON_MANIFOLD_TOPOLOGY');
  assert.equal(res.signature.beta1, null);
  assert.equal(res.signature.beta1Status, 'PENDING');
  assert.equal(res.signature.errorCode, 'NON_MANIFOLD_PINCHED_VERTEX');
});

test('SemanticId vs MeshVertexId separation and strict 9-parameter IEEE-754 configurationId injectivity', () => {
  const glue1 = buildGlueMap(64, 12, 'mobius');
  const glue2 = buildGlueMap(120, 24, 'mobius');
  assert.equal(glue1.surfaceSemanticId, glue2.surfaceSemanticId);
  assert.notEqual(glue1.meshVertexIds[0], glue2.meshVertexIds[0]);

  const sem1 = buildSemanticId(CANONICAL_PARAMS);
  const sem2 = buildSemanticId({ ...CANONICAL_PARAMS, R: 3.5, W: 2.2, nu: 120, nv: 24 });
  assert.equal(sem1, sem2);

  // Close IEEE-754 floats that would have collided under toPrecision(15) MUST differ now
  const cfgBase = buildConfigurationId(CANONICAL_PARAMS);
  const cfgCloseR = buildConfigurationId({ ...CANONICAL_PARAMS, R: 2.0 + Number.EPSILON * 2 });
  assert.notEqual(cfgBase, cfgCloseR);

  // All 9 parameters must independently change configurationId
  const variants: MobiusParams[] = [
    { ...CANONICAL_PARAMS, R: CANONICAL_PARAMS.R + 0.1 },
    { ...CANONICAL_PARAMS, W: CANONICAL_PARAMS.W + 0.1 },
    { ...CANONICAL_PARAMS, n: 3 },
    { ...CANONICAL_PARAMS, nu: 65 },
    { ...CANONICAL_PARAMS, nv: 14 },
    { ...CANONICAL_PARAMS, scaleX: 1.01 },
    { ...CANONICAL_PARAMS, scaleY: 1.01 },
    { ...CANONICAL_PARAMS, scaleZ: 1.01 },
    { ...CANONICAL_PARAMS, twistOffset: 0.01 },
  ];
  for (const v of variants) {
    assert.notEqual(buildConfigurationId(v), cfgBase);
  }
  assert.equal(buildConfigurationId({ ...CANONICAL_PARAMS, twistOffset: -0 }), cfgBase);
});

test('Orthogonal NOT_EVALUATED status, 14 Golden Tests, and SHA-256 Passport consistency guards', async () => {
  const state = buildCanonicalState(CANONICAL_PARAMS);
  assert.equal(state.inputValidation, 'OK');
  assert.equal(state.meshValidation, 'OK');
  assert.equal(state.geometryState, 'VALID');
  assert.equal(state.topologyConformance, 'CONFORMS_MOBIUS');
  assert.equal(state.stats?.isOrientable, false);

  // INVALID_DOMAIN must produce NOT_EVALUATED rather than DEGENERATE / WELL_CONDITIONED
  const badState = buildCanonicalState({ ...CANONICAL_PARAMS, W: -1 });
  assert.equal(badState.inputValidation, 'INVALID_DOMAIN');
  assert.equal(badState.geometryState, 'NOT_EVALUATED');
  assert.equal(badState.numericalCondition, 'NOT_EVALUATED');
  assert.equal(badState.stats, null);

  const tests = runGoldenTests(CANONICAL_PARAMS);
  assert.equal(tests.length, 14);
  for (const t of tests) {
    assert.equal(t.status, 'PASSED', `Expected ${t.id} to pass, got ${t.status}: ${t.description}`);
  }

  // twistOffset != 0 must classify UNCLASSIFIED_EXPERIMENTAL and keep GT-06 PENDING
  const twistedState = buildCanonicalState({ ...CANONICAL_PARAMS, twistOffset: 0.25 });
  assert.equal(twistedState.geometryState, 'UNCLASSIFIED_EXPERIMENTAL');
  const twistedTests = runGoldenTests(twistedState.params);
  const gt06 = twistedTests.find((t) => t.id === 'GT-06');
  assert.equal(gt06?.status, 'PENDING');

  // Passport must NEVER mark VERIFIED on bad input or mismatched test config
  const badPassport = await buildGeometryPassport(badState, tests, state.identity.configurationId);
  assert.equal(badPassport.verificationSummary.status, 'FAILED');
  assert.equal(badPassport.verificationSummary.configurationMatched, false);

  // Timestamp excluded from SHA-256 hashable payload -> identical digest across calls
  const passport1a = await buildGeometryPassport(state, tests, state.identity.configurationId);
  await new Promise((r) => setTimeout(r, 10));
  const passport1b = await buildGeometryPassport(state, tests, state.identity.configurationId);
  assert.equal(passport1a.digestStatus, 'COMPUTED');
  assert.equal(passport1a.contentDigest, passport1b.contentDigest);
  assert.notEqual(
    passport1a.contentDigest,
    'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
  );

  const state2 = buildCanonicalState({ ...CANONICAL_PARAMS, W: 1.5 });
  const passport2 = await buildGeometryPassport(
    state2,
    runGoldenTests(state2.params),
    state2.identity.configurationId
  );
  assert.notEqual(passport1a.contentDigest, passport2.contentDigest);
});
