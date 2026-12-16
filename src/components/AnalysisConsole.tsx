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
import {
  buildSliceProfile,
  compareCanonicalStates,
  computeChartCursorParamFromSvgX,
  findNearestSliceNodeIndex,
  findSelectedNodeIndexOnSlice,
  formatFixedNoNegZero,
  getSectionChartLabels,
  mapSliceParamToPoint2D,
  type SliceSampleNode,
} from '../utils/geometryCompare';
import { useI18n } from '../locales/i18n';
import type { SliceConfig } from './ParameterRail';
import { VerificationPanel } from './VerificationPanel';
import { ElementInspectorPanel } from './ElementInspectorPanel';
import type { MaterialFaceId } from '../mmgv/types';
import type { VisualFaceHighlight, VisualGeometryBundle } from '../mmgv/visualGeometry';
import { getStage5Labels } from '../mmgv/visualLabels';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Compass,
  Cpu,
  FileText,
  GitCompare,
  Layers,
  Microscope,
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
  | 'inspector'
  | 'verification'
  | 'passport';

interface AnalysisConsoleProps {
  canonicalState: MobiusCanonicalState;
  testResults: GoldenTestResult[];
  selectedPoint: Point2D | null;
  onSelectPoint: (pt: Point2D) => void;
  sliceConfig: SliceConfig;
  activeTab: ConsoleTabId;
  onSelectTab: (tab: ConsoleTabId) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onOpenPassportModal: () => void;
  visualBundle: VisualGeometryBundle | null;
  faceHighlight: VisualFaceHighlight | null;
  onSelectMaterialFaceId: (faceId: MaterialFaceId) => void;
}

