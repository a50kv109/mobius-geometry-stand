/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ColorMapMode, MobiusParams, Point2D } from './types';
import { buildCanonicalState } from './math/canonicalState';
import { computeLocalMetrics } from './math/mobius';
import { runGoldenTests } from './math/verification';
import { MOBIUS_PRESETS } from './math/presets';
import { useI18n } from './locales/i18n';
import { Navbar } from './components/Navbar';
import { ParameterRail, type SliceConfig } from './components/ParameterRail';
import { View3D } from './components/View3D';
import { AnalysisConsole, type ConsoleTabId } from './components/AnalysisConsole';
import { PassportModal } from './components/PassportModal';
import { DocumentationModal } from './components/DocumentationModal';

export default function App() {
  const { t } = useI18n();
  const [params, setParams] = useState<MobiusParams>(MOBIUS_PRESETS[0].params);
  const [history, setHistory] = useState<MobiusParams[]>([MOBIUS_PRESETS[0].params]);
  const [historyIndex, setHistoryIndex] = useState<number>(0);

  const [colorMode, setColorMode] = useState<ColorMapMode>('gaussian');
  const [showWireframe, setShowWireframe] = useState<boolean>(true);
  const [showNormals, setShowNormals] = useState<boolean>(false);
  const [showAxis, setShowAxis] = useState<boolean>(true);

  const [selectedPoint, setSelectedPoint] = useState<Point2D | null>({ u: Math.PI, v: 0.0 });
  const [sliceConfig, setSliceConfig] = useState<SliceConfig>({
    enabled: false,
    mode: 'u',
    uValue: Math.PI,
    vValue: 0.0,
  });

  // 3-zone split console state (pat-adjustable-split-workspace)
  const [railWidth, setRailWidth] = useState<number>(316);
  const [consoleHeight, setConsoleHeight] = useState<number>(270);
  const [isConsoleCollapsed, setIsConsoleCollapsed] = useState<boolean>(false);
  const [activeConsoleTab, setActiveConsoleTab] = useState<ConsoleTabId>('geometry');
  const [isRailOpenMobile, setIsRailOpenMobile] = useState<boolean>(false);

  const [isPassportOpen, setIsPassportOpen] = useState<boolean>(false);
  const [isDocsOpen, setIsDocsOpen] = useState<boolean>(false);

  const dragModeRef = useRef<'rail' | 'console' | null>(null);
  const rightPaneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handlePointerMove = (e: MouseEvent) => {
      if (dragModeRef.current === 'rail') {
        const nextW = Math.max(270, Math.min(440, e.clientX));
        setRailWidth(nextW);
      } else if (dragModeRef.current === 'console' && rightPaneRef.current) {
        const rect = rightPaneRef.current.getBoundingClientRect();
        const nextH = Math.max(180, Math.min(rect.height - 220, rect.bottom - e.clientY));
        setConsoleHeight(nextH);
      }
    };
    const handlePointerUp = () => {
      dragModeRef.current = null;
      document.body.style.cursor = '';
    };
    window.addEventListener('mousemove', handlePointerMove);
    window.addEventListener('mouseup', handlePointerUp);
    return () => {
      window.removeEventListener('mousemove', handlePointerMove);
      window.removeEventListener('mouseup', handlePointerUp);
    };
  }, []);

  // ONE CANONICAL GEOMETRY STATE (SYS-01)
  const canonicalState = useMemo(() => buildCanonicalState(params), [params]);
  const testResults = useMemo(() => runGoldenTests(params), [params]);

  const selectedMetrics = useMemo(() => {
    if (!selectedPoint || canonicalState.inputValidation !== 'OK') return null;
    return computeLocalMetrics(selectedPoint.u, selectedPoint.v, params);
  }, [selectedPoint, params, canonicalState.inputValidation]);

  const updateParamsWithHistory = (newParams: MobiusParams) => {
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push(newParams);
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
    setParams(newParams);
  };

  const handleUndo = () => {
    if (historyIndex > 0) {
      const newIdx = historyIndex - 1;
      setHistoryIndex(newIdx);
      setParams(history[newIdx]);
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      const newIdx = historyIndex + 1;
      setHistoryIndex(newIdx);
      setParams(history[newIdx]);
    }
  };

  const handleRestoreCanonical = () => {
    updateParamsWithHistory(MOBIUS_PRESETS[0].params);
  };

  const handleRailKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowLeft') setRailWidth((w) => Math.max(270, w - 16));
    if (e.key === 'ArrowRight') setRailWidth((w) => Math.min(440, w + 16));
  };

  const handleConsoleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowUp') setConsoleHeight((h) => Math.min(520, h + 20));
    if (e.key === 'ArrowDown') setConsoleHeight((h) => Math.max(180, h - 20));
  };

  return (
    <div
      data-geometry-state={canonicalState.geometryState}
      className="min-h-screen lg:h-screen w-full lg:overflow-hidden bg-[#070a10] text-slate-100 flex flex-col selection:bg-sky-600 selection:text-white"
    >
      <Navbar
        canonicalState={canonicalState}
        onOpenPassport={() => setIsPassportOpen(true)}
        onOpenDocs={() => setIsDocsOpen(true)}
        onRestoreCanonical={handleRestoreCanonical}
        canUndo={historyIndex > 0}
        canRedo={historyIndex < history.length - 1}
        onUndo={handleUndo}
        onRedo={handleRedo}
        isRailOpenMobile={isRailOpenMobile}
        onToggleRailMobile={() => setIsRailOpenMobile((v) => !v)}
      />

      {/* Three-Zone Split Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row relative">
        {/* Mobile Overlay Drawer / Desktop Left Rail */}
        <div
          className={`${
            isRailOpenMobile
              ? 'fixed inset-0 z-50 flex flex-col bg-[#0d121b] lg:static lg:block'
              : 'hidden lg:block'
          } shrink-0 border-r border-slate-800/90 lg:h-full overflow-hidden`}
          style={{ width: typeof window !== 'undefined' && window.innerWidth >= 1024 ? `${railWidth}px` : undefined }}
        >
          {isRailOpenMobile && (
            <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800 bg-[#0a0e16] lg:hidden">
              <span className="text-xs font-semibold text-white">{t.rail.title}</span>
              <button
                type="button"
                onClick={() => setIsRailOpenMobile(false)}
                className="px-2.5 py-1 rounded bg-slate-800 text-xs text-slate-200"
              >
                {t.docsModal.closeBtn}
              </button>
            </div>
          )}
          <ParameterRail
            params={params}
            onChangeParams={updateParamsWithHistory}
            colorMode={colorMode}
            onChangeColorMode={setColorMode}
            showWireframe={showWireframe}
            onToggleWireframe={setShowWireframe}
            showNormals={showNormals}
            onToggleNormals={setShowNormals}
            showAxis={showAxis}
            onToggleAxis={setShowAxis}
            sliceConfig={sliceConfig}
            onChangeSliceConfig={setSliceConfig}
          />
        </div>

        {/* Adjustable Vertical Split Divider (Desktop) */}
        <button
          type="button"
          aria-label={t.console.resizeRailLabel}
          onMouseDown={() => {
            dragModeRef.current = 'rail';
            document.body.style.cursor = 'col-resize';
          }}
          onKeyDown={handleRailKeyDown}
          className="hidden lg:flex w-1.5 shrink-0 bg-[#0a0e16] hover:bg-sky-600/60 focus:bg-sky-600/70 transition-colors cursor-col-resize items-center justify-center border-r border-slate-800/80"
        >
          <span className="w-0.5 h-8 bg-slate-600 rounded-full" />
        </button>

        {/* Right Zone: Center 3D Stage + Bottom Resizable Analytical Console */}
        <div ref={rightPaneRef} className="flex-1 min-w-0 min-h-0 flex flex-col">
          {/* Center Stage (Primary Focal Anchor) */}
          <main className="h-[340px] sm:h-[420px] lg:h-auto lg:flex-1 lg:min-h-[260px] relative shrink-0 lg:shrink">
            <View3D
              params={params}
              colorMode={colorMode}
              showWireframe={showWireframe}
              showNormals={showNormals}
              showAxis={showAxis}
              selectedPoint={selectedPoint}
              selectedMetrics={selectedMetrics}
              onSelectPoint={setSelectedPoint}
              sliceConfig={sliceConfig}
            />
          </main>

          {/* Adjustable Horizontal Split Divider */}
          {!isConsoleCollapsed && (
            <button
              type="button"
              aria-label={t.console.resizeConsoleLabel}
              onMouseDown={() => {
                dragModeRef.current = 'console';
                document.body.style.cursor = 'row-resize';
              }}
              onKeyDown={handleConsoleKeyDown}
              className="hidden lg:flex h-1.5 shrink-0 bg-[#0a0e16] hover:bg-sky-600/60 focus:bg-sky-600/70 transition-colors cursor-row-resize items-center justify-center border-t border-slate-800/90"
            >
              <span className="h-0.5 w-10 bg-slate-600 rounded-full" />
            </button>
          )}

          {/* Bottom Analytical Console */}
          <div
            className="shrink-0 border-t border-slate-800/90 min-h-0 flex-1 lg:flex-initial"
            style={{
              height:
                typeof window !== 'undefined' && window.innerWidth >= 1024
                  ? isConsoleCollapsed
                    ? '42px'
                    : `${consoleHeight}px`
                  : isConsoleCollapsed
                  ? '42px'
                  : 'auto',
            }}
          >
            <AnalysisConsole
              canonicalState={canonicalState}
              testResults={testResults}
              selectedPoint={selectedPoint}
              onSelectPoint={setSelectedPoint}
              sliceConfig={sliceConfig}
              activeTab={activeConsoleTab}
              onSelectTab={setActiveConsoleTab}
              isCollapsed={isConsoleCollapsed}
              onToggleCollapse={() => setIsConsoleCollapsed((v) => !v)}
              onOpenPassportModal={() => setIsPassportOpen(true)}
            />
          </div>
        </div>
      </div>

      <PassportModal
        canonicalState={canonicalState}
        testResults={testResults}
        testsConfigurationId={canonicalState.identity.configurationId}
        isOpen={isPassportOpen}
        onClose={() => setIsPassportOpen(false)}
      />

      <DocumentationModal
        isOpen={isDocsOpen}
        onClose={() => setIsDocsOpen(false)}
      />
    </div>
  );
}
