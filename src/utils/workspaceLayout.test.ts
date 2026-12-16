/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONSOLE_COLLAPSED_HEIGHT_PX,
  DEFAULT_CONSOLE_HEIGHT_PX,
  DEFAULT_RAIL_WIDTH_PX,
  DESKTOP_BREAKPOINT_PX,
  clampConsoleHeight,
  clampRailWidth,
  computeWorkspaceSplitGeometry,
  isDesktopViewportWidth,
  resolveWorkspaceMode,
} from './workspaceLayout';

test('desktop breakpoint triggers cleanly at 1200px and tracks fullscreen mode', () => {
  assert.equal(isDesktopViewportWidth(899), false);
  assert.equal(isDesktopViewportWidth(1199), false);
  assert.equal(isDesktopViewportWidth(DESKTOP_BREAKPOINT_PX), true);
  assert.equal(isDesktopViewportWidth(1920), true);

  assert.equal(resolveWorkspaceMode(900, false), 'compact');
  assert.equal(resolveWorkspaceMode(1440, false), 'desktop');
  assert.equal(resolveWorkspaceMode(1920, true), 'fullscreen');
});

test('left rail width stays bounded and never crowds out the 3D scene when resizing from narrow to 1920x1080', () => {
  const narrow = computeWorkspaceSplitGeometry({
    viewportWidth: 900,
    viewportHeight: 700,
    railWidth: DEFAULT_RAIL_WIDTH_PX,
    consoleHeight: DEFAULT_CONSOLE_HEIGHT_PX,
    isRailCollapsedDesktop: false,
    isConsoleCollapsed: false,
    isFullscreenActive: false,
  });
  assert.equal(narrow.mode, 'compact');
  assert.equal(narrow.effectiveRailWidthPx, 0);
  assert.equal(narrow.estimatedMainWidthPx, 900);
  assert.ok(narrow.estimatedMainHeightPx >= 360);

  const fullscreen1920 = computeWorkspaceSplitGeometry({
    viewportWidth: 1920,
    viewportHeight: 1080,
    railWidth: 900, // even an oversized stale width must clamp!
    consoleHeight: DEFAULT_CONSOLE_HEIGHT_PX,
    isRailCollapsedDesktop: false,
    isConsoleCollapsed: false,
    isFullscreenActive: true,
  });
  assert.equal(fullscreen1920.mode, 'fullscreen');
  assert.ok(fullscreen1920.effectiveRailWidthPx <= 420);
  assert.ok(fullscreen1920.estimatedMainWidthPx >= 1490);
  assert.ok(fullscreen1920.estimatedMainHeightPx >= 700);
});

test('Focus 3D collapse gives maximum 3D workspace area and clamps split bounds cleanly', () => {
  assert.equal(clampRailWidth(120, 1440), 260);
  assert.equal(clampRailWidth(1200, 1280), 420);
  assert.equal(clampConsoleHeight(80, 900), 170);
  assert.equal(clampConsoleHeight(800, 700), Math.floor(700 * 0.52));

  const focused = computeWorkspaceSplitGeometry({
    viewportWidth: 1920,
    viewportHeight: 1080,
    railWidth: DEFAULT_RAIL_WIDTH_PX,
    consoleHeight: DEFAULT_CONSOLE_HEIGHT_PX,
    isRailCollapsedDesktop: true,
    isConsoleCollapsed: true,
    isFullscreenActive: true,
  });
  assert.equal(focused.effectiveRailWidthPx, 0);
  assert.equal(focused.effectiveConsoleHeightPx, CONSOLE_COLLAPSED_HEIGHT_PX);
  assert.equal(focused.estimatedMainWidthPx, 1920);
  assert.ok(focused.estimatedMainHeightPx > 940);
});