const SvgProfileChart: React.FC<{
  testId: string;
  title: string;
  nodes: SliceSampleNode[];
  accessor: (n: SliceSampleNode) => number;
  stroke: string;
  minLabel: string;
  maxLabel: string;
  axisLabel: string;
  mode: 'u' | 'v';
  activeNodeIndex: number | null;
  isHovering: boolean;
  selectedNodeIndex: number | null;
  onHoverNodeIndex: (idx: number | null) => void;
  onSelectNodeIndex: (idx: number) => void;
  valueDecimals?: number;
}> = ({
  testId,
  title,
  nodes,
  accessor,
  stroke,
  minLabel,
  maxLabel,
  axisLabel,
  mode,
  activeNodeIndex,
  isHovering,
  selectedNodeIndex,
  onHoverNodeIndex,
  onSelectNodeIndex,
  valueDecimals = 5,
}) => {
  const width = 340;
  const height = 62;
  const padX = 10;
  const padY = 8;

  const vals = nodes.map(accessor).filter((v) => Number.isFinite(v));
  const rawMin = vals.length > 0 ? Math.min(...vals) : 0;
  const rawMax = vals.length > 0 ? Math.max(...vals) : 1;
  const span = Math.abs(rawMax - rawMin) < 1e-12 ? 1 : rawMax - rawMin;
  const minV = rawMin;

  const getCoord = (idx: number) => {
    const n = nodes[idx];
    const x = padX + (idx / Math.max(1, nodes.length - 1)) * (width - 2 * padX);
    const val = n ? accessor(n) : minV;
    const norm = Number.isFinite(val) ? (val - minV) / span : 0.5;
    const y = height - padY - norm * (height - 2 * padY);
    return { x, y, val };
  };

  const points = nodes
    .map((_, idx) => {
      const { x, y } = getCoord(idx);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const zeroInRange = rawMin <= 0 && rawMax >= 0 && Math.abs(rawMax - rawMin) > 1e-12;
  const zeroY = zeroInRange ? height - padY - ((0 - minV) / span) * (height - 2 * padY) : null;

  const resolveIndexFromClientX = (svgEl: SVGSVGElement, clientX: number): number | null => {
    if (nodes.length === 0) return null;
    const rect = svgEl.getBoundingClientRect();
    const param = computeChartCursorParamFromSvgX(clientX, rect.left, rect.width, width, padX, mode);
    const idx = findNearestSliceNodeIndex(nodes, param);
    return idx >= 0 ? idx : null;
  };

  const selectedCoord =
    selectedNodeIndex !== null && selectedNodeIndex >= 0 && selectedNodeIndex < nodes.length
      ? getCoord(selectedNodeIndex)
      : null;

  const hoverCoord =
    isHovering && activeNodeIndex !== null && activeNodeIndex >= 0 && activeNodeIndex < nodes.length
      ? getCoord(activeNodeIndex)
      : null;

  const displayCoord = hoverCoord ?? selectedCoord;

  const handleKeyDown = (e: React.KeyboardEvent<SVGSVGElement>) => {
    if (nodes.length === 0) return;
    const base = activeNodeIndex ?? selectedNodeIndex ?? Math.floor(nodes.length / 2);
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = Math.max(0, base - 1);
      onHoverNodeIndex(next);
      onSelectNodeIndex(next);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = Math.min(nodes.length - 1, base + 1);
      onHoverNodeIndex(next);
      onSelectNodeIndex(next);
    }
  };

  return (
    <div
      data-testid={testId}
      className="bg-[#0a0e16] border border-slate-800/90 rounded-lg p-1.5 space-y-1"
    >
      <div className="flex items-center justify-between gap-2 text-[11px] leading-tight">
        <span className="font-semibold text-slate-200 truncate">{title}</span>
        <span className="font-mono text-[10px] text-slate-400 shrink-0">{axisLabel}</span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        tabIndex={0}
        onPointerMove={(e) => {
          const idx = resolveIndexFromClientX(e.currentTarget, e.clientX);
          if (idx !== null) {
            onHoverNodeIndex(idx);
            if (e.buttons === 1) {
              onSelectNodeIndex(idx);
            }
          }
        }}
        onPointerLeave={() => onHoverNodeIndex(null)}
        onClick={(e) => {
          const idx = resolveIndexFromClientX(e.currentTarget, e.clientX);
          if (idx !== null) {
            onHoverNodeIndex(idx);
            onSelectNodeIndex(idx);
          }
        }}
        onKeyDown={handleKeyDown}
        data-testid={`${testId}-svg`}
        className="w-full h-[52px] bg-[#070a10] rounded border border-slate-800/80 cursor-crosshair select-none touch-none focus:outline-none focus:border-cyan-500/70"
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
        {selectedCoord && (
          <g data-testid={`${testId}-selected-marker`}>
            <line
              x1={selectedCoord.x}
              y1={padY / 2}
              x2={selectedCoord.x}
              y2={height - padY / 2}
              stroke="rgba(239,68,68,0.55)"
              strokeDasharray="3 2"
              strokeWidth="1"
            />
            <circle
              cx={selectedCoord.x}
              cy={selectedCoord.y}
              r={3.5}
              fill="#ef4444"
              stroke="#ffffff"
              strokeWidth="1.25"
            />
          </g>
        )}
        {hoverCoord && (
          <g data-testid={`${testId}-hover-cursor`}>
            <line
              x1={hoverCoord.x}
              y1={padY / 2}
              x2={hoverCoord.x}
              y2={height - padY / 2}
              stroke="#22d3ee"
              strokeDasharray="3 2"
              strokeWidth="1.2"
            />
            <circle
              cx={hoverCoord.x}
              cy={hoverCoord.y}
              r={3.5}
              fill="#22d3ee"
              stroke="#070a10"
              strokeWidth="1.25"
            />
          </g>
        )}
      </svg>

      <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-slate-400 tabular-nums leading-tight">
        <span>
          {minLabel}: <strong className="text-slate-200">{formatFixedNoNegZero(rawMin, valueDecimals)}</strong>
        </span>
        {displayCoord && (
          <span className={hoverCoord ? 'text-cyan-300 font-semibold' : 'text-rose-300 font-semibold'}>
            {formatFixedNoNegZero(displayCoord.val, valueDecimals)}
          </span>
        )}
        <span>
          {maxLabel}: <strong className="text-slate-200">{formatFixedNoNegZero(rawMax, valueDecimals)}</strong>
        </span>
      </div>
    </div>
  );
};

export const AnalysisConsole: React.FC<AnalysisConsoleProps> = ({
  canonicalState,
  testResults,
  selectedPoint,
  onSelectPoint,
  sliceConfig,
  activeTab,
  onSelectTab,
  isCollapsed,
  onToggleCollapse,
  onOpenPassportModal,
  visualBundle,
  faceHighlight,
  onSelectMaterialFaceId,
}) => {
  const { t, locale } = useI18n();
  const s5 = getStage5Labels(locale);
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

  const [hoverSliceIndex, setHoverSliceIndex] = useState<number | null>(null);
  useEffect(() => {
    setHoverSliceIndex(null);
  }, [sliceConfig.mode, sliceConfig.uValue, sliceConfig.vValue, params]);

  const sliceSelection = useMemo(
    () => findSelectedNodeIndexOnSlice(selectedPoint, sliceProfile),
    [selectedPoint, sliceProfile]
  );

  const activeSliceNodeIndex = hoverSliceIndex !== null ? hoverSliceIndex : sliceSelection.index;
  const activeSliceNode =
    sliceProfile && activeSliceNodeIndex !== null
      ? sliceProfile.nodes[activeSliceNodeIndex] ?? null
      : null;

  const handleSelectSliceNode = (idx: number) => {
    if (!sliceProfile) return;
    const node = sliceProfile.nodes[idx];
    if (!node) return;
    onSelectPoint(mapSliceParamToPoint2D(sliceProfile.mode, sliceProfile.fixedValue, node.param));
  };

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
    { id: 'inspector', label: s5.inspector.tabLabel, icon: <Microscope className="w-3.5 h-3.5" /> },
    { id: 'verification', label: t.tabs.verification, icon: <ShieldCheck className="w-3.5 h-3.5" /> },
    { id: 'passport', label: t.tabs.passport, icon: <FileText className="w-3.5 h-3.5" /> },
  ];

  const formatDelta = (val: number | null, exponential = false) => {
    if (val === null || !Number.isFinite(val)) return t.console.verification.na;
    if (exponential) {
      const sign = val > 0 ? '+' : '';
      return `${sign}${val.toExponential(2)}`;
    }
    const base = formatFixedNoNegZero(val, 6);
    if (base === '0.000000') return '0.000000';
    return val > 0 ? `+${base}` : base;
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
        <div className="flex-1 min-h-0 overflow-y-auto console-scroll p-2.5 lg:p-3">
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
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-sky-950/70 text-sky-200 border border-sky-500/40">
                            CANONICAL_REFERENCE (R2.1)
                          </span>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-950/70 text-emerald-200 border border-emerald-500/40">
                            ACTIVE_SPATIAL_STATE
                          </span>
                        </div>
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
                          (u={formatFixedNoNegZero(activePt.u, 4)}, v={formatFixedNoNegZero(activePt.v, 4)}) •{' '}
                          {t.console.geometry.preimageLabel}:{' '}
                          <strong className="text-slate-200">{preimages ? preimages.candidates.length : 0}</strong> (
                          {preimages?.status})
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 font-mono text-xs tabular-nums">
                        <div className="bg-[#0a0e16] p-2.5 rounded border border-slate-800 flex justify-between">
                          <span className="text-slate-400 font-sans">{t.console.geometry.positionVec}:</span>
                          <span className="text-white" data-testid="local-position-readout">
                            ({formatFixedNoNegZero(localMetrics.pos.x, 3)}, {formatFixedNoNegZero(localMetrics.pos.y, 3)},{' '}
                            {formatFixedNoNegZero(localMetrics.pos.z, 3)})
                          </span>
                        </div>
                        <div className="bg-[#0a0e16] p-2.5 rounded border border-slate-800 flex justify-between">
                          <span className="text-slate-400 font-sans">{t.console.geometry.unitNormal}:</span>
                          <span className="text-white" data-testid="local-normal-readout">
                            {localMetrics.isRegular
                              ? `(${formatFixedNoNegZero(localMetrics.normal.x, 3)}, ${formatFixedNoNegZero(
                                  localMetrics.normal.y,
                                  3
                                )}, ${formatFixedNoNegZero(localMetrics.normal.z, 3)})`
                              : t.console.geometry.undefinedSingular}
                          </span>
                        </div>
                        <div className="bg-[#0a0e16] p-2.5 rounded border border-slate-800 flex justify-between">
                          <span className="text-slate-400 font-sans">{t.console.geometry.jacobianNorm}:</span>
                          <span className="text-emerald-300">{formatFixedNoNegZero(localMetrics.jacobian, 5)}</span>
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
                      {t.console.curvature.atPointLabel}: ({formatFixedNoNegZero(activePt.u, 3)},{' '}
                      {formatFixedNoNegZero(activePt.v, 3)})
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-xs tabular-nums">
                    <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                      <div className="font-sans text-slate-400 mb-1">
                        {t.console.curvature.sampledRangeK} ({stats.sampleGridNu}×{stats.sampleGridNv})
                      </div>
                      <div className="text-base font-bold text-white">
                        [{formatFixedNoNegZero(stats.sampledMinK, 5)}, {formatFixedNoNegZero(stats.sampledMaxK, 5)}]
                      </div>
                    </div>
                    <div className="bg-[#0a0e16] p-3 rounded-lg border border-slate-800">
                      <div className="font-sans text-slate-400 mb-1">
                        {t.console.curvature.sampledRangeAbsH} ({stats.sampleGridNu}×{stats.sampleGridNv})
                      </div>
                      <div className="text-base font-bold text-emerald-300">
                        [{formatFixedNoNegZero(stats.sampledMinAbsH, 5)},{' '}
                        {formatFixedNoNegZero(stats.sampledMaxAbsH, 5)}]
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
                            ({formatFixedNoNegZero(localMetrics.E, 4)}, {formatFixedNoNegZero(localMetrics.F, 4)},{' '}
                            {formatFixedNoNegZero(localMetrics.G, 4)})
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">{t.console.curvature.secondForm}:</span>
                          <span className="text-white">
                            ({formatFixedNoNegZero(localMetrics.e, 4)}, {formatFixedNoNegZero(localMetrics.f, 4)},{' '}
                            {formatFixedNoNegZero(localMetrics.g, 4)})
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">{t.console.curvature.condI}:</span>
                          <span className="text-sky-300">{formatFixedNoNegZero(localMetrics.conditionNumber, 3)}</span>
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
                            {formatFixedNoNegZero(localMetrics.K, 6)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">{t.console.curvature.invariantAbsH}:</span>
                          <span className="text-sky-300">{formatFixedNoNegZero(localMetrics.absH, 6)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">{t.console.curvature.signedH}:</span>
                          <span className="text-slate-200">{formatFixedNoNegZero(localMetrics.H, 6)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">{t.console.curvature.principalK12}:</span>
                          <span className="text-white">
                            [{formatFixedNoNegZero(localMetrics.k1, 4)}, {formatFixedNoNegZero(localMetrics.k2, 4)}]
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
              {activeTab === 'sections' && sliceProfile && (() => {
                const sectionLabels = getSectionChartLabels(sliceProfile.mode, t.console.sections);
                const fixedTag =
                  sliceProfile.mode === 'u'
                    ? `u₀ = ${formatFixedNoNegZero(sliceProfile.fixedValue, 3)}`
                    : `v₀ = ${formatFixedNoNegZero(sliceProfile.fixedValue, 3)}`;

                return (
                  <div className="bg-[#121926] border border-slate-800 rounded-xl p-2 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Scissors className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <h3 className="text-xs font-semibold text-white truncate">{t.console.sections.title}</h3>
                        <span className="hidden xl:inline text-[11px] font-mono text-sky-300/90 truncate">
                          · {sectionLabels.profileLabel}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-950/60 text-cyan-200 border border-cyan-500/35 shrink-0">
                        {t.console.sections.epistemicNote}
                      </span>
                    </div>

                    <div
                      data-testid="sections-cursor-readout"
                      className="text-[11px] font-mono bg-[#0a0e16] border border-slate-800 px-2.5 py-1 rounded flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 tabular-nums"
                    >
                      <span className="text-sky-300 shrink-0">
                        {t.console.sections.currentCursor}: <strong>{fixedTag}</strong>{' '}
                        <span className="xl:hidden text-slate-400">({sectionLabels.axisLabel})</span>
                      </span>
                      {activeSliceNode ? (
                        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-slate-200">
                          <span className={hoverSliceIndex !== null ? 'text-cyan-300' : 'text-rose-300'}>
                            {hoverSliceIndex !== null
                              ? t.console.sections.hoverLabel
                              : t.console.sections.selectedOnSliceLabel}
                            :
                          </span>
                          <span>u={formatFixedNoNegZero(activeSliceNode.u, 3)}</span>
                          <span>v={formatFixedNoNegZero(activeSliceNode.v, 3)}</span>
                          <span>z={formatFixedNoNegZero(activeSliceNode.z, 3)}</span>
                          <span>K={formatFixedNoNegZero(activeSliceNode.K, 4)}</span>
                          <span>|H|={formatFixedNoNegZero(activeSliceNode.absH, 4)}</span>
                        </span>
                      ) : (
                        <span className="text-slate-400">
                          {sliceSelection.isOnSlice
                            ? t.console.sections.cursorHint
                            : `${t.console.sections.offSliceLabel} • ${t.console.sections.cursorHint}`}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                      <SvgProfileChart
                        testId="section-chart-z"
                        title={sectionLabels.zTitle}
                        nodes={sliceProfile.nodes}
                        accessor={(n) => n.z}
                        stroke="#38bdf8"
                        minLabel={t.console.sections.minLabel}
                        maxLabel={t.console.sections.maxLabel}
                        axisLabel={sectionLabels.axisLabel}
                        mode={sliceProfile.mode}
                        activeNodeIndex={activeSliceNodeIndex}
                        isHovering={hoverSliceIndex !== null}
                        selectedNodeIndex={sliceSelection.index}
                        onHoverNodeIndex={setHoverSliceIndex}
                        onSelectNodeIndex={handleSelectSliceNode}
                      />
                      <SvgProfileChart
                        testId="section-chart-k"
                        title={sectionLabels.kTitle}
                        nodes={sliceProfile.nodes}
                        accessor={(n) => n.K}
                        stroke="#fb7185"
                        minLabel={t.console.sections.minLabel}
                        maxLabel={t.console.sections.maxLabel}
                        axisLabel={sectionLabels.axisLabel}
                        mode={sliceProfile.mode}
                        activeNodeIndex={activeSliceNodeIndex}
                        isHovering={hoverSliceIndex !== null}
                        selectedNodeIndex={sliceSelection.index}
                        onHoverNodeIndex={setHoverSliceIndex}
                        onSelectNodeIndex={handleSelectSliceNode}
                      />
                      <SvgProfileChart
                        testId="section-chart-h"
                        title={sectionLabels.hTitle}
                        nodes={sliceProfile.nodes}
                        accessor={(n) => n.absH}
                        stroke="#34d399"
                        minLabel={t.console.sections.minLabel}
                        maxLabel={t.console.sections.maxLabel}
                        axisLabel={sectionLabels.axisLabel}
                        mode={sliceProfile.mode}
                        activeNodeIndex={activeSliceNodeIndex}
                        isHovering={hoverSliceIndex !== null}
                        selectedNodeIndex={sliceSelection.index}
                        onHoverNodeIndex={setHoverSliceIndex}
                        onSelectNodeIndex={handleSelectSliceNode}
                      />
                    </div>
                  </div>
                );
              })()}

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

              {/* TAB 6B: ELEMENT INSPECTOR (STAGE 5) */}
              {activeTab === 'inspector' && (
                <ElementInspectorPanel
                  visualBundle={visualBundle}
                  faceHighlight={faceHighlight}
                  onSelectMaterialFaceId={onSelectMaterialFaceId}
                />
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
