/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import type {
  GeometryPassport,
  GoldenTestResult,
  MobiusCanonicalState,
  Point2D,
} from '../types';
import { computeLocalMetrics } from '../math/mobius';
import { findPreimageSet } from '../math/inverseMap';
import { MOBIUS_PRESETS } from '../math/presets';
import { buildCanonicalState, buildGeometryPassport } from '../math/canonicalState';
import { buildSliceProfile, compareCanonicalStates, type SliceSampleNode } from '../utils/geometryCompare';
import { useI18n } from '../locales/i18n';
import type { SliceConfig } from './ParameterRail';
import { VerificationPanel } from './VerificationPanel';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Compass,
  Cpu,
  FileText,
  GitCompare,
  Layers,
  Network,
  RotateCw,
  Scissors,
  ShieldCheck,
  Zap,
} from 'lucide-react';

export type ConsoleTabId =
  | 'geometry'
  | 'curvature'
  | 'topology'
  | 'holonomy'
  | 'sections'
  | 'discrete'
  | 'verification'
  | 'passport';

interface AnalysisConsoleProps {
  canonicalState: MobiusCanonicalState;
  testResults: GoldenTestResult[];
  selectedPoint: Point2D | null;
  sliceConfig: SliceConfig;
  activeTab: ConsoleTabId;
  onSelectTab: (tab: ConsoleTabId) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onOpenPassportModal: () => void;
}

