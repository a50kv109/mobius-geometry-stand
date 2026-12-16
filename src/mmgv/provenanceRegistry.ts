/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { GoldenTestResult, MobiusParams } from '../types';
import { runGoldenTests } from '../math/verification';
import type {
  IndependenceClass,
  IndependenceVerdict,
  ProvenanceAuditResult,
  ProvenanceDiagnosticCode,
  ProvenanceRegistryReport,
  RepresentationOrigin,
  VerificationProvenance,
  VerificationStatus,
} from './types';

function originsEqualAsSets(
  a: RepresentationOrigin[],
  b: RepresentationOrigin[]
): boolean {
  const setA = new Set(a.filter((x) => x !== 'UNKNOWN'));
  const setB = new Set(b.filter((x) => x !== 'UNKNOWN'));
  if (setA.size !== setB.size) return false;
  for (const item of setA) {
    if (!setB.has(item)) return false;
  }
  return true;
}

/**
 * Преобразует результат вычислительной проверки в независимый Статус A (VerificationStatus).
 * Статус A никогда не смешивается со степенью независимости (Статус B).
 */
export function deriveVerificationStatus(
  rawTestStatus: VerificationProvenance['rawTestStatus']
): VerificationStatus {
  if (rawTestStatus === 'PASSED') return 'PASSED';
  if (rawTestStatus === 'FAILED') return 'FAILED';
  if (rawTestStatus === 'INVALID_DOMAIN') return 'INVALID_DOMAIN';
  return 'PENDING';
}

/**
 * Поиск всех циклов в ориентированном графе зависимостей checkId -> dependsOn.
 */
export function detectDependencyCycles(
  entries: VerificationProvenance[]
): {
  cycles: string[][];
  nodeCycleMap: Map<string, string[]>;
} {
  const depsById = new Map<string, string[]>();
  for (const e of entries) {
    depsById.set(e.checkId, e.dependsOn);
  }

  const color = new Map<string, 0 | 1 | 2>(); // 0=unvisited, 1=visiting, 2=visited
  const stack: string[] = [];
  const cycles: string[][] = [];
  const nodeCycleMap = new Map<string, string[]>();

  const dfs = (nodeId: string) => {
    color.set(nodeId, 1);
    stack.push(nodeId);

    const neighbors = depsById.get(nodeId) ?? [];
    for (const nextId of neighbors) {
      if (!depsById.has(nextId)) continue;
      const c = color.get(nextId) ?? 0;
      if (c === 1) {
        const startIdx = stack.indexOf(nextId);
        const cyclePath = [...stack.slice(startIdx), nextId];
        cycles.push(cyclePath);
        for (const member of cyclePath) {
          if (!nodeCycleMap.has(member)) {
            nodeCycleMap.set(member, cyclePath);
          }
        }
      } else if (c === 0) {
        dfs(nextId);
      }
    }

    stack.pop();
    color.set(nodeId, 2);
  };

  for (const e of entries) {
    if ((color.get(e.checkId) ?? 0) === 0) {
      dfs(e.checkId);
    }
  }

  return { cycles, nodeCycleMap };
}

/**
 * Аудит одной записи VerificationProvenance с учётом графа зависимостей
 * и строгим разделением VerificationStatus (A) и IndependenceVerdict (B).
 */
