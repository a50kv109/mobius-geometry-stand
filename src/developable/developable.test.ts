/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bishopToSignedFrenet,
  integrateBishopDarbouxFrame,
  integrateFrenetSerretSubinterval,
} from './frameIntegrator';
import { buildOpenDevelopableMesh } from './mesh';
import { DEVELOPABLE_PRESETS } from './presets';
import { evaluateProfile, validateDevelopableParams } from './profiles';
import {
  computeDevelopableGaussLegendreArea,
  computeRulingLengthIntegralNoF,
  evaluateStripRegularity,
  evaluateSurfaceMetricsFromFrame,
  verifyMetricFiniteDifferences,
} from './surface';
import {
  buildDevelopableReport,
  evaluateExactConstantHelix,
  evaluateExactPlanarCircle,
  runDevelopableGoldenTests,
} from './verification';
import type { DevelopableParams } from './types';

test('Developable B1: All presets pass DGT-01..DGT-07 with strict OPEN / NOT VERIFIED topology status', () => {
  for (const preset of DEVELOPABLE_PRESETS) {
    const tests = runDevelopableGoldenTests(preset.params);
    assert.equal(tests.length, 7, `${preset.id} must emit DGT-01..DGT-07`);
    for (const t of tests) {
      assert.equal(t.status, 'PASSED', `${preset.id} ${t.id} failed: ${t.details ?? t.description}`);
    }

    const report = buildDevelopableReport(preset.params);
    assert.equal(report.inputValidation, 'OK');
    assert.equal(report.regularityStatus, 'REGULAR');
    assert.equal(report.topologyStatus, 'OPEN / NOT VERIFIED');
    assert.equal(report.closure.topologyStatus, 'OPEN / NOT VERIFIED');
    assert.equal(report.epistemicStatus, 'VERIFIED_OPEN_GEOMETRY');
  }
});

test('Developable B1: Bishop-Darboux frame preserves right-handedness and matches Frenet-Serret off switching points', () => {
  const params = DEVELOPABLE_PRESETS.find((p) => p.params.profileId === 'inflection_switch_test')!
    .params;
  const integration = integrateBishopDarbouxFrame(params);

  // Check exact right-handed transformation (t, nSigned, bSigned)
  for (const s of integration.samples) {
    const conv = bishopToSignedFrenet(s.u1, s.u2, s.theta);
    const crossTB = {
      x: s.t.y * conv.nSigned.z - s.t.z * conv.nSigned.y,
      y: s.t.z * conv.nSigned.x - s.t.x * conv.nSigned.z,
      z: s.t.x * conv.nSigned.y - s.t.y * conv.nSigned.x,
    };
    const errRight = Math.hypot(
      crossTB.x - conv.bSigned.x,
      crossTB.y - conv.bSigned.y,
      crossTB.z - conv.bSigned.z
    );
    assert.ok(errRight < 1e-13, 't x nSigned must equal bSigned');
    assert.ok(s.orthonormalityError < 1e-13);
  }

  // Independent Frenet-Serret check on [0.1L, 0.4L]
  const start = integration.samples[Math.round(0.1 * params.ns)];
  const endBishop = integration.samples[Math.round(0.4 * params.ns)];
  const endFrenet = integrateFrenetSerretSubinterval(
    start.s,
    endBishop.s,
    { r: start.r, t: start.t, n: start.nSigned, b: start.bSigned },
    params,
    128
  );
  const diffB = Math.hypot(
    endBishop.bSigned.x - endFrenet.b.x,
    endBishop.bSigned.y - endFrenet.b.y,
    endBishop.bSigned.z - endFrenet.b.z
  );
  assert.ok(diffB < 1e-6, `Bishop vs Frenet b mismatch: ${diffB}`);
});

