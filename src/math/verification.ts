/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoldenTestResult, MobiusParams } from '../types';
import {
  classifyGeometryState,
  computeLocalMetrics,
  evaluateMobiusDerivatives,
  evaluateMobiusPosition,
  getCharacteristicLength,
  validateInputs,
} from './mobius';
import {
  computeGaussLegendreArea,
  computeGaussLegendreBendingEnergy,
  computeSimpsonArea,
  NT05_REFERENCE_AREA,
} from './quadrature';
import { findPreimageSet, solveLocalInverseMap } from './inverseMap';
import { buildQuotientMesh, inspectMeshTopology, validateGridParams } from './topology';
import { buildCanonicalState, buildConfigurationId, buildSemanticId } from './canonicalState';
import {
  analyzeMobiusHolonomy,
  createFlaredCylinderSurfaceEvaluator,
  evaluateCurveHolonomy,
} from './holonomy';
import { crossVerifyDiscreteVsAnalytical } from './crossVerification';

/**
 * Runs the authentic Golden Test suite (GT-01 to GT-14) with zero hardcoded PASSED stubs.
 * Runs completely headless (no DOM, React, or WebGL dependencies).
 */
export function runGoldenTests(params: MobiusParams): GoldenTestResult[] {
  const results: GoldenTestResult[] = [];
  const L_char = getCharacteristicLength(params);

  // GT-01: Domain & Parameterization Range Validation
  {
    const inputCheck = validateInputs(params);
    let allFinite = inputCheck.status === 'OK';
    let maxCoord = 0;

    if (allFinite) {
      for (let i = 0; i <= 8; i++) {
        const u = (i / 8) * 2 * Math.PI;
        for (let j = -2; j <= 2; j++) {
          const v = j / 2;
          const p = evaluateMobiusPosition(u, v, params);
          if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) {
            allFinite = false;
          } else {
            maxCoord = Math.max(maxCoord, Math.abs(p.x), Math.abs(p.y), Math.abs(p.z));
          }
        }
      }
    }

    const passed = inputCheck.status === 'OK' && allFinite && maxCoord > 0;
    results.push({
      id: 'GT-01',
      legacyId: 'MT-01/MT-03',
      testScope: 'ACTIVE_CONFIG',
      name: 'Parametric Domain & Input Validation',
      category: 'Core',
      status: passed ? 'PASSED' : 'FAILED',
      residual: passed ? 0 : inputCheck.errors.length || 1,
      tolerance: 0,
      epistemicTag: 'PROVEN',
      description: 'Validates positive finite domain (R>0, W>0, scales>0) and bounded evaluation over [0, 2pi] x [-1, 1].',
      details: inputCheck.errors.length > 0 ? inputCheck.errors.join(' ') : undefined,
    });
  }

  // GT-02: Surface Regularity (Jacobian non-vanishing across sampling grid)
  {
    const inputOk = validateInputs(params).status === 'OK';
    if (!inputOk) {
      results.push({
        id: 'GT-02',
        legacyId: 'MT-02',
        testScope: 'ACTIVE_CONFIG',
        name: 'Surface Regularity (Jacobian > eps)',
        category: 'Core',
        status: 'FAILED',
        residual: 1,
        tolerance: 0,
        epistemicTag: 'PROVEN',
        description: 'Cannot verify regularity on invalid input domain.',
      });
    } else {
      const regThreshold = 1e-14 * L_char * L_char;
      let minJ = Infinity;
      const nu = 48;
      const nv = 12;
      for (let i = 0; i < nu; i++) {
        const u = (i / nu) * 2 * Math.PI;
        for (let j = 0; j <= nv; j++) {
          const v = -1 + (j / nv) * 2;
          const m = computeLocalMetrics(u, v, params);
          if (m.jacobian < minJ) minJ = m.jacobian;
        }
      }
      const shortfall = Math.max(0, regThreshold - minJ);
      const passed = Number.isFinite(minJ) && minJ > regThreshold;
      results.push({
        id: 'GT-02',
        legacyId: 'MT-02',
        testScope: 'ACTIVE_CONFIG',
        name: 'Surface Regularity (Jacobian > eps)',
        category: 'Core',
        status: passed ? 'PASSED' : 'FAILED',
        residual: shortfall,
        tolerance: regThreshold,
        epistemicTag: 'PROVEN',
        description: `Verifies min ||r_u x r_v||_2 (${minJ.toExponential(3)}) exceeds scale-invariant threshold.`,
      });
    }
  }

  // GT-03: Analytical Derivatives vs Independent Central Finite Differences
  {
    const inputOk = validateInputs(params).status === 'OK';
    if (!inputOk) {
      results.push({
        id: 'GT-03',
        legacyId: 'MT-02/MT-04',
        testScope: 'ACTIVE_CONFIG',
        name: 'Analytical Derivatives vs Central FD',
        category: 'Numerical',
        status: 'FAILED',
        residual: null,
        tolerance: 1e-6,
        epistemicTag: 'VERIFIED-NUM',
        description: 'Skipped due to invalid domain parameters.',
      });
    } else {
      const h1 = 1e-6;
      const h2 = 1e-4;
      let maxRelErr = 0;

      const testPts: Array<[number, number]> = [
        [0.3, -0.7],
        [Math.PI * 0.5, 0.0],
        [Math.PI * 1.15, 0.6],
        [Math.PI * 1.85, -0.35],
      ];

      for (const [u, v] of testPts) {
        const ana = evaluateMobiusDerivatives(u, v, params);

        const puP = evaluateMobiusPosition(u + h1, v, params);
        const puM = evaluateMobiusPosition(u - h1, v, params);
        const ruFD = {
          x: (puP.x - puM.x) / (2 * h1),
          y: (puP.y - puM.y) / (2 * h1),
          z: (puP.z - puM.z) / (2 * h1),
        };

        const pvP = evaluateMobiusPosition(u, v + h1, params);
        const pvM = evaluateMobiusPosition(u, v - h1, params);
        const rvFD = {
          x: (pvP.x - pvM.x) / (2 * h1),
          y: (pvP.y - pvM.y) / (2 * h1),
          z: (pvP.z - pvM.z) / (2 * h1),
        };

        const puP2 = evaluateMobiusPosition(u + h2, v, params);
        const puM2 = evaluateMobiusPosition(u - h2, v, params);
        const ruuFD = {
          x: (puP2.x - 2 * ana.p0.x + puM2.x) / (h2 * h2),
          y: (puP2.y - 2 * ana.p0.y + puM2.y) / (h2 * h2),
          z: (puP2.z - 2 * ana.p0.z + puM2.z) / (h2 * h2),
        };

        const puvPP = evaluateMobiusPosition(u + h2, v + h2, params);
        const puvPM = evaluateMobiusPosition(u + h2, v - h2, params);
        const puvMP = evaluateMobiusPosition(u - h2, v + h2, params);
        const puvMM = evaluateMobiusPosition(u - h2, v - h2, params);
        const ruvFD = {
          x: (puvPP.x - puvPM.x - puvMP.x + puvMM.x) / (4 * h2 * h2),
          y: (puvPP.y - puvPM.y - puvMP.y + puvMM.y) / (4 * h2 * h2),
          z: (puvPP.z - puvPM.z - puvMP.z + puvMM.z) / (4 * h2 * h2),
        };

        const pvP2 = evaluateMobiusPosition(u, v + h2, params);
        const pvM2 = evaluateMobiusPosition(u, v - h2, params);
        const rvvFD = {
          x: (pvP2.x - 2 * ana.p0.x + pvM2.x) / (h2 * h2),
          y: (pvP2.y - 2 * ana.p0.y + pvM2.y) / (h2 * h2),
          z: (pvP2.z - 2 * ana.p0.z + pvM2.z) / (h2 * h2),
        };

        const pairs: Array<[typeof ana.ru, typeof ruFD]> = [
          [ana.ru, ruFD],
          [ana.rv, rvFD],
          [ana.ruu, ruuFD],
          [ana.ruv, ruvFD],
          [ana.rvv, rvvFD],
        ];
        for (const [aVec, fVec] of pairs) {
          const diff = Math.hypot(aVec.x - fVec.x, aVec.y - fVec.y, aVec.z - fVec.z);
          const rel = diff / L_char;
          if (rel > maxRelErr) maxRelErr = rel;
        }
      }

      const tol = 1e-6;
      results.push({
        id: 'GT-03',
        legacyId: 'MT-02/MT-04',
        testScope: 'ACTIVE_CONFIG',
        name: 'Analytical Derivatives vs Central FD',
        category: 'Numerical',
        status: maxRelErr <= tol ? 'PASSED' : 'FAILED',
        residual: maxRelErr,
        tolerance: tol,
        epistemicTag: 'VERIFIED-NUM',
        description: 'Cross-checks exact analytical r_u, r_v, r_uu, r_uv, r_vv against independent central finite differences.',
      });
    }
  }

  // GT-04: First & Second Fundamental Forms Consistency
  {
    const inputOk = validateInputs(params).status === 'OK';
    if (!inputOk) {
      results.push({
        id: 'GT-04',
        legacyId: 'MT-04',
        testScope: 'ACTIVE_CONFIG',
        name: 'Fundamental Forms & Principal Relations',
        category: 'Core',
        status: 'FAILED',
        residual: null,
        tolerance: 1e-11,
        epistemicTag: 'PROVEN',
        description: 'Skipped due to invalid domain parameters.',
      });
    } else {
      let maxViolation = 0;
      let minD = Infinity;
      const nu = 36;
      const nv = 10;

      for (let i = 0; i < nu; i++) {
        const u = (i / nu) * 2 * Math.PI;
        for (let j = 0; j <= nv; j++) {
          const v = -1 + (j / nv) * 2;
          const m = computeLocalMetrics(u, v, params);
          if (m.D < minD) minD = m.D;
          if (!m.isRegular) {
            maxViolation = Infinity;
            continue;
          }

          const nLenErr = Math.abs(Math.hypot(m.normal.x, m.normal.y, m.normal.z) - 1.0);
          const orthoU = Math.abs(m.normal.x * m.ru.x + m.normal.y * m.ru.y + m.normal.z * m.ru.z) / L_char;
          const orthoV = Math.abs(m.normal.x * m.rv.x + m.normal.y * m.rv.y + m.normal.z * m.rv.z) / L_char;
          const ruledG = Math.abs(m.g);
          const sumK = Math.abs(m.k1 + m.k2 - 2 * m.H);
          const prodK = Math.abs(m.k1 * m.k2 - m.K);

          maxViolation = Math.max(maxViolation, nLenErr, orthoU, orthoV, ruledG, sumK, prodK);
        }
      }

      const tol = 1e-11;
      const passed = minD > 0 && maxViolation <= tol;
      results.push({
        id: 'GT-04',
        legacyId: 'MT-04',
        testScope: 'ACTIVE_CONFIG',
        name: 'Fundamental Forms & Principal Relations',
        category: 'Core',
        status: passed ? 'PASSED' : 'FAILED',
        residual: maxViolation,
        tolerance: tol,
        epistemicTag: 'PROVEN',
        description: 'Checks EG-F^2 > 0, unit normal orthogonality, ruled surface g=0, k1+k2=2H, and k1*k2=K.',
      });
    }
  }

  // GT-05: Reference Surface Area Quadrature (NT-05: R=2, W=0.8 -> A_ref = 10.070029830996873)
  {
    const refParams: MobiusParams = {
      R: 2.0,
      W: 0.8,
      n: 1,
      nu: 120,
      nv: 24,
      scaleX: 1.0,
      scaleY: 1.0,
      scaleZ: 1.0,
      twistOffset: 0.0,
    };
    const area32Ref = computeGaussLegendreArea(refParams, 32);
    const refErr = Math.abs(area32Ref - NT05_REFERENCE_AREA);

    let activeArea32 = NaN;
    let activeConvDiff = 0;
    if (validateInputs(params).status === 'OK') {
      const active16 = computeGaussLegendreArea(params, 16);
      activeArea32 = computeGaussLegendreArea(params, 32);
      activeConvDiff = Math.abs(activeArea32 - active16) / Math.max(1, activeArea32);
    }

    const residual = Math.max(refErr, activeConvDiff);
    const tol = 1e-5;
    results.push({
      id: 'GT-05',
      legacyId: 'NT-05',
      testScope: 'HYBRID',
      name: 'Gauss-Legendre Area Reference (NT-05)',
      category: 'Numerical',
      status: residual <= tol ? 'PASSED' : 'FAILED',
      residual,
      tolerance: tol,
      epistemicTag: 'VERIFIED-NUM',
      description: `Verifies fixed NT-05 benchmark (R=2, W=0.8 -> ${area32Ref.toFixed(9)} vs ${NT05_REFERENCE_AREA}) and active 16→32 GL convergence.`,
      details: Number.isFinite(activeArea32)
        ? `Fixed NT-05 (W=0.8): ${area32Ref.toFixed(6)} • Active config (W=${params.W}): ${activeArea32.toFixed(6)}`
        : undefined,
    });
  }

  // GT-06: Analytical Centerline Curvatures at v = 0 (n = 1 isotropic)
  {
    const isClassicalIsotropic =
      params.n === 1 &&
      params.twistOffset === 0 &&
      Math.abs(params.scaleX - params.scaleY) < 1e-12 &&
      Math.abs(params.scaleY - params.scaleZ) < 1e-12 &&
      validateInputs(params).status === 'OK';

    if (!isClassicalIsotropic) {
      results.push({
        id: 'GT-06',
        legacyId: 'MT-04',
        testScope: 'ACTIVE_CONFIG',
        name: 'Centerline Curvatures K(u,0) & H(u,0)',
        category: 'Core',
        status: 'PENDING',
        residual: null,
        tolerance: 1e-12,
        epistemicTag: 'OPEN-QUESTION',
        description: 'Classical centerline formula K=-1/(4R^2), H=-sin(u/2)/(2R) applies strictly to isotropic n=1 model.',
        details: params.n !== 1 ? 'Experimental n != 1 active.' : 'Anisotropic scaling or twistOffset active.',
      });
    } else {
      const Reff = params.R * params.scaleX;
      const expectedK = -1 / (4 * Reff * Reff);
      let maxErr = 0;

      for (let i = 0; i < 12; i++) {
        const u = (i / 12) * 2 * Math.PI;
        const m = computeLocalMetrics(u, 0, params);
        const expectedH = -Math.sin(u / 2) / (2 * Reff);
        maxErr = Math.max(maxErr, Math.abs(m.K - expectedK), Math.abs(m.H - expectedH));
      }

      const tol = 1e-12;
      results.push({
        id: 'GT-06',
        legacyId: 'MT-04',
        testScope: 'ACTIVE_CONFIG',
        name: 'Centerline Curvatures K(u,0) & H(u,0)',
        category: 'Core',
        status: maxErr <= tol ? 'PASSED' : 'FAILED',
        residual: maxErr,
        tolerance: tol,
        epistemicTag: 'PROVEN',
        description: `Verifies K(u,0) = -1/(4R_eff^2) and H(u,0) = -sin(u/2)/(2R_eff) at v = 0.`,
      });
    }
  }

  // GT-07: Seam Continuity (0, v) ~ (2pi, -v) & State Thresholds
  {
    const inputOk = validateInputs(params).status === 'OK';
    if (!inputOk) {
      results.push({
        id: 'GT-07',
        legacyId: 'MT-01/MT-03',
        testScope: 'HYBRID',
        name: 'Seam Glue Continuity & State Thresholds',
        category: 'Topology',
        status: 'FAILED',
        residual: null,
        tolerance: 1e-13,
        epistemicTag: 'PROVEN',
        description: 'Skipped due to invalid domain parameters.',
      });
    } else {
      let maxSeamRel = 0;
      const samples = 21;
      for (let j = 0; j < samples; j++) {
        const v = -1 + (2 * j) / (samples - 1);
        const p0 = evaluateMobiusPosition(0, v, params);
        const p2pi = evaluateMobiusPosition(2 * Math.PI, -v, params);
        const relDist = Math.hypot(p0.x - p2pi.x, p0.y - p2pi.y, p0.z - p2pi.z) / L_char;
        if (relDist > maxSeamRel) maxSeamRel = relDist;
      }

      // Check SELF_CONTACT analytical identity r(0, -1) == r(pi, 0) at W = 4R (when n=1, twistOffset=0)
      let selfContactErr = 0;
      if (params.n === 1 && params.twistOffset === 0) {
        const contactParams: MobiusParams = { ...params, W: 4 * params.R };
        const a = evaluateMobiusPosition(0, -1, contactParams);
        const b = evaluateMobiusPosition(Math.PI, 0, contactParams);
        selfContactErr = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / L_char;
        const stCheck = classifyGeometryState(contactParams);
        if (stCheck !== 'SELF_CONTACT') {
          selfContactErr = Math.max(selfContactErr, 1);
        }
      }

      const residual = Math.max(maxSeamRel, selfContactErr);
      const tol = 1e-13;
      results.push({
        id: 'GT-07',
        legacyId: 'MT-01/MT-03',
        testScope: 'HYBRID',
        name: 'Seam Glue Continuity & State Thresholds',
        category: 'Topology',
        status: residual <= tol ? 'PASSED' : 'FAILED',
        residual,
        tolerance: tol,
        epistemicTag: 'PROVEN',
        description: 'Verifies ||r(0, v) - r(2pi, -v)||_2 across v in [-1, 1] and W=4R self-contact identity.',
      });
    }
  }

  // GT-08: Topological Invariants (MESH-03 Basic: Mobius vs Control Cylinder)
  {
    const gridCheck = validateGridParams(params);
    if (gridCheck.status !== 'OK') {
      results.push({
        id: 'GT-08',
        legacyId: 'NT-01a/b',
        testScope: 'ACTIVE_CONFIG',
        name: 'Quotient Topology & Non-Orientability',
        category: 'Topology',
        status: 'FAILED',
        residual: 1,
        tolerance: 0,
        epistemicTag: 'PROVEN',
        description: `Invalid grid parameters: ${gridCheck.errors.join(' ')}`,
      });
    } else {
      const mobMesh = buildQuotientMesh(params.nu, params.nv, 'mobius');
      const mobTopo = inspectMeshTopology(mobMesh.vertexCount, mobMesh.faces);

      const cylMesh = buildQuotientMesh(24, 6, 'cylinder');
      const cylTopo = inspectMeshTopology(cylMesh.vertexCount, cylMesh.faces);

      const mobOk =
        mobTopo.meshValidation === 'OK' &&
        mobTopo.topologyConformance === 'CONFORMS_MOBIUS' &&
        mobTopo.signature.c === 1 &&
        mobTopo.signature.chi === 0 &&
        mobTopo.signature.beta1 === 1 &&
        mobTopo.signature.b === 1 &&
        mobTopo.signature.omega === 1;

      const cylOk =
        cylTopo.meshValidation === 'OK' &&
        cylTopo.topologyConformance === 'CYLINDER_TOPOLOGY' &&
        cylTopo.signature.c === 1 &&
        cylTopo.signature.chi === 0 &&
        cylTopo.signature.beta1 === 1 &&
        cylTopo.signature.b === 2 &&
        cylTopo.signature.omega === 0;

      const passed = mobOk && cylOk;
      results.push({
        id: 'GT-08',
        legacyId: 'NT-01a/b',
        testScope: 'ACTIVE_CONFIG',
        name: 'Quotient Topology & Non-Orientability',
        category: 'Topology',
        status: passed ? 'PASSED' : 'FAILED',
        residual: passed ? 0 : 1,
        tolerance: 0,
        epistemicTag: 'PROVEN',
        description: `Verifies vertex stars, c=1, chi=0, beta1=1, b=1, omega=1 (Mobius) vs control cylinder b=2, omega=0.`,
      });
    }
  }

  // GT-09: Inverse Map Solver (3D -> 2D), Non-Exhaustive Preimage Status & 9-Param ConfigurationId Injectivity
  {
    const inputOk = validateInputs(params).status === 'OK';
    if (!inputOk) {
      results.push({
        id: 'GT-09',
        legacyId: 'NT-04/IT-05',
        testScope: 'ACTIVE_CONFIG',
        name: 'Inverse Map & 9-Param Identity Integrity',
        category: 'Integration',
        status: 'FAILED',
        residual: null,
        tolerance: 1e-11,
        epistemicTag: 'VERIFIED-NUM',
        description: 'Skipped due to invalid domain parameters.',
      });
    } else {
      // Round-trip test including seam wrap near u = 2pi
      const targets: Array<{ exact: [number, number]; seed: [number, number] }> = [
        { exact: [1.1, 0.45], seed: [1.22, 0.35] },
        { exact: [2 * Math.PI - 0.04, 0.6], seed: [0.05, -0.52] }, // forces antiperiodic seam wrap!
      ];

      let maxInvRelErr = 0;
      let allConverged = true;

      for (const t of targets) {
        const target3D = evaluateMobiusPosition(t.exact[0], t.exact[1], params);
        const solved = solveLocalInverseMap(target3D, { u: t.seed[0], v: t.seed[1] }, params, 25);
        if (!solved.converged) allConverged = false;
        const relErr = solved.residual / L_char;
        if (relErr > maxInvRelErr) maxInvRelErr = relErr;
      }

      // Heuristic preimage search must NEVER claim exhaustive proof
      const farPoint = { x: 100 * L_char, y: 100 * L_char, z: 100 * L_char };
      const emptySearch = findPreimageSet(farPoint, params, 6, 3);
      const inverseHonest =
        emptySearch.isExhaustiveProof === false && emptySearch.status === 'NO_CANDIDATE_FOUND';

      // Verify SemanticId invariance across R, W, nu, nv
      const baseSem = buildSemanticId(params);
      const changedSem = buildSemanticId({
        ...params,
        R: params.R + 0.5,
        W: params.W + 0.25,
        nu: params.nu + 10,
        nv: params.nv + 2,
      });
      const semInvariant = baseSem === changedSem;

      // Verify strict ConfigurationId injectivity across ALL 9 parameters + near-epsilon floats
      const baseCfg = buildConfigurationId(params);
      const tinyDeltaR = params.R + Number.EPSILON * params.R * 2;
      const changedCfgFields = [
        buildConfigurationId({ ...params, R: tinyDeltaR }),
        buildConfigurationId({ ...params, W: params.W + 1e-15 }),
        buildConfigurationId({ ...params, n: params.n + 2 }),
        buildConfigurationId({ ...params, nu: params.nu + 1 }),
        buildConfigurationId({ ...params, nv: params.nv + 2 }),
        buildConfigurationId({ ...params, scaleX: params.scaleX + 1e-15 }),
        buildConfigurationId({ ...params, scaleY: params.scaleY + 1e-15 }),
        buildConfigurationId({ ...params, scaleZ: params.scaleZ + 1e-15 }),
        buildConfigurationId({ ...params, twistOffset: params.twistOffset + 1e-15 }),
      ];
      const cfgInjective =
        changedCfgFields.every((id) => id !== baseCfg) &&
        buildConfigurationId({ ...params }) === baseCfg;

      const tol = 1e-11;
      const passed =
        allConverged && maxInvRelErr <= tol && inverseHonest && semInvariant && cfgInjective;
      results.push({
        id: 'GT-09',
        legacyId: 'NT-04/IT-05',
        testScope: 'ACTIVE_CONFIG',
        name: 'Inverse Map & 9-Param Identity Integrity',
        category: 'Integration',
        status: passed ? 'PASSED' : 'FAILED',
        residual: passed ? maxInvRelErr : Math.max(maxInvRelErr, 1),
        tolerance: tol,
        epistemicTag: 'VERIFIED-NUM',
        description:
          'Verifies Newton-Gauss 3D->2D seam wrap, non-exhaustive preimage marker, and IEEE-754 injectivity across all 9 parameters.',
      });
    }
  }

  // GT-10: Bending Energy Gauss-Legendre Convergence (Orders 16 -> 32 -> 64)
  {
    const inputOk = validateInputs(params).status === 'OK';
    if (!inputOk) {
      results.push({
        id: 'GT-10',
        legacyId: 'CALC-01b',
        testScope: 'ACTIVE_CONFIG',
        name: 'Bending Energy GL Quadrature Convergence',
        category: 'Numerical',
        status: 'FAILED',
        residual: null,
        tolerance: 1e-8,
        epistemicTag: 'OPEN-QUESTION',
        description: 'Skipped due to invalid domain parameters.',
      });
    } else {
      const energy = computeGaussLegendreBendingEnergy(params, 1e-8);
      const passed = energy.isRegular && energy.converged;
      results.push({
        id: 'GT-10',
        legacyId: 'CALC-01b',
        testScope: 'ACTIVE_CONFIG',
        name: 'Bending Energy GL Quadrature Convergence',
        category: 'Numerical',
        status: passed ? 'PASSED' : 'FAILED',
        residual: Number.isFinite(energy.diff32to64) ? energy.diff32to64 : null,
        tolerance: 1e-8,
        epistemicTag: energy.epistemicTag,
        description: `Verifies E_bend = ∫(k1^2+k2^2)J du dv convergence across 16×16 (${energy.order16.toFixed(5)}), 32×32 (${energy.order32.toFixed(5)}), and 64×64 (${energy.order64.toFixed(5)}).`,
        details: energy.diagnosticError,
      });
    }
  }

  // GT-11: Experimental Twist Isolation & Disconnected Topology Guard
  {
    const inputOk = validateInputs(params).status === 'OK';
    if (!inputOk) {
      results.push({
        id: 'GT-11',
        legacyId: 'R1.2-GUARD',
        testScope: 'STAND_INVARIANT',
        name: 'Twist Isolation, NOT_EVALUATED & Disconnected β₁ Guard',
        category: 'Topology',
        status: 'FAILED',
        residual: 1,
        tolerance: 0,
        epistemicTag: 'PROVEN',
        description: 'Skipped due to invalid domain parameters.',
      });
    } else {
      const twistedState = classifyGeometryState({ ...params, n: 1, twistOffset: 0.25 }, false);
      const twistIsolated = twistedState === 'UNCLASSIFIED_EXPERIMENTAL';

      const invalidState = buildCanonicalState({ ...params, W: -1 });
      const orthogonalNull =
        invalidState.inputValidation === 'INVALID_DOMAIN' &&
        invalidState.geometryState === 'NOT_EVALUATED' &&
        invalidState.numericalCondition === 'NOT_EVALUATED';

      // Build disconnected 2-component complex (two disjoint triangles with boundary -> c=2, b=2)
      const disconnectedTopo = inspectMeshTopology(6, [
        [0, 1, 2],
        [3, 4, 5],
      ]);
      const disconnectedGuardOk =
        disconnectedTopo.signature.c === 2 &&
        disconnectedTopo.signature.beta1 === null &&
        disconnectedTopo.signature.beta1Status === 'PENDING' &&
        disconnectedTopo.topologyConformance === 'NON_CONFORMING';

      const passed = twistIsolated && orthogonalNull && disconnectedGuardOk;
      results.push({
        id: 'GT-11',
        legacyId: 'R1.2-GUARD',
        testScope: 'STAND_INVARIANT',
        name: 'Twist Isolation, NOT_EVALUATED & Disconnected β₁ Guard',
        category: 'Topology',
        status: passed ? 'PASSED' : 'FAILED',
        residual: passed ? 0 : 1,
        tolerance: 0,
        epistemicTag: 'PROVEN',
        description:
          'Verifies twistOffset!=0 yields UNCLASSIFIED_EXPERIMENTAL, INVALID_DOMAIN yields NOT_EVALUATED, and c!=1 leaves beta1 PENDING.',
      });
    }
  }

  // GT-12: Frame Holonomy, Levi-Civita Parallel Transport & 720-Degree Two-Turn Test (R2.1 A1)
  {
    const inputOk = validateInputs(params).status === 'OK';
    if (!inputOk) {
      results.push({
        id: 'GT-12',
        legacyId: 'R2.1-A1',
        testScope: 'ACTIVE_CONFIG',
        name: 'Frame Holonomy, Parallel Transport & 720° Test',
        category: 'Topology',
        status: 'FAILED',
        residual: 1,
        tolerance: 1e-9,
        epistemicTag: 'OPEN-QUESTION',
        description: 'Skipped due to invalid domain parameters.',
      });
    } else {
      const hol = analyzeMobiusHolonomy(params);
      const flaredCyl = evaluateCurveHolonomy(
        createFlaredCylinderSurfaceEvaluator(params.R, params.W, 0.35),
        0.5,
        '2pi',
        512
      );

      // Verify curvature rotation is distinguished from non-orientability:
      // Flared orientable cylinder has det(H) = +1 EVEN WITH non-zero intrinsic rotation angle.
      const flaredOrientableDistinguished =
        flaredCyl.epistemicTag === 'VERIFIED-NUM' &&
        flaredCyl.holonomyDeterminant === 1 &&
        Math.abs(flaredCyl.intrinsicTransportAngleRad) > 1e-3;

      const tol = 1e-9;
      const residual = hol.isRegular
        ? Math.max(
            Math.abs(hol.centerline2Pi.seamNormalDot + 1),
            Math.abs(hol.centerline2Pi.continuousNormalDot + 1),
            Math.abs(hol.centerline4Pi.continuousNormalDot - 1),
            hol.centerline4Pi.identityRestorationResidual,
            Math.abs(hol.controlCylinder2Pi.seamNormalDot - 1)
          )
        : Infinity;

      const passed =
        hol.passesTwoTurnNonOrientability &&
        flaredOrientableDistinguished &&
        Number.isFinite(residual) &&
        residual <= tol;

      results.push({
        id: 'GT-12',
        legacyId: 'R2.1-A1',
        testScope: 'ACTIVE_CONFIG',
        name: 'Frame Holonomy, Parallel Transport & 720° Test',
        category: 'Topology',
        status: !hol.isRegular ? 'PENDING' : passed ? 'PASSED' : 'FAILED',
        residual: Number.isFinite(residual) ? residual : null,
        tolerance: tol,
        epistemicTag: hol.isRegular ? 'VERIFIED-NUM' : 'OPEN-QUESTION',
        description:
          'Distinguishes 2π normal flip & det(H)=-1 from 4π (720°) identity restoration (det=+1) and orientable curvature transport rotation.',
        details: hol.isRegular
          ? `2π det=${hol.centerline2Pi.holonomyDeterminant}, 4π ||H-I||=${hol.centerline4Pi.identityRestorationResidual.toExponential(2)}, offset 4π Δθ=${hol.offset4Pi.intrinsicTransportAngleRad.toFixed(4)} rad, flared cyl det=${flaredCyl.holonomyDeterminant} (Δθ=${flaredCyl.intrinsicTransportAngleRad.toFixed(3)} rad)`
          : hol.diagnosticError,
      });
    }
  }

  // GT-13: Independent Discrete Mesh Geometry, Gauss-Bonnet & Mismatch Cross-Verification (R2.1 B1)
  {
    const inputOk = validateInputs(params).status === 'OK';
    const gridOk = validateGridParams(params).status === 'OK';
    if (!inputOk || !gridOk) {
      results.push({
        id: 'GT-13',
        legacyId: 'R2.1-B1',
        testScope: 'ACTIVE_CONFIG',
        name: 'Independent Discrete Geometry & Mismatch Cross-Check',
        category: 'Numerical',
        status: 'FAILED',
        residual: 1,
        tolerance: 1e-10,
        epistemicTag: 'OPEN-QUESTION',
        description: 'Skipped due to invalid domain or discrete grid parameters.',
      });
    } else {
      const quadArea = computeGaussLegendreArea(params, 32);
      const bundleActive = crossVerifyDiscreteVsAnalytical(params, quadArea);

      // Compare against a coarser half-grid (or finer double-grid if small) to verify mesh convergence
      const useCoarserRef = params.nu >= 32 && params.nv >= 8;
      const refNu = useCoarserRef
        ? Math.max(16, Math.floor(params.nu / 2))
        : params.nu * 2;
      const rawHalfNv = Math.max(4, Math.floor(params.nv / 2));
      const refNv = useCoarserRef
        ? rawHalfNv % 2 === 0
          ? rawHalfNv
          : rawHalfNv + 1
        : params.nv * 2;
      const bundleRef = crossVerifyDiscreteVsAnalytical(
        { ...params, nu: refNu, nv: refNv },
        quadArea
      );

      const fineErrK = useCoarserRef
        ? bundleActive.comparison.l2ErrorK
        : bundleRef.comparison.l2ErrorK;
      const coarseErrK = useCoarserRef
        ? bundleRef.comparison.l2ErrorK
        : bundleActive.comparison.l2ErrorK;
      const fineErrH = useCoarserRef
        ? bundleActive.comparison.l2ErrorAbsH
        : bundleRef.comparison.l2ErrorAbsH;
      const coarseErrH = useCoarserRef
        ? bundleRef.comparison.l2ErrorAbsH
        : bundleActive.comparison.l2ErrorAbsH;

      const decayRatioK = fineErrK > 0 ? coarseErrK / fineErrK : Infinity;
      const decayRatioH = fineErrH > 0 ? coarseErrH / fineErrH : Infinity;

      const gbTol = 1e-10;
      const gbRes = bundleActive.discrete.gaussBonnetResidual;
      const mismatchMean = bundleActive.comparison.meanVectorMismatch;
      const areaDiff = bundleActive.comparison.areaRelativeDiff;

      const passed =
        bundleActive.discrete.isValid &&
        bundleActive.comparison.epistemicTag === 'VERIFIED-NUM' &&
        gbRes <= gbTol &&
        areaDiff <= Math.max(5e-3, 15 / (params.nu * params.nv)) &&
        mismatchMean <= 0.05 &&
        decayRatioK > 2.0 &&
        decayRatioH > 2.0;

      results.push({
        id: 'GT-13',
        legacyId: 'R2.1-B1',
        testScope: 'ACTIVE_CONFIG',
        name: 'Independent Discrete Geometry & Mismatch Cross-Check',
        category: 'Numerical',
        status: passed ? 'PASSED' : 'FAILED',
        residual: Number.isFinite(gbRes) ? gbRes : null,
        tolerance: gbTol,
        epistemicTag: bundleActive.comparison.epistemicTag,
        description:
          'Checks independent discrete K (angle defect), |H| (cotangent normal), Gauss-Bonnet sum = 2πχ, Mismatch M_dist, and refinement convergence.',
        details: `GB res=${gbRes.toExponential(2)}, L2(K)=${bundleActive.comparison.l2ErrorK.toExponential(2)} (decay ${decayRatioK.toFixed(2)}×), L2(|H|)=${bundleActive.comparison.l2ErrorAbsH.toExponential(2)} (decay ${decayRatioH.toFixed(2)}×), mean M_dist=${mismatchMean.toExponential(2)}`,
      });
    }
  }

  // GT-14: Surface Area Agreement & O(h^2) Convergence (Discrete B1 vs Gauss-Legendre vs 2D Simpson)
  {
    const inputOk = validateInputs(params).status === 'OK';
    const gridOk = validateGridParams(params).status === 'OK';
    if (!inputOk || !gridOk) {
      results.push({
        id: 'GT-14',
        legacyId: 'R2.1-B1-AREA',
        testScope: 'ACTIVE_CONFIG',
        name: 'Surface Area Cross-Check (Discrete vs GL vs Simpson)',
        category: 'Numerical',
        status: 'FAILED',
        residual: 1,
        tolerance: 5e-3,
        epistemicTag: 'OPEN-QUESTION',
        description: 'Skipped due to invalid domain or discrete grid parameters.',
      });
    } else {
      const areaGL = computeGaussLegendreArea(params, 32);
      const simpNu = Math.max(128, params.nu % 2 === 0 ? params.nu : params.nu + 1);
      const simpNv = Math.max(32, params.nv % 2 === 0 ? params.nv : params.nv + 1);
      const areaSimpson = computeSimpsonArea(params, simpNu, simpNv);
      const glVsSimpsonRel =
        Number.isFinite(areaGL) && areaGL > 0 && Number.isFinite(areaSimpson)
          ? Math.abs(areaGL - areaSimpson) / areaGL
          : Infinity;

      const bundleActive = crossVerifyDiscreteVsAnalytical(params, areaGL);
      const useCoarserRef = params.nu >= 32 && params.nv >= 8;
      const refNu = useCoarserRef ? Math.max(16, Math.floor(params.nu / 2)) : params.nu * 2;
      const rawHalfNv = Math.max(4, Math.floor(params.nv / 2));
      const refNv = useCoarserRef
        ? rawHalfNv % 2 === 0
          ? rawHalfNv
          : rawHalfNv + 1
        : params.nv * 2;
      const bundleRef = crossVerifyDiscreteVsAnalytical(
        { ...params, nu: refNu, nv: refNv },
        areaGL
      );

      const fineAreaErr = useCoarserRef
        ? bundleActive.comparison.areaRelativeDiff
        : bundleRef.comparison.areaRelativeDiff;
      const coarseAreaErr = useCoarserRef
        ? bundleRef.comparison.areaRelativeDiff
        : bundleActive.comparison.areaRelativeDiff;
      const decayRatioArea = fineAreaErr > 0 ? coarseAreaErr / fineAreaErr : Infinity;

      const areaTol = Math.max(5e-3, 15 / (params.nu * params.nv));
      const areaDiff = bundleActive.comparison.areaRelativeDiff;
      const passed =
        bundleActive.discrete.isValid &&
        Number.isFinite(areaGL) &&
        Number.isFinite(areaSimpson) &&
        glVsSimpsonRel <= 1e-5 &&
        Number.isFinite(areaDiff) &&
        areaDiff <= areaTol &&
        decayRatioArea > 3.5;

      results.push({
        id: 'GT-14',
        legacyId: 'R2.1-B1-AREA',
        testScope: 'ACTIVE_CONFIG',
        name: 'Surface Area Cross-Check (Discrete vs GL vs Simpson)',
        category: 'Numerical',
        status: passed ? 'PASSED' : 'FAILED',
        residual: Number.isFinite(areaDiff) ? areaDiff : null,
        tolerance: areaTol,
        epistemicTag: passed ? 'VERIFIED-NUM' : 'OPEN-QUESTION',
        description:
          'Verifies active discrete mesh area (Σ A_T) matches 32×32 Gauss-Legendre and independent 2D Simpson quadrature with O(h²) refinement decay (~4×).',
        details: `Disc=${bundleActive.discrete.totalDiscreteArea.toFixed(6)}, GL=${areaGL.toFixed(6)}, Simpson=${areaSimpson.toFixed(6)} (|GL-Simp|/GL=${glVsSimpsonRel.toExponential(2)}), O(h²) decay=${decayRatioArea.toFixed(2)}×`,
      });
    }
  }

  return results;
}
