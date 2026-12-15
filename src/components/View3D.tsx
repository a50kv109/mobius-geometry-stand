/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { ColorMapMode, LocalDifferentialMetrics, MobiusParams, Point2D } from '../types';
import { generateMobiusMesh, type MeshData } from '../math/mesh';
import { evaluateMobiusPosition, validateInputs } from '../math/mobius';
import { validateGridParams } from '../math/topology';
import { solveLocalInverseMap } from '../math/inverseMap';
import { useI18n } from '../locales/i18n';
import { ParameterSpace2D } from './ParameterSpace2D';
import type { SliceConfig } from './ParameterRail';
import { formatFixedNoNegZero } from '../utils/geometryCompare';
import { Camera, Layers, RotateCcw } from 'lucide-react';

interface View3DProps {
  params: MobiusParams;
  colorMode: ColorMapMode;
  showWireframe: boolean;
  showNormals: boolean;
  showAxis: boolean;
  selectedPoint: Point2D | null;
  selectedMetrics: LocalDifferentialMetrics | null;
  onSelectPoint: (pt: Point2D) => void;
  sliceConfig: SliceConfig;
}

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _bary = new THREE.Vector3();
const _pointerNdc = new THREE.Vector2();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const View3D: React.FC<View3DProps> = ({
  params,
  colorMode,
  showWireframe,
  showNormals,
  showAxis,
  selectedPoint,
  selectedMetrics,
  onSelectPoint,
  sliceConfig,
}) => {
  const { t } = useI18n();
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const requestRenderRef = useRef<() => void>(() => {});

  const meshRef = useRef<THREE.Mesh | null>(null);
  const meshDataRef = useRef<MeshData | null>(null);
  const wireframeMeshRef = useRef<THREE.LineSegments | null>(null);
  const normalsGroupRef = useRef<THREE.Group | null>(null);
  const axisGroupRef = useRef<THREE.Group | null>(null);
  const sliceLineRef = useRef<THREE.Line | null>(null);
  const markerMeshRef = useRef<THREE.Mesh | null>(null);

  const [isContextLost, setIsContextLost] = useState(false);
  const [showAtlasDock, setShowAtlasDock] = useState(true);
  const [isAtlasExpanded, setIsAtlasExpanded] = useState(false);

  const paramsRef = useRef<MobiusParams>(params);
  paramsRef.current = params;
  const onSelectPointRef = useRef(onSelectPoint);
  onSelectPointRef.current = onSelectPoint;

  // Decoupled camera preset transform (pat-decoupled-view-transform)
  const applyCameraPreset = (preset: 'iso' | 'top' | 'front') => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;

    ctrl.target.set(0, 0, 0);
    if (preset === 'iso') {
      cam.position.set(5.8, 3.8, 5.8);
      cam.up.set(0, 1, 0);
    } else if (preset === 'top') {
      cam.position.set(0, 0, 9.2);
      cam.up.set(0, 1, 0);
    } else {
      cam.position.set(8.8, 0, 0.8);
      cam.up.set(0, 0, 1);
    }
    cam.lookAt(0, 0, 0);
    ctrl.update();
    requestRenderRef.current();
  };

  // Mount Three.js renderer and scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070a10);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(5.8, 3.8, 5.8);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setIsContextLost(true);
    };
    const handleContextRestored = () => {
      setIsContextLost(false);
      requestRenderRef.current();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controlsRef.current = controls;

    const hemiLight = new THREE.HemisphereLight(0xcbd5e1, 0x1e293b, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.35);
    keyLight.position.set(10, 18, 14);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.75);
    rimLight.position.set(-10, -8, -14);
    scene.add(rimLight);

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 40);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 40);
      }
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty && !disposed) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    requestRenderRef.current = requestRender;
    controls.addEventListener('change', requestRender);

    const raycaster = new THREE.Raycaster();
    let downX = 0;
    let downY = 0;

    const handlePointerDown = (ev: PointerEvent) => {
      downX = ev.clientX;
      downY = ev.clientY;
    };

    const handlePointerUp = (ev: PointerEvent) => {
      const moved = Math.hypot(ev.clientX - downX, ev.clientY - downY);
      if (moved > 5) return;

      const mesh = meshRef.current;
      const meshData = meshDataRef.current;
      if (!mesh || !meshData) return;

      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(_pointerNdc, camera);
      const hits = raycaster.intersectObject(mesh, false);
      if (hits.length === 0) return;

      const hit = hits[0];
      if (!hit.face) return;

      const { a, b, c } = hit.face;
      const posAttr = mesh.geometry.getAttribute('position');
      _vA.fromBufferAttribute(posAttr, a);
      _vB.fromBufferAttribute(posAttr, b);
      _vC.fromBufferAttribute(posAttr, c);
      THREE.Triangle.getBarycoord(hit.point, _vA, _vB, _vC, _bary);

      const uSeed =
        _bary.x * meshData.paramCoords[a * 2] +
        _bary.y * meshData.paramCoords[b * 2] +
        _bary.z * meshData.paramCoords[c * 2];
      const vSeed =
        _bary.x * meshData.paramCoords[a * 2 + 1] +
        _bary.y * meshData.paramCoords[b * 2 + 1] +
        _bary.z * meshData.paramCoords[c * 2 + 1];

      const refined = solveLocalInverseMap(
        { x: hit.point.x, y: hit.point.y, z: hit.point.z },
        { u: uSeed, v: vSeed },
        paramsRef.current,
        25
      );
      onSelectPointRef.current(refined.point2D);
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    const handleResize = () => {
      if (!container || !rendererRef.current || !cameraRef.current) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', handleResize);
    const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      disposed = true;
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      controls.removeEventListener('change', requestRender);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.dispose();
      envTex.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, []);

  // Update Mobius surface mesh & overlays
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (meshRef.current) {
      scene.remove(meshRef.current);
      meshRef.current.geometry.dispose();
      (meshRef.current.material as THREE.Material).dispose();
      meshRef.current = null;
    }

    if (wireframeMeshRef.current) {
      scene.remove(wireframeMeshRef.current);
      wireframeMeshRef.current.geometry.dispose();
      (wireframeMeshRef.current.material as THREE.Material).dispose();
      wireframeMeshRef.current = null;
    }

    if (normalsGroupRef.current) {
      normalsGroupRef.current.traverse((obj) => {
        if ((obj as THREE.Line).geometry) (obj as THREE.Line).geometry.dispose();
        if ((obj as THREE.Line).material) ((obj as THREE.Line).material as THREE.Material).dispose();
      });
      scene.remove(normalsGroupRef.current);
      normalsGroupRef.current = null;
    }

    if (axisGroupRef.current) {
      axisGroupRef.current.traverse((obj) => {
        if ((obj as THREE.Line).geometry) (obj as THREE.Line).geometry.dispose();
        if ((obj as THREE.Line).material) ((obj as THREE.Line).material as THREE.Material).dispose();
      });
      scene.remove(axisGroupRef.current);
      axisGroupRef.current = null;
    }

    const isDomainAndGridValid =
      validateInputs(params).status === 'OK' && validateGridParams(params).status === 'OK';
    if (!isDomainAndGridValid) {
      meshDataRef.current = null;
      requestRenderRef.current();
      return;
    }

    const meshData = generateMobiusMesh(params, colorMode);
    meshDataRef.current = meshData;

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(meshData.vertices, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(meshData.normals, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(meshData.uvs, 2));
    geometry.setAttribute('color', new THREE.BufferAttribute(meshData.colors, 3));
    geometry.setIndex(new THREE.BufferAttribute(meshData.indices, 1));

    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      roughness: 0.38,
      metalness: 0.08,
      flatShading: false,
    });

    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);
    meshRef.current = mesh;

    if (showWireframe) {
      const wireframeGeo = new THREE.WireframeGeometry(geometry);
      const wireframeMat = new THREE.LineBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.24 });
      const wireframeMesh = new THREE.LineSegments(wireframeGeo, wireframeMat);
      scene.add(wireframeMesh);
      wireframeMeshRef.current = wireframeMesh;
    }

    if (showAxis) {
      const axisGroup = new THREE.Group();
      const circleGeo = new THREE.BufferGeometry();
      const circlePoints: number[] = [];
      const steps = 96;
      for (let i = 0; i <= steps; i++) {
        const theta = (i / steps) * 2 * Math.PI;
        circlePoints.push(
          params.R * Math.cos(theta) * params.scaleX,
          params.R * Math.sin(theta) * params.scaleY,
          0
        );
      }
      circleGeo.setAttribute('position', new THREE.Float32BufferAttribute(circlePoints, 3));
      axisGroup.add(new THREE.Line(circleGeo, new THREE.LineBasicMaterial({ color: 0xef4444 })));

      const zGeo = new THREE.BufferGeometry();
      const zSpan = Math.max(2.5, params.W * 0.75) * params.scaleZ;
      zGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -zSpan, 0, 0, zSpan], 3));
      axisGroup.add(new THREE.Line(zGeo, new THREE.LineBasicMaterial({ color: 0x60a5fa })));

      scene.add(axisGroup);
      axisGroupRef.current = axisGroup;
    }

    if (showNormals) {
      const normalsGroup = new THREE.Group();
      const posAttr = geometry.getAttribute('position');
      const normAttr = geometry.getAttribute('normal');
      const stride = Math.max(1, Math.floor(posAttr.count / 140));
      const nMat = new THREE.LineBasicMaterial({ color: 0xf59e0b });

      for (let i = 0; i < posAttr.count; i += stride) {
        const px = posAttr.getX(i);
        const py = posAttr.getY(i);
        const pz = posAttr.getZ(i);
        const nx = normAttr.getX(i);
        const ny = normAttr.getY(i);
        const nz = normAttr.getZ(i);
        const lineGeo = new THREE.BufferGeometry();
        lineGeo.setAttribute(
          'position',
          new THREE.Float32BufferAttribute([px, py, pz, px + nx * 0.25, py + ny * 0.25, pz + nz * 0.25], 3)
        );
        normalsGroup.add(new THREE.Line(lineGeo, nMat));
      }
      scene.add(normalsGroup);
      normalsGroupRef.current = normalsGroup;
    }

    requestRenderRef.current();
  }, [params, colorMode, showWireframe, showNormals, showAxis]);

  // Update active slice curve in 3D when sliceConfig changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (sliceLineRef.current) {
      scene.remove(sliceLineRef.current);
      sliceLineRef.current.geometry.dispose();
      (sliceLineRef.current.material as THREE.Material).dispose();
      sliceLineRef.current = null;
    }

    const isDomainValid =
      validateInputs(params).status === 'OK' && validateGridParams(params).status === 'OK';

    if (sliceConfig.enabled && isDomainValid) {
      const pts: number[] = [];
      const count = 96;
      for (let i = 0; i <= count; i++) {
        const frac = i / count;
        const u = sliceConfig.mode === 'u' ? sliceConfig.uValue : frac * 2 * Math.PI;
        const v = sliceConfig.mode === 'u' ? -1 + 2 * frac : sliceConfig.vValue;
        const p = evaluateMobiusPosition(u, v, params);
        pts.push(p.x, p.y, p.z);
      }
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const lineMat = new THREE.LineBasicMaterial({ color: 0x22d3ee });
      const line = new THREE.Line(lineGeo, lineMat);
      scene.add(line);
      sliceLineRef.current = line;
    }

    requestRenderRef.current();
  }, [params, sliceConfig]);

  // Update selected point marker
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (markerMeshRef.current) {
      scene.remove(markerMeshRef.current);
      markerMeshRef.current.geometry.dispose();
      (markerMeshRef.current.material as THREE.Material).dispose();
      markerMeshRef.current = null;
    }

    const isDomainAndGridValid =
      validateInputs(params).status === 'OK' && validateGridParams(params).status === 'OK';

    if (selectedPoint && isDomainAndGridValid) {
      const pos = evaluateMobiusPosition(selectedPoint.u, selectedPoint.v, params);
      const markerGeo = new THREE.SphereGeometry(0.085, 16, 16);
      const markerMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const marker = new THREE.Mesh(markerGeo, markerMat);
      marker.position.set(pos.x, pos.y, pos.z);
      scene.add(marker);
      markerMeshRef.current = marker;
    }

    requestRenderRef.current();
  }, [params, selectedPoint]);

  const isValidForRender =
    validateInputs(params).status === 'OK' && validateGridParams(params).status === 'OK';

  return (
    <div className="relative w-full h-full min-h-[300px] bg-[#070a10] overflow-hidden select-none">
      <div
        ref={mountRef}
        data-testid="mobius-3d-canvas"
        aria-label={t.stage.viewportAria}
        className="absolute inset-0 w-full h-full cursor-crosshair active:cursor-grabbing"
      />

      {!isValidForRender && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#070a10]/85 p-6 pointer-events-none">
          <div className="bg-rose-950/85 border border-rose-500/45 rounded-xl p-4 max-w-md text-center space-y-1">
            <div className="text-sm font-semibold text-rose-100">{t.stage.suspendedTitle}</div>
            <p className="text-xs text-rose-200/90">{t.stage.suspendedDesc}</p>
          </div>
        </div>
      )}

      {isContextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#070a10]/90 p-6 pointer-events-none">
          <div className="bg-amber-950/85 border border-amber-500/50 rounded-xl p-4 max-w-md text-center space-y-1">
            <div className="text-sm font-semibold text-amber-100">{t.stage.contextLostTitle}</div>
            <p className="text-xs text-amber-200/90">{t.stage.contextLostDesc}</p>
          </div>
        </div>
      )}

      {/* Top-Left Camera Controls (Decoupled from MobiusParams) */}
      <div
        role="group"
        aria-label={t.stage.cameraGroupLabel}
        className="absolute top-2.5 left-2.5 z-10 flex items-center gap-0.5 sm:gap-1 bg-[#0d121b]/90 border border-slate-700/90 rounded-lg p-1"
      >
        <Camera className="w-3.5 h-3.5 text-sky-400 mx-1 shrink-0" />
        <button
          type="button"
          data-testid="cam-iso-btn"
          onClick={() => applyCameraPreset('iso')}
          className="px-1.5 sm:px-2 py-1 rounded text-[11px] font-medium text-slate-200 hover:bg-slate-800 transition-colors"
        >
          {t.stage.camIso}
        </button>
        <button
          type="button"
          data-testid="cam-top-btn"
          onClick={() => applyCameraPreset('top')}
          className="px-1.5 sm:px-2 py-1 rounded text-[11px] font-medium text-slate-200 hover:bg-slate-800 transition-colors"
        >
          {t.stage.camTop}
        </button>
        <button
          type="button"
          data-testid="cam-front-btn"
          onClick={() => applyCameraPreset('front')}
          className="px-1.5 sm:px-2 py-1 rounded text-[11px] font-medium text-slate-200 hover:bg-slate-800 transition-colors"
        >
          {t.stage.camFront}
        </button>
        <button
          type="button"
          data-testid="cam-reset-btn"
          onClick={() => applyCameraPreset('iso')}
          title={t.stage.camReset}
          className="px-1.5 sm:px-2 py-1 rounded text-[11px] font-medium text-sky-300 hover:bg-slate-800 flex items-center gap-1 transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
          <span className="hidden sm:inline">{t.stage.camReset}</span>
        </button>
      </div>

      {/* Top-Right Synchronized 2D Atlas (Desktop/Tablet) + Selected Point Readout */}
      <div className="hidden sm:flex absolute top-3 right-3 z-10 flex-col items-end gap-2 max-w-[300px]">
        <button
          type="button"
          onClick={() => setShowAtlasDock((v) => !v)}
          className="px-2.5 py-1 rounded-lg bg-[#0d121b]/90 border border-slate-700/90 text-[11px] font-medium text-slate-200 hover:bg-slate-800 flex items-center gap-1.5"
        >
          <Layers className="w-3.5 h-3.5 text-sky-400" />
          <span>{showAtlasDock ? t.stage.atlasToggleHide : t.stage.atlasToggleShow}</span>
        </button>

        {showAtlasDock && !isAtlasExpanded && (
          <div className="w-[270px]">
            <ParameterSpace2D
              params={params}
              colorMode={colorMode}
              selectedPoint={selectedPoint}
              onSelectPoint={onSelectPoint}
              sliceConfig={sliceConfig}
              compact
              onToggleExpand={() => setIsAtlasExpanded(true)}
            />
          </div>
        )}

        {selectedMetrics && (
          <div
            data-testid="sidebar-point-readout"
            className="bg-[#0d121b]/90 border border-slate-700/90 rounded-lg px-2.5 py-2 text-[11px] font-mono space-y-1 w-full min-w-[210px] tabular-nums"
          >
            <div className="flex items-center justify-between gap-2 text-[10px] font-sans uppercase tracking-wider text-sky-300 font-semibold">
              <span>{t.stage.selectedPointTitle}</span>
              <span className={selectedMetrics.isRegular ? 'text-emerald-300' : 'text-rose-300'}>
                {selectedMetrics.isRegular ? t.stage.pointRegular : t.stage.pointSingular}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-slate-300">
              <span>
                {t.stage.pointU}: <strong className="text-white">{formatFixedNoNegZero(selectedMetrics.u, 3)}</strong>
              </span>
              <span>
                {t.stage.pointV}: <strong className="text-white">{formatFixedNoNegZero(selectedMetrics.v, 3)}</strong>
              </span>
              <span>
                {t.stage.pointK}:{' '}
                <strong className={selectedMetrics.K < 0 ? 'text-rose-300' : 'text-emerald-300'}>
                  {formatFixedNoNegZero(selectedMetrics.K, 4)}
                </strong>
              </span>
              <span>
                {t.stage.pointAbsH}:{' '}
                <strong className="text-sky-300">{formatFixedNoNegZero(selectedMetrics.absH, 4)}</strong>
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Mobile Compact Bottom Strip for 2D Atlas trigger & Selected Point (zero overlap with camera bar) */}
      <div className="flex sm:hidden absolute bottom-2.5 inset-x-2.5 z-10 items-center justify-between gap-2">
        {selectedMetrics ? (
          <div className="bg-[#0d121b]/90 border border-slate-700/90 rounded-lg px-2.5 py-1.5 text-[10px] font-mono text-slate-200 tabular-nums">
            u={formatFixedNoNegZero(selectedMetrics.u, 2)} v={formatFixedNoNegZero(selectedMetrics.v, 2)} · K=
            {formatFixedNoNegZero(selectedMetrics.K, 3)} · |H|={formatFixedNoNegZero(selectedMetrics.absH, 3)}
          </div>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={() => setIsAtlasExpanded(true)}
          className="px-2.5 py-1.5 rounded-lg bg-[#0d121b]/90 border border-slate-700/90 text-[11px] font-medium text-slate-100 flex items-center gap-1 shrink-0"
        >
          <Layers className="w-3.5 h-3.5 text-sky-400" />
          <span>2D</span>
        </button>
      </div>

      {/* Expanded 2D Atlas Overlay */}
      {isAtlasExpanded && (
        <div className="absolute inset-2 sm:inset-4 z-20 flex items-center justify-center bg-[#070a10]/90 p-2 overflow-y-auto">
          <div className="w-full max-w-3xl">
            <ParameterSpace2D
              params={params}
              colorMode={colorMode}
              selectedPoint={selectedPoint}
              onSelectPoint={onSelectPoint}
              sliceConfig={sliceConfig}
              onToggleExpand={() => setIsAtlasExpanded(false)}
            />
          </div>
        </div>
      )}

      {/* Non-occluding Bottom-Left Interaction Guide (Desktop) */}
      <div className="absolute bottom-3 left-3 z-10 bg-[#0d121b]/85 px-3 py-1.5 rounded-lg border border-slate-800 text-[11px] text-slate-300 pointer-events-none hidden md:block">
        <div className="font-semibold text-slate-100">{t.stage.hudTitle}</div>
        <div className="flex flex-wrap items-center gap-3 text-slate-400">
          <span>{t.stage.hudClick}</span>
          <span>{t.stage.hudRotate}</span>
          <span>{t.stage.hudPan}</span>
          <span>{t.stage.hudZoom}</span>
        </div>
      </div>
    </div>
  );
};