test('Developable B1: Zero-curvature kappa=0 produces zero division and exact tau=0 without epsilon substitution', () => {
  const params = DEVELOPABLE_PRESETS.find((p) => p.params.profileId === 'inflection_switch_test')!
    .params;
  const pMid = evaluateProfile(params.L * 0.5, params);
  assert.ok(Math.abs(pMid.kappa) < 1e-14);
  assert.ok(Math.abs(pMid.tau) < 1e-14);
  assert.ok(Number.isFinite(pMid.eta));
  assert.ok(Number.isFinite(pMid.etaPrime));
});

test('Developable B1: Analytical closed-form Circle, Constant Helix, and Planar Inflection accuracy', () => {
  const circ = DEVELOPABLE_PRESETS.find((p) => p.params.profileId === 'planar_circle_test')!.params;
  const circInt = integrateBishopDarbouxFrame(circ);
  const circEnd = circInt.samples[circInt.samples.length - 1];
  const circExact = evaluateExactPlanarCircle(circ.L, circ.L);
  assert.ok(
    Math.hypot(circEnd.r.x - circExact.r.x, circEnd.r.y - circExact.r.y, circEnd.r.z - circExact.r.z) /
      circ.L <
      1e-9
  );
  assert.ok(circEnd.bSigned.z > 0.999999999);

  const helix = DEVELOPABLE_PRESETS.find((p) => p.params.profileId === 'constant_helix_test')!.params;
  const helixInt = integrateBishopDarbouxFrame(helix);
  const helixMid = helixInt.samples[Math.floor(helixInt.samples.length / 2)];
  const helixExact = evaluateExactConstantHelix(helixMid.s, helix.kappa0, helix.eta0);
  assert.ok(
    Math.hypot(
      helixMid.r.x - helixExact.r.x,
      helixMid.r.y - helixExact.r.y,
      helixMid.r.z - helixExact.r.z
    ) < 1e-8
  );
  const infPlanar = DEVELOPABLE_PRESETS.find((p) => p.params.profileId === 'planar_inflection_test')!
    .params;
  const infPlanarInt = integrateBishopDarbouxFrame(infPlanar);
  for (const st of infPlanarInt.samples) {
    const alpha = ((infPlanar.kappaAmp * infPlanar.L) / Math.PI) * Math.sin((Math.PI * st.s) / infPlanar.L);
    const tanErr = Math.hypot(st.t.x - Math.cos(alpha), st.t.y - Math.sin(alpha), st.t.z);
    assert.ok(tanErr < 1e-8, `Planar inflection tangent error ${tanErr} at s=${st.s}`);
  }
});

test('Developable B1: Metric E, F, G, K=0, area A=2wL vs F=0 integral contrast, and discrete O(h^2) convergence', () => {
  const helix = DEVELOPABLE_PRESETS.find((p) => p.params.profileId === 'constant_helix_test')!.params;
  const helixInt = integrateBishopDarbouxFrame(helix);
  const m = evaluateSurfaceMetricsFromFrame(helixInt.samples[20], 0.25 * helix.w);
  assert.ok(m.isRegular);
  assert.ok(Math.abs(m.F - helix.eta0 * m.onePlusTEtaPrime) < 1e-13);
  assert.ok(Math.abs(m.K) < 1e-14);

  const fd = verifyMetricFiniteDifferences(helixInt.samples[20].s, 0.25 * helix.w, helixInt);
  assert.ok(fd.isRegular && fd.maxMetricDiff < 1e-7);

  const glArea = computeDevelopableGaussLegendreArea(helix, helixInt, 16);
  const exact2wL = 2 * helix.w * helix.L;
  const naiveNoF = computeRulingLengthIntegralNoF(helix, 16);
  assert.ok(Math.abs(glArea - exact2wL) < 1e-10);
  assert.ok(Math.abs(naiveNoF - exact2wL) / exact2wL > 0.15);

  // Discrete mesh area convergence on inflection_switch_test
  const inf = DEVELOPABLE_PRESETS.find((p) => p.params.profileId === 'inflection_switch_test')!.params;
  const coarse = buildOpenDevelopableMesh(
    integrateBishopDarbouxFrame({ ...inf, ns: 32, nt: 8 })
  );
  const fine = buildOpenDevelopableMesh(
    integrateBishopDarbouxFrame({ ...inf, ns: 64, nt: 16 })
  );
  const exactInf = 2 * inf.w * inf.L;
  const errCoarse = Math.abs(coarse.discreteFields.summary.totalDiscreteArea - exactInf);
  const errFine = Math.abs(fine.discreteFields.summary.totalDiscreteArea - exactInf);
  assert.ok(errCoarse / errFine > 3.5, `Expected ~4x O(h^2) decay, got ${errCoarse / errFine}`);
});

