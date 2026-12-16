/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { LocalDifferentialMetrics, MobiusParams, Point2D } from '../types';
import { evaluateMobiusPosition, validateInputs } from '../math/mobius';
import { validateGridParams } from '../math/topology';
import { solveLocalInverseMap } from '../math/inverseMap';
import { useI18n } from '../locales/i18n';
import { ParameterSpace2D } from './ParameterSpace2D';
import type { SliceConfig } from './ParameterRail';
import { formatFixedNoNegZero } from '../utils/geometryCompare';
import {
  getVisualColorChannel,
  type MeshDisplayMode,
  type SpatialTestDeformationMode,
  type VisualColorBufferResult,
  type VisualColorMode,
  type VisualControlSettings,
  type VisualFaceHighlight,
  type VisualGeometryBundle,
} from '../mmgv/visualGeometry';
import { getStage5Labels } from '../mmgv/visualLabels';
import {
  Axis3D,
  Camera,
  Eye,
  Grid3X3,
  Layers,
  Microscope,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
} from 'lucide-react';

interface View3DProps {
  params: MobiusParams;
  visualBundle: VisualGeometryBundle | null;
  visualColors: VisualColorBufferResult | null;
  visualSettings: VisualControlSettings;
  onChangeVisualSettings: React.Dispatch<React.SetStateAction<VisualControlSettings>>;
  selectedFaceIndex: number | null;
  faceHighlight: VisualFaceHighlight | null;
  selectedPoint: Point2D | null;
  selectedMetrics: LocalDifferentialMetrics | null;
  onSelectPoint: (pt: Point2D) => void;
  onSelectTriangle: (faceIndex: number, pt: Point2D) => void;
  onOpenInspector: () => void;
  showNormals: boolean;
  showAxis: boolean;
  sliceConfig: SliceConfig;
  isFocus3D?: boolean;
  onToggleFocus3D?: () => void;
}

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _bary = new THREE.Vector3();
const _pointerNdc = new THREE.Vector2();
const _dummyMatrix = new THREE.Matrix4();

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

function disposeGroup(scene: THREE.Scene, group: THREE.Object3D | null) {
  if (!group) return;
  group.traverse((obj) => {
    const anyObj = obj as {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };
    if (anyObj.geometry) anyObj.geometry.dispose();
    if (anyObj.material) {
      if (Array.isArray(anyObj.material)) {
        anyObj.material.forEach((m) => m.dispose());
      } else {
        anyObj.material.dispose();
      }
    }
  });
  scene.remove(group);
}

function formatLegendNumber(val: number): string {
  if (!Number.isFinite(val)) return '—';
  const abs = Math.abs(val);
  if (abs === 0) return '0';
  if (abs >= 0.01 && abs < 100) return formatFixedNoNegZero(val, 3);
  return val.toExponential(2);
}

