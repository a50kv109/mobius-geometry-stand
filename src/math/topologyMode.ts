/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type SurfaceTopologyMode = 'mobius' | 'orientable-annulus';

export type SeamCombinatorialKind = 'mobius' | 'cylinder';

export interface SurfaceTopologySpec {
  n: number;
  mode: SurfaceTopologyMode;
  mapV: (v: number) => number;
  vGlueJacobianSign: 1 | -1;
  boundaryComponents: 1 | 2;
  orientable: boolean;
  semanticId: string;
  combinatorialKind: SeamCombinatorialKind;
}

/**
 * Resolves the mathematical surface class from a positive integer half-twist count.
 */
export function resolveTopologyMode(
  n: number,
  requestedMode?: SurfaceTopologyMode
): SurfaceTopologyMode {
  if (!Number.isInteger(n) || n < 1) {
    throw new RangeError(`Topology mode requires a positive integer n; received ${String(n)}.`);
  }
  const inferredMode = n % 2 === 0 ? 'orientable-annulus' : 'mobius';
  if (requestedMode !== undefined && requestedMode !== inferredMode) {
    throw new RangeError(
      `Topology mode ${requestedMode} is inconsistent with n=${n}; expected ${inferredMode}.`
    );
  }
  return requestedMode ?? inferredMode;
}

/**
 * Creates the shared topology contract used by seam wrapping, holonomy, and discrete glue maps.
 */
export function createSurfaceTopologySpec(
  n: number,
  requestedMode?: SurfaceTopologyMode
): SurfaceTopologySpec {
  const mode = resolveTopologyMode(n, requestedMode);
  const isMobius = mode === 'mobius';

  return {
    n,
    mode,
    mapV: (v: number) => (isMobius ? -v : v),
    vGlueJacobianSign: isMobius ? -1 : 1,
    boundaryComponents: isMobius ? 1 : 2,
    orientable: !isMobius,
    semanticId:
      isMobius && n === 1
        ? 'mobius-stand::surface::classical-mobius-n1'
        : isMobius
          ? `mobius-stand::surface::experimental-mobius-n${n}`
          : 'mobius-stand::surface::orientable-annulus',
    combinatorialKind: isMobius ? 'mobius' : 'cylinder',
  };
}