test('Developable B1: Regularity loss (|w eta\'| >= 1) strictly rejects VERIFIED status and emits NaN normals', () => {
  const inf = DEVELOPABLE_PRESETS.find((p) => p.params.profileId === 'inflection_switch_test')!.params;
  const singularParams: DevelopableParams = {
    ...inf,
    w: 1.2,
    etaAmp: 2.0,
  };
  const intRes = integrateBishopDarbouxFrame(singularParams);
  const reg = evaluateStripRegularity(intRes);
  assert.equal(reg.isRegular, false);
  assert.ok(reg.maxAbsWEtaPrime > 1.0);

  const report = buildDevelopableReport(singularParams);
  assert.equal(report.regularityStatus, 'SINGULAR_RULING_DEGENERACY');
  assert.equal(report.epistemicStatus, 'SINGULAR');
  assert.equal(report.topologyStatus, 'OPEN / NOT VERIFIED');
  assert.ok(Number.isNaN(report.quadratureArea));

  const tests = runDevelopableGoldenTests(singularParams);
  const dgt05 = tests.find((t) => t.id === 'DGT-05')!;
  const dgt06 = tests.find((t) => t.id === 'DGT-06')!;
  assert.equal(dgt05.status, 'FAILED', 'DGT-05 must fail when regularity is lost');
  assert.equal(dgt06.status, 'FAILED', 'DGT-06 must fail when active config is singular');
});

test('Developable B1: Invalid domain parameters return INVALID_DOMAIN and NOT_EVALUATED', () => {
  const base = DEVELOPABLE_PRESETS[0].params;
  const bad = { ...base, w: -0.5 };
  assert.equal(validateDevelopableParams(bad).status, 'INVALID_DOMAIN');
  const report = buildDevelopableReport(bad);
  assert.equal(report.inputValidation, 'INVALID_DOMAIN');
  assert.equal(report.regularityStatus, 'NOT_EVALUATED');
  assert.equal(report.epistemicStatus, 'NOT_EVALUATED');
});

test('Developable B1.1: DGT-03 passes cleanly for both even and odd grid resolutions (ns = 24, 25, 26, 31, 32, 33)', () => {
  const inf = DEVELOPABLE_PRESETS.find((p) => p.params.profileId === 'inflection_switch_test')!.params;
  for (const ns of [24, 25, 26, 31, 32, 33]) {
    const tests = runDevelopableGoldenTests({ ...inf, ns });
    const dgt03 = tests.find((t) => t.id === 'DGT-03')!;
    assert.equal(
      dgt03.status,
      'PASSED',
      `DGT-03 failed at ns=${ns}: ${dgt03.details ?? dgt03.description}`
    );
  }
});

