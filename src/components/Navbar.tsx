/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import type { GeometryState, MobiusCanonicalState } from '../types';
import { SUPPORTED_LOCALES, type LocaleCode } from '../locales';
import { useI18n } from '../locales/i18n';
import { getStage5Labels } from '../mmgv/visualLabels';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FileText,
  Info,
  Layers,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  RotateCw,
  Scan,
  XCircle,
} from 'lucide-react';

interface NavbarProps {
  canonicalState: MobiusCanonicalState;
  onOpenPassport: () => void;
  onOpenDocs: () => void;
  onRestoreCanonical: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  isRailOpen: boolean;
  onToggleRail: () => void;
  isFocus3D: boolean;
  onToggleFocus3D: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  canonicalState,
  onOpenPassport,
  onOpenDocs,
  onRestoreCanonical,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  isRailOpen,
  onToggleRail,
  isFocus3D,
  onToggleFocus3D,
  isFullscreen,
  onToggleFullscreen,
}) => {
  const { locale, setLocale, t } = useI18n();
  const s5 = getStage5Labels(locale);
  const {
    params,
    inputValidation,
    meshValidation,
    geometryState,
    numericalCondition,
    topologyConformance,
    isExperimentalMode,
  } = canonicalState;

  const getGeometryTone = (st: GeometryState) => {
    switch (st) {
      case 'VALID':
        return {
          cls: 'bg-emerald-950/60 text-emerald-200 border-emerald-500/40',
          icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />,
        };
      case 'AXIS_TOUCH':
      case 'UNCLASSIFIED_EXPERIMENTAL':
        return {
          cls: 'bg-amber-950/60 text-amber-200 border-amber-500/45',
          icon: <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />,
        };
      case 'AXIS_CROSSED_EMBEDDED':
        return {
          cls: 'bg-sky-950/60 text-sky-200 border-sky-500/45',
          icon: <Info className="w-3.5 h-3.5 text-sky-400 shrink-0" />,
        };
      case 'SELF_CONTACT':
        return {
          cls: 'bg-violet-950/60 text-violet-200 border-violet-500/45',
          icon: <AlertTriangle className="w-3.5 h-3.5 text-violet-300 shrink-0" />,
        };
      case 'SELF_INTERSECTING':
      case 'DEGENERATE':
        return {
          cls: 'bg-rose-950/70 text-rose-200 border-rose-500/50',
          icon: <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />,
        };
      case 'NOT_EVALUATED':
        return {
          cls: 'bg-slate-900 text-slate-300 border-slate-700',
          icon: <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />,
        };
    }
  };

  const geomTone = getGeometryTone(geometryState);

  return (
    <header className="bg-[#0d121b] border-b border-slate-800/90 sticky top-0 z-40 px-3 lg:px-4 py-2">
      <div className="flex flex-col gap-1.5">
        {/* Top Row: Brand, Config Readout, Controls & Language Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Brand + Active Config Summary */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              data-testid="toggle-rail-btn"
              onClick={onToggleRail}
              aria-expanded={isRailOpen}
              aria-label={isRailOpen ? s5.controls.collapseRail : s5.controls.expandRail}
              title={isRailOpen ? s5.controls.collapseRail : s5.controls.expandRail}
              className={`px-2 py-1.5 rounded border text-xs font-medium flex items-center gap-1.5 transition-colors shrink-0 ${
                isRailOpen
                  ? 'bg-sky-950/60 border-sky-500/50 text-sky-200 hover:bg-sky-900/60'
                  : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
              }`}
            >
              {isRailOpen ? (
                <PanelLeftClose className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <PanelLeftOpen className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="hidden md:inline whitespace-nowrap">{s5.controls.toggleParameters}</span>
            </button>

            <div className="w-8 h-8 rounded bg-sky-600/20 border border-sky-500/40 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4 text-sky-400" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-sm font-bold text-slate-100 tracking-wide whitespace-nowrap">
                  {t.brand.title}
                </h1>
                <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-900 text-sky-300 border border-slate-700/90 whitespace-nowrap">
                  {t.brand.phaseBadge}
                </span>
                <span className="hidden sm:inline-block text-[11px] font-mono text-slate-300 bg-[#080b12] border border-slate-800 px-2 py-0.5 rounded tabular-nums whitespace-nowrap">
                  R={params.R.toFixed(2)} W={params.W.toFixed(2)} n={params.n} · {params.nu}×{params.nv}
                </span>
                {isExperimentalMode && (
                  <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-amber-950/70 text-amber-200 border border-amber-500/50 flex items-center gap-1 whitespace-nowrap">
                    <AlertTriangle className="w-3 h-3 text-amber-400" />
                    <span>
                      {t.brand.experimentalBadge} n={params.n}
                    </span>
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 truncate hidden md:block">{t.brand.subtitle}</p>
            </div>
          </div>

          {/* Right Action Cluster */}
          <div className="flex flex-wrap items-center justify-start sm:justify-end gap-1.5 sm:gap-2 w-full xl:w-auto">
            {/* Isolated Canonical Reset (Spatial Reset Isolation) */}
            {isExperimentalMode && (
              <button
                type="button"
                onClick={onRestoreCanonical}
                data-testid="navbar-restore-canonical"
                className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t.nav.restoreCanonical}</span>
              </button>
            )}

            {/* Undo / Redo */}
            <div className="flex items-center bg-[#080b12] rounded border border-slate-800 p-0.5">
              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                aria-label={t.nav.undo}
                title={t.nav.undo}
                className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-slate-800/80 disabled:opacity-30 disabled:pointer-events-none transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onRedo}
                disabled={!canRedo}
                aria-label={t.nav.redo}
                title={t.nav.redo}
                className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-slate-800/80 disabled:opacity-30 disabled:pointer-events-none transition-colors"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Passport & Specs */}
            <button
              type="button"
              onClick={onOpenPassport}
              data-testid="open-passport-btn"
              className="px-2 sm:px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-100 text-xs font-medium rounded border border-slate-700 transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5 text-sky-400" />
              <span>{t.nav.passport}</span>
            </button>

            <button
              type="button"
              onClick={onOpenDocs}
              data-testid="open-specs-btn"
              className="px-2 sm:px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-100 text-xs font-medium rounded border border-slate-700 transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 text-indigo-400" />
              <span className="hidden sm:inline">{t.nav.specs}</span>
            </button>

            <button
              type="button"
              data-testid="focus-3d-btn"
              aria-pressed={isFocus3D}
              onClick={onToggleFocus3D}
              title={isFocus3D ? s5.controls.focus3dExit : s5.controls.focus3dEnter}
              className={`px-2 py-1.5 rounded border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                isFocus3D
                  ? 'bg-sky-600 border-sky-500 text-white'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              <Scan className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">
                {isFocus3D ? s5.controls.focus3dExit : s5.controls.focus3dEnter}
              </span>
            </button>

            <button
              type="button"
              data-testid="fullscreen-btn"
              aria-pressed={isFullscreen}
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? s5.controls.fullscreenExit : s5.controls.fullscreenEnter}
              title={isFullscreen ? s5.controls.fullscreenExit : s5.controls.fullscreenEnter}
              className={`p-1.5 rounded border text-xs transition-colors shrink-0 ${
                isFullscreen
                  ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200 hover:bg-emerald-900/60'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>

            {/* EN | RU | UK Language Switcher */}
            <div
              role="group"
              aria-label={t.nav.languageLabel}
              className="flex items-center bg-[#080b12] rounded border border-slate-700 p-0.5"
            >
              {SUPPORTED_LOCALES.map((code: LocaleCode) => {
                const active = locale === code;
                return (
                  <button
                    key={code}
                    type="button"
                    data-testid={`lang-btn-${code}`}
                    aria-pressed={active}
                    onClick={() => setLocale(code)}
                    className={`px-2 py-1 rounded text-[11px] font-mono font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                    }`}
                  >
                    {code.toUpperCase()}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Orthogonal State Annunciator Matrix (Atlas prim-state-annunciator-matrix) */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono pt-1.5 border-t border-slate-800/70">
          <div
            data-testid="input-validation-badge"
            title={t.annunciator.inputDesc[inputValidation]}
            className={`px-2 py-0.5 rounded border flex items-center gap-1.5 ${
              inputValidation === 'OK'
                ? 'bg-emerald-950/50 text-emerald-200 border-emerald-500/35'
                : 'bg-rose-950/70 text-rose-200 border-rose-500/50'
            }`}
          >
            {inputValidation === 'OK' ? (
              <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
            ) : (
              <XCircle className="w-3 h-3 text-rose-400 shrink-0" />
            )}
            <span className="text-slate-400 font-sans">{t.annunciator.inputLabel}:</span>
            <span className="font-semibold">{inputValidation}</span>
          </div>

          <div
            data-testid="mesh-validation-badge"
            title={t.annunciator.meshDesc[meshValidation]}
            className={`px-2 py-0.5 rounded border flex items-center gap-1.5 ${
              meshValidation === 'OK'
                ? 'bg-emerald-950/50 text-emerald-200 border-emerald-500/35'
                : 'bg-rose-950/70 text-rose-200 border-rose-500/50'
            }`}
          >
            {meshValidation === 'OK' ? (
              <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
            ) : (
              <XCircle className="w-3 h-3 text-rose-400 shrink-0" />
            )}
            <span className="text-slate-400 font-sans">{t.annunciator.meshLabel}:</span>
            <span className="font-semibold">{meshValidation}</span>
          </div>

          <div
            data-testid="geometry-state-badge"
            title={t.annunciator.geometryDesc[geometryState]}
            className={`px-2 py-0.5 rounded border flex items-center gap-1.5 ${geomTone.cls}`}
          >
            {geomTone.icon}
            <span className="text-slate-400 font-sans">{t.annunciator.geometryLabel}:</span>
            <span className="font-semibold">{geometryState}</span>
          </div>

          <div
            data-testid="numerical-condition-badge"
            title={t.annunciator.conditionDesc[numericalCondition]}
            className={`px-2 py-0.5 rounded border flex items-center gap-1.5 ${
              numericalCondition === 'WELL_CONDITIONED'
                ? 'bg-slate-900 text-slate-200 border-slate-700'
                : numericalCondition === 'NOT_EVALUATED'
                ? 'bg-slate-900/70 text-slate-400 border-slate-800'
                : 'bg-amber-950/60 text-amber-200 border-amber-500/45'
            }`}
          >
            {numericalCondition === 'WELL_CONDITIONED' ? (
              <CheckCircle2 className="w-3 h-3 text-sky-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />
            )}
            <span className="text-slate-400 font-sans">{t.annunciator.conditionLabel}:</span>
            <span className="font-semibold">{numericalCondition}</span>
          </div>

          <div
            data-testid="topology-conformance-badge"
            title={t.annunciator.topologyDesc[topologyConformance]}
            className={`px-2 py-0.5 rounded border flex items-center gap-1.5 ${
              topologyConformance === 'CONFORMS_MOBIUS'
                ? 'bg-indigo-950/60 text-indigo-200 border-indigo-500/40'
                : 'bg-amber-950/60 text-amber-200 border-amber-500/45'
            }`}
          >
            <Info className="w-3 h-3 text-indigo-400 shrink-0" />
            <span className="text-slate-400 font-sans">{t.annunciator.topologyLabel}:</span>
            <span className="font-semibold">{topologyConformance}</span>
          </div>
        </div>
      </div>
    </header>
  );
};