export function auditProvenanceEntry(
  entry: VerificationProvenance,
  allEntriesById: Map<string, VerificationProvenance>,
  cyclePath: string[] | null
): ProvenanceAuditResult {
  const diagnosticCodes: ProvenanceDiagnosticCode[] = [];
  const notes: string[] = [];

  const verificationStatus = deriveVerificationStatus(entry.rawTestStatus);

  const hasUnknownPrimary =
    entry.inputsOrigin.length === 0 || entry.inputsOrigin.includes('UNKNOWN');
  const hasUnknownReference = entry.referenceOrigin.includes('UNKNOWN');

  if (entry.inputsOrigin.length === 0) {
    diagnosticCodes.push('MISSING_ORIGIN');
    notes.push('Не указано происхождение входных данных основного маршрута (inputsOrigin пуст).');
  }
  if (entry.inputsOrigin.includes('UNKNOWN') || hasUnknownReference) {
    diagnosticCodes.push('UNKNOWN_ORIGIN');
    notes.push('Присутствует неизвестное происхождение данных (UNKNOWN).');
  }

  if (entry.primaryRouteNodes.length === 0) {
    diagnosticCodes.push('EMPTY_COMPUTATION_ROUTE');
    notes.push('Не заданы узлы вычислительного маршрута (primaryRouteNodes пуст).');
  }

  const missingDependencies: string[] = [];
  for (const depId of entry.dependsOn) {
    if (!allEntriesById.has(depId)) {
      missingDependencies.push(depId);
    }
  }
  if (missingDependencies.length > 0) {
    diagnosticCodes.push('MISSING_DEPENDENCY_REF');
    notes.push(`Отсутствуют в реестре зависимости: ${missingDependencies.join(', ')}.`);
  }

  if (cyclePath !== null) {
    diagnosticCodes.push('CYCLIC_DEPENDENCY');
    notes.push(`Обнаружена циклическая зависимость: ${cyclePath.join(' -> ')}.`);
  }

  // Проверка пересечения вычислительных маршрутов:
  // 1) Недекларированные общие промежуточные узлы -> PSEUDO_INDEPENDENT
  // 2) Явно задекларированные общие корни координат / харнессы (кроме params:*) -> PARTIAL
  const declaredRootSet = new Set(entry.sharedObjectRootNodes ?? []);
  const declaredHarnessSet = new Set(entry.sharedHarnessNodes ?? []);
  const primarySet = new Set(entry.primaryRouteNodes);

  const sharedIntermediates: string[] = [];
  for (const refNode of entry.referenceRouteNodes) {
    if (
      primarySet.has(refNode) &&
      !declaredRootSet.has(refNode) &&
      !declaredHarnessSet.has(refNode)
    ) {
      sharedIntermediates.push(refNode);
    }
  }

  if (sharedIntermediates.length > 0) {
    diagnosticCodes.push('SHARED_INTERMEDIATE_DEPENDENCY');
    notes.push(
      `Основной и эталонный маршруты разделяют недекларированные промежуточные узлы: ${sharedIntermediates.join(', ')}.`
    );
  }

  const sharedCouplingNodes = Array.from(
    new Set([
      ...(entry.sharedObjectRootNodes ?? []).filter((n) => !n.startsWith('params:')),
      ...(entry.sharedHarnessNodes ?? []),
    ])
  );

  if (sharedCouplingNodes.length > 0) {
    diagnosticCodes.push('SHARED_OBJECT_ROOT_OR_HARNESS');
    notes.push(
      `Зафиксирована общая точка сцепления (корень координат, базовая формула или общий интегратор): ${sharedCouplingNodes.join(', ')}.`
    );
  }

  // Проверка слепоты к заявленному целевому представлению (аналог CHK-04)
  if (
    entry.targetSubjectOrigin &&
    entry.targetSubjectOrigin !== 'UNKNOWN' &&
    !entry.inputsOrigin.includes(entry.targetSubjectOrigin)
  ) {
    diagnosticCodes.push('BLIND_TO_TARGET_ORIGIN');
    notes.push(
      `Проверка заявлена для целевого представления ${entry.targetSubjectOrigin}, но реальные входы [${entry.inputsOrigin.join(', ')}] его не содержат.`
    );
  }

  // Проверка смещённой выборки покрытия (аналог CHK-05)
  if (entry.coverageRatio !== undefined && entry.coverageRatio < 1.0) {
    diagnosticCodes.push('LOW_COVERAGE_SELECTION_BIAS');
    notes.push(
      `Неполное покрытие выборки (coverageRatio=${entry.coverageRatio.toFixed(3)} < 1.0): возможна отбраковка неудобных элементов.`
    );
  }

  // Проверка требований для CROSS_ORIGIN и CROSS_FORMULATION (названия модулей не дают статуса автоматически)
  if (entry.claimedClass === 'CROSS_ORIGIN') {
    if (entry.referenceOrigin.length === 0) {
      diagnosticCodes.push('MISSING_ORIGIN');
      notes.push('Для класса CROSS_ORIGIN обязателен непустой referenceOrigin.');
    } else if (
      !hasUnknownPrimary &&
      !hasUnknownReference &&
      originsEqualAsSets(entry.inputsOrigin, entry.referenceOrigin)
    ) {
      diagnosticCodes.push('SAME_ORIGIN_FOR_CROSS_ORIGIN');
      notes.push(
        `Для CROSS_ORIGIN требуются фактически различные origins, получены эквивалентные [${entry.inputsOrigin.join(', ')}] и [${entry.referenceOrigin.join(', ')}].`
      );
    }
    if (entry.referenceRouteNodes.length === 0) {
      diagnosticCodes.push('EMPTY_COMPUTATION_ROUTE');
      notes.push('Для CROSS_ORIGIN обязателен непустой referenceRouteNodes.');
    }
  } else if (entry.claimedClass === 'CROSS_FORMULATION') {
    if (entry.referenceRouteNodes.length === 0) {
      diagnosticCodes.push('EMPTY_COMPUTATION_ROUTE');
      notes.push('Для CROSS_FORMULATION обязателен непустой referenceRouteNodes.');
    }
  }

  if (!entry.isIndependentProven) {
    diagnosticCodes.push('INDEPENDENCE_NOT_PROVEN');
    notes.push('Доказательства независимости отсутствуют или не подтверждены (isIndependentProven = false).');
  }

  // Вычисление Статуса B (IndependenceVerdict) и эффективного класса
  let independenceVerdict: IndependenceVerdict;
  let effectiveClass: IndependenceClass | 'UNCLASSIFIED' = entry.claimedClass;

  const hasPseudoDefect =
    diagnosticCodes.includes('SHARED_INTERMEDIATE_DEPENDENCY') ||
    diagnosticCodes.includes('BLIND_TO_TARGET_ORIGIN') ||
    diagnosticCodes.includes('SAME_ORIGIN_FOR_CROSS_ORIGIN') ||
    diagnosticCodes.includes('LOW_COVERAGE_SELECTION_BIAS') ||
    diagnosticCodes.includes('CYCLIC_DEPENDENCY');

  const hasUnknownDefect =
    hasUnknownPrimary ||
    hasUnknownReference ||
    diagnosticCodes.includes('EMPTY_COMPUTATION_ROUTE') ||
    diagnosticCodes.includes('MISSING_DEPENDENCY_REF');

  if (hasUnknownDefect) {
    independenceVerdict = 'UNKNOWN';
    effectiveClass = 'UNCLASSIFIED';
  } else if (hasPseudoDefect) {
    independenceVerdict = 'PSEUDO_INDEPENDENT';
    effectiveClass = 'UNCLASSIFIED';
  } else if (!entry.isIndependentProven) {
    // Отсутствие доказательств независимости всегда приводит к UNKNOWN
    independenceVerdict = 'UNKNOWN';
    if (entry.claimedClass !== 'SELF_CONSISTENCY') {
      effectiveClass = 'UNCLASSIFIED';
    }
  } else if (entry.claimedClass === 'SELF_CONSISTENCY') {
    // Самосогласованность никогда не получает PROVEN_INDEPENDENT
    independenceVerdict = 'SELF_CONSISTENCY';
  } else if (sharedCouplingNodes.length > 0) {
    // Общий источник координат / базовая параметризация / общий интегратор => PARTIAL
    independenceVerdict = 'PARTIAL';
  } else {
    independenceVerdict = 'PROVEN_INDEPENDENT';
  }

  return {
    checkId: entry.checkId,
    claimedClass: entry.claimedClass,
    effectiveClass,
    verificationStatus,
    independenceVerdict,
    verdict: independenceVerdict,
    sharedIntermediates,
    sharedCouplingNodes,
    cyclePath,
    missingDependencies,
    diagnosticCodes: Array.from(new Set(diagnosticCodes)),
    notes,
  };
}