test('Developable B1.1: Mesh triangle geometric face normals align unambiguously with analytical vertex normals', () => {
  for (const preset of DEVELOPABLE_PRESETS) {
    const integration = integrateBishopDarbouxFrame(preset.params);
    const mesh = buildOpenDevelopableMesh(integration);
    assert.equal(mesh.isRegular, true);

    let minDot = Infinity;
    for (const [ia, ib, ic] of mesh.faces) {
      const ax = mesh.positions64[ia * 3];
      const ay = mesh.positions64[ia * 3 + 1];
      const az = mesh.positions64[ia * 3 + 2];
      const ux = mesh.positions64[ib * 3] - ax;
      const uy = mesh.positions64[ib * 3 + 1] - ay;
      const uz = mesh.positions64[ib * 3 + 2] - az;
      const vx = mesh.positions64[ic * 3] - ax;
      const vy = mesh.positions64[ic * 3 + 1] - ay;
      const vz = mesh.positions64[ic * 3 + 2] - az;

      const fx = uy * vz - uz * vy;
      const fy = uz * vx - ux * vz;
      const fz = ux * vy - uy * vx;
      const fLen = Math.hypot(fx, fy, fz);
      assert.ok(fLen > 1e-18, `Degenerate triangle in ${preset.id}`);
      const fnx = fx / fLen;
      const fny = fy / fLen;
      const fnz = fz / fLen;

      for (const iv of [ia, ib, ic]) {
        const dotNV =
          fnx * mesh.normals[iv * 3] + fny * mesh.normals[iv * 3 + 1] + fnz * mesh.normals[iv * 3 + 2];
        if (dotNV < minDot) minDot = dotNV;
      }
    }
    assert.ok(minDot > 0.99, `${preset.id} face vs vertex normal alignment minDot=${minDot}`);
  }
});

test('Developable B1.1: DGT-07 enforces 1e-8 on passed params, DGT-02 tests custom params, and RK4 order protects machine floor', () => {
  const helix = DEVELOPABLE_PRESETS.find((p) => p.params.profileId === 'constant_helix_test')!.params;
  const coarseSub = runDevelopableGoldenTests({ ...helix, odeSubsteps: 4 });
  const dgt07Coarse = coarseSub.find((t) => t.id === 'DGT-07')!;
  assert.equal(dgt07Coarse.tolerance, 1e-8);
  assert.equal(dgt07Coarse.status, 'FAILED', 'DGT-07 at tol=1e-8 must reject odeSubsteps=4 on helix');

  const fineSub = runDevelopableGoldenTests({ ...helix, odeSubsteps: 8 });
  const dgt07Fine = fineSub.find((t) => t.id === 'DGT-07')!;
  assert.equal(dgt07Fine.status, 'PASSED');
  assert.ok((dgt07Fine.residual ?? Infinity) <= 1e-8);

  // DGT-02 should actively test a custom harmonic profile with kappa=0 crossings
  const customSwitch: DevelopableParams = {
    profileId: 'custom_harmonic',
    L: 10.0,
    w: 0.4,
    ns: 64,
    nt: 12,
    odeSubsteps: 8,
    kappa0: 0.1,
    kappaAmp: 0.9,
    eta0: 0.3,
    etaAmp: 0.7,
    phase: 0.4,
  };
  const customTests = runDevelopableGoldenTests(customSwitch);
  const dgt01Custom = customTests.find((t) => t.id === 'DGT-01')!;
  const dgt02Custom = customTests.find((t) => t.id === 'DGT-02')!;
  assert.equal(dgt01Custom.status, 'PASSED');
  assert.equal(dgt02Custom.status, 'PASSED');
  assert.ok(dgt02Custom.details?.includes('switchSource=active'));
  assert.ok(dgt02Custom.details?.includes('frenetSource=active'));

  // Machine-floor guard: straight line (kappa = 0) has zero truncation error and should pass cleanly
  const straight = integrateBishopDarbouxFrame({
    ...helix,
    kappa0: 0,
    eta0: 0,
  });
  assert.equal(straight.stepConvergence.posAtMachineFloor, true);
  assert.equal(straight.stepConvergence.posOrderVerified, true);
  assert.equal(straight.stepConvergence.converged, true);

  // Curved preset must actively verify ~16x RK4 decay (not masked as machine floor)
  const infInt = integrateBishopDarbouxFrame(
    DEVELOPABLE_PRESETS.find((p) => p.params.profileId === 'inflection_switch_test')!.params
  );
  assert.equal(infInt.stepConvergence.posAtMachineFloor, false);
  assert.ok(infInt.stepConvergence.posDecayRatio > 14 && infInt.stepConvergence.posDecayRatio < 18);
  assert.equal(infInt.stepConvergence.posOrderVerified, true);
});

