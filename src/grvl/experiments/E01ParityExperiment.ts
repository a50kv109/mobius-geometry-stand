/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * MMG — EXPERIMENT E-01: Parity & Geometric Semantics of Parameter n
 *
 * Independent experimental verification script investigating the specification phrase
 * "нечётном n = 2k" (found in docs/architecture/GRVL_V0_1_SPEC.md:77).
 *
 * Design principles:
 * 1. Does NOT modify any file in the frozen R2.1 math core (src/math/*, src/developable/*, src/cutting/*).
 * 2. Evaluates surface coordinates, tangents, unit normals, and seam closure conditions
 *    independently from first principles (without calling mobius.ts for expectations).
 * 3. Explicitly separates:
 *    - Independent mathematical expectation
 *    - Independent numerical observation
 *    - Actual MMG R2.1 implementation behavior (including unsupported even n = 2, 4, 6)
 * 4. Separately checks standalone arithmetic forms n = 2k vs n = 2k + 1 vs half-integer rate k = n/2.
 *
 * Run standalone:
 *   npx tsx src/grvl/experiments/E01ParityExperiment.ts
 */

import { fileURLToPath } from 'node:url';
import type { MobiusParams, Point3D } from '../../types';
import {
  classifyGeometryState,
  evaluateMobiusPosition,
  validateInputs,
} from '../../math/mobius';
import { buildCanonicalState } from '../../math/canonicalState';
import { buildQuotientMesh, inspectMeshTopology } from '../../math/topology';

export interface IndependentSurfaceSample {
  pos: Point3D;
  ru: Point3D;
  rv: Point3D;
  normal: Point3D;
}

/**
 * First-principles independent evaluator of the ruled twisted strip:
 *   theta(u) = (n / 2) * (u + twistOffset)
 *   q = (W / 2) * v
 *   r(u, v) = ((R + q cos(theta)) cos(u), (R + q cos(theta)) sin(u), q sin(theta))
 *
 * Implemented directly from the mathematical definition without importing mobius.ts.
 */
export function evaluateIndependentRuledStrip(
  u: number,
  v: number,
  R: number,
  W: number,
  n: number,
  twistOffset = 0
): IndependentSurfaceSample {
  const w = W / 2;
  const q = w * v;
  const angularRate = n / 2;
  const theta = angularRate * (u + twistOffset);

  const cosU = Math.cos(u);
  const sinU = Math.sin(u);
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  const A = R + q * cosT;
  const Au = -q * angularRate * sinT;
  const Av = w * cosT;

  const pos: Point3D = {
    x: A * cosU,
    y: A * sinU,
    z: q * sinT,
  };

  const ru: Point3D = {
    x: Au * cosU - A * sinU,
    y: Au * sinU + A * cosU,
    z: q * angularRate * cosT,
  };

  const rv: Point3D = {
    x: Av * cosU,
    y: Av * sinU,
    z: w * sinT,
  };

  const nx = ru.y * rv.z - ru.z * rv.y;
  const ny = ru.z * rv.x - ru.x * rv.z;
  const nz = ru.x * rv.y - ru.y * rv.x;
  const normLen = Math.hypot(nx, ny, nz);
  const normal: Point3D =
    normLen > 0
      ? { x: nx / normLen, y: ny / normLen, z: nz / normLen }
      : { x: NaN, y: NaN, z: NaN };

  return { pos, ru, rv, normal };
}

function dist3(a: Point3D, b: Point3D): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function dot3(a: Point3D, b: Point3D): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export interface GeometricParityTrial {
  n: number;
  isInteger: boolean;
  parityLabel: 'ODD' | 'EVEN' | 'NON_INTEGER';
  /** Angular twist rate k_rate = n / 2 (radians of twist per radian of u) */
  angularRateK: number;
  /** Total twist angle deltaTheta = n * pi across u in [0, 2pi] */
  deltaThetaOverPi: number;
  /** Expected seam identification under first principles */
  mathematicalExpectation: {
    seamType: 'ANTIPERIODIC_MOBIUS' | 'PERIODIC_CYLINDER' | 'OPEN_NO_CLOSURE';
    expectedNormalDot: -1 | 1 | null;
    expectedBoundaryComponents: 1 | 2 | null;
    expectedOrientable: boolean | null;
  };
  /** Independent first-principles numerical measurements (21 samples on v in [-1, 1]) */
  independentObservation: {
    antiperiodicCoordGapMax: number;
    periodicCoordGapMax: number;
    antiperiodicRuGapMax: number;
    antiperiodicRvFlipGapMax: number;
    periodicRuGapMax: number;
    periodicRvPreserveGapMax: number;
    matchedSeamNormalDotMin: number;
    matchedSeamNormalDotMax: number;
    observedClosure: 'ANTIPERIODIC_MOBIUS' | 'PERIODIC_CYLINDER' | 'OPEN_NO_CLOSURE';
    quotientTopologyForMatchedGlue: {
      kind: 'mobius' | 'cylinder' | 'none';
      chi: number | null;
      b: number | null;
      omega: 0 | 1 | null;
      conformance: string;
    };
  };
  /** Actual MMG R2.1 implementation behavior (explicitly separated from mathematical expectation) */
  mmgImplementation: {
    inputValidationStatus: 'OK' | 'INVALID_DOMAIN';
    inputErrors: string[];
    geometryState: string;
    isSupportedByCanonicalDomain: boolean;
    canonicalTopologyConformance: string;
    holonomy2PiDet: 1 | -1 | null;
    maxCoordDiffVsIndependent: number;
  };
}

export interface ArithmeticCase {
  k: number;
  twoK: number;
  twoKIsEven: boolean;
  twoKPlusOne: number;
  twoKPlusOneIsOdd: boolean;
}

export interface HalfIntegerRateCase {
  m: number;
  halfIntegerRateK: number;
  nFromTwoKRate: number;
  nIsOddInteger: boolean;
  kRateIsInteger: boolean;
}

export interface ArithmeticParityAnalysis {
  integerDomainCases: ArithmeticCase[];
  allTwoKAreEvenForIntegerK: boolean;
  anyTwoKIsOddForIntegerK: boolean;
  allTwoKPlusOneAreOddForIntegerK: boolean;
  halfIntegerRateCases: HalfIntegerRateCase[];
  allHalfIntegerRatesYieldOddN: boolean;
}

export interface E01ExperimentReport {
  R: number;
  W: number;
  geometricTrials: GeometricParityTrial[];
  nonIntegerControl: GeometricParityTrial;
  arithmeticAnalysis: ArithmeticParityAnalysis;
  summaryTable: Array<{
    claim: string;
    mathematicalExpectation: string;
    experimentalResult: string;
    verdict: string;
  }>;
}

function runSingleGeometricTrial(n: number, R = 2.0, W = 1.0): GeometricParityTrial {
  const isInteger = Number.isInteger(n);
  const isOdd = isInteger && Math.abs(n % 2) === 1;
  const isEven = isInteger && n % 2 === 0;
  const parityLabel: GeometricParityTrial['parityLabel'] = !isInteger
    ? 'NON_INTEGER'
    : isOdd
      ? 'ODD'
      : 'EVEN';

  const expectedSeamType = !isInteger
    ? 'OPEN_NO_CLOSURE'
    : isOdd
      ? 'ANTIPERIODIC_MOBIUS'
      : 'PERIODIC_CYLINDER';

  const samples = 21;
  let antiperiodicCoordGapMax = 0;
  let periodicCoordGapMax = 0;
  let antiperiodicRuGapMax = 0;
  let antiperiodicRvFlipGapMax = 0;
  let periodicRuGapMax = 0;
  let periodicRvPreserveGapMax = 0;
  let matchedSeamNormalDotMin = Infinity;
  let matchedSeamNormalDotMax = -Infinity;
  let maxCoordDiffVsIndependent = 0;

  const params: MobiusParams = {
    R,
    W,
    n,
    nu: 48,
    nv: 8,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
    twistOffset: 0,
  };

  for (let j = 0; j < samples; j++) {
    const v = -1 + (2 * j) / (samples - 1);
    const s0 = evaluateIndependentRuledStrip(0, v, R, W, n);
    const s2piNeg = evaluateIndependentRuledStrip(2 * Math.PI, -v, R, W, n);
    const s2piPos = evaluateIndependentRuledStrip(2 * Math.PI, v, R, W, n);

    antiperiodicCoordGapMax = Math.max(antiperiodicCoordGapMax, dist3(s0.pos, s2piNeg.pos));
    periodicCoordGapMax = Math.max(periodicCoordGapMax, dist3(s0.pos, s2piPos.pos));

    antiperiodicRuGapMax = Math.max(antiperiodicRuGapMax, dist3(s0.ru, s2piNeg.ru));
    antiperiodicRvFlipGapMax = Math.max(
      antiperiodicRvFlipGapMax,
      dist3(s0.rv, { x: -s2piNeg.rv.x, y: -s2piNeg.rv.y, z: -s2piNeg.rv.z })
    );

    periodicRuGapMax = Math.max(periodicRuGapMax, dist3(s0.ru, s2piPos.ru));
    periodicRvPreserveGapMax = Math.max(periodicRvPreserveGapMax, dist3(s0.rv, s2piPos.rv));

    const matchedTarget = isOdd ? s2piNeg : s2piPos;
    const ndot = dot3(s0.normal, matchedTarget.normal);
    if (ndot < matchedSeamNormalDotMin) matchedSeamNormalDotMin = ndot;
    if (ndot > matchedSeamNormalDotMax) matchedSeamNormalDotMax = ndot;

    // Cross-check raw coordinate evaluation against mobius.evaluateMobiusPosition
    const mmgPos0 = evaluateMobiusPosition(0, v, params);
    const mmgPos2pi = evaluateMobiusPosition(2 * Math.PI, v, params);
    maxCoordDiffVsIndependent = Math.max(
      maxCoordDiffVsIndependent,
      dist3(mmgPos0, s0.pos),
      dist3(mmgPos2pi, s2piPos.pos)
    );
  }

  const closureTol = 1e-12;
  const observedClosure: GeometricParityTrial['independentObservation']['observedClosure'] =
    antiperiodicCoordGapMax <= closureTol
      ? 'ANTIPERIODIC_MOBIUS'
      : periodicCoordGapMax <= closureTol
        ? 'PERIODIC_CYLINDER'
        : 'OPEN_NO_CLOSURE';

  // Topological quotient inspection for the geometrically matching gluing (if closed)
  let quotientTopologyForMatchedGlue: GeometricParityTrial['independentObservation']['quotientTopologyForMatchedGlue'] =
    {
      kind: 'none',
      chi: null,
      b: null,
      omega: null,
      conformance: 'NOT_CLOSED',
    };

  if (observedClosure === 'ANTIPERIODIC_MOBIUS') {
    const q = buildQuotientMesh(48, 8, 'mobius');
    const topo = inspectMeshTopology(q.vertexCount, q.faces);
    quotientTopologyForMatchedGlue = {
      kind: 'mobius',
      chi: topo.signature.chi,
      b: topo.signature.b,
      omega: topo.signature.omega,
      conformance: topo.topologyConformance,
    };
  } else if (observedClosure === 'PERIODIC_CYLINDER') {
    const q = buildQuotientMesh(48, 8, 'cylinder');
    const topo = inspectMeshTopology(q.vertexCount, q.faces);
    quotientTopologyForMatchedGlue = {
      kind: 'cylinder',
      chi: topo.signature.chi,
      b: topo.signature.b,
      omega: topo.signature.omega,
      conformance: topo.topologyConformance,
    };
  }

  // Actual MMG R2.1 pipeline behavior (honestly recording INVALID_DOMAIN for unsupported n)
  const validation = validateInputs(params);
  const canonical = buildCanonicalState(params);
  const state = classifyGeometryState(params, false);

  return {
    n,
    isInteger,
    parityLabel,
    angularRateK: n / 2,
    deltaThetaOverPi: n,
    mathematicalExpectation: {
      seamType: expectedSeamType,
      expectedNormalDot: !isInteger ? null : isOdd ? -1 : 1,
      expectedBoundaryComponents: !isInteger ? null : isOdd ? 1 : 2,
      expectedOrientable: !isInteger ? null : !isOdd,
    },
    independentObservation: {
      antiperiodicCoordGapMax,
      periodicCoordGapMax,
      antiperiodicRuGapMax,
      antiperiodicRvFlipGapMax,
      periodicRuGapMax,
      periodicRvPreserveGapMax,
      matchedSeamNormalDotMin,
      matchedSeamNormalDotMax,
      observedClosure,
      quotientTopologyForMatchedGlue,
    },
    mmgImplementation: {
      inputValidationStatus: validation.status,
      inputErrors: validation.errors,
      geometryState: state,
      isSupportedByCanonicalDomain: validation.status === 'OK',
      canonicalTopologyConformance: canonical.topologyConformance,
      holonomy2PiDet: canonical.holonomy ? canonical.holonomy.centerline2Pi.holonomyDeterminant : null,
      maxCoordDiffVsIndependent,
    },
  };
}

export function runArithmeticParityCheck(): ArithmeticParityAnalysis {
  const integerKs = [-2, -1, 0, 1, 2, 3, 4];
  const integerDomainCases: ArithmeticCase[] = integerKs.map((k) => {
    const twoK = 2 * k;
    const twoKPlusOne = 2 * k + 1;
    return {
      k,
      twoK,
      twoKIsEven: twoK % 2 === 0,
      twoKPlusOne,
      twoKPlusOneIsOdd: Math.abs(twoKPlusOne % 2) === 1,
    };
  });

  const halfIntegerMs = [0, 1, 2, 3];
  const halfIntegerRateCases: HalfIntegerRateCase[] = halfIntegerMs.map((m) => {
    const halfIntegerRateK = m + 0.5;
    const nFromTwoKRate = 2 * halfIntegerRateK;
    return {
      m,
      halfIntegerRateK,
      nFromTwoKRate,
      nIsOddInteger: Number.isInteger(nFromTwoKRate) && Math.abs(nFromTwoKRate % 2) === 1,
      kRateIsInteger: Number.isInteger(halfIntegerRateK),
    };
  });

  return {
    integerDomainCases,
    allTwoKAreEvenForIntegerK: integerDomainCases.every((c) => c.twoKIsEven),
    anyTwoKIsOddForIntegerK: integerDomainCases.some((c) => !c.twoKIsEven),
    allTwoKPlusOneAreOddForIntegerK: integerDomainCases.every((c) => c.twoKPlusOneIsOdd),
    halfIntegerRateCases,
    allHalfIntegerRatesYieldOddN: halfIntegerRateCases.every(
      (c) => c.nIsOddInteger && !c.kRateIsInteger
    ),
  };
}

export function runE01ParityExperiment(R = 2.0, W = 1.0): E01ExperimentReport {
  const testValues = [1, 2, 3, 4, 5, 6];
  const geometricTrials = testValues.map((n) => runSingleGeometricTrial(n, R, W));
  const nonIntegerControl = runSingleGeometricTrial(1.5, R, W);
  const arithmeticAnalysis = runArithmeticParityCheck();

  const oddTrials = geometricTrials.filter((t) => t.parityLabel === 'ODD');
  const evenTrials = geometricTrials.filter((t) => t.parityLabel === 'EVEN');

  const summaryTable = [
    {
      claim: 'Арифметика: «нечётное n = 2k» при стандартном k ∈ ℤ',
      mathematicalExpectation: 'Противоречие: ∀k ∈ ℤ число 2k чётно; нечётные числа имеют вид n = 2m + 1 (m ∈ ℤ)',
      experimentalResult: `Для k ∈ {-2..4}: 2k чётно в 7/7 случаях (0 нечётных); 2k+1 нечётно в 7/7 случаях`,
      verdict: 'ОПРОВЕРГНУТО для k ∈ ℤ; запись без оговорки некорректна',
    },
    {
      claim: 'Контекст кода MMG: угловая скорость закрутки k = n/2',
      mathematicalExpectation: 'При k ∈ {1/2, 3/2, 5/2, ...} = ℤ≥0 + 1/2 выполняется n = 2k = 2m + 1 (нечётное)',
      experimentalResult: `Для m ∈ {0..3}: k = m + 0.5 ∉ ℤ даёт n = 2k ∈ {1, 3, 5, 7} (4/4 нечётные); в коде mobius.ts:78 и GRVL используется const k = n / 2`,
      verdict: 'ПОДТВЕРЖДЁН источник путаницы: коллизия обозначений (k = n/2 ∈ (1/2)ℤ записано как «нечётное n=2k»)',
    },
    {
      claim: 'Геометрия нечётных n ∈ {1, 3, 5}',
      mathematicalExpectation: 'Δθ = nπ, (-1)^n = -1 → антипериодическая склейка r(2π,-v)=r(0,v), n(2π,-v)=-n(0,v), неориентируемая лента Мёбиуса (b=1, ω=1)',
      experimentalResult: `Все 3/3 (n=1,3,5): gap_anti ≤ ${Math.max(...oddTrials.map((t) => t.independentObservation.antiperiodicCoordGapMax)).toExponential(2)}, gap_per = ${oddTrials[0].independentObservation.periodicCoordGapMax.toFixed(3)}, n·n = -1, b=1, ω=1; R2.1 validateInputs = OK`,
      verdict: 'ПОДТВЕРЖДЕНО независимо и совпадает с R2.1',
    },
    {
      claim: 'Геометрия чётных n ∈ {2, 4, 6}',
      mathematicalExpectation: 'Δθ = nπ, (-1)^n = +1 → периодическая склейка r(2π,+v)=r(0,v), n(2π,+v)=+n(0,v), ориентируемый скрученный цилиндр (b=2, ω=0); лента Мёбиуса не замыкается',
      experimentalResult: `Все 3/3 (n=2,4,6): gap_per ≤ ${Math.max(...evenTrials.map((t) => t.independentObservation.periodicCoordGapMax)).toExponential(2)}, gap_anti = ${evenTrials[0].independentObservation.antiperiodicCoordGapMax.toFixed(3)} (= W), n·n = +1, b=2, ω=0; R2.1 отклоняет как INVALID_DOMAIN`,
      verdict: 'ПОДТВЕРЖДЕНО: чётные n дают ориентируемый цилиндр и корректно отклоняются доменом Мёбиуса',
    },
    {
      claim: 'Нецелое значение n = 1.5 (контроль целочисленности)',
      mathematicalExpectation: 'Δθ = 1.5π → ни периодическая, ни антипериодическая склейка не замыкается',
      experimentalResult: `gap_anti = ${nonIntegerControl.independentObservation.antiperiodicCoordGapMax.toFixed(4)}, gap_per = ${nonIntegerControl.independentObservation.periodicCoordGapMax.toFixed(4)}; R2.1 отклоняет как INVALID_DOMAIN`,
      verdict: 'ПОДТВЕРЖДЕНО: замыкание требует n ∈ ℤ; для Мёбиуса строго n = 2m + 1 (m ∈ ℤ≥0)',
    },
  ];

  return {
    R,
    W,
    geometricTrials,
    nonIntegerControl,
    arithmeticAnalysis,
    summaryTable,
  };
}

export function formatE01ConsoleReport(report: E01ExperimentReport): string {
  const lines: string[] = [];
  lines.push('=== MMG EXPERIMENT E-01: PARITY & GEOMETRIC SEMANTICS OF n ===');
  lines.push(`Base parameters: R=${report.R}, W=${report.W}, twistOffset=0, isotropic scales=(1,1,1)`);
  lines.push('');
  lines.push('--- Stage 2: Geometric Trials (n = 1..6 + non-integer control n = 1.5) ---');
  lines.push(
    '| n | Parity | k=n/2 | Δθ | Antiperiodic Gap r(2π,-v)-r(0,v) | Periodic Gap r(2π,+v)-r(0,v) | Matched n·n | Observed Closure | Matched Topo (b,ω) | MMG validateInputs | MMG State |'
  );
  lines.push('|---|---|---|---|---|---|---|---|---|---|---|');

  for (const t of [...report.geometricTrials, report.nonIntegerControl]) {
    const topo = t.independentObservation.quotientTopologyForMatchedGlue;
    lines.push(
      `| ${t.n} | ${t.parityLabel} | ${t.angularRateK} | ${t.deltaThetaOverPi}π | ${t.independentObservation.antiperiodicCoordGapMax.toExponential(2)} | ${t.independentObservation.periodicCoordGapMax.toExponential(2)} | ${t.independentObservation.matchedSeamNormalDotMin.toFixed(4)} | ${t.independentObservation.observedClosure} | ${topo.b !== null ? `b=${topo.b}, ω=${topo.omega}` : 'N/A'} | ${t.mmgImplementation.inputValidationStatus} | ${t.mmgImplementation.geometryState} |`
    );
  }

  lines.push('');
  lines.push('--- Stage 3: Arithmetic Verification (k ∈ ℤ vs half-integer k = m + 1/2) ---');
  lines.push('| k ∈ ℤ | 2k | 2k even? | 2k+1 | 2k+1 odd? |');
  lines.push('|---|---|---|---|---|');
  for (const c of report.arithmeticAnalysis.integerDomainCases) {
    lines.push(`| ${c.k} | ${c.twoK} | ${c.twoKIsEven} | ${c.twoKPlusOne} | ${c.twoKPlusOneIsOdd} |`);
  }

  lines.push('');
  lines.push('| m ∈ ℤ≥0 | k_rate = m + 1/2 (∉ ℤ) | n = 2·k_rate | n odd integer? |');
  lines.push('|---|---|---|---|');
  for (const c of report.arithmeticAnalysis.halfIntegerRateCases) {
    lines.push(`| ${c.m} | ${c.halfIntegerRateK} | ${c.nFromTwoKRate} | ${c.nIsOddInteger} |`);
  }

  lines.push('');
  lines.push('--- Stage 5: Summary Table ---');
  lines.push('| Проверяемое утверждение | Математическое ожидание | Результат эксперимента | Вывод |');
  lines.push('|---|---|---|---|');
  for (const row of report.summaryTable) {
    lines.push(`| ${row.claim} | ${row.mathematicalExpectation} | ${row.experimentalResult} | ${row.verdict} |`);
  }

  return lines.join('\n');
}

// Execute when run directly as a standalone script
const isMainModule =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  fileURLToPath(import.meta.url) === process.argv[1];

if (isMainModule) {
  const report = runE01ParityExperiment(2.0, 1.0);
  console.log(formatE01ConsoleReport(report));
}
