/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  EpistemicTag,
  GeometryState,
  GoldenTestScope,
  InputValidationStatus,
  MeshValidationStatus,
  NumericalConditionStatus,
  TopologyConformanceStatus,
} from '../types';

export type LocaleCode = 'en' | 'ru' | 'uk';

export interface PresetTranslation {
  name: string;
  description: string;
}

export interface GoldenTestTranslation {
  name: string;
  description: string;
}

export interface TranslationDictionary {
  meta: {
    code: LocaleCode;
    label: string;
    nativeName: string;
  };
  brand: {
    title: string;
    subtitle: string;
    phaseBadge: string;
    experimentalBadge: string;
  };
  nav: {
    undo: string;
    redo: string;
    passport: string;
    specs: string;
    restoreCanonical: string;
    languageLabel: string;
    consoleExpand: string;
    consoleCollapse: string;
    railToggle: string;
  };
  annunciator: {
    inputLabel: string;
    meshLabel: string;
    geometryLabel: string;
    conditionLabel: string;
    topologyLabel: string;
    inputDesc: Record<InputValidationStatus, string>;
    meshDesc: Record<MeshValidationStatus, string>;
    geometryDesc: Record<GeometryState, string>;
    conditionDesc: Record<NumericalConditionStatus, string>;
    topologyDesc: Record<TopologyConformanceStatus, string>;
  };
  rail: {
    title: string;
    presetsTitle: string;
    mvpGroupLabel: string;
    experimentalGroupLabel: string;
    experimentalWarning: string;
    parametersTitle: string;
    stepPrecision: string;
    stepCoarse: string;
    stepFine: string;
    paramR: string;
    paramW: string;
    paramScaleX: string;
    paramScaleY: string;
    paramScaleZ: string;
    paramNu: string;
    paramNv: string;
    paramN: string;
    nOptions: {
      n1: string;
      n3: string;
      n5: string;
    };
    criticalMarkers: string;
    markerAxisTouch: string;
    markerSelfContact: string;
    snapToMarker: string;
    colorMapTitle: string;
    colorModes: {
      gaussian: string;
      mean: string;
      u_param: string;
      v_param: string;
      wireframe: string;
    };
    overlaysTitle: string;
    overlayWireframe: string;
    overlayNormals: string;
    overlayAxis: string;
    sliceTitle: string;
    sliceEnable: string;
    sliceModeU: string;
    sliceModeV: string;
    sliceValueU: string;
    sliceValueV: string;
    decreaseParam: string;
    increaseParam: string;
  };
  stage: {
    viewportAria: string;
    suspendedTitle: string;
    suspendedDesc: string;
    cameraGroupLabel: string;
    camIso: string;
    camTop: string;
    camFront: string;
    camReset: string;
    hudTitle: string;
    hudClick: string;
    hudRotate: string;
    hudPan: string;
    hudZoom: string;
    atlasTitle: string;
    atlasToggleShow: string;
    atlasToggleHide: string;
    atlasFullscreenOpen: string;
    atlasFullscreenClose: string;
    atlasClickHint: string;
    atlasCenterBtn: string;
    atlasAxisHint: string;
    atlasSeamLabel: string;
    selectedPointTitle: string;
    pointU: string;
    pointV: string;
    pointK: string;
    pointAbsH: string;
    pointRegular: string;
    pointSingular: string;
    contextLostTitle: string;
    contextLostDesc: string;
  };
  tabs: {
    geometry: string;
    curvature: string;
    topology: string;
    holonomy: string;
    sections: string;
    discrete: string;
    verification: string;
    passport: string;
  };
  console: {
    invalidDomainTitle: string;
    resizeRailLabel: string;
    resizeConsoleLabel: string;
    epistemicLabels: Record<EpistemicTag, string>;
    scopeLabels: Record<GoldenTestScope, string>;
    geometry: {
      globalTitle: string;
      globalSubtitle: string;
      surfaceAreaGL: string;
      gridEstimate: string;
      bendingEnergyGL: string;
      regularityLost: string;
      minJacobian: string;
      seamResidual: string;
      condNumber: string;
      positionNormalTitle: string;
      positionVec: string;
      unitNormal: string;
      jacobianNorm: string;
      undefinedSingular: string;
      preimageLabel: string;
      multiSheetMatch: string;
      comparisonTitle: string;
      comparisonSubtitle: string;
      referenceSelectLabel: string;
      metricColumn: string;
      referenceColumn: string;
      activeColumn: string;
      deltaColumn: string;
      rowState: string;
      rowAreaGL: string;
      rowBendingGL: string;
      rowMinJ: string;
      rowSeamRes: string;
      rowHolonomy2Pi: string;
      rowDiscreteAreaDiff: string;
      identicalState: string;
    };
    curvature: {
      title: string;
      subtitle: string;
      sampledRangeK: string;
      sampledRangeAbsH: string;
      fundamentalTitle: string;
      firstForm: string;
      secondForm: string;
      condI: string;
      localCurvaturesTitle: string;
      gaussianK: string;
      invariantAbsH: string;
      signedH: string;
      principalK12: string;
      atPointLabel: string;
    };
    topology: {
      title: string;
      subtitle: string;
      componentsC: string;
      eulerChi: string;
      betti1: string;
      boundaryB: string;
      nonOrientableOmega: string;
      orientableText: string;
      nonOrientableText: string;
      complexStats: string;
      vertexStars: string;
      verified: string;
      failed: string;
      pending: string;
    };
    holonomy: {
      title: string;
      subtitle: string;
      restored720: string;
      openQuestion: string;
      loop2Pi: string;
      loop4Pi: string;
      loopOffset4Pi: string;
      loopCylinder: string;
      normalDot: string;
      seamDot: string;
      restorationResidual: string;
      curvatureRotation: string;
    };
    sections: {
      title: string;
      subtitle: string;
      epistemicNote: string;
      fixedUProfile: string;
      fixedVProfile: string;
      sliceZLabelU: string;
      sliceZLabelV: string;
      sliceKLabelU: string;
      sliceKLabelV: string;
      sliceHLabelU: string;
      sliceHLabelV: string;
      axisV: string;
      axisU: string;
      minLabel: string;
      maxLabel: string;
      currentCursor: string;
      cursorHint: string;
      hoverLabel: string;
      selectedOnSliceLabel: string;
      offSliceLabel: string;
    };
    discrete: {
      title: string;
      subtitle: string;
      discreteArea: string;
      relDiffGL: string;
      gaussBonnet: string;
      expected2PiChi: string;
      l2Error: string;
      interiorVerts: string;
      mismatchTitle: string;
      mismatchMean: string;
      mismatchMax: string;
      quotientMeshTag: string;
    };
    verification: {
      title: string;
      summaryPattern: string;
      rerunBtn: string;
      runningBtn: string;
      passed: string;
      failed: string;
      pending: string;
      residual: string;
      tolerance: string;
      na: string;
      categories: {
        Core: string;
        Topology: string;
        Numerical: string;
        Integration: string;
      };
    };
    passportInline: {
      title: string;
      subtitle: string;
      openFullModal: string;
      semanticIdLabel: string;
      configurationIdLabel: string;
      cacheKeyLabel: string;
      sha256Label: string;
      mathStatusLabel: string;
      activeScopeLabel: string;
      standScopeLabel: string;
    };
  };
  passportModal: {
    title: string;
    closeAria: string;
    computing: string;
    disclaimer: string;
    mathLabel: string;
    semanticIdLabel: string;
    shaLabel: string;
    copyBtn: string;
    copiedBtn: string;
    downloadBtn: string;
  };
  docsModal: {
    title: string;
    closeAria: string;
    closeBtn: string;
    sec1Title: string;
    sec1Body1: string;
    sec1Formula: string;
    sec1Body2: string;
    sec2Title: string;
    sec2Body: string;
    sec3Title: string;
    sec3Body: string;
    sec4Title: string;
    sec4Body: string;
  };
  presets: Record<string, PresetTranslation>;
  goldenTests: Record<string, GoldenTestTranslation>;
}
