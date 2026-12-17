/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { GeometryState, MobiusParams } from '../types';
import {
  classifyGeometryState,
  evaluateMobiusPosition,
  getCharacteristicLength,
  validateInputs,
} from '../math/mobius';
import type { GrvlCheckResult } from './types';

interface ThresholdCase {
  label: string;
  ratio: number;
  expectedState: GeometryState;
}

const CANONICAL_THRESHOLD_CASES: ThresholdCase[] = [
  { label: 'W/R = 1.0 (strictly embedded)', ratio: 1.0, expectedState: 'VALID' },
  { label: 'W/R = 1.999 (below axis touch)', ratio: 1.999, expectedState: 'VALID' },
  { label: 'W/R = 2.0 (axis touch threshold)', ratio: 2.0, expectedState: 'AXIS_TOUCH' },
  { label: 'W/R = 2.001 (above axis touch)', ratio: 2.001, expectedState: 'AXIS_CROSSED_EMBEDDED' },
  { label: 'W/R = 3.0 (axis crossed embedded)', ratio: 3.0, expectedState: 'AXIS_CROSSED_EMBEDDED' },
  { label: 'W/R = 3.999 (below self-contact)', ratio: 3.999, expectedState: 'AXIS_CROSSED_EMBEDDED' },
  { label: 'W/R = 4.0 (self-contact threshold)', ratio: 4.0, expectedState: 'SELF_CONTACT' },
  { label: 'W/R = 4.001 (above self-contact)', ratio: 4.001, expectedState: 'SELF_INTERSECTING' },
  { label: 'W/R = 5.0 (self-intersecting)', ratio: 5.0, expectedState: 'SELF_INTERSECTING' },
];

/**
 * Group 4: Critical State Validation (GRVL-CS-01 .. GRVL-CS-04)
 *
 * Validates the classical R2.1 parametric regime thresholds W/R = 2 and W/R = 4
 * strictly within their proven domain (n = 1, twistOffset = 0), verifies explicit
 * isolation of experimental parameters (n != 1 or twistOffset != 0), and honestly
 * marks unproven experimental thresholds and general 3D self-intersection detection as PENDING.
 */