/**
 * Полный аудит реестра VerificationProvenance.
 */
export function auditProvenanceRegistry(
  entries: VerificationProvenance[],
  goldenResults?: GoldenTestResult[]
): ProvenanceRegistryReport {
  const entriesById = new Map<string, VerificationProvenance>();
  for (const e of entries) {
    entriesById.set(e.checkId, e);
  }

  const { cycles, nodeCycleMap } = detectDependencyCycles(entries);
  const audits = new Map<string, ProvenanceAuditResult>();
  const pseudoIndependentIds: string[] = [];
  const unprovenIds: string[] = [];
  const partialIds: string[] = [];
  const selfConsistencyIds: string[] = [];
  const provenIndependentIds: string[] = [];

  for (const e of entries) {
    const audit = auditProvenanceEntry(e, entriesById, nodeCycleMap.get(e.checkId) ?? null);
    audits.set(e.checkId, audit);
    if (audit.independenceVerdict === 'PSEUDO_INDEPENDENT') {
      pseudoIndependentIds.push(e.checkId);
    } else if (audit.independenceVerdict === 'UNKNOWN') {
      unprovenIds.push(e.checkId);
    } else if (audit.independenceVerdict === 'PARTIAL') {
      partialIds.push(e.checkId);
    } else if (audit.independenceVerdict === 'SELF_CONSISTENCY') {
      selfConsistencyIds.push(e.checkId);
    } else if (audit.independenceVerdict === 'PROVEN_INDEPENDENT') {
      provenIndependentIds.push(e.checkId);
    }
  }

  const alignmentErrors: string[] = [];
  if (goldenResults) {
    const gtById = new Map(goldenResults.map((g) => [g.id, g]));
    for (const gt of goldenResults) {
      const regEntry = entriesById.get(gt.id);
      if (!regEntry) {
        alignmentErrors.push(`Golden Test ${gt.id} отсутствует в реестре происхождения.`);
        continue;
      }
      if (gt.tolerance !== null && regEntry.tolerance !== null && gt.tolerance !== regEntry.tolerance) {
        alignmentErrors.push(
          `Несовпадение tolerance для ${gt.id}: GT=${gt.tolerance}, registry=${regEntry.tolerance}.`
        );
      }
    }
    for (const e of entries) {
      if (e.checkId.startsWith('GT-') && !gtById.has(e.checkId)) {
        alignmentErrors.push(`В реестре присутствует лишний ${e.checkId}, отсутствующий в runGoldenTests.`);
      }
    }
  }

  return {
    entries,
    audits,
    cycles,
    pseudoIndependentIds,
    unprovenIds,
    partialIds,
    selfConsistencyIds,
    provenIndependentIds,
    allAlignedWithGoldenTests: alignmentErrors.length === 0,
    alignmentErrors,
  };
}