export const View3D: React.FC<View3DProps> = ({
  params,
  visualBundle,
  visualColors,
  visualSettings,
  onChangeVisualSettings,
  selectedFaceIndex,
  faceHighlight,
  selectedPoint,
  selectedMetrics,
  onSelectPoint,
  onSelectTriangle,
  onOpenInspector,
  showNormals,
  showAxis,
  sliceConfig,
  isFocus3D = false,
  onToggleFocus3D,
}) => {
  const { locale, t } = useI18n();
  const s5 = getStage5Labels(locale);

  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const requestRenderRef = useRef<() => void>(() => {});

  const meshRef = useRef<THREE.Mesh | null>(null);
  const edgesMeshRef = useRef<THREE.LineSegments | null>(null);
  const seamEdgesRef = useRef<THREE.LineSegments | null>(null);
  const verticesInstRef = useRef<THREE.InstancedMesh | null>(null);
  const normalsGroupRef = useRef<THREE.Group | null>(null);
  const axisGroupRef = useRef<THREE.Group | null>(null);
  const sliceLineRef = useRef<THREE.Line | null>(null);
  const selectionGroupRef = useRef<THREE.Group | null>(null);
  const markerMeshRef = useRef<THREE.Mesh | null>(null);

  const [isContextLost, setIsContextLost] = useState(false);
  const [showAtlasDock, setShowAtlasDock] = useState(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 1200 && window.innerHeight >= 760
  );
  const hasUserToggledAtlasRef = useRef(false);
  const [isAtlasExpanded, setIsAtlasExpanded] = useState(false);

  const paramsRef = useRef<MobiusParams>(params);
  paramsRef.current = params;
  const visualBundleRef = useRef<VisualGeometryBundle | null>(visualBundle);
  visualBundleRef.current = visualBundle;
  const onSelectTriangleRef = useRef(onSelectTriangle);
  onSelectTriangleRef.current = onSelectTriangle;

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

  // Mount Three.js renderer and scene once (never remounted when display mode changes)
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
      preserveDrawingBuffer: true,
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
      const bundle = visualBundleRef.current;
      if (!mesh || !bundle) return;

      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(_pointerNdc, camera);
      const hits = raycaster.intersectObject(mesh, false);
      if (hits.length === 0) return;

      const hit = hits[0];
      if (!hit.face || hit.faceIndex === undefined || hit.faceIndex === null) return;

      const faceIndex = Math.max(0, Math.min(bundle.faceCount - 1, Math.floor(hit.faceIndex)));
      const { a, b, c } = hit.face;
      const posAttr = mesh.geometry.getAttribute('position');
      const paramAttr = mesh.geometry.getAttribute('paramCoords');
      _vA.fromBufferAttribute(posAttr, a);
      _vB.fromBufferAttribute(posAttr, b);
      _vC.fromBufferAttribute(posAttr, c);
      THREE.Triangle.getBarycoord(hit.point, _vA, _vB, _vC, _bary);

      const uSeed =
        _bary.x * paramAttr.getX(a) +
        _bary.y * paramAttr.getX(b) +
        _bary.z * paramAttr.getX(c);
      const vSeed =
        _bary.x * paramAttr.getY(a) +
        _bary.y * paramAttr.getY(b) +
        _bary.z * paramAttr.getY(c);

      if (bundle.spatialTestMode === 'canonical') {
        const refined = solveLocalInverseMap(
          { x: hit.point.x, y: hit.point.y, z: hit.point.z },
          { u: uSeed, v: vSeed },
          paramsRef.current,
          25
        );
        onSelectTriangleRef.current(faceIndex, refined.point2D);
      } else {
        onSelectTriangleRef.current(faceIndex, { u: uSeed, v: vSeed });
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    const handleResize = () => {
      if (!container || !rendererRef.current || !cameraRef.current || !sceneRef.current) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h, true);
      controlsRef.current?.update();
      rendererRef.current.render(sceneRef.current, cameraRef.current);
      if (!hasUserToggledAtlasRef.current) {
        setShowAtlasDock(w >= 960 && h >= 440);
      }
      requestRender();
    };
    let fullscreenTimer = 0;
    const handleFullscreenResize = () => {
      handleResize();
      window.clearTimeout(fullscreenTimer);
      fullscreenTimer = window.setTimeout(handleResize, 60);
    };
    window.addEventListener('resize', handleResize);
    document.addEventListener('fullscreenchange', handleFullscreenResize);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      disposed = true;
      window.clearTimeout(fullscreenTimer);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('fullscreenchange', handleFullscreenResize);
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

  // Build exact MMGV triangulation mesh, edges, seam edges, and vertices
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    disposeGroup(scene, meshRef.current);
    meshRef.current = null;
    disposeGroup(scene, edgesMeshRef.current);
    edgesMeshRef.current = null;
    disposeGroup(scene, seamEdgesRef.current);
    seamEdgesRef.current = null;
    disposeGroup(scene, verticesInstRef.current);
    verticesInstRef.current = null;
    disposeGroup(scene, normalsGroupRef.current);
    normalsGroupRef.current = null;
    disposeGroup(scene, axisGroupRef.current);
    axisGroupRef.current = null;

    if (!visualBundle || !visualColors) {
      requestRenderRef.current();
      return;
    }

    const { displayMode, surfaceOpacity, showMeshEdges, showVertices, highlightSeam, vertexScale } =
      visualSettings;

    // 1. Основная триангулированная поверхность MMGV (non-indexed 3*faceCount для точных цветов и faceIndex)
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(visualBundle.positions, 3));
    const useFlatNormals = displayMode === 'triangular_mesh';
    geometry.setAttribute(
      'normal',
      new THREE.BufferAttribute(
        useFlatNormals ? visualBundle.flatNormals : visualBundle.smoothNormals,
        3
      )
    );
    geometry.setAttribute('color', new THREE.BufferAttribute(visualColors.colors, 3));
    geometry.setAttribute('paramCoords', new THREE.BufferAttribute(visualBundle.paramCoords, 2));

    const isGhostSurface = displayMode === 'wireframe' || displayMode === 'vertices';
    const effectiveOpacity = isGhostSurface
      ? displayMode === 'wireframe'
        ? 0.08
        : 0.14
      : surfaceOpacity;
    const isTransparent = effectiveOpacity < 0.999;

    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      roughness: displayMode === 'triangular_mesh' ? 0.5 : 0.36,
      metalness: 0.06,
      flatShading: useFlatNormals,
      transparent: isTransparent,
      opacity: effectiveOpacity,
      depthWrite: !isTransparent,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });

    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);
    meshRef.current = mesh;

    // 2. Рёбра триангуляции напрямую из MMGV DiscreteMesh (без WireframeGeometry!)
    const shouldRenderEdges =
      displayMode === 'wireframe' ||
      displayMode === 'surface_wireframe' ||
      displayMode === 'triangular_mesh' ||
      showMeshEdges;

    if (shouldRenderEdges && visualBundle.regularEdgePositions.length > 0) {
      const edgeGeo = new THREE.BufferGeometry();
      edgeGeo.setAttribute(
        'position',
        new THREE.BufferAttribute(visualBundle.regularEdgePositions, 3)
      );
      const edgeMat = new THREE.LineBasicMaterial({
        color: isGhostSurface ? 0x38bdf8 : 0x0b1220,
        transparent: true,
        opacity:
          displayMode === 'wireframe'
            ? 0.85
            : displayMode === 'triangular_mesh'
            ? 0.68
            : displayMode === 'vertices'
            ? 0.25
            : 0.42,
      });
      const edgesLine = new THREE.LineSegments(edgeGeo, edgeMat);
      scene.add(edgesLine);
      edgesMeshRef.current = edgesLine;
    }

    // 3. Подсветка антипериодического шва u = 0 ~ 2pi
    if (highlightSeam && visualBundle.seamEdgePositions.length > 0) {
      const seamGeo = new THREE.BufferGeometry();
      seamGeo.setAttribute(
        'position',
        new THREE.BufferAttribute(visualBundle.seamEdgePositions, 3)
      );
      const seamColor =
        visualBundle.seamAudit.verificationStatus === 'PASSED'
          ? visualBundle.spatialTestMode === 'intentional_cut'
            ? 0xf59e0b
            : 0xf43f5e
          : 0xef4444;
      const seamMat = new THREE.LineBasicMaterial({
        color: seamColor,
        transparent: true,
        opacity: 0.96,
      });
      const seamLines = new THREE.LineSegments(seamGeo, seamMat);
      seamLines.renderOrder = 2;
      scene.add(seamLines);
      seamEdgesRef.current = seamLines;
    }

    // 4. Узлы сетки (InstancedMesh с frustumCulled=false)
    if ((displayMode === 'vertices' || showVertices) && visualBundle.vertexCount > 0) {
      const radius = 0.025 * vertexScale;
      const sphereGeo = new THREE.SphereGeometry(radius, 10, 10);
      const sphereMat = new THREE.MeshStandardMaterial({
        color: displayMode === 'vertices' ? 0x38bdf8 : 0xe2e8f0,
        roughness: 0.25,
        metalness: 0.1,
      });
      const inst = new THREE.InstancedMesh(sphereGeo, sphereMat, visualBundle.vertexCount);
      inst.frustumCulled = false;

      const vp = visualBundle.vertexPositions;
      for (let v = 0; v < visualBundle.vertexCount; v++) {
        _dummyMatrix.makeTranslation(vp[v * 3], vp[v * 3 + 1], vp[v * 3 + 2]);
        inst.setMatrixAt(v, _dummyMatrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      scene.add(inst);
      verticesInstRef.current = inst;
    }

    // 5. Ось и центральная линия (если включено в боковой панели)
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
      zGeo.setAttribute(
        'position',
        new THREE.Float32BufferAttribute([0, 0, -zSpan, 0, 0, zSpan], 3)
      );
      axisGroup.add(new THREE.Line(zGeo, new THREE.LineBasicMaterial({ color: 0x60a5fa })));

      scene.add(axisGroup);
      axisGroupRef.current = axisGroup;
    }

    // 6. Векторы нормалей по реальным MMGV граням
    if (showNormals) {
      const normalsGroup = new THREE.Group();
      const linePositions: number[] = [];
      const stride = Math.max(1, Math.floor(visualBundle.faceCount / 140));
      const centers = visualBundle.faceCentersR3;
      const norms = visualBundle.flatNormals;

      for (let f = 0; f < visualBundle.faceCount; f += stride) {
        const cx = centers[f * 3];
        const cy = centers[f * 3 + 1];
        const cz = centers[f * 3 + 2];
        const nx = norms[f * 9];
        const ny = norms[f * 9 + 1];
        const nz = norms[f * 9 + 2];
        linePositions.push(cx, cy, cz, cx + nx * 0.25, cy + ny * 0.25, cz + nz * 0.25);
      }
      const nGeo = new THREE.BufferGeometry();
      nGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
      const nMat = new THREE.LineBasicMaterial({ color: 0xf59e0b });
      normalsGroup.add(new THREE.LineSegments(nGeo, nMat));
      scene.add(normalsGroup);
      normalsGroupRef.current = normalsGroup;
    }

    requestRenderRef.current();
  }, [
    visualBundle,
    visualColors,
    visualSettings.displayMode,
    visualSettings.surfaceOpacity,
    visualSettings.showMeshEdges,
    visualSettings.showVertices,
    visualSettings.highlightSeam,
    visualSettings.vertexScale,
    showNormals,
    showAxis,
    params,
  ]);

  // Update active slice curve in 3D when sliceConfig changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    disposeGroup(scene, sliceLineRef.current);
    sliceLineRef.current = null;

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

  // Render Element Selection Highlight (selected face, 3 edges, 3 vertices, neighbors, local axes) + Point marker
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    disposeGroup(scene, selectionGroupRef.current);
    selectionGroupRef.current = null;
    disposeGroup(scene, markerMeshRef.current);
    markerMeshRef.current = null;

    if (faceHighlight) {
      const selGroup = new THREE.Group();
      const [c0, c1, c2] = faceHighlight.cornersR3;
      const n = faceHighlight.normalR3;
      const lift = 0.004;

      // Соседние треугольники (полупрозрачная голубая подсветка + контур)
      for (const nTri of faceHighlight.neighborCornersR3) {
        const [na, nb, nc] = nTri;
        const nFillGeo = new THREE.BufferGeometry();
        nFillGeo.setAttribute(
          'position',
          new THREE.Float32BufferAttribute(
            [
              na.x + n.x * (lift * 0.5),
              na.y + n.y * (lift * 0.5),
              na.z + n.z * (lift * 0.5),
              nb.x + n.x * (lift * 0.5),
              nb.y + n.y * (lift * 0.5),
              nb.z + n.z * (lift * 0.5),
              nc.x + n.x * (lift * 0.5),
              nc.y + n.y * (lift * 0.5),
              nc.z + n.z * (lift * 0.5),
            ],
            3
          )
        );
        const nFillMat = new THREE.MeshBasicMaterial({
          color: 0x22d3ee,
          transparent: true,
          opacity: 0.28,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        selGroup.add(new THREE.Mesh(nFillGeo, nFillMat));

        const nEdgeGeo = new THREE.BufferGeometry();
        nEdgeGeo.setAttribute(
          'position',
          new THREE.Float32BufferAttribute(
            [na.x, na.y, na.z, nb.x, nb.y, nb.z, nc.x, nc.y, nc.z],
            3
          )
        );
        selGroup.add(
          new THREE.LineLoop(
            nEdgeGeo,
            new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.9 })
          )
        );
      }

      // Выделенный треугольник — яркая золотистая заливка с двух сторон (с микросмещением от Z-fighting)
      for (const dir of [1, -1]) {
        const fillGeo = new THREE.BufferGeometry();
        fillGeo.setAttribute(
          'position',
          new THREE.Float32BufferAttribute(
            [
              c0.x + n.x * lift * dir,
              c0.y + n.y * lift * dir,
              c0.z + n.z * lift * dir,
              c1.x + n.x * lift * dir,
              c1.y + n.y * lift * dir,
              c1.z + n.z * lift * dir,
              c2.x + n.x * lift * dir,
              c2.y + n.y * lift * dir,
              c2.z + n.z * lift * dir,
            ],
            3
          )
        );
        const fillMat = new THREE.MeshBasicMaterial({
          color: 0xfacc15,
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const fillMesh = new THREE.Mesh(fillGeo, fillMat);
        fillMesh.renderOrder = 3;
        selGroup.add(fillMesh);
      }

      // Контур 3 рёбер выделенного треугольника
      const loopGeo = new THREE.BufferGeometry();
      loopGeo.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          [
            c0.x + n.x * lift,
            c0.y + n.y * lift,
            c0.z + n.z * lift,
            c1.x + n.x * lift,
            c1.y + n.y * lift,
            c1.z + n.z * lift,
            c2.x + n.x * lift,
            c2.y + n.y * lift,
            c2.z + n.z * lift,
          ],
          3
        )
      );
      const loopLine = new THREE.LineLoop(
        loopGeo,
        new THREE.LineBasicMaterial({ color: 0xfef08a })
      );
      loopLine.renderOrder = 4;
      selGroup.add(loopLine);

      // 3 угловые вершины выделенного треугольника
      const vGeo = new THREE.SphereGeometry(0.045, 14, 14);
      const vMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      for (const corner of [c0, c1, c2]) {
        const sp = new THREE.Mesh(vGeo.clone(), vMat.clone());
        sp.position.set(corner.x, corner.y, corner.z);
        sp.renderOrder = 5;
        selGroup.add(sp);
      }
      vGeo.dispose();
      vMat.dispose();

      // Локальные оси (t1, t2, normal) если включены
      if (visualSettings.showLocalAxes) {
        const { origin, t1, t2, normal } = faceHighlight.localAxes;
        const axisLen = Math.max(0.28, params.W * 0.35);
        const addAxis = (dir: { x: number; y: number; z: number }, hex: number) => {
          const ag = new THREE.BufferGeometry();
          ag.setAttribute(
            'position',
            new THREE.Float32BufferAttribute(
              [
                origin.x,
                origin.y,
                origin.z,
                origin.x + dir.x * axisLen,
                origin.y + dir.y * axisLen,
                origin.z + dir.z * axisLen,
              ],
              3
            )
          );
          const al = new THREE.Line(ag, new THREE.LineBasicMaterial({ color: hex }));
          al.renderOrder = 6;
          selGroup.add(al);
        };
        addAxis(t1, 0xef4444);
        addAxis(t2, 0x22c55e);
        addAxis(normal, 0x38bdf8);
      }

      scene.add(selGroup);
      selectionGroupRef.current = selGroup;
    }

    const isDomainAndGridValid =
      validateInputs(params).status === 'OK' && validateGridParams(params).status === 'OK';

    if (selectedPoint && isDomainAndGridValid) {
      let markerPos = evaluateMobiusPosition(selectedPoint.u, selectedPoint.v, params);
      if (faceHighlight && visualBundle && visualBundle.spatialTestMode !== 'canonical') {
        markerPos = faceHighlight.centroidR3;
      }
      const markerGeo = new THREE.SphereGeometry(0.068, 16, 16);
      const markerMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const marker = new THREE.Mesh(markerGeo, markerMat);
      marker.position.set(markerPos.x, markerPos.y, markerPos.z);
      marker.renderOrder = 6;
      scene.add(marker);
      markerMeshRef.current = marker;
    }

    requestRenderRef.current();
  }, [faceHighlight, visualSettings.showLocalAxes, selectedPoint, params, visualBundle]);

  const isValidForRender =
    validateInputs(params).status === 'OK' && validateGridParams(params).status === 'OK';

  const setDisplayMode = (displayMode: MeshDisplayMode) => {
    const showMeshEdges =
      displayMode === 'wireframe' ||
      displayMode === 'surface_wireframe' ||
      displayMode === 'triangular_mesh';
    onChangeVisualSettings((prev) => ({
      ...prev,
      displayMode,
      showMeshEdges,
      showVertices: displayMode === 'vertices' ? true : prev.showVertices,
    }));
  };

  const setColorMode = (colorMode: VisualColorMode) => {
    // Если пользователь включает Material Deformation Map в эталонном режиме, оставляем текущий R3 state честным:
    // в canonical все значения E === 0 (как требуется), а переключить тестовую деформацию можно рядом одним кликом!
    onChangeVisualSettings((prev) => ({
      ...prev,
      colorMode,
    }));
  };

  const legend = visualColors?.legend ?? null;
  const activeChannel = getVisualColorChannel(visualSettings.colorMode);
  const seamAudit = visualBundle?.seamAudit ?? null;

  const seamBadgeText = !seamAudit
    ? ''
    : seamAudit.verificationStatus !== 'PASSED'
    ? s5.controls.seamStatusFail
    : seamAudit.seamMode === 'INTENTIONAL_CUT'
    ? s5.controls.seamStatusCut
    : s5.controls.seamStatusClosed;

  const seamBadgeTone = !seamAudit
    ? ''
    : seamAudit.verificationStatus !== 'PASSED'
    ? 'bg-rose-950/90 border-rose-500/60 text-rose-200'
    : seamAudit.seamMode === 'INTENTIONAL_CUT'
    ? 'bg-amber-950/90 border-amber-500/60 text-amber-200'
    : 'bg-emerald-950/90 border-emerald-500/50 text-emerald-200';

  const gradientCss = legend
    ? `linear-gradient(90deg, ${legend.stops
        .map((s) => `${s.hex} ${Math.round(s.t * 100)}%`)
        .join(', ')})`
    : undefined;

  return (
    <div className="relative w-full h-full min-h-[240px] min-w-0 bg-[#070a10] overflow-hidden select-none">
      <div
        ref={mountRef}
        data-testid="mobius-3d-canvas"
        aria-label={t.stage.viewportAria}
        className="absolute inset-0 w-full h-full overflow-hidden cursor-crosshair active:cursor-grabbing"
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

      {/* Top-Left Camera Controls + Seam Audit Status */}
      <div className="absolute top-2.5 left-2.5 z-10 flex flex-wrap items-center gap-1.5">
        <div
          role="group"
          aria-label={t.stage.cameraGroupLabel}
          className="flex items-center gap-0.5 sm:gap-1 bg-[#0d121b]/95 border border-slate-700/90 rounded-lg p-1"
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

        {seamAudit && (
          <div
            data-testid="seam-status-badge"
            className={`px-2 py-1 rounded-lg border text-[10px] font-mono font-semibold flex items-center gap-1.5 ${seamBadgeTone}`}
          >
            <Scissors className="w-3 h-3 shrink-0" />
            <span>{seamBadgeText}</span>
            <span className="opacity-75">
              gap={seamAudit.maxPositionGap.toExponential(1)}
            </span>
          </div>
        )}

        {isFocus3D && onToggleFocus3D && (
          <button
            type="button"
            data-testid="exit-focus-3d-pill"
            onClick={onToggleFocus3D}
            className="px-2.5 py-1 rounded-lg bg-sky-600/95 hover:bg-sky-500 border border-sky-400/60 text-white text-[11px] font-medium transition-colors"
          >
            {s5.controls.focus3dExit}
          </button>
        )}
      </div>

      {/* Top-Right Synchronized 2D Atlas + Selected Element/Point Readout */}
      <div className="flex absolute top-2.5 right-2.5 z-10 flex-col items-end gap-1.5 max-w-[240px] sm:max-w-[290px] max-h-[calc(100%-116px)] overflow-y-auto console-scroll">
        <button
          type="button"
          onClick={() => {
            hasUserToggledAtlasRef.current = true;
            setShowAtlasDock((v) => !v);
          }}
          className="px-2.5 py-1 rounded-lg bg-[#0d121b]/95 border border-slate-700/90 text-[11px] font-medium text-slate-200 hover:bg-slate-800 flex items-center gap-1.5"
        >
          <Layers className="w-3.5 h-3.5 text-sky-400" />
          <span>{showAtlasDock ? t.stage.atlasToggleHide : t.stage.atlasToggleShow}</span>
        </button>

        {showAtlasDock && !isAtlasExpanded && (
          <div className="w-[270px]">
            <ParameterSpace2D
              params={params}
              colorMode={visualSettings.colorMode}
              visualBundle={visualBundle}
              visualColors={visualColors}
              selectedPoint={selectedPoint}
              selectedFaceIndex={selectedFaceIndex}
              faceHighlight={faceHighlight}
              onSelectPoint={onSelectPoint}
              sliceConfig={sliceConfig}
              compact
              onToggleExpand={() => setIsAtlasExpanded(true)}
            />
          </div>
        )}

        {(selectedMetrics || faceHighlight) && (
          <div
            data-testid="sidebar-point-readout"
            className="bg-[#0d121b]/95 border border-slate-700/90 rounded-lg px-2.5 py-1.5 text-[11px] font-mono space-y-1 w-full min-w-[215px] tabular-nums"
          >
            <div className="flex items-center justify-between gap-2 text-[10px] font-sans uppercase tracking-wider text-sky-300 font-semibold">
              <span>
                {faceHighlight
                  ? `${s5.controls.selectedFaceLabel} #${faceHighlight.faceIndex}`
                  : t.stage.selectedPointTitle}
              </span>
              {selectedMetrics && (
                <span className={selectedMetrics.isRegular ? 'text-emerald-300' : 'text-rose-300'}>
                  {selectedMetrics.isRegular ? t.stage.pointRegular : t.stage.pointSingular}
                </span>
              )}
            </div>
            {selectedMetrics && (
              <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-slate-300">
                <span>
                  {t.stage.pointU}:{' '}
                  <strong className="text-white">{formatFixedNoNegZero(selectedMetrics.u, 3)}</strong>
                </span>
                <span>
                  {t.stage.pointV}:{' '}
                  <strong className="text-white">{formatFixedNoNegZero(selectedMetrics.v, 3)}</strong>
                </span>
                <span>
                  {t.stage.pointK}:{' '}
                  <strong className={selectedMetrics.K < 0 ? 'text-rose-300' : 'text-emerald-300'}>
                    {formatFixedNoNegZero(selectedMetrics.K, 4)}
                  </strong>
                </span>
                <span>
                  {t.stage.pointAbsH}:{' '}
                  <strong className="text-sky-300">
                    {formatFixedNoNegZero(selectedMetrics.absH, 4)}
                  </strong>
                </span>
              </div>
            )}
            {faceHighlight && (
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                <span className="text-[10px] text-amber-300 truncate">
                  {faceHighlight.neighborFaceIndices.length} {s5.controls.neighborsLabel}
                </span>
                <button
                  type="button"
                  data-testid="open-element-inspector-btn"
                  onClick={onOpenInspector}
                  className="px-1.5 py-0.5 rounded bg-sky-600/90 hover:bg-sky-500 text-white text-[10px] font-sans font-medium flex items-center gap-1 shrink-0"
                >
                  <Microscope className="w-3 h-3" />
                  <span>{s5.controls.inspectElement}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Dock: Left Color Legend Card + Center-Right Visual Control Bar */}
      <div className="hidden md:flex absolute bottom-2.5 inset-x-2.5 z-10 items-end justify-between gap-2 pointer-events-none">
        {/* Color Scale Legend */}
        {legend && (
          <div
            data-testid="color-scale-legend"
            className="pointer-events-auto bg-[#0d121b]/95 border border-slate-700/90 rounded-lg px-2.5 py-2 w-[268px] shrink-0 space-y-1"
          >
            <div className="flex items-center justify-between gap-1.5 text-[10px] leading-tight">
              <span className="font-semibold text-slate-100 truncate">
                {s5.colorModes[visualSettings.colorMode]}
              </span>
              <span
                className={`font-mono px-1.5 py-0.5 rounded border text-[9px] shrink-0 ${
                  activeChannel === 'MATERIAL'
                    ? 'bg-amber-950/70 border-amber-500/40 text-amber-200'
                    : activeChannel === 'SPATIAL_R3'
                    ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200'
                    : 'bg-sky-950/70 border-sky-500/40 text-sky-200'
                }`}
              >
                {activeChannel}
              </span>
            </div>

            {legend.isUniformZero ? (
              <div
                data-testid="legend-zero-banner"
                className="flex items-center gap-2 bg-[#070a10] border border-slate-800 rounded px-2 py-1"
              >
                <span
                  className="w-3.5 h-3.5 rounded-sm border border-slate-600 shrink-0"
                  style={{ backgroundColor: '#2a6f90' }}
                />
                <span className="text-[10px] font-mono text-sky-200 truncate">
                  {s5.controls.legendZeroRef}
                </span>
              </div>
            ) : (
              <>
                <div
                  className="h-2.5 w-full rounded border border-slate-700/80"
                  style={{ background: gradientCss }}
                />
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-300 tabular-nums">
                  <span>{formatLegendNumber(legend.min)}</span>
                  {legend.zeroAnchor !== null && (
                    <span className="text-sky-300 font-semibold">
                      ref {formatLegendNumber(legend.zeroAnchor)}
                    </span>
                  )}
                  <span>
                    {formatLegendNumber(legend.max)}
                    {legend.unit ? ` ${legend.unit}` : ''}
                  </span>
                </div>
              </>
            )}
          </div>
        )}

        {/* Stage 5 Visual Controls Bar */}
        <div
          data-testid="stage-visual-controls"
          className="pointer-events-auto bg-[#0d121b]/95 border border-slate-700/90 rounded-lg px-2.5 py-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 max-w-[780px]"
        >
          {/* Display Mode Selector */}
          <div className="flex items-center gap-1" role="group" aria-label={s5.displayModesTitle}>
            <Grid3X3 className="w-3.5 h-3.5 text-sky-400 shrink-0 mr-0.5" />
            {(
              [
                'smooth',
                'wireframe',
                'surface_wireframe',
                'vertices',
                'triangular_mesh',
              ] as MeshDisplayMode[]
            ).map((modeId) => {
              const active = visualSettings.displayMode === modeId;
              return (
                <button
                  key={modeId}
                  type="button"
                  data-testid={`display-mode-${modeId}`}
                  onClick={() => setDisplayMode(modeId)}
                  className={`px-1.5 py-0.5 rounded text-[11px] font-medium border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-sky-600 border-sky-500 text-white'
                      : 'bg-[#080b12] border-slate-800 text-slate-300 hover:text-white hover:border-slate-600'
                  }`}
                >
                  {s5.displayModes[modeId]}
                </button>
              );
            })}
          </div>

          <span className="h-4 w-px bg-slate-800 hidden xl:inline-block" />

          {/* Quick Field & Spatial Test Selectors */}
          <div className="flex items-center gap-1.5">
            <select
              aria-label={t.rail.colorMapTitle}
              data-testid="stage-colormap-select"
              value={visualSettings.colorMode}
              onChange={(e) => setColorMode(e.target.value as VisualColorMode)}
              className="bg-[#080b12] border border-slate-700 rounded px-1.5 py-0.5 text-[11px] text-slate-100 focus:outline-none focus:border-sky-500"
            >
              <optgroup label={s5.colorGroups.ANALYTICAL}>
                <option value="gaussian">{s5.colorModes.gaussian}</option>
                <option value="mean">{s5.colorModes.mean}</option>
                <option value="u_param">{s5.colorModes.u_param}</option>
                <option value="v_param">{s5.colorModes.v_param}</option>
              </optgroup>
              <optgroup label={s5.colorGroups.MATERIAL}>
                <option value="edge_strain">{s5.colorModes.edge_strain}</option>
                <option value="green_lagrange">{s5.colorModes.green_lagrange}</option>
                <option value="area_ratio">{s5.colorModes.area_ratio}</option>
                <option value="shear_strain">{s5.colorModes.shear_strain}</option>
              </optgroup>
              <optgroup label={s5.colorGroups.SPATIAL_R3}>
                <option value="discrete_gaussian">{s5.colorModes.discrete_gaussian}</option>
                <option value="discrete_mean">{s5.colorModes.discrete_mean}</option>
                <option value="normal_deviation">{s5.colorModes.normal_deviation}</option>
                <option value="dihedral_angle">{s5.colorModes.dihedral_angle}</option>
              </optgroup>
            </select>

            <select
              aria-label={s5.spatialTestsTitle}
              data-testid="spatial-test-select"
              value={visualSettings.spatialTestMode}
              onChange={(e) => {
                const nextMode = e.target.value as SpatialTestDeformationMode;
                onChangeVisualSettings((prev) => ({
                  ...prev,
                  spatialTestMode: nextMode,
                }));
              }}
              className="bg-[#080b12] border border-slate-700 rounded px-1.5 py-0.5 text-[11px] text-amber-200 focus:outline-none focus:border-amber-500"
            >
              <option value="canonical">{s5.spatialTests.canonical}</option>
              <option value="radial_pull">{s5.spatialTests.radial_pull}</option>
              <option value="shear_twist">{s5.spatialTests.shear_twist}</option>
              <option value="intentional_cut">{s5.spatialTests.intentional_cut}</option>
              <option value="isometric_fold">{s5.spatialTests.isometric_fold}</option>
            </select>
          </div>

          {/* Opacity + Toggles */}
          <div className="flex items-center gap-2 text-[11px] text-slate-300">
            <label className="flex items-center gap-1 font-mono text-[10px]">
              <SlidersHorizontal className="w-3 h-3 text-slate-400" />
              <span>{s5.controls.opacity}</span>
              <input
                type="range"
                data-testid="surface-opacity-slider"
                min={0.15}
                max={1}
                step={0.05}
                value={visualSettings.surfaceOpacity}
                onChange={(e) => {
                  const nextOpacity = parseFloat(e.target.value);
                  onChangeVisualSettings((prev) => ({
                    ...prev,
                    surfaceOpacity: nextOpacity,
                  }));
                }}
                className="w-14 accent-sky-500 cursor-pointer"
              />
              <span className="w-7 text-right tabular-nums">
                {Math.round(visualSettings.surfaceOpacity * 100)}%
              </span>
            </label>

            <button
              type="button"
              data-testid="toggle-seam-highlight"
              aria-pressed={visualSettings.highlightSeam}
              onClick={() =>
                onChangeVisualSettings((prev) => ({
                  ...prev,
                  highlightSeam: !prev.highlightSeam,
                }))
              }
              className={`px-1.5 py-0.5 rounded border text-[10px] font-medium ${
                visualSettings.highlightSeam
                  ? 'bg-rose-950/70 border-rose-500/60 text-rose-200'
                  : 'bg-[#080b12] border-slate-800 text-slate-400'
              }`}
            >
              {s5.controls.seam}
            </button>

            <button
              type="button"
              data-testid="toggle-vertices-overlay"
              aria-pressed={visualSettings.showVertices}
              onClick={() =>
                onChangeVisualSettings((prev) => ({
                  ...prev,
                  showVertices: !prev.showVertices,
                }))
              }
              className={`px-1.5 py-0.5 rounded border text-[10px] font-medium flex items-center gap-1 ${
                visualSettings.showVertices
                  ? 'bg-sky-950/70 border-sky-500/60 text-sky-200'
                  : 'bg-[#080b12] border-slate-800 text-slate-400'
              }`}
            >
              <Eye className="w-3 h-3" />
              <span>{s5.controls.vertices}</span>
            </button>

            <button
              type="button"
              data-testid="toggle-local-axes"
              aria-pressed={visualSettings.showLocalAxes}
              onClick={() =>
                onChangeVisualSettings((prev) => ({
                  ...prev,
                  showLocalAxes: !prev.showLocalAxes,
                }))
              }
              className={`px-1.5 py-0.5 rounded border text-[10px] font-medium flex items-center gap-1 ${
                visualSettings.showLocalAxes
                  ? 'bg-emerald-950/70 border-emerald-500/60 text-emerald-200'
                  : 'bg-[#080b12] border-slate-800 text-slate-400'
              }`}
            >
              <Axis3D className="w-3 h-3" />
              <span>{s5.controls.localAxes}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Compact Bottom Strip */}
      <div className="flex md:hidden absolute bottom-2 inset-x-2 z-10 items-center justify-between gap-2">
        {selectedMetrics ? (
          <div className="bg-[#0d121b]/95 border border-slate-700/90 rounded-lg px-2 py-1 text-[10px] font-mono text-slate-200 tabular-nums truncate">
            {faceHighlight ? `#${faceHighlight.faceIndex} · ` : ''}
            u={formatFixedNoNegZero(selectedMetrics.u, 2)} v={formatFixedNoNegZero(selectedMetrics.v, 2)}
          </div>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() =>
              setDisplayMode(
                visualSettings.displayMode === 'triangular_mesh' ? 'smooth' : 'triangular_mesh'
              )
            }
            className="px-2 py-1 rounded-lg bg-[#0d121b]/95 border border-slate-700/90 text-[10px] font-medium text-sky-300"
          >
            {s5.displayModes[visualSettings.displayMode]}
          </button>
          <button
            type="button"
            onClick={() => setIsAtlasExpanded(true)}
            className="px-2 py-1 rounded-lg bg-[#0d121b]/95 border border-slate-700/90 text-[10px] font-medium text-slate-100 flex items-center gap-1"
          >
            <Layers className="w-3 h-3 text-sky-400" />
            <span>2D</span>
          </button>
        </div>
      </div>

      {/* Expanded 2D Atlas Overlay */}
      {isAtlasExpanded && (
        <div className="absolute inset-2 sm:inset-4 z-20 flex items-center justify-center bg-[#070a10]/90 p-2 overflow-y-auto">
          <div className="w-full max-w-3xl">
            <ParameterSpace2D
              params={params}
              colorMode={visualSettings.colorMode}
              visualBundle={visualBundle}
              visualColors={visualColors}
              selectedPoint={selectedPoint}
              selectedFaceIndex={selectedFaceIndex}
              faceHighlight={faceHighlight}
              onSelectPoint={onSelectPoint}
              sliceConfig={sliceConfig}
              onToggleExpand={() => setIsAtlasExpanded(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