export function runCriticalStateValidationChecks(params: MobiusParams): GrvlCheckResult[] {
  const results: GrvlCheckResult[] = [];
  const inputOk = validateInputs(params).status === 'OK';
  const baseR = inputOk ? params.R : 2.0;

  const canonicalBase: MobiusParams = {
    R: baseR,
    W: baseR,
    n: 1,
    nu: inputOk ? params.nu : 120,
    nv: inputOk ? params.nv : 24,
    scaleX: inputOk ? params.scaleX : 1.0,
    scaleY: inputOk ? params.scaleY : 1.0,
    scaleZ: inputOk ? params.scaleZ : 1.0,
    twistOffset: 0.0,
  };

  // GRVL-CS-01: Classical 5-state parametric regime transitions at W/R = 2 and W/R = 4 (strictly n=1, twistOffset=0)
  {
    const mismatches: string[] = [];
    for (const tc of CANONICAL_THRESHOLD_CASES) {
      const testParams: MobiusParams = { ...canonicalBase, W: tc.ratio * canonicalBase.R };
      const observed = classifyGeometryState(testParams, false);
      if (observed !== tc.expectedState) {
        mismatches.push(`${tc.label}: expected ${tc.expectedState}, got ${observed}`);
      }
    }

    const cs01Pass = mismatches.length === 0;
    results.push({
      checkId: 'GRVL-CS-01',
      group: 'CRITICAL_STATE_VALIDATION',
      title: 'Canonical Regime Transitions at W/R = 2 and W/R = 4 (n=1, twistOffset=0)',
      inputParams: {
        baseR: canonicalBase.R,
        n: 1,
        twistOffset: 0,
        ratiosTested: CANONICAL_THRESHOLD_CASES.map((c) => c.ratio),
      },
      computationMethod:
        'mobius.classifyGeometryState evaluated across 9 bracketing W/R ratios around thresholds 2 and 4',
      expected:
        'Exact transitions: VALID -> AXIS_TOUCH (W/R=2) -> AXIS_CROSSED_EMBEDDED -> SELF_CONTACT (W/R=4) -> SELF_INTERSECTING',
      actual: cs01Pass
        ? `All ${CANONICAL_THRESHOLD_CASES.length}/${CANONICAL_THRESHOLD_CASES.length} canonical regime transitions matched`
        : `Mismatches (${mismatches.length}): ${mismatches.join('; ')}`,
      residual: mismatches.length,
      tolerance: 0,
      status: cs01Pass ? 'PASS' : 'FAIL',
      epistemicStatus: cs01Pass ? 'PROVEN' : 'ENGINEERING-CHECK',
      evidenceCategory: 'MATHEMATICALLY_PROVEN',
      methodOrigin: {
        sourceModules: ['src/math/mobius.ts'],
        sourceSymbols: ['classifyGeometryState'],
        representationOrigins: ['ANALYTICAL'],
        referenceModules: [],
        referenceSymbols: [],
        sharedDependencies: ['MobiusParams', 'CRITICAL_RATIO_TOLERANCE'],
        isSelfConsistentOnly: true,
      },
      independenceLevel: 'NONE_SELF_CONSISTENCY',
      isIndependentConfirmation: false,
      domainOfValidity:
        'STRICTLY canonical R2.1 parameterization with n=1 and twistOffset=0. This parametric ratio classifier is NOT a general 3D self-intersection detector.',
      notes: [
        'Verifies only the known analytical regime thresholds W/R = 2 and W/R = 4 for n=1, twistOffset=0.',
        'Does NOT claim general collision or mesh self-intersection detection.',
      ],
    });
  }

  // GRVL-CS-02: Geometric Witness Verification at W = 2R (Axis Touch) and W = 4R (Self-Contact)
  {
    const L_char = getCharacteristicLength({ ...canonicalBase, W: 4 * canonicalBase.R });
    const tol = 1e-13;

    // Witness 1: At W = 2R, r(0, -1) touches the z-axis at (0, 0, 0)
    const axisTouchParams: MobiusParams = { ...canonicalBase, W: 2 * canonicalBase.R };
    const axisPt = evaluateMobiusPosition(0, -1, axisTouchParams);
    const axisDistRel = Math.hypot(axisPt.x, axisPt.y, axisPt.z) / L_char;

    // Witness 2: At W = 4R, distinct quotient points (u=0, v=-1) and (u=pi, v=0) coincide in R^3
    const selfContactParams: MobiusParams = { ...canonicalBase, W: 4 * canonicalBase.R };
    const pA = evaluateMobiusPosition(0, -1, selfContactParams);
    const pB = evaluateMobiusPosition(Math.PI, 0, selfContactParams);
    const contactDistRel = Math.hypot(pA.x - pB.x, pA.y - pB.y, pA.z - pB.z) / L_char;

    // Witness 3: For W = 3R (AXIS_CROSSED_EMBEDDED), (0, -1) and (pi, 0) remain strictly separated
    const embeddedParams: MobiusParams = { ...canonicalBase, W: 3 * canonicalBase.R };
    const eA = evaluateMobiusPosition(0, -1, embeddedParams);
    const eB = evaluateMobiusPosition(Math.PI, 0, embeddedParams);
    const embeddedSepRel = Math.hypot(eA.x - eB.x, eA.y - eB.y, eA.z - eB.z) / L_char;

    const maxWitnessResidual = Math.max(axisDistRel, contactDistRel);
    const cs02Pass =
      Number.isFinite(maxWitnessResidual) &&
      maxWitnessResidual <= tol &&
      embeddedSepRel > 1e-3;

    results.push({
      checkId: 'GRVL-CS-02',
      group: 'CRITICAL_STATE_VALIDATION',
      title: 'Geometric Witnesses at W/R = 2 (Axis Touch) and W/R = 4 (Self-Contact)',
      inputParams: { baseR: canonicalBase.R, n: 1, twistOffset: 0 },
      computationMethod:
        'Direct evaluation of mobius.evaluateMobiusPosition at witness points (0,-1) for W=2R and (0,-1) vs (pi,0) for W=4R',
      expected: `||r(0,-1)||/L <= ${tol.toExponential(1)} at W=2R; ||r(0,-1)-r(pi,0)||/L <= ${tol.toExponential(1)} at W=4R; separated at W=3R`,
      actual: `axisDistRel=${axisDistRel.toExponential(2)}, contactDistRel=${contactDistRel.toExponential(2)}, sepAt3R=${embeddedSepRel.toExponential(3)}`,
      residual: maxWitnessResidual,
      tolerance: tol,
      status: cs02Pass ? 'PASS' : 'FAIL',
      epistemicStatus: cs02Pass ? 'PROVEN' : 'ENGINEERING-CHECK',
      evidenceCategory: 'MATHEMATICALLY_PROVEN',
      methodOrigin: {
        sourceModules: ['src/math/mobius.ts'],
        sourceSymbols: ['evaluateMobiusPosition'],
        representationOrigins: ['ANALYTICAL'],
        referenceModules: ['src/math/mobius.ts'],
        referenceSymbols: ['classifyGeometryState'],
        sharedDependencies: ['MobiusParams', 'src/math/mobius.ts'],
        isSelfConsistentOnly: true,
      },
      independenceLevel: 'NONE_SELF_CONSISTENCY',
      isIndependentConfirmation: false,
      domainOfValidity:
        'Strictly canonical n=1, twistOffset=0 witness points. Confirms parametric thresholds match actual coordinate collisions in R^3.',
      notes: [
        'Confirms the symbolic thresholds W=2R and W=4R correspond to real coordinate events in evaluateMobiusPosition, not arbitrary hardcoding.',
      ],
    });
  }

  // GRVL-CS-03: Experimental Domain & Invalid Domain Isolation Guard
  {
    const isolationCases: Array<{ label: string; p: MobiusParams; expected: GeometryState }> = [
      { label: 'n=3, W/R=1', p: { ...canonicalBase, n: 3, W: 1 * canonicalBase.R }, expected: 'UNCLASSIFIED_EXPERIMENTAL' },
      { label: 'n=3, W/R=2', p: { ...canonicalBase, n: 3, W: 2 * canonicalBase.R }, expected: 'UNCLASSIFIED_EXPERIMENTAL' },
      { label: 'n=3, W/R=4', p: { ...canonicalBase, n: 3, W: 4 * canonicalBase.R }, expected: 'UNCLASSIFIED_EXPERIMENTAL' },
      { label: 'n=5, W/R=2', p: { ...canonicalBase, n: 5, W: 2 * canonicalBase.R }, expected: 'UNCLASSIFIED_EXPERIMENTAL' },
      { label: 'n=1, twistOffset=0.25, W/R=1', p: { ...canonicalBase, twistOffset: 0.25, W: 1 * canonicalBase.R }, expected: 'UNCLASSIFIED_EXPERIMENTAL' },
      { label: 'n=1, twistOffset=0.25, W/R=2', p: { ...canonicalBase, twistOffset: 0.25, W: 2 * canonicalBase.R }, expected: 'UNCLASSIFIED_EXPERIMENTAL' },
      { label: 'n=1, twistOffset=0.25, W/R=4', p: { ...canonicalBase, twistOffset: 0.25, W: 4 * canonicalBase.R }, expected: 'UNCLASSIFIED_EXPERIMENTAL' },
      { label: 'invalid W=-1', p: { ...canonicalBase, W: -1 }, expected: 'NOT_EVALUATED' },
      { label: 'invalid R=0', p: { ...canonicalBase, R: 0 }, expected: 'NOT_EVALUATED' },
      { label: 'invalid even n=2', p: { ...canonicalBase, n: 2 }, expected: 'NOT_EVALUATED' },
    ];

    const violations: string[] = [];
    for (const ic of isolationCases) {
      const observed = classifyGeometryState(ic.p, false);
      if (observed !== ic.expected) {
        violations.push(`${ic.label}: expected ${ic.expected}, got ${observed}`);
      }
    }

    // If active params are experimental, also verify active params return UNCLASSIFIED_EXPERIMENTAL
    if (inputOk && (params.n !== 1 || params.twistOffset !== 0)) {
      const activeState = classifyGeometryState(params, false);
      if (activeState !== 'UNCLASSIFIED_EXPERIMENTAL') {
        violations.push(`active experimental params returned ${activeState} instead of UNCLASSIFIED_EXPERIMENTAL`);
      }
    }

    const cs03Pass = violations.length === 0;
    results.push({
      checkId: 'GRVL-CS-03',
      group: 'CRITICAL_STATE_VALIDATION',
      title: 'Experimental Parameter Isolation Guard (n != 1, twistOffset != 0, Invalid Domain)',
      inputParams: {
        casesTested: isolationCases.map((c) => c.label),
        activeIsExperimental: params.n !== 1 || params.twistOffset !== 0,
      },
      computationMethod:
        'mobius.classifyGeometryState tested across n in {3,5}, twistOffset != 0, and invalid domain inputs',
      expected:
        'All experimental (n != 1 or twistOffset != 0) cases return UNCLASSIFIED_EXPERIMENTAL; invalid domains return NOT_EVALUATED',
      actual: cs03Pass
        ? `All ${isolationCases.length} isolation guards enforced with 0 unauthorized extrapolations`
        : `Violations (${violations.length}): ${violations.join('; ')}`,
      residual: violations.length,
      tolerance: 0,
      status: cs03Pass ? 'PASS' : 'FAIL',
      epistemicStatus: 'ENGINEERING-CHECK',
      evidenceCategory: 'ENGINEERING_REGRESSION',
      methodOrigin: {
        sourceModules: ['src/math/mobius.ts'],
        sourceSymbols: ['classifyGeometryState'],
        representationOrigins: ['ANALYTICAL'],
        referenceModules: [],
        referenceSymbols: [],
        sharedDependencies: ['src/math/mobius.ts'],
        isSelfConsistentOnly: true,
      },
      independenceLevel: 'NONE_SELF_CONSISTENCY',
      isIndependentConfirmation: false,
      domainOfValidity: 'Contract enforcement preventing unproven extrapolation of W/R in {2,4} thresholds to experimental n or twistOffset.',
      notes: [
        'Guarantees the canonical 5-state classifier never pretends to classify experimental multi-twist or phase-shifted strips.',
      ],
    });
  }

  // GRVL-CS-04: Explicit PENDING record for unproven experimental thresholds & general 3D self-intersection detection
  results.push({
    checkId: 'GRVL-CS-04',
    group: 'CRITICAL_STATE_VALIDATION',
    title: 'Experimental Thresholds (n != 1, twistOffset != 0) & General 3D Self-Intersection Detection',
    inputParams: {
      activeParams: { R: params.R, W: params.W, n: params.n, twistOffset: params.twistOffset },
    },
    computationMethod: 'Not implemented in GRVL v0.1 (requires non-adjacent 3D mesh/surface distance solver)',
    expected:
      'Analytically proven critical thresholds for n>1/twistOffset!=0 OR general non-adjacent 3D self-intersection distance test (> eps)',
    actual:
      'PENDING: Classical classifyGeometryState is a parametric regime classifier for n=1, twistOffset=0, NOT a general self-intersection detector.',
    residual: null,
    tolerance: null,
    status: 'PENDING',
    epistemicStatus: 'PENDING',
    evidenceCategory: 'PENDING_VERIFICATION',
    methodOrigin: {
      sourceModules: ['src/grvl/criticalStateValidation.ts'],
      sourceSymbols: ['runCriticalStateValidationChecks'],
      representationOrigins: ['UNKNOWN'],
      referenceModules: [],
      referenceSymbols: [],
      sharedDependencies: [],
      isSelfConsistentOnly: false,
    },
    independenceLevel: 'NOT_APPLICABLE_PENDING',
    isIndependentConfirmation: false,
    domainOfValidity:
      'Deferred beyond GRVL v0.1; requires dedicated mathematical proof for n != 1 / twistOffset != 0 or an independent 3D geometric distance/collision detector.',
    notes: [
      'Explicitly reported as PENDING so GRVL never declares unimplemented self-intersection checks as PASS.',
    ],
  });

  return results;
}
