/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const DESKTOP_BREAKPOINT_PX = 1200;
export const RAIL_MIN_WIDTH_PX = 260;
export const RAIL_MAX_WIDTH_PX = 420;
export const DEFAULT_RAIL_WIDTH_PX = 310;
export const CONSOLE_MIN_HEIGHT_PX = 170;
export const CONSOLE_MAX_HEIGHT_PX = 520;
export const CONSOLE_COLLAPSED_HEIGHT_PX = 40;
export const DEFAULT_CONSOLE_HEIGHT_PX = 248;

export type WorkspaceMode = 'compact' | 'desktop' | 'fullscreen';

export function isDesktopViewportWidth(viewportWidth: number): boolean {
  return Number.isFinite(viewportWidth) && viewportWidth >= DESKTOP_BREAKPOINT_PX;
}

export function resolveWorkspaceMode(
  viewportWidth: number,
  isFullscreenActive: boolean
): WorkspaceMode {
  if (isFullscreenActive) return 'fullscreen';
  return isDesktopViewportWidth(viewportWidth) ? 'desktop' : 'compact';
}

export function clampRailWidth(railWidth: number, viewportWidth: number): number {
  const maxAllowedByViewport =
    Number.isFinite(viewportWidth) && viewportWidth >= DESKTOP_BREAKPOINT_PX
      ? Math.max(RAIL_MIN_WIDTH_PX, Math.min(RAIL_MAX_WIDTH_PX, Math.floor(viewportWidth * 0.34)))
      : RAIL_MAX_WIDTH_PX;
  const clamped = Math.round(
    Math.max(RAIL_MIN_WIDTH_PX, Math.min(maxAllowedByViewport, railWidth))
  );
  return clamped;
}

export function clampConsoleHeight(consoleHeight: number, viewportHeight: number): number {
  const safeViewportH = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 900;
  const maxByViewport = Math.max(
    CONSOLE_MIN_HEIGHT_PX,
    Math.min(CONSOLE_MAX_HEIGHT_PX, Math.floor(safeViewportH * 0.52))
  );
  return Math.round(Math.max(CONSOLE_MIN_HEIGHT_PX, Math.min(maxByViewport, consoleHeight)));
}

export interface WorkspaceSplitGeometry {
  mode: WorkspaceMode;
  isDesktopLayout: boolean;
  effectiveRailWidthPx: number;
  effectiveConsoleHeightPx: number;
  estimatedMainWidthPx: number;
  estimatedMainHeightPx: number;
}

export function computeWorkspaceSplitGeometry(params: {
  viewportWidth: number;
  viewportHeight: number;
  railWidth: number;
  consoleHeight: number;
  isRailCollapsedDesktop: boolean;
  isConsoleCollapsed: boolean;
  isFullscreenActive: boolean;
  headerHeightPx?: number;
}): WorkspaceSplitGeometry {
  const {
    viewportWidth,
    viewportHeight,
    railWidth,
    consoleHeight,
    isRailCollapsedDesktop,
    isConsoleCollapsed,
    isFullscreenActive,
    headerHeightPx = 88,
  } = params;

  const isDesktopLayout = isDesktopViewportWidth(viewportWidth);
  const mode = resolveWorkspaceMode(viewportWidth, isFullscreenActive);

  const clampedRail = clampRailWidth(railWidth, viewportWidth);
  const effectiveRailWidthPx = isDesktopLayout && !isRailCollapsedDesktop ? clampedRail : 0;

  const clampedConsole = clampConsoleHeight(consoleHeight, viewportHeight);
  const effectiveConsoleHeightPx = isConsoleCollapsed
    ? CONSOLE_COLLAPSED_HEIGHT_PX
    : isDesktopLayout
    ? clampedConsole
    : Math.min(220, Math.max(150, Math.floor(viewportHeight * 0.34)));

  const dividerPx = isDesktopLayout && !isRailCollapsedDesktop ? 6 : 0;
  const hDividerPx = isConsoleCollapsed ? 0 : isDesktopLayout ? 6 : 0;

  const estimatedMainWidthPx = Math.max(0, viewportWidth - effectiveRailWidthPx - dividerPx);
  const estimatedMainHeightPx = Math.max(
    0,
    viewportHeight - headerHeightPx - effectiveConsoleHeightPx - hDividerPx
  );

  return {
    mode,
    isDesktopLayout,
    effectiveRailWidthPx,
    effectiveConsoleHeightPx,
    estimatedMainWidthPx,
    estimatedMainHeightPx,
  };
}
