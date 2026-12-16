/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { MobiusParams, Point2D } from './types';
import { buildCanonicalState } from './math/canonicalState';
import { computeLocalMetrics } from './math/mobius';
import { runGoldenTests } from './math/verification';
import { MOBIUS_PRESETS } from './math/presets';
import { useI18n } from './locales/i18n';
import type { MaterialFaceId } from './mmgv/types';
import {
  DEFAULT_VISUAL_SETTINGS,
  buildVisualGeometryBundle,
  computeVisualFaceColors,
  getFaceRenderHighlight,
  resolveMaterialFaceIdToIndex,
  resolvePointToFaceIndex,
  type VisualColorMode,
  type VisualControlSettings,
} from './mmgv/visualGeometry';
import {
  CONSOLE_MAX_HEIGHT_PX,
  CONSOLE_MIN_HEIGHT_PX,
  DEFAULT_CONSOLE_HEIGHT_PX,
  DEFAULT_RAIL_WIDTH_PX,
  RAIL_MAX_WIDTH_PX,
  RAIL_MIN_WIDTH_PX,
  clampConsoleHeight,
  clampRailWidth,
  computeWorkspaceSplitGeometry,
} from './utils/workspaceLayout';
import { Navbar } from './components/Navbar';
import { ParameterRail, type SliceConfig } from './components/ParameterRail';
import { View3D } from './components/View3D';
import { AnalysisConsole, type ConsoleTabId } from './components/AnalysisConsole';
import { PassportModal } from './components/PassportModal';
import { DocumentationModal } from './components/DocumentationModal';

