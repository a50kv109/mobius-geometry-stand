/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { MobiusParams, Point3D } from '../types';
import { evaluateMobiusPosition, getCharacteristicLength } from '../math/mobius';
import { wrapMobiusDomain } from '../math/inverseMap';

export interface ChartSurfaceAdapter {
  label: string;
  uMax: number;
  vMax: number;
  seamSign: number; // (-1)^n for Mobius, +1 for cylinder
  evaluatePosition(u: number, v: number, params: MobiusParams): Point3D;
  wrapDomain(u: number, v: number, n: number): { u: number; v: number; wraps: number };
  getCharacteristicLength(params: MobiusParams): number;
}

export function createMobiusChartAdapter(params: MobiusParams): ChartSurfaceAdapter {
  const seamSign = params.n % 2 !== 0 ? -1 : 1;
  return {
    label: `MobiusChart(n=${params.n})`,
    uMax: 2 * Math.PI,
    vMax: 1.0,
    seamSign,
    evaluatePosition: (u: number, v: number, p: MobiusParams) => evaluateMobiusPosition(u, v, p),
    wrapDomain: (u: number, v: number, n: number) => wrapMobiusDomain(u, v, n),
    getCharacteristicLength: (p: MobiusParams) => getCharacteristicLength(p),
  };
}