/**
 * Паспорта происхождения для всех 14 существующих тестов GT-01..GT-14,
 * пересмотренные строго по фактическому коду src/math/verification.ts,
 * mobius.ts, inverseMap.ts, holonomy.ts и crossVerification.ts (Stage 1.1).
 */
export function createCanonicalGTProvenanceEntries(): VerificationProvenance[] {
  return [
    {
      checkId: 'GT-01',
      name: 'Parametric Domain & Input Validation',
      sourceModule: 'src/math/verification.ts',
      sourceSymbol: 'runGoldenTests[GT-01]',
      inputsOrigin: ['ANALYTICAL'],
      referenceOrigin: [],
      mathModel: 'Ограниченность и валидация области определения [0, 2pi] x [-1, 1] при R>0, W>0, scales>0',
      methodId: 'mobius.validateInputs + mobius.evaluateMobiusPosition(9x5)',
      domainOfValidity: 'Положительные конечные R, W, scaleX/Y/Z, нечётное целое n >= 1',
      primaryRouteNodes: ['mobius.validateInputs', 'mobius.evaluateMobiusPosition'],
      referenceRouteNodes: [],
      dependsOn: [],
      claimedClass: 'SELF_CONSISTENCY',
      isIndependentProven: true,
      coverageRatio: 1.0,
      epistemicTag: 'PROVEN',
      tolerance: 0,
      residual: null,
      rawTestStatus: 'NOT_RUN',
    },
    {
      checkId: 'GT-02',
      name: 'Surface Regularity (Jacobian > eps)',
      sourceModule: 'src/math/verification.ts',
      sourceSymbol: 'runGoldenTests[GT-02]',
      inputsOrigin: ['ANALYTICAL'],
      referenceOrigin: [],
      mathModel: 'Условие регулярности погружения ||r_u x r_v||_2 > 1e-14 * L_char^2',
      methodId: 'mobius.computeLocalMetrics(48x13)',
      domainOfValidity: 'Регулярные конфигурации без вырождения Якобиана на сетке 48x13',
      primaryRouteNodes: ['mobius.validateInputs', 'mobius.computeLocalMetrics'],
      referenceRouteNodes: [],
      dependsOn: ['GT-01'],
      claimedClass: 'SELF_CONSISTENCY',
      isIndependentProven: true,
      coverageRatio: 1.0,
      epistemicTag: 'PROVEN',
      tolerance: null,
      residual: null,
      rawTestStatus: 'NOT_RUN',
    },
    {
      checkId: 'GT-03',
      name: 'Analytical Derivatives vs Central FD',
      sourceModule: 'src/math/verification.ts',
      sourceSymbol: 'runGoldenTests[GT-03]',
      inputsOrigin: ['ANALYTICAL'],
      referenceOrigin: ['ANALYTICAL'],
      mathModel: 'Символьные производные 1-го и 2-го порядка (r_u, r_v, r_uu, r_uv, r_vv) из mobius.ts',
      referenceMathModel: 'Центральные конечные разности (h1=1e-6, h2=1e-4) по evaluateMobiusPosition; ruuFD/rvvFD используют ana.p0 из основного вызова',
      methodId: 'mobius.evaluateMobiusDerivatives',
      referenceMethodId: 'central-finite-differences(evaluateMobiusPosition + ana.p0)',
      domainOfValidity: 'Проверяет дифференцирование при заданной r(u,v); не выявляет ошибку самой параметризации r(u,v) и использует ana.p0 для 2-х производных',
      primaryRouteNodes: ['mobius.evaluateMobiusDerivatives', 'mobius.r(u,v)-base-position'],
      referenceRouteNodes: ['mobius.evaluateMobiusPosition', 'fd.centralDifference', 'mobius.r(u,v)-base-position'],
      sharedObjectRootNodes: ['params:MobiusParams', 'mobius.r(u,v)-base-position'],
      dependsOn: ['GT-01'],
      claimedClass: 'CROSS_FORMULATION',
      isIndependentProven: true,
      coverageRatio: 1.0,
      epistemicTag: 'VERIFIED-NUM',
      tolerance: 1e-6,
      residual: null,
      rawTestStatus: 'NOT_RUN',
    },
    {
      checkId: 'GT-04',
      name: 'Fundamental Forms & Principal Relations',
      sourceModule: 'src/math/verification.ts',
      sourceSymbol: 'runGoldenTests[GT-04]',
      inputsOrigin: ['ANALYTICAL'],
      referenceOrigin: [],
      mathModel: 'Внутренние алгебраические тождества I и II форм внутри computeLocalMetrics: EG-F^2>0, ||n||=1, n·r_u=n·r_v=0, g=0, k1+k2=2H, k1*k2=K',
      methodId: 'mobius.computeLocalMetrics(36x11)',
      domainOfValidity: 'Внутренняя алгебраическая согласованность линейчатой поверхности R2.1',
      primaryRouteNodes: ['mobius.computeLocalMetrics'],
      referenceRouteNodes: [],
      dependsOn: ['GT-01', 'GT-02'],
      claimedClass: 'SELF_CONSISTENCY',
      isIndependentProven: true,
      coverageRatio: 1.0,
      epistemicTag: 'PROVEN',
      tolerance: 1e-11,
      residual: null,
      rawTestStatus: 'NOT_RUN',
    },
    {
      checkId: 'GT-05',
      name: 'Gauss-Legendre Area Reference (NT-05)',
      sourceModule: 'src/math/verification.ts',
      sourceSymbol: 'runGoldenTests[GT-05]',
      inputsOrigin: ['ANALYTICAL'],
      referenceOrigin: ['ANALYTICAL'],
      mathModel: 'Тензорная квадратура Гаусса-Лежандра ∫∫ ||r_u x r_v|| du dv по computeLocalMetrics',
      referenceMathModel: 'Регрессионная константа NT05_REFERENCE_AREA (R=2, W=0.8) + сходимость GL-16 vs GL-32 того же алгоритма',
      methodId: 'quadrature.computeGaussLegendreArea(32)',
      referenceMethodId: 'NT05_REFERENCE_AREA + quadrature.computeGaussLegendreArea(16)',
      domainOfValidity: 'Регрессия фиксированной конфигурации и внутренняя сходимость порядка GL (16->32)',
      primaryRouteNodes: ['quadrature.computeGaussLegendreArea(32)', 'mobius.computeLocalMetrics'],
      referenceRouteNodes: ['quadrature.NT05_REFERENCE_AREA', 'quadrature.computeGaussLegendreArea(16)'],
      sharedHarnessNodes: ['quadrature.computeGaussLegendreArea'],
      dependsOn: ['GT-01'],
      claimedClass: 'SELF_CONSISTENCY',
      isIndependentProven: true,
      coverageRatio: 1.0,
      epistemicTag: 'VERIFIED-NUM',
      tolerance: 1e-5,
      residual: null,
      rawTestStatus: 'NOT_RUN',
    },
    {
      checkId: 'GT-06',
      name: 'Centerline Curvatures K(u,0) & H(u,0)',
      sourceModule: 'src/math/verification.ts',
      sourceSymbol: 'runGoldenTests[GT-06]',
      inputsOrigin: ['ANALYTICAL'],
      referenceOrigin: ['ANALYTICAL'],
      mathModel: 'Общий расчёт K=(eg-f^2)/D и H=(eG-2fF+gE)/(2D) из полных 2D производных в computeLocalMetrics(u, 0)',
      referenceMathModel: 'Независимые редуцированные замкнутые выражения K=-1/(4R_eff^2), H=-sin(u/2)/(2R_eff) без вызовов mobius.ts',
      methodId: 'mobius.computeLocalMetrics(v=0)',
      referenceMethodId: 'closed-form-centerline-reduction',
      domainOfValidity: 'Строго классический изотропный случай на средней линии v=0: n=1, twistOffset=0, scaleX=scaleY=scaleZ',
      primaryRouteNodes: ['mobius.computeLocalMetrics', 'mobius.evaluateMobiusDerivatives'],
      referenceRouteNodes: ['closedForm.centerlineK(-1/(4Reff^2))', 'closedForm.centerlineH(-sin(u/2)/(2Reff))'],
      sharedObjectRootNodes: ['params:MobiusParams'],
      dependsOn: ['GT-01', 'GT-04'],
      claimedClass: 'CROSS_FORMULATION',
      isIndependentProven: true,
      coverageRatio: 1.0,
      epistemicTag: 'PROVEN',
      tolerance: 1e-12,
      residual: null,
      rawTestStatus: 'NOT_RUN',
    },
    {
      checkId: 'GT-07',
      name: 'Seam Glue Continuity & State Thresholds',
      sourceModule: 'src/math/verification.ts',
      sourceSymbol: 'runGoldenTests[GT-07]',
      inputsOrigin: ['ANALYTICAL'],
      referenceOrigin: [],
      mathModel: 'Самосогласованность антипериодичности шва r(0,v) = r(2pi,-v) и тождества W=4R в evaluateMobiusPosition + classifyGeometryState',
      methodId: 'mobius.evaluateMobiusPosition + classifyGeometryState',
      domainOfValidity: 'Аналитическое параметрическое представление (не проверяет дискретные 3D-разрывы сетки)',
      primaryRouteNodes: ['mobius.evaluateMobiusPosition', 'mobius.classifyGeometryState'],
      referenceRouteNodes: [],
      dependsOn: ['GT-01'],
      claimedClass: 'SELF_CONSISTENCY',
      isIndependentProven: true,
      coverageRatio: 1.0,
      epistemicTag: 'PROVEN',
      tolerance: 1e-13,
      residual: null,
      rawTestStatus: 'NOT_RUN',
    },
    {
      checkId: 'GT-08',
      name: 'Quotient Topology & Non-Orientability',
      sourceModule: 'src/math/verification.ts',
      sourceSymbol: 'runGoldenTests[GT-08]',
      inputsOrigin: ['DISCRETE_MESH'],
      referenceOrigin: [],
      mathModel: 'Комбинаторный инспектор topology.inspectMeshTopology на комплексах, порождённых topology.buildQuotientMesh (Мёбиус vs контрольный цилиндр)',
      methodId: 'topology.buildQuotientMesh + topology.inspectMeshTopology',
      domainOfValidity: 'Внутренняя согласованность генератора и инспектора в topology.ts при nu >= 16, чётное nv >= 4',
      primaryRouteNodes: ['topology.buildQuotientMesh', 'topology.inspectMeshTopology'],
      referenceRouteNodes: [],
      dependsOn: [],
      claimedClass: 'SELF_CONSISTENCY',
      isIndependentProven: true,
      coverageRatio: 1.0,
      epistemicTag: 'PROVEN',
      tolerance: 0,
      residual: null,
      rawTestStatus: 'NOT_RUN',
    },
    {
      checkId: 'GT-09',
      name: 'Inverse Map & 9-Param Identity Integrity',
      sourceModule: 'src/math/verification.ts',
      sourceSymbol: 'runGoldenTests[GT-09]',
      inputsOrigin: ['ANALYTICAL'],
      referenceOrigin: ['ANALYTICAL'],
      mathModel: 'Round-trip проверка Гаусса-Ньютона solveLocalInverseMap / findPreimageSet (внутри на каждом шаге вызывает evaluateMobiusPosition и evaluateMobiusDerivatives) + инъективность 9-параметрического ID',
      referenceMathModel: 'Прямая генерация target3D = evaluateMobiusPosition(...) из того же mobius.ts',
      methodId: 'inverseMap.solveLocalInverseMap + canonicalState.buildConfigurationId',
      referenceMethodId: 'mobius.evaluateMobiusPosition',
      domainOfValidity: 'Проверяет сходимость обратного солвера относительно встроенного в него mobius.ts, но НЕ проверяет корректность самой r(u,v)',
      primaryRouteNodes: [
        'inverseMap.solveLocalInverseMap',
        'inverseMap.findPreimageSet',
        'mobius.evaluateMobiusPosition',
        'mobius.evaluateMobiusDerivatives',
        'canonicalState.buildSemanticId',
        'canonicalState.buildConfigurationId',
      ],
      referenceRouteNodes: ['mobius.evaluateMobiusPosition'],
      sharedHarnessNodes: ['mobius.evaluateMobiusPosition'],
      dependsOn: ['GT-01'],
      claimedClass: 'SELF_CONSISTENCY',
      isIndependentProven: true,
      coverageRatio: 1.0,
      epistemicTag: 'VERIFIED-NUM',
      tolerance: 1e-11,
      residual: null,
      rawTestStatus: 'NOT_RUN',
    },
    {
      checkId: 'GT-10',
      name: 'Bending Energy GL Quadrature Convergence',
      sourceModule: 'src/math/verification.ts',
      sourceSymbol: 'runGoldenTests[GT-10]',
      inputsOrigin: ['ANALYTICAL'],
      referenceOrigin: [],
      mathModel: 'Сходимость энергии изгиба ∫∫ (k1^2 + k2^2) J du dv по узлам GL 16->32->64 на одном computeLocalMetrics',
      methodId: 'quadrature.computeGaussLegendreBendingEnergy',
      domainOfValidity: 'Внутренняя квадратурная сходимость на регулярной поверхности R2.1 (иначе OPEN-QUESTION)',
      primaryRouteNodes: ['quadrature.computeGaussLegendreBendingEnergy', 'mobius.computeLocalMetrics'],
      referenceRouteNodes: [],
      dependsOn: ['GT-01', 'GT-02'],
      claimedClass: 'SELF_CONSISTENCY',
      isIndependentProven: true,
      coverageRatio: 1.0,
      epistemicTag: 'VERIFIED-NUM',
      tolerance: 1e-8,
      residual: null,
      rawTestStatus: 'NOT_RUN',
    },
    {
      checkId: 'GT-11',
      name: 'Twist Isolation, NOT_EVALUATED & Disconnected β₁ Guard',
      sourceModule: 'src/math/verification.ts',
      sourceSymbol: 'runGoldenTests[GT-11]',
      inputsOrigin: ['ANALYTICAL', 'DISCRETE_MESH'],
      referenceOrigin: [],
      mathModel: 'Контрактные защитные инварианты стенда: изоляция twistOffset!=0, ортогональность INVALID_DOMAIN и защита c!=1 => beta1=PENDING',
      methodId: 'classifyGeometryState + buildCanonicalState + inspectMeshTopology',
      domainOfValidity: 'Инвариант контрактов состояния стенда (STAND_INVARIANT)',
      primaryRouteNodes: [
        'mobius.classifyGeometryState',
        'canonicalState.buildCanonicalState',
        'topology.inspectMeshTopology',
      ],
      referenceRouteNodes: [],
      dependsOn: ['GT-01', 'GT-08'],
      claimedClass: 'SELF_CONSISTENCY',
      isIndependentProven: true,
      coverageRatio: 1.0,
      epistemicTag: 'PROVEN',
      tolerance: 0,
      residual: null,
      rawTestStatus: 'NOT_RUN',
    },
    {
      checkId: 'GT-12',
      name: 'Frame Holonomy, Parallel Transport & 720° Test',
      sourceModule: 'src/math/verification.ts',
      sourceSymbol: 'runGoldenTests[GT-12]',
      inputsOrigin: ['ANALYTICAL'],
      referenceOrigin: ['ANALYTICAL'],
      mathModel: 'Параллельный перенос Леви-Чивиты (analyzeMobiusHolonomy: Mobius 2pi/4pi и ControlCylinder 2pi) через evaluateCurveHolonomy',
      referenceMathModel: 'Отрицательный контроль FlaredOrientableCylinder (независимый evaluator без mobius.ts, но через тот же интегратор evaluateCurveHolonomy)',
      methodId: 'holonomy.analyzeMobiusHolonomy(evaluateCurveHolonomy)',
      referenceMethodId: 'holonomy.evaluateCurveHolonomy(FlaredCylinder)',
      domainOfValidity: 'Различные аналитические модели поверхностей, разделяющие общий численный интегратор Родрига evaluateCurveHolonomy',
      primaryRouteNodes: [
        'holonomy.analyzeMobiusHolonomy',
        'holonomy.createMobiusSurfaceEvaluator',
        'holonomy.createCylinderSurfaceEvaluator',
        'mobius.computeLocalMetrics',
        'holonomy.evaluateCurveHolonomy',
      ],
      referenceRouteNodes: [
        'holonomy.createFlaredCylinderSurfaceEvaluator',
        'holonomy.evaluateCurveHolonomy',
      ],
      sharedObjectRootNodes: ['params:MobiusParams'],
      sharedHarnessNodes: ['holonomy.evaluateCurveHolonomy'],
      dependsOn: ['GT-01', 'GT-02'],
      claimedClass: 'CROSS_FORMULATION',
      isIndependentProven: true,
      coverageRatio: 1.0,
      epistemicTag: 'VERIFIED-NUM',
      tolerance: 1e-9,
      residual: null,
      rawTestStatus: 'NOT_RUN',
    },
    {
      checkId: 'GT-13',
      name: 'Independent Discrete Geometry & Mismatch Cross-Check',
      sourceModule: 'src/math/verification.ts',
      sourceSymbol: 'runGoldenTests[GT-13]',
      inputsOrigin: ['DISCRETE_MESH', 'SPATIAL_R3'],
      referenceOrigin: ['ANALYTICAL'],
      targetSubjectOrigin: 'DISCRETE_MESH',
      mathModel: 'Изолированный дискретный движок discreteGeometry.computeDiscreteMeshGeometry (угловой дефект K_disc, котангенсный |H_disc|, Гаусс-Бонне 2pi*chi, без импорта mobius.ts)',
      referenceMathModel: 'Аналитические K, |H|, n_ana в computeLocalMetrics + сходимость при измельчении сетки',
      methodId: 'discreteGeometry.computeDiscreteMeshGeometry',
      referenceMethodId: 'mobius.computeLocalMetrics + quadrature.computeGaussLegendreArea',
      domainOfValidity: 'Различные вычислительные движки, но вершины триангуляции сэмплированы из evaluateMobiusPosition (общий корень координат сетки)',
      primaryRouteNodes: [
        'topology.buildQuotientMesh',
        'discreteGeometry.computeDiscreteMeshGeometry',
        'mesh:evaluateMobiusPosition-vertex-sampling',
      ],
      referenceRouteNodes: [
        'mobius.computeLocalMetrics',
        'quadrature.computeGaussLegendreArea',
        'mesh:evaluateMobiusPosition-vertex-sampling',
      ],
      sharedObjectRootNodes: ['mesh:evaluateMobiusPosition-vertex-sampling'],
      dependsOn: ['GT-01', 'GT-02', 'GT-08'],
      claimedClass: 'CROSS_ORIGIN',
      isIndependentProven: true,
      coverageRatio: 1.0,
      epistemicTag: 'VERIFIED-NUM',
      tolerance: 1e-10,
      residual: null,
      rawTestStatus: 'NOT_RUN',
    },
    {
      checkId: 'GT-14',
      name: 'Surface Area Cross-Check (Discrete vs GL vs Simpson)',
      sourceModule: 'src/math/verification.ts',
      sourceSymbol: 'runGoldenTests[GT-14]',
      inputsOrigin: ['DISCRETE_MESH', 'SPATIAL_R3'],
      referenceOrigin: ['ANALYTICAL'],
      targetSubjectOrigin: 'DISCRETE_MESH',
      mathModel: 'Сумма площадей треугольников в R^3 (totalDiscreteArea) + сходимость O(h^2)',
      referenceMathModel: '32x32 Гаусс-Лежандр и 2D-квадратура Симпсона по аналитическому Якобиану J (обе через computeLocalMetrics)',
      methodId: 'discreteGeometry.computeDiscreteMeshGeometry(totalDiscreteArea)',
      referenceMethodId: 'quadrature.computeGaussLegendreArea + quadrature.computeSimpsonArea',
      domainOfValidity: 'Независимое вычисление площади по триангуляции, но вершины сетки сэмплированы из evaluateMobiusPosition (общий корень координат)',
      primaryRouteNodes: [
        'topology.buildQuotientMesh',
        'discreteGeometry.computeDiscreteMeshGeometry',
        'mesh:evaluateMobiusPosition-vertex-sampling',
      ],
      referenceRouteNodes: [
        'quadrature.computeGaussLegendreArea',
        'quadrature.computeSimpsonArea',
        'mesh:evaluateMobiusPosition-vertex-sampling',
      ],
      sharedObjectRootNodes: ['mesh:evaluateMobiusPosition-vertex-sampling'],
      dependsOn: ['GT-01', 'GT-05', 'GT-08'],
      claimedClass: 'CROSS_ORIGIN',
      isIndependentProven: true,
      coverageRatio: 1.0,
      epistemicTag: 'VERIFIED-NUM',
      tolerance: null,
      residual: null,
      rawTestStatus: 'NOT_RUN',
    },
  ];
}

/**
 * Связывает канонические паспорта GT-01..GT-14 с результатами реального прогона runGoldenTests(params)
 * и выполняет полный аудит происхождения с разделением VerificationStatus и IndependenceVerdict.
 */
export function evaluateGTProvenanceRegistry(params: MobiusParams): ProvenanceRegistryReport {
  const goldenResults = runGoldenTests(params);
  const gtMap = new Map(goldenResults.map((r) => [r.id, r]));

  const entries = createCanonicalGTProvenanceEntries().map((entry) => {
    const gt = gtMap.get(entry.checkId);
    if (!gt) return entry;
    return {
      ...entry,
      epistemicTag: gt.epistemicTag,
      tolerance: gt.tolerance,
      residual: gt.residual,
      rawTestStatus: gt.status,
    };
  });

  return auditProvenanceRegistry(entries, goldenResults);
}
