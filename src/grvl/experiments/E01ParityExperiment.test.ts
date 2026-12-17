/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  runArithmeticParityCheck,
  runE01ParityExperiment,
} from './E01ParityExperiment';

test('E01-01: Standalone arithmetic proves 2k is always even for k in Z, while odd integers have form 2m+1 (or 2*k_rate with half-integer k_rate)', () => {
  const arith = runArithmeticParityCheck();
  assert.equal(arith.allTwoKAreEvenForIntegerK, true);
  assert.equal(arith.anyTwoKIsOddForIntegerK, false);
  assert.equal(arith.allTwoKPlusOneAreOddForIntegerK, true);
  assert.equal(arith.allHalfIntegerRatesYieldOddN, true);
});

test('E01-02: Odd n in {1, 3, 5} close antiperiodically as non-orientable Mobius strips and are accepted by R2.1', () => {
  const report = runE01ParityExperiment(2.0, 1.0);
  const oddTrials = report.geometricTrials.filter((t) => [1, 3, 5].includes(t.n));
  assert.equal(oddTrials.length, 3);

  for (const t of oddTrials) {
    assert.equal(t.parityLabel, 'ODD');
    assert.equal(t.independentObservation.observedClosure, 'ANTIPERIODIC_MOBIUS');
    assert.ok(t.independentObservation.antiperiodicCoordGapMax < 1e-12);
    assert.ok(t.independentObservation.antiperiodicRuGapMax < 1e-12);
    assert.ok(t.independentObservation.antiperiodicRvFlipGapMax < 1e-12);
    assert.ok(Math.abs(t.independentObservation.periodicCoordGapMax - 1.0) < 1e-12);
    assert.ok(Math.abs(t.independentObservation.matchedSeamNormalDotMin + 1) < 1e-12);
    assert.equal(t.independentObservation.quotientTopologyForMatchedGlue.b, 1);
    assert.equal(t.independentObservation.quotientTopologyForMatchedGlue.omega, 1);
    assert.equal(t.mmgImplementation.inputValidationStatus, 'OK');
    assert.equal(t.mmgImplementation.holonomy2PiDet, -1);
    assert.ok(t.mmgImplementation.maxCoordDiffVsIndependent < 1e-14);
  }
});

test('E01-03: Even n in {2, 4, 6} close periodically as orientable cylinders, fail Mobius gluing by W, and are rejected by R2.1 domain validation', () => {
  const report = runE01ParityExperiment(2.0, 1.0);
  const evenTrials = report.geometricTrials.filter((t) => [2, 4, 6].includes(t.n));
  assert.equal(evenTrials.length, 3);

  for (const t of evenTrials) {
    assert.equal(t.parityLabel, 'EVEN');
    assert.equal(t.independentObservation.observedClosure, 'PERIODIC_CYLINDER');
    assert.ok(t.independentObservation.periodicCoordGapMax < 1e-12);
    assert.ok(t.independentObservation.periodicRuGapMax < 1e-12);
    assert.ok(t.independentObservation.periodicRvPreserveGapMax < 1e-12);
    assert.ok(Math.abs(t.independentObservation.antiperiodicCoordGapMax - 1.0) < 1e-12);
    assert.ok(Math.abs(t.independentObservation.matchedSeamNormalDotMin - 1) < 1e-12);
    assert.equal(t.independentObservation.quotientTopologyForMatchedGlue.b, 2);
    assert.equal(t.independentObservation.quotientTopologyForMatchedGlue.omega, 0);
    assert.equal(t.mmgImplementation.inputValidationStatus, 'INVALID_DOMAIN');
    assert.equal(t.mmgImplementation.geometryState, 'NOT_EVALUATED');
    assert.equal(t.mmgImplementation.holonomy2PiDet, null);
  }
});

test('E01-04: Non-integer n = 1.5 fails both periodic and antiperiodic closure and is rejected by R2.1', () => {
  const report = runE01ParityExperiment(2.0, 1.0);
  const ctrl = report.nonIntegerControl;
  assert.equal(ctrl.parityLabel, 'NON_INTEGER');
  assert.equal(ctrl.independentObservation.observedClosure, 'OPEN_NO_CLOSURE');
  assert.ok(ctrl.independentObservation.antiperiodicCoordGapMax > 0.5);
  assert.ok(ctrl.independentObservation.periodicCoordGapMax > 0.5);
  assert.equal(ctrl.mmgImplementation.inputValidationStatus, 'INVALID_DOMAIN');
  assert.equal(ctrl.mmgImplementation.geometryState, 'NOT_EVALUATED');
});