const SvgProfileChart: React.FC<{
  title: string;
  nodes: SliceSampleNode[];
  accessor: (n: SliceSampleNode) => number;
  stroke: string;
  minLabel: string;
  maxLabel: string;
  axisLabel: string;
}> = ({ title, nodes, accessor, stroke, minLabel, maxLabel, axisLabel }) => {
  const width = 340;
  const height = 110;
  const padX = 10;
  const padY = 14;

  const vals = nodes.map(accessor).filter((v) => Number.isFinite(v));
  const rawMin = vals.length > 0 ? Math.min(...vals) : 0;
  const rawMax = vals.length > 0 ? Math.max(...vals) : 1;
  const span = Math.abs(rawMax - rawMin) < 1e-12 ? 1 : rawMax - rawMin;
  const minV = rawMin;
  const maxV = Math.abs(rawMax - rawMin) < 1e-12 ? rawMin + 1 : rawMax;

  const points = nodes
    .map((n, idx) => {
      const x = padX + (idx / Math.max(1, nodes.length - 1)) * (width - 2 * padX);
      const val = accessor(n);
      const norm = Number.isFinite(val) ? (val - minV) / span : 0.5;
      const y = height - padY - norm * (height - 2 * padY);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const zeroInRange = rawMin <= 0 && rawMax >= 0 && Math.abs(rawMax - rawMin) > 1e-12;
  const zeroY = zeroInRange ? height - padY - ((0 - minV) / span) * (height - 2 * padY) : null;

  return (
    <div className="bg-[#0a0e16] border border-slate-800/90 rounded-lg p-2.5 space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-200">{title}</span>
        <span className="font-mono text-[11px] text-slate-400">{axisLabel}</span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[74px] bg-[#070a10] rounded border border-slate-800/80"
        role="img"
        aria-label={title}
      >
        {zeroY !== null && (
          <line
            x1={padX}
            y1={zeroY}
            x2={width - padX}
            y2={zeroY}
            stroke="rgba(148,163,184,0.35)"
            strokeDasharray="4 3"
            strokeWidth="1"
          />
        )}
        <polyline fill="none" stroke={stroke} strokeWidth="2" points={points} />
      </svg>

      <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
        <span>
          {minLabel}: <strong className="text-slate-200">{rawMin.toFixed(5)}</strong>
        </span>
        <span>
          {maxLabel}: <strong className="text-slate-200">{rawMax.toFixed(5)}</strong>
        </span>
      </div>
    </div>
  );
};

export const AnalysisConsole: React.FC<AnalysisConsoleProps> = ({
  canonicalState,
  testResults,
  selectedPoint,
  sliceConfig,
  activeTab,
  onSelectTab,
  isCollapsed,
  onToggleCollapse,
  onOpenPassportModal,
}) => {
  const { t } = useI18n();
  const {
    params,
    stats,
    topologySignature,
    topologyConformance,
    holonomy,
    discreteComparison,
    inputValidation,
    inputErrors,
  } = canonicalState;

  const activePt = selectedPoint ?? { u: Math.PI, v: 0 };

  // Reference baseline selection for pat-reference-experiment-dual-workspace
  const [referencePresetId, setReferencePresetId] = useState<string>(MOBIUS_PRESETS[0].id);
  const referencePreset = useMemo(
    () => MOBIUS_PRESETS.find((p) => p.id === referencePresetId) ?? MOBIUS_PRESETS[0],
    [referencePresetId]
  );
  const referenceState = useMemo(() => buildCanonicalState(referencePreset.params), [referencePreset]);
  const comparisonDelta = useMemo(
    () => compareCanonicalStates(referenceState, canonicalState),
    [referenceState, canonicalState]
  );

  const localMetrics = useMemo(() => {
    if (inputValidation !== 'OK') return null;
    return computeLocalMetrics(activePt.u, activePt.v, params);
  }, [activePt.u, activePt.v, params, inputValidation]);

  const preimages = useMemo(() => {
    if (!localMetrics || inputValidation !== 'OK') return null;
    return findPreimageSet(localMetrics.pos, params, 12, 5);
  }, [localMetrics, params, inputValidation]);

  const sliceProfile = useMemo(() => {
    const fixedVal = sliceConfig.mode === 'u' ? sliceConfig.uValue : sliceConfig.vValue;
    return buildSliceProfile(params, sliceConfig.mode, fixedVal, 65);
  }, [params, sliceConfig.mode, sliceConfig.uValue, sliceConfig.vValue]);

  const [inlinePassport, setInlinePassport] = useState<GeometryPassport | null>(null);
  useEffect(() => {
    if (activeTab !== 'passport') return;
    let cancelled = false;
    buildGeometryPassport(canonicalState, testResults, canonicalState.identity.configurationId).then((res) => {
      if (!cancelled) setInlinePassport(res);
    });
    return () => {
      cancelled = true;
    };
  }, [activeTab, canonicalState, testResults]);

  const tabItems: Array<{ id: ConsoleTabId; label: string; icon: React.ReactNode }> = [
    { id: 'geometry', label: t.tabs.geometry, icon: <Cpu className="w-3.5 h-3.5" /> },
    { id: 'curvature', label: t.tabs.curvature, icon: <Zap className="w-3.5 h-3.5" /> },
    { id: 'topology', label: t.tabs.topology, icon: <Network className="w-3.5 h-3.5" /> },
    { id: 'holonomy', label: t.tabs.holonomy, icon: <RotateCw className="w-3.5 h-3.5" /> },
    { id: 'sections', label: t.tabs.sections, icon: <Scissors className="w-3.5 h-3.5" /> },
    { id: 'discrete', label: t.tabs.discrete, icon: <GitCompare className="w-3.5 h-3.5" /> },
    { id: 'verification', label: t.tabs.verification, icon: <ShieldCheck className="w-3.5 h-3.5" /> },
    { id: 'passport', label: t.tabs.passport, icon: <FileText className="w-3.5 h-3.5" /> },
  ];

  const formatDelta = (val: number | null, exponential = false) => {
    if (val === null || !Number.isFinite(val)) return t.console.verification.na;
    const sign = val > 0 ? '+' : '';
    return exponential ? `${sign}${val.toExponential(2)}` : `${sign}${val.toFixed(6)}`;
  };

  return (
    <section className="bg-[#0d121b] flex flex-col h-full min-h-0">
      {/* Tab Bar */}
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-800/90 bg-[#0a0e16] shrink-0">
        <div
          role="tablist"
          aria-label="Analytical Console"
          className="flex items-center gap-1 overflow-x-auto console-scroll py-0.5"
        >
          {tabItems.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`console-tab-${tab.id}`}
                onClick={() => {
                  onSelectTab(tab.id);
                  if (isCollapsed) onToggleCollapse();
                }}
                className={`px-2.5 py-1.5 rounded text-xs font-medium flex items-center gap-1.5 whitespace-nowrap border transition-colors ${
                  active
                    ? 'bg-sky-600 border-sky-500 text-white'
                    : 'bg-transparent border-transparent text-slate-300 hover:bg-slate-900 hover:text-white'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={isCollapsed ? t.nav.consoleExpand : t.nav.consoleCollapse}
          title={isCollapsed ? t.nav.consoleExpand : t.nav.consoleCollapse}
          className="p-1.5 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white shrink-0"
        >
          {isCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Tab Content */}
      {!isCollapsed && (
        <div className="flex-1 overflow-y-auto console-scroll p-3 lg:p-4">
          {inputValidation !== 'OK' || !stats ? (
            <div className="bg-rose-950/50 border border-rose-500/45 rounded-xl p-4 text-rose-100 space-y-1.5">
              <h3 className="text-sm font-semibold">{t.console.invalidDomainTitle}</h3>
              <ul className="list-disc pl-5 text-xs space-y-1">
                {inputErrors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          ) : (
            <>
              {/* TAB 1: GEOMETRY + REFERENCE VS ACTIVE COMPARISON */}
              {activeTab === 'geometry' && (
                <div className="space-y-4">
                  {/* Global Differential Invariants */}
                  <div className="bg-[#121926] border border-slate-800 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-white">{t.console.geometry.globalTitle}</h3>
                        <p className="text-xs text-slate-400">
                          {t.console.geometry.globalSubtitle} ({canonicalState.identity.semanticId})
                        </p>
                      </div>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-sky-950/60 text-sky-300 border border-sky-500/35">
                        {stats.bendingEnergyConvergence.epistemicTag}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 font-mono tabular-nums">
                      <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                        <div className="text-[11px] font-sans text-slate-400">{t.console.geometry.surfaceAreaGL}</div>
                        <div className="text-lg font-bold text-white mt-0.5">
                          {Number.isFinite(stats.quadratureArea) ? stats.quadratureArea.toFixed(6) : 'SINGULAR'}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {t.console.geometry.gridEstimate} ({stats.sampleGridNu}×{stats.sampleGridNv}): {stats.surfaceArea.toFixed(6)}
                        </div>
                      </div>

                      <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                        <div className="text-[11px] font-sans text-slate-400">{t.console.geometry.bendingEnergyGL}</div>
                        <div className="text-lg font-bold text-white mt-0.5">
                          {Number.isFinite(stats.quadratureBendingEnergy)
                            ? stats.quadratureBendingEnergy.toFixed(6)
                            : 'UNDEFINED'}
                        </div>
                        <div className="text-[11px] text-indigo-300 mt-0.5">
                          {stats.bendingEnergyConvergence.isRegular
                            ? `Δ(32→64): ${stats.bendingEnergyConvergence.diff32to64.toExponential(2)}`
                            : stats.bendingEnergyConvergence.diagnosticError || t.console.geometry.regularityLost}
                        </div>
                      </div>

                      <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                        <div className="text-[11px] font-sans text-slate-400">{t.console.geometry.minJacobian}</div>
                        <div className="text-lg font-bold text-emerald-300 mt-0.5">{stats.minJacobian.toFixed(5)}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {t.console.geometry.condNumber}: {stats.maxConditionNumber.toFixed(2)}
                        </div>
                      </div>

                      <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                        <div className="text-[11px] font-sans text-slate-400">{t.console.geometry.seamResidual}</div>
                        <div className="text-lg font-bold text-sky-300 mt-0.5">
                          {stats.seamMaxResidual.toExponential(2)}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          (0, v) ~ (2π, -v)
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Reference vs Active Dual-Workspace Comparison */}
                  <div className="bg-[#121926] border border-slate-800 rounded-xl p-4 space-y-3" data-testid="reference-comparison-panel">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                          <GitCompare className="w-4 h-4 text-sky-400" />
                          <span>{t.console.geometry.comparisonTitle}</span>
                        </h3>
                        <p className="text-xs text-slate-400">{t.console.geometry.comparisonSubtitle}</p>
                      </div>

                      <div className="flex items-center gap-2">
                        <label htmlFor="ref-preset-select" className="text-xs text-slate-400">
                          {t.console.geometry.referenceSelectLabel}:
                        </label>
                        <select
                          id="ref-preset-select"
                          value={referencePresetId}
                          onChange={(e) => setReferencePresetId(e.target.value)}
                          className="bg-[#0a0e16] border border-slate-700 rounded px-2.5 py-1 text-xs text-slate-100"
                        >
                          {MOBIUS_PRESETS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {t.presets[p.id]?.name ?? p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {comparisonDelta.areIdenticalConfig && (
                      <div className="text-xs font-mono text-emerald-300 bg-emerald-950/35 border border-emerald-500/30 px-3 py-1.5 rounded">
                        {t.console.geometry.identicalState}
                      </div>
                    )}

                    <div className="overflow-x-auto">
                      <table className="w-full text-xs font-mono tabular-nums border-collapse">
                        <thead>
                          <tr className="border-b border-slate-800 text-slate-400 font-sans text-left">
                            <th className="py-1.5 pr-3 font-medium">{t.console.geometry.metricColumn}</th>
                            <th className="py-1.5 px-3 font-medium">{t.console.geometry.referenceColumn}</th>
                            <th className="py-1.5 px-3 font-medium">{t.console.geometry.activeColumn}</th>
                            <th className="py-1.5 pl-3 font-medium">{t.console.geometry.deltaColumn}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70 text-slate-200">
                          <tr>
                            <td className="py-1.5 pr-3 font-sans text-slate-300">{t.console.geometry.rowState}</td>
                            <td className="py-1.5 px-3">{referenceState.geometryState}</td>
                            <td className="py-1.5 px-3 text-sky-300">{canonicalState.geometryState}</td>
                            <td className="py-1.5 pl-3 text-amber-300">
                              {comparisonDelta.stateChanged
                                ? `${referenceState.geometryState} → ${canonicalState.geometryState}`
                                : '—'}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-1.5 pr-3 font-sans text-slate-300">{t.console.geometry.rowAreaGL}</td>
                            <td className="py-1.5 px-3">{referenceState.stats?.quadratureArea.toFixed(6) ?? '—'}</td>
                            <td className="py-1.5 px-3">{stats.quadratureArea.toFixed(6)}</td>
                            <td className="py-1.5 pl-3 text-sky-300">{formatDelta(comparisonDelta.areaDelta)}</td>
                          </tr>
                          <tr>
                            <td className="py-1.5 pr-3 font-sans text-slate-300">{t.console.geometry.rowBendingGL}</td>
                            <td className="py-1.5 px-3">
                              {referenceState.stats?.quadratureBendingEnergy.toFixed(6) ?? '—'}
                            </td>
                            <td className="py-1.5 px-3">{stats.quadratureBendingEnergy.toFixed(6)}</td>
                            <td className="py-1.5 pl-3 text-sky-300">{formatDelta(comparisonDelta.bendingDelta)}</td>
                          </tr>
                          <tr>
                            <td className="py-1.5 pr-3 font-sans text-slate-300">{t.console.geometry.rowMinJ}</td>
                            <td className="py-1.5 px-3">{referenceState.stats?.minJacobian.toFixed(5) ?? '—'}</td>
                            <td className="py-1.5 px-3">{stats.minJacobian.toFixed(5)}</td>
                            <td className="py-1.5 pl-3">{formatDelta(comparisonDelta.minJacobianDelta)}</td>
                          </tr>
                          <tr>
                            <td className="py-1.5 pr-3 font-sans text-slate-300">{t.console.geometry.rowHolonomy2Pi}</td>
                            <td className="py-1.5 px-3">
                              {referenceState.holonomy?.centerline2Pi.holonomyDeterminant ?? '—'}
                            </td>
                            <td className="py-1.5 px-3">{holonomy?.centerline2Pi.holonomyDeterminant ?? '—'}</td>
                            <td className="py-1.5 pl-3">
                              {referenceState.holonomy?.centerline2Pi.holonomyDeterminant ===
                              holonomy?.centerline2Pi.holonomyDeterminant
                                ? '0'
                                : 'Δ'}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-1.5 pr-3 font-sans text-slate-300">
                              {t.console.geometry.rowDiscreteAreaDiff}
                            </td>
                            <td className="py-1.5 px-3">
                              {referenceState.discreteComparison?.comparison.areaRelativeDiff.toExponential(2) ?? '—'}
                            </td>
                            <td className="py-1.5 px-3">
                              {discreteComparison?.comparison.areaRelativeDiff.toExponential(2) ?? '—'}
                            </td>
                            <td className="py-1.5 pl-3">
                              {formatDelta(comparisonDelta.discreteAreaDiffDelta, true)}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Local Point & Preimage Summary */}
                  {localMetrics && (
                    <div className="bg-[#121926] border border-slate-800 rounded-xl p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Compass className="w-4 h-4 text-sky-400" />
                          <h3 className="text-sm font-semibold text-white">{t.console.geometry.positionNormalTitle}</h3>
                        </div>
                        <span className="text-xs font-mono text-slate-400">
                          (u={activePt.u.toFixed(4)}, v={activePt.v.toFixed(4)}) • {t.console.geometry.preimageLabel}:{' '}
                          <strong className="text-slate-200">{preimages ? preimages.candidates.length : 0}</strong> (
                          {preimages?.status})
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 font-mono text-xs tabular-nums">
                        <div className="bg-[#0a0e16] p-2.5 rounded border border-slate-800 flex justify-between">
                          <span className="text-slate-400 font-sans">{t.console.geometry.positionVec}:</span>
                          <span className="text-white">
                            ({localMetrics.pos.x.toFixed(3)}, {localMetrics.pos.y.toFixed(3)}, {localMetrics.pos.z.toFixed(3)})
                          </span>
                        </div>
                        <div className="bg-[#0a0e16] p-2.5 rounded border border-slate-800 flex justify-between">
                          <span className="text-slate-400 font-sans">{t.console.geometry.unitNormal}:</span>
                          <span className="text-white">
                            {localMetrics.isRegular
                              ? `(${localMetrics.normal.x.toFixed(3)}, ${localMetrics.normal.y.toFixed(3)}, ${localMetrics.normal.z.toFixed(3)})`
                              : t.console.geometry.undefinedSingular}
                          </span>
                        </div>
                        <div className="bg-[#0a0e16] p-2.5 rounded border border-slate-800 flex justify-between">
                          <span className="text-slate-400 font-sans">{t.console.geometry.jacobianNorm}:</span>
                          <span className="text-emerald-300">{localMetrics.jacobian.toFixed(5)}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: CURVATURE & FUNDAMENTAL FORMS */}
              {activeTab === 'curvature' && (
                <div className="bg-[#121926] border border-slate-800 rounded-xl p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                        <Activity className="w-4 h-4 text-emerald-400" />
                        <span>{t.console.curvature.title}</span>
                      </h3>
                      <p className="text-xs text-slate-400">{t.console.curvature.subtitle}</p>
                    </div>
                    <span className="text-xs font-mono text-sky-300 bg-[#0a0e16] border border-slate-800 px-2.5 py-1 rounded">
                      {t.console.curvature.atPointLabel}: ({activePt.u.toFixed(3)}, {activePt.v.toFixed(3)})
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-xs tabular-nums">
                    <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                      <div className="font-sans text-slate-400 mb-1">
                        {t.console.curvature.sampledRangeK} ({stats.sampleGridNu}×{stats.sampleGridNv})
                      </div>
                      <div className="text-base font-bold text-white">
                        [{stats.sampledMinK.toFixed(5)}, {stats.sampledMaxK.toFixed(5)}]
                      </div>
                    </div>
                    <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                      <div className="font-sans text-slate-400 mb-1">
                        {t.console.curvature.sampledRangeAbsH} ({stats.sampleGridNu}×{stats.sampleGridNv})
                      </div>
                      <div className="text-base font-bold text-emerald-300">
                        [{stats.sampledMinAbsH.toFixed(5)}, {stats.sampledMaxAbsH.toFixed(5)}]
                      </div>
                    </div>
                  </div>

                  {localMetrics && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-mono text-xs tabular-nums">
                      <div className="bg-[#0a0e16] p-3.5 rounded-lg border border-slate-800 space-y-2">
                        <div className="font-sans text-xs font-semibold text-indigo-300 uppercase tracking-wider flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5" />
                          <span>{t.console.curvature.fundamentalTitle}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">{t.console.curvature.firstForm}:</span>
                          <span className="text-white">
                            ({localMetrics.E.toFixed(4)}, {localMetrics.F.toFixed(4)}, {localMetrics.G.toFixed(4)})
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">{t.console.curvature.secondForm}:</span>
                          <span className="text-white">
                            ({localMetrics.e.toFixed(4)}, {localMetrics.f.toFixed(4)}, {localMetrics.g.toFixed(4)})
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">{t.console.curvature.condI}:</span>
                          <span className="text-sky-300">{localMetrics.conditionNumber.toFixed(3)}</span>
                        </div>
                      </div>

                      <div className="bg-[#0a0e16] p-3.5 rounded-lg border border-slate-800 space-y-2">
                        <div className="font-sans text-xs font-semibold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                          <Zap className="w-3.5 h-3.5" />
                          <span>{t.console.curvature.localCurvaturesTitle}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">{t.console.curvature.gaussianK}:</span>
                          <span className={localMetrics.K < 0 ? 'text-rose-300' : 'text-emerald-300'}>
                            {localMetrics.K.toFixed(6)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">{t.console.curvature.invariantAbsH}:</span>
                          <span className="text-sky-300">{localMetrics.absH.toFixed(6)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">{t.console.curvature.signedH}:</span>
                          <span className="text-slate-200">{localMetrics.H.toFixed(6)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">{t.console.curvature.principalK12}:</span>
                          <span className="text-white">
                            [{localMetrics.k1.toFixed(4)}, {localMetrics.k2.toFixed(4)}]
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: TOPOLOGY */}
              {activeTab === 'topology' && topologySignature && (
                <div className="bg-[#121926] border border-slate-800 rounded-xl p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                        <Network className="w-4 h-4 text-indigo-400" />
                        <span>{t.console.topology.title}</span>
                      </h3>
                      <p className="text-xs text-slate-400">{t.console.topology.subtitle}</p>
                    </div>
                    <span className="text-[11px] font-mono px-2.5 py-0.5 rounded bg-emerald-950/60 text-emerald-300 border border-emerald-500/35">
                      {t.console.epistemicLabels.PROVEN} • {topologyConformance}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono text-xs tabular-nums">
                    <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                      <div className="font-sans text-slate-400">{t.console.topology.componentsC}</div>
                      <div className="text-lg font-bold text-white mt-0.5">{topologySignature.c}</div>
                    </div>
                    <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                      <div className="font-sans text-slate-400">{t.console.topology.eulerChi}</div>
                      <div className="text-lg font-bold text-white mt-0.5">{topologySignature.chi}</div>
                    </div>
                    <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                      <div className="font-sans text-slate-400">{t.console.topology.betti1}</div>
                      <div className="text-lg font-bold text-white mt-0.5">
                        {topologySignature.beta1 !== null ? topologySignature.beta1 : t.console.topology.pending}
                      </div>
                    </div>
                    <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                      <div className="font-sans text-slate-400">{t.console.topology.boundaryB}</div>
                      <div className="text-lg font-bold text-sky-300 mt-0.5">{topologySignature.b}</div>
                    </div>
                    <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                      <div className="font-sans text-slate-400">{t.console.topology.nonOrientableOmega}</div>
                      <div className="text-sm font-bold text-amber-300 mt-0.5">
                        {topologySignature.omega} (
                        {topologySignature.omega === 1
                          ? t.console.topology.nonOrientableText
                          : t.console.topology.orientableText}
                        )
                      </div>
                    </div>
                  </div>

                  <div className="text-xs font-mono text-slate-300 bg-[#0a0e16] border border-slate-800 rounded-lg p-3">
                    {t.console.topology.complexStats}: |V|={topologySignature.verticesCount}, |E|=
                    {topologySignature.edgesCount}, |F|={topologySignature.facesCount}, ∂E=
                    {topologySignature.boundaryEdgesCount} • {t.console.topology.vertexStars}:{' '}
                    <strong className={topologySignature.isManifold ? 'text-emerald-300' : 'text-rose-300'}>
                      {topologySignature.isManifold ? t.console.topology.verified : t.console.topology.failed}
                    </strong>
                    {topologySignature.beta1Note ? ` • ${topologySignature.beta1Note}` : ''}
                  </div>
                </div>
              )}

              {/* TAB 4: HOLONOMY (R2.1 A1) */}
              {activeTab === 'holonomy' && holonomy && (
                <div className="bg-[#121926] border border-slate-800 rounded-xl p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                        <RotateCw className="w-4 h-4 text-cyan-400" />
                        <span>{t.console.holonomy.title}</span>
                      </h3>
                      <p className="text-xs text-slate-400">{t.console.holonomy.subtitle}</p>
                    </div>
                    <span
                      className={`text-[11px] font-mono px-2.5 py-0.5 rounded border ${
                        holonomy.passesTwoTurnNonOrientability
                          ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/35'
                          : 'bg-amber-950/60 text-amber-300 border-amber-500/35'
                      }`}
                    >
                      {holonomy.passesTwoTurnNonOrientability
                        ? t.console.holonomy.restored720
                        : t.console.holonomy.openQuestion}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 font-mono text-xs tabular-nums">
                    <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                      <div className="font-sans text-slate-400">{t.console.holonomy.loop2Pi}</div>
                      <div className="text-base font-bold text-amber-300 mt-0.5">
                        det(H₂π) = {holonomy.centerline2Pi.holonomyDeterminant}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        {t.console.holonomy.normalDot} = {holonomy.centerline2Pi.continuousNormalDot.toFixed(6)}
                      </div>
                    </div>

                    <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                      <div className="font-sans text-slate-400">{t.console.holonomy.loop4Pi}</div>
                      <div className="text-base font-bold text-emerald-300 mt-0.5">
                        det(H₄π) = +{holonomy.centerline4Pi.holonomyDeterminant}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        {t.console.holonomy.restorationResidual} ={' '}
                        {holonomy.centerline4Pi.identityRestorationResidual.toExponential(2)}
                      </div>
                    </div>

                    <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                      <div className="font-sans text-slate-400">{t.console.holonomy.loopOffset4Pi}</div>
                      <div className="text-base font-bold text-cyan-300 mt-0.5">
                        Δθ_LC = {holonomy.offset4Pi.intrinsicTransportAngleRad.toFixed(4)} rad
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">{t.console.holonomy.curvatureRotation}</div>
                    </div>

                    <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                      <div className="font-sans text-slate-400">{t.console.holonomy.loopCylinder}</div>
                      <div className="text-base font-bold text-white mt-0.5">
                        det(H_cyl) = +{holonomy.controlCylinder2Pi.holonomyDeterminant}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        {t.console.holonomy.seamDot} = +{holonomy.controlCylinder2Pi.seamNormalDot.toFixed(6)}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 5: PARAMETRIC CROSS-SECTION PROFILES */}
              {activeTab === 'sections' && sliceProfile && (
                <div className="bg-[#121926] border border-slate-800 rounded-xl p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                        <Scissors className="w-4 h-4 text-cyan-400" />
                        <span>{t.console.sections.title}</span>
                      </h3>
                      <p className="text-xs text-slate-400">{t.console.sections.subtitle}</p>
                    </div>
                    <span className="text-[11px] font-mono px-2.5 py-0.5 rounded bg-cyan-950/60 text-cyan-200 border border-cyan-500/35">
                      {t.console.sections.epistemicNote}
                    </span>
                  </div>

                  <div className="text-xs font-mono text-sky-300 bg-[#0a0e16] border border-slate-800 px-3 py-1.5 rounded flex items-center justify-between">
                    <span>
                      {sliceProfile.mode === 'u'
                        ? t.console.sections.fixedUProfile
                        : t.console.sections.fixedVProfile}
                    </span>
                    <span>
                      {t.console.sections.currentCursor}:{' '}
                      {sliceProfile.mode === 'u'
                        ? `u₀ = ${sliceProfile.fixedValue.toFixed(3)}`
                        : `v₀ = ${sliceProfile.fixedValue.toFixed(3)}`}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <SvgProfileChart
                      title={t.console.sections.sliceZLabel}
                      nodes={sliceProfile.nodes}
                      accessor={(n) => n.z}
                      stroke="#38bdf8"
                      minLabel={t.console.sections.minLabel}
                      maxLabel={t.console.sections.maxLabel}
                      axisLabel={sliceProfile.mode === 'u' ? t.console.sections.axisV : t.console.sections.axisU}
                    />
                    <SvgProfileChart
                      title={t.console.sections.sliceKLabel}
                      nodes={sliceProfile.nodes}
                      accessor={(n) => n.K}
                      stroke="#fb7185"
                      minLabel={t.console.sections.minLabel}
                      maxLabel={t.console.sections.maxLabel}
                      axisLabel={sliceProfile.mode === 'u' ? t.console.sections.axisV : t.console.sections.axisU}
                    />
                    <SvgProfileChart
                      title={t.console.sections.sliceHLabel}
                      nodes={sliceProfile.nodes}
                      accessor={(n) => n.absH}
                      stroke="#34d399"
                      minLabel={t.console.sections.minLabel}
                      maxLabel={t.console.sections.maxLabel}
                      axisLabel={sliceProfile.mode === 'u' ? t.console.sections.axisV : t.console.sections.axisU}
                    />
                  </div>
                </div>
              )}

              {/* TAB 6: DISCRETE GEOMETRY (R2.1 B1) */}
              {activeTab === 'discrete' && discreteComparison && (
                <div className="bg-[#121926] border border-slate-800 rounded-xl p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                        <GitCompare className="w-4 h-4 text-emerald-400" />
                        <span>{t.console.discrete.title}</span>
                      </h3>
                      <p className="text-xs text-slate-400">{t.console.discrete.subtitle}</p>
                    </div>
                    <span className="text-[11px] font-mono px-2.5 py-0.5 rounded bg-emerald-950/60 text-emerald-300 border border-emerald-500/35">
                      {discreteComparison.comparison.epistemicTag} • {discreteComparison.comparison.gridNu}×
                      {discreteComparison.comparison.gridNv} {t.console.discrete.quotientMeshTag}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 font-mono text-xs tabular-nums">
                    <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                      <div className="font-sans text-slate-400">{t.console.discrete.discreteArea}</div>
                      <div className="text-base font-bold text-white mt-0.5">
                        {discreteComparison.discrete.totalDiscreteArea.toFixed(6)}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        {t.console.discrete.relDiffGL}: {discreteComparison.comparison.areaRelativeDiff.toExponential(2)}
                      </div>
                    </div>

                    <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                      <div className="font-sans text-slate-400">{t.console.discrete.gaussBonnet}</div>
                      <div className="text-base font-bold text-emerald-300 mt-0.5">
                        res = {discreteComparison.discrete.gaussBonnetResidual.toExponential(2)}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        {t.console.discrete.expected2PiChi} ={' '}
                        {discreteComparison.discrete.gaussBonnetExpected2PiChi.toFixed(4)}
                      </div>
                    </div>

                    <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                      <div className="font-sans text-slate-400">{t.console.discrete.l2Error}</div>
                      <div className="text-base font-bold text-sky-300 mt-0.5">
                        K: {discreteComparison.comparison.l2ErrorK.toExponential(2)}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        |H|: {discreteComparison.comparison.l2ErrorAbsH.toExponential(2)} (
                        {discreteComparison.comparison.interiorVerticesCompared} {t.console.discrete.interiorVerts})
                      </div>
                    </div>

                    <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                      <div className="font-sans text-slate-400">{t.console.discrete.mismatchTitle}</div>
                      <div className="text-base font-bold text-indigo-300 mt-0.5">
                        {t.console.discrete.mismatchMean}{' '}
                        {discreteComparison.comparison.meanVectorMismatch.toExponential(2)}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        {t.console.discrete.mismatchMax} {discreteComparison.comparison.maxVectorMismatch.toExponential(2)}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 7: VERIFICATION SUITE */}
              {activeTab === 'verification' && (
                <VerificationPanel params={params} initialResults={testResults} />
              )}

              {/* TAB 8: PASSPORT INLINE */}
              {activeTab === 'passport' && (
                <div className="bg-[#121926] border border-slate-800 rounded-xl p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                        <FileText className="w-4 h-4 text-sky-400" />
                        <span>{t.console.passportInline.title}</span>
                      </h3>
                      <p className="text-xs text-slate-400">{t.console.passportInline.subtitle}</p>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenPassportModal}
                      className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold rounded transition-colors"
                    >
                      {t.console.passportInline.openFullModal}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-xs">
                    <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                      <div className="font-sans text-slate-400 text-[11px]">
                        {t.console.passportInline.semanticIdLabel}
                      </div>
                      <div className="text-sky-300 mt-0.5 break-all">{canonicalState.identity.semanticId}</div>
                    </div>
                    <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                      <div className="font-sans text-slate-400 text-[11px]">
                        {t.console.passportInline.configurationIdLabel}
                      </div>
                      <div className="text-slate-200 mt-0.5 break-all">
                        {canonicalState.identity.configurationId}
                      </div>
                    </div>
                    <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                      <div className="font-sans text-slate-400 text-[11px]">
                        {t.console.passportInline.cacheKeyLabel}
                      </div>
                      <div className="text-slate-200 mt-0.5">{canonicalState.identity.cacheKey}</div>
                    </div>
                    <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                      <div className="font-sans text-slate-400 text-[11px]">
                        {t.console.passportInline.sha256Label}
                      </div>
                      <div className="text-emerald-300 mt-0.5 truncate">
                        {inlinePassport ? inlinePassport.contentDigest : t.passportModal.computing}
                      </div>
                    </div>
                  </div>

                  {inlinePassport && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-xs tabular-nums">
                      <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                        <span className="font-sans text-slate-400">{t.console.passportInline.mathStatusLabel}: </span>
                        <strong className="text-emerald-300">{inlinePassport.verificationSummary.status}</strong>
                      </div>
                      <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                        <span className="font-sans text-slate-400">{t.console.passportInline.activeScopeLabel}: </span>
                        <strong className="text-white">
                          {inlinePassport.verificationSummary.activeConfigPassed}/
                          {inlinePassport.verificationSummary.activeConfigTotal}
                        </strong>
                      </div>
                      <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                        <span className="font-sans text-slate-400">{t.console.passportInline.standScopeLabel}: </span>
                        <strong className="text-white">
                          {inlinePassport.verificationSummary.standInvariantPassed}/
                          {inlinePassport.verificationSummary.standInvariantTotal}
                        </strong>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
};