export default function App() {
  const { t } = useI18n();
  const [params, setParams] = useState<MobiusParams>(() => {
    try {
      const saved = localStorage.getItem('mmg_params_v241');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return MOBIUS_PRESETS[0].params;
  });
  const [history, setHistory] = useState<MobiusParams[]>([params]);
  const [historyIndex, setHistoryIndex] = useState<number>(0);

  const [visualSettings, setVisualSettings] = useState<VisualControlSettings>(() => {
    try {
      const saved = localStorage.getItem('mmg_visual_settings_v241');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return DEFAULT_VISUAL_SETTINGS;
  });
  const [showNormals, setShowNormals] = useState<boolean>(false);
  const [showAxis, setShowAxis] = useState<boolean>(true);

  const [selectedPoint, setSelectedPoint] = useState<Point2D | null>({ u: Math.PI, v: 0.0 });
  const [selectedFaceIndex, setSelectedFaceIndex] = useState<number | null>(null);
  const [sliceConfig, setSliceConfig] = useState<SliceConfig>(() => {
    try {
      const saved = localStorage.getItem('mmg_slice_config_v241');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return {
      enabled: false,
      mode: 'u',
      uValue: Math.PI,
      vValue: 0.0,
    };
  });

  // Reactive viewport & fullscreen tracking (never read stale window.innerWidth inline in JSX)
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>(() =>
    typeof window !== 'undefined'
      ? { width: window.innerWidth, height: window.innerHeight }
      : { width: 1440, height: 900 }
  );
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // 3-zone split console state (pat-adjustable-split-workspace)
  const [railWidth, setRailWidth] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('mmg_rail_width_v241');
      if (saved) return Number(saved);
    } catch (e) {}
    return DEFAULT_RAIL_WIDTH_PX;
  });
  const [consoleHeight, setConsoleHeight] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('mmg_console_height_v241');
      if (saved) return Number(saved);
    } catch (e) {}
    return DEFAULT_CONSOLE_HEIGHT_PX;
  });
  const [isRailCollapsedDesktop, setIsRailCollapsedDesktop] = useState<boolean>(false);
  const [isConsoleCollapsed, setIsConsoleCollapsed] = useState<boolean>(false);
  const [activeConsoleTab, setActiveConsoleTab] = useState<ConsoleTabId>(() => {
    try {
      const saved = localStorage.getItem('mmg_console_tab_v241');
      if (saved) return saved as ConsoleTabId;
    } catch (e) {}
    return 'geometry';
  });
  const [isRailOpenMobile, setIsRailOpenMobile] = useState<boolean>(false);
  const [isFocus3D, setIsFocus3D] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('mmg_is_focus_3d_v241');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return false;
  });
  const preFocusSnapshotRef = useRef<{
    railCollapsedDesktop: boolean;
    consoleCollapsed: boolean;
  } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('mmg_params_v241', JSON.stringify(params));
      localStorage.setItem('mmg_visual_settings_v241', JSON.stringify(visualSettings));
      localStorage.setItem('mmg_slice_config_v241', JSON.stringify(sliceConfig));
      localStorage.setItem('mmg_rail_width_v241', String(railWidth));
      localStorage.setItem('mmg_console_height_v241', String(consoleHeight));
      localStorage.setItem('mmg_console_tab_v241', activeConsoleTab);
      localStorage.setItem('mmg_is_focus_3d_v241', JSON.stringify(isFocus3D));
    } catch (e) {}
  }, [params, visualSettings, sliceConfig, railWidth, consoleHeight, activeConsoleTab, isFocus3D]);

  const [isPassportOpen, setIsPassportOpen] = useState<boolean>(false);
  const [isDocsOpen, setIsDocsOpen] = useState<boolean>(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const dragModeRef = useRef<'rail' | 'console' | null>(null);
  const rightPaneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const syncViewport = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      setViewportSize({ width: w, height: h });
      if (w >= 1200) {
        setIsRailOpenMobile(false);
      }
    };

    const syncFullscreen = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      syncViewport();
    };

    syncViewport();
    window.addEventListener('resize', syncViewport);
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => {
      window.removeEventListener('resize', syncViewport);
      document.removeEventListener('fullscreenchange', syncFullscreen);
    };
  }, []);

  useEffect(() => {
    const handlePointerMove = (e: MouseEvent) => {
      if (dragModeRef.current === 'rail') {
        setRailWidth(clampRailWidth(e.clientX, window.innerWidth));
      } else if (dragModeRef.current === 'console' && rightPaneRef.current) {
        const rect = rightPaneRef.current.getBoundingClientRect();
        const rawH = rect.bottom - e.clientY;
        setConsoleHeight(clampConsoleHeight(rawH, window.innerHeight));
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

  const workspaceGeometry = useMemo(
    () =>
      computeWorkspaceSplitGeometry({
        viewportWidth: viewportSize.width,
        viewportHeight: viewportSize.height,
        railWidth,
        consoleHeight,
        isRailCollapsedDesktop,
        isConsoleCollapsed,
        isFullscreenActive: isFullscreen,
      }),
    [
      viewportSize.width,
      viewportSize.height,
      railWidth,
      consoleHeight,
      isRailCollapsedDesktop,
      isConsoleCollapsed,
      isFullscreen,
    ]
  );

  // ONE CANONICAL GEOMETRY STATE (SYS-01)
  const canonicalState = useMemo(() => buildCanonicalState(params), [params]);
  const testResults = useMemo(() => runGoldenTests(params), [params]);

  const selectedMetrics = useMemo(() => {
    if (!selectedPoint || canonicalState.inputValidation !== 'OK') return null;
    return computeLocalMetrics(selectedPoint.u, selectedPoint.v, params);
  }, [selectedPoint, params, canonicalState.inputValidation]);

  // STAGE 5 MMGV VISUAL GEOMETRY LAYER (strictly wired to GeometryRepresentationBus & Channels)
  const visualBundle = useMemo(() => {
    if (canonicalState.inputValidation !== 'OK') return null;
    return buildVisualGeometryBundle(params, visualSettings.spatialTestMode);
  }, [params, canonicalState.inputValidation, visualSettings.spatialTestMode]);

  const visualColors = useMemo(() => {
    if (!visualBundle) return null;
    return computeVisualFaceColors(visualBundle, visualSettings.colorMode);
  }, [visualBundle, visualSettings.colorMode]);

  const effectiveSelectedFaceIndex = useMemo(() => {
    if (!visualBundle) return null;
    if (
      selectedFaceIndex !== null &&
      selectedFaceIndex >= 0 &&
      selectedFaceIndex < visualBundle.faceCount
    ) {
      return selectedFaceIndex;
    }
    if (selectedPoint) {
      return resolvePointToFaceIndex(visualBundle, selectedPoint.u, selectedPoint.v);
    }
    return 0;
  }, [visualBundle, selectedFaceIndex, selectedPoint]);

  const faceHighlight = useMemo(() => {
    if (!visualBundle || effectiveSelectedFaceIndex === null) return null;
    return getFaceRenderHighlight(visualBundle, effectiveSelectedFaceIndex);
  }, [visualBundle, effectiveSelectedFaceIndex]);

  const handleSelectPoint = (pt: Point2D) => {
    setSelectedPoint(pt);
    if (visualBundle) {
      const idx = resolvePointToFaceIndex(visualBundle, pt.u, pt.v);
      setSelectedFaceIndex(idx);
    }
  };

  const handleSelectTriangle = (faceIndex: number, pt: Point2D) => {
    setSelectedFaceIndex(faceIndex);
    setSelectedPoint(pt);
  };

  const handleSelectMaterialFaceId = (faceId: MaterialFaceId) => {
    if (!visualBundle) return;
    const idx = resolveMaterialFaceIdToIndex(visualBundle, faceId);
    if (idx === null) return;
    setSelectedFaceIndex(idx);
    const hl = getFaceRenderHighlight(visualBundle, idx);
    if (hl) {
      setSelectedPoint({ u: hl.centroidUV.u, v: hl.centroidUV.v });
    }
  };

  const handleOpenInspector = () => {
    setActiveConsoleTab('inspector');
    setIsConsoleCollapsed(false);
    setIsFocus3D(false);
  };

  const handleChangeRailColorMode = (mode: VisualColorMode) => {
    setVisualSettings((prev) => ({ ...prev, colorMode: mode }));
  };

  const handleToggleRailWireframe = (val: boolean) => {
    setVisualSettings((prev) => ({
      ...prev,
      displayMode: val
        ? prev.displayMode === 'smooth'
          ? 'surface_wireframe'
          : prev.displayMode
        : prev.displayMode === 'surface_wireframe' || prev.displayMode === 'triangular_mesh'
        ? 'smooth'
        : prev.displayMode,
    }));
  };

  const handleToggleRail = () => {
    if (workspaceGeometry.isDesktopLayout) {
      const nextCollapsed = !isRailCollapsedDesktop;
      setIsRailCollapsedDesktop(nextCollapsed);
      if (!nextCollapsed) {
        setIsFocus3D(false);
      }
    } else {
      setIsRailOpenMobile((v) => !v);
    }
  };

  const handleToggleFocus3D = () => {
    if (!isFocus3D) {
      preFocusSnapshotRef.current = {
        railCollapsedDesktop: isRailCollapsedDesktop,
        consoleCollapsed: isConsoleCollapsed,
      };
      setIsRailOpenMobile(false);
      setIsRailCollapsedDesktop(true);
      setIsConsoleCollapsed(true);
      setIsFocus3D(true);
    } else {
      const snap = preFocusSnapshotRef.current;
      setIsRailCollapsedDesktop(snap ? snap.railCollapsedDesktop : false);
      setIsConsoleCollapsed(snap ? snap.consoleCollapsed : false);
      setIsFocus3D(false);
    }
  };

  const handleToggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (rootRef.current?.requestFullscreen) {
        await rootRef.current.requestFullscreen();
      }
    } catch {
      // Safe fallback inside restricted iframe contexts: toggle visual fullscreen state cleanly
      setIsFullscreen((prev) => !prev);
    }
  };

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
    if (e.key === 'ArrowLeft') setRailWidth((w) => Math.max(RAIL_MIN_WIDTH_PX, w - 16));
    if (e.key === 'ArrowRight')
      setRailWidth((w) => Math.min(RAIL_MAX_WIDTH_PX, w + 16));
  };

  const handleConsoleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowUp')
      setConsoleHeight((h) => Math.min(CONSOLE_MAX_HEIGHT_PX, h + 20));
    if (e.key === 'ArrowDown')
      setConsoleHeight((h) => Math.max(CONSOLE_MIN_HEIGHT_PX, h - 20));
  };

  const showMeshEdgesOverlay =
    visualSettings.displayMode !== 'smooth' && visualSettings.displayMode !== 'vertices';

  const clampedRail = clampRailWidth(railWidth, viewportSize.width);
  const clampedConsole = clampConsoleHeight(consoleHeight, viewportSize.height);
  const isRailCurrentlyOpen = workspaceGeometry.isDesktopLayout
    ? !isRailCollapsedDesktop
    : isRailOpenMobile;

  return (
    <div
      ref={rootRef}
      data-geometry-state={canonicalState.geometryState}
      data-workspace-mode={workspaceGeometry.mode}
      data-focus-3d={String(isFocus3D)}
      style={
        {
          '--rail-width': `${clampedRail}px`,
          '--console-height': `${clampedConsole}px`,
        } as React.CSSProperties
      }
      className="workspace-root bg-[#070a10] text-slate-100 selection:bg-sky-600 selection:text-white"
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
        isRailOpen={isRailCurrentlyOpen}
        onToggleRail={handleToggleRail}
        isFocus3D={isFocus3D}
        onToggleFocus3D={handleToggleFocus3D}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
      />

      {/* Three-Zone Adaptive Split Workspace */}
      <div className="workspace-body">
        {/* Desktop Docked Left Rail (>= 1200px, CSS-width constrained via --rail-width) */}
        <div
          data-testid="desktop-rail-pane"
          data-collapsed={String(isRailCollapsedDesktop)}
          className="workspace-rail-desktop border-r border-slate-800/90"
        >
          <ParameterRail
            params={params}
            onChangeParams={updateParamsWithHistory}
            colorMode={visualSettings.colorMode}
            onChangeColorMode={handleChangeRailColorMode}
            showWireframe={showMeshEdgesOverlay}
            onToggleWireframe={handleToggleRailWireframe}
            showNormals={showNormals}
            onToggleNormals={setShowNormals}
            showAxis={showAxis}
            onToggleAxis={setShowAxis}
            sliceConfig={sliceConfig}
            onChangeSliceConfig={setSliceConfig}
            onCollapseRail={() => setIsRailCollapsedDesktop(true)}
          />
        </div>

        {/* Compact Slide-Over Parameters Drawer (< 1200px) — never pushes or crushes 3D viewport */}
        {!workspaceGeometry.isDesktopLayout && isRailOpenMobile && (
          <div className="fixed inset-0 z-50 flex">
            <div
              data-testid="compact-rail-drawer"
              className="w-[min(340px,88vw)] h-full bg-[#0d121b] border-r border-slate-700/90 shadow-2xl overflow-hidden flex flex-col"
            >
              <ParameterRail
                params={params}
                onChangeParams={updateParamsWithHistory}
                colorMode={visualSettings.colorMode}
                onChangeColorMode={handleChangeRailColorMode}
                showWireframe={showMeshEdgesOverlay}
                onToggleWireframe={handleToggleRailWireframe}
                showNormals={showNormals}
                onToggleNormals={setShowNormals}
                showAxis={showAxis}
                onToggleAxis={setShowAxis}
                sliceConfig={sliceConfig}
                onChangeSliceConfig={setSliceConfig}
                onCollapseRail={() => setIsRailOpenMobile(false)}
              />
            </div>
            <button
              type="button"
              aria-label={t.docsModal.closeBtn}
              onClick={() => setIsRailOpenMobile(false)}
              className="flex-1 bg-black/55"
            />
          </div>
        )}

        {/* Adjustable Vertical Split Divider (Desktop >= 1200px when rail expanded) */}
        {workspaceGeometry.isDesktopLayout && !isRailCollapsedDesktop && (
          <button
            type="button"
            data-testid="rail-resizer"
            aria-label={t.console.resizeRailLabel}
            onMouseDown={() => {
              dragModeRef.current = 'rail';
              document.body.style.cursor = 'col-resize';
            }}
            onKeyDown={handleRailKeyDown}
            className="flex w-1.5 shrink-0 bg-[#0a0e16] hover:bg-sky-600/60 focus:bg-sky-600/70 transition-colors cursor-col-resize items-center justify-center border-r border-slate-800/80"
          >
            <span className="w-0.5 h-8 bg-slate-600 rounded-full" />
          </button>
        )}

        {/* Right / Primary Column: Dominant 3D Geometry Workspace + Resizable Analytical Console */}
        <div ref={rightPaneRef} className="workspace-stage-column">
          {/* Center Stage (Always Primary Focal Anchor across Compact, Desktop, Fullscreen) */}
          <main data-testid="workspace-3d-main" className="workspace-main">
            <View3D
              params={params}
              visualBundle={visualBundle}
              visualColors={visualColors}
              visualSettings={visualSettings}
              onChangeVisualSettings={setVisualSettings}
              selectedFaceIndex={effectiveSelectedFaceIndex}
              faceHighlight={faceHighlight}
              selectedPoint={selectedPoint}
              selectedMetrics={selectedMetrics}
              onSelectPoint={handleSelectPoint}
              onSelectTriangle={handleSelectTriangle}
              onOpenInspector={handleOpenInspector}
              showNormals={showNormals}
              showAxis={showAxis}
              sliceConfig={sliceConfig}
              isFocus3D={isFocus3D}
              onToggleFocus3D={handleToggleFocus3D}
            />
          </main>

          {/* Adjustable Horizontal Split Divider (Desktop >= 1200px) */}
          {workspaceGeometry.isDesktopLayout && !isConsoleCollapsed && (
            <button
              type="button"
              data-testid="console-resizer"
              aria-label={t.console.resizeConsoleLabel}
              onMouseDown={() => {
                dragModeRef.current = 'console';
                document.body.style.cursor = 'row-resize';
              }}
              onKeyDown={handleConsoleKeyDown}
              className="flex h-1.5 shrink-0 bg-[#0a0e16] hover:bg-sky-600/60 focus:bg-sky-600/70 transition-colors cursor-row-resize items-center justify-center border-t border-slate-800/90"
            >
              <span className="h-0.5 w-10 bg-slate-600 rounded-full" />
            </button>
          )}

          {/* Bottom Analytical & Element Inspector Console */}
          <div
            data-testid="workspace-console-pane"
            data-collapsed={String(isConsoleCollapsed)}
            className="workspace-console border-t border-slate-800/90"
          >
            <AnalysisConsole
              canonicalState={canonicalState}
              testResults={testResults}
              selectedPoint={selectedPoint}
              onSelectPoint={handleSelectPoint}
              sliceConfig={sliceConfig}
              activeTab={activeConsoleTab}
              onSelectTab={(tab) => {
                setActiveConsoleTab(tab);
                if (isFocus3D) setIsFocus3D(false);
              }}
              isCollapsed={isConsoleCollapsed}
              onToggleCollapse={() => {
                const nextCollapsed = !isConsoleCollapsed;
                setIsConsoleCollapsed(nextCollapsed);
                if (!nextCollapsed && isFocus3D) setIsFocus3D(false);
              }}
              onOpenPassportModal={() => setIsPassportOpen(true)}
              visualBundle={visualBundle}
              faceHighlight={faceHighlight}
              onSelectMaterialFaceId={handleSelectMaterialFaceId}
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
