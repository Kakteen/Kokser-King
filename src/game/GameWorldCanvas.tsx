import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  ALL_BUILDINGS,
  ATM_POINTS,
  CARTEL_PATROL_ROUTES,
  DISTRICT_GATES,
  POLICE_PATROL_ROUTES,
  ROADS,
  SHIPPING_CONTAINERS,
  clampCameraPosition,
  clampInteriorCameraSegment,
  hasLineOfSight,
  resolveCircleCollisions,
  resolvePlayerMovement,
} from './cityLayout';
import {
  buildNonOverlappingRoadLayout,
  buildRaisedSidewalkLayout,
  buildStreetMarkingLayout,
} from './roadGeometry';
import {
  ROUNDABOUTS,
  type CompiledWaypoint,
  type LiveVehicleObstacle,
  compileRoundaboutRoute,
  evaluateTrafficYieldFactor,
  resolveRoundaboutObstacleCollisions,
  steerAroundRoundaboutIslands,
} from './roundabouts';
import type { ControlInputMode, TouchInputState } from './touchControls';
import {
  CARTEL_NPCS,
  DISTRICTS,
  FACTIONS,
  ITEMS,
  NPC_CUSTOMERS,
  PROPERTIES,
  SUPPLIERS,
  WORLD_HALF_SIZE,
  getDistrictAt,
} from './gameData';
import { soundEngine } from './audio';
import {
  FURNITURE_CATALOG,
  HOUSE_BY_ID,
  HOUSES,
  clampInsideHouse,
  computePlantGrowthStatus,
  validateFurniturePlacement,
} from './housesData';
import {
  HouseExteriorRig,
  HouseInteriorBuild,
  createFurnitureMesh,
  createHouseExteriorGroup,
  createHouseInteriorGroup,
  updateHouseExteriorRigStatus,
} from './houseModels';
import { getActiveScheduleSlot, isDistrictBusinessUnlocked } from './gameLogic';
import { WORLD_SHOPS } from './shopsData';
import { createShopExteriorGroup, ShopExteriorRig } from './shopModels';
import { createHarborWaterMaterial, createProceduralTextures, createSkyDomeMaterial } from './materials';
import { createCargoShipRig, createPortCraneRig, createTugboatRig } from './harborModels';
import {
  CartelSuvRig,
  CharacterRig,
  DistrictGateRig,
  DriveableVehicleRig,
  FountainJetRig,
  PoliceCarRig,
  SeagullRig,
  TrafficCarRig,
  TrafficLightRig,
  createAtmTerminal,
  createBuildingGroup,
  createBusStop,
  createCartelSuvRig,
  createCharacterRig,
  createCityPark,
  createDistrictGate,
  createDiverseTrees,
  createFireHydrant,
  createFloatingCloud,
  createFountainJet,
  createHarborBoat,
  createManhole,
  createMarketStall,
  createMountainRing,
  createNameplateSprite,
  createParkedSedan,
  createPoliceCarRig,
  createPowerBox,
  createPowerLines,
  createRoundabout,
  createSeagullRig,
  createShippingContainer,
  createStreetBench,
  createStreetLamp,
  createTrafficCarRig,
  createTrafficLight,
  createTrafficSign,
  createTrashCan,
  createTreeInstances,
  createUtilityPole,
  createWaterTower,
} from './models';
import {
  createDealershipBuildingGroup,
  createDetailedVehicleRig,
  type DetailedVehicleRig,
} from './dealershipModels';
import {
  DEALERSHIP_CONFIG,
  LOCKED_VEHICLE_MESSAGE,
  isVehicleAccessAllowed,
  resolveVehicleStats,
} from './vehiclesData';
import type { RemotePlayerPresence, WorldVehicleState } from './multiplayerTypes';
import {
  DistrictId,
  GameState,
  HouseSessionState,
  InteractionTarget,
  MinimapEntity,
  NearbyPotOverlay,
  PlacedFurnitureItem,
  RuntimeHudSnapshot,
} from './types';

export interface PlacementToolState {
  itemId: string | null;
  rotY: number;
  deleteMode: boolean;
  movingInstanceId: string | null;
}

interface GameWorldCanvasProps {
  gameStateRef: React.MutableRefObject<GameState>;
  isModalOpen: boolean;
  onHudUpdate: (snapshot: RuntimeHudSnapshot) => void;
  onInteract: (target: InteractionTarget) => void;
  onToggleTablet: () => void;
  onToggleInventory: () => void;
  onToggleMap: () => void;
  onToggleHud: () => void;
  onArrest: () => void;
  onPoliceSpotted: (heatGain: number, reason: string) => void;
  onPursuitEscaped: () => void;
  onBlockedByDistrict: (districtId: DistrictId) => void;
  onStaminaUpdate: (stamina: number) => void;
  onHeatDecay: (newHeat: number) => void;
  teleportTargetRef: React.MutableRefObject<{ x: number; z: number } | null>;
  suspiciousPulseRef: React.MutableRefObject<{ at: number; severity: number; label: string } | null>;
  remotePlayersRef?: React.MutableRefObject<RemotePlayerPresence[]>;
  vehiclesRef?: React.MutableRefObject<WorldVehicleState[]>;
  activeVehicleIdRef?: React.MutableRefObject<string | null>;
  currentUserId?: string;
  localAvatarColor?: string;
  initialPlayerPos?: { x: number; y: number; z: number; yaw: number };
  onPlayerMoveEmit?: (pos: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    stamina: number;
    moving: boolean;
  }) => void;
  onVehicleToggle?: (vehicleId: string | null, dropX?: number, dropZ?: number) => void;
  onVehicleLocked?: (message: string) => void;
  onVehicleMoveEmit?: (payload: { vehicleId: string; x: number; z: number; yaw: number }) => void;
  onTradeWithPlayer?: (player: RemotePlayerPresence) => void;
  onNearestMultiplayerChange?: (info: {
    nearestVehicle: WorldVehicleState | null;
    nearestPlayer: RemotePlayerPresence | null;
  }) => void;
  activeHouseSessionRef?: React.MutableRefObject<HouseSessionState | null>;
  activeHouseFurnitureRef?: React.MutableRefObject<PlacedFurnitureItem[]>;
  placementToolRef?: React.MutableRefObject<PlacementToolState>;
  placeBeforeMeTriggerRef?: React.MutableRefObject<number>;
  teleportInteriorFloorRef?: React.MutableRefObject<number | null>;
  onPlaceFurnitureAt?: (itemId: string, x: number, y: number, z: number, rotY: number, floor: number) => void;
  onMoveFurnitureAt?: (instanceId: string, x: number, y: number, z: number, rotY: number, floor: number) => void;
  onRemoveFurnitureAt?: (instanceId: string) => void;
  onPlacementInvalid?: (reason: string) => void;
  inputMode?: ControlInputMode;
  touchInputRef?: React.MutableRefObject<TouchInputState>;
}

// Pre-allocated math helpers outside the render loop (zero GC)
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _camSafeOut = { x: 0, y: 0, z: 0 };
const _intCamOut = { x: 0, z: 0 };
const _sunDirVec = new THREE.Vector3();
const _zenithDay = new THREE.Color('#0284c7');
const _zenithSunset = new THREE.Color('#4c1d95');
const _zenithNight = new THREE.Color('#050814');
const _midDay = new THREE.Color('#38bdf8');
const _midSunset = new THREE.Color('#ec4899');
const _midNight = new THREE.Color('#0f172a');
const _horDay = new THREE.Color('#e0f2fe');
const _horSunset = new THREE.Color('#fb923c');
const _horNight = new THREE.Color('#1e293b');
const _fogDay = new THREE.Color('#bae6fd');
const _fogSunset = new THREE.Color('#fb923c');
const _fogNight = new THREE.Color('#090d16');
const _skyCur = new THREE.Color();
const _sunColorDay = new THREE.Color('#ffffff');
const _sunColorSunset = new THREE.Color('#fdba74');
const _sunColorNight = new THREE.Color('#60a5fa');
const _sunCur = new THREE.Color();
const _hemiSkyDay = new THREE.Color('#e0f2fe');
const _hemiSkySunset = new THREE.Color('#c4b5fd');
const _hemiSkyNight = new THREE.Color('#334155');
const _hemiCur = new THREE.Color();

const _unlockedMap: Record<DistrictId, boolean> = {
  downtown: true,
  vorstadt: false,
  westside: false,
  hafen: false,
  industrie: false,
  geschaeftsviertel: false,
  luxusviertel: false,
  benzie_viertel: false,
};

export const GameWorldCanvas: React.FC<GameWorldCanvasProps> = ({
  gameStateRef,
  isModalOpen,
  onHudUpdate,
  onInteract,
  onToggleTablet,
  onToggleInventory,
  onToggleMap,
  onToggleHud,
  onArrest,
  onPoliceSpotted,
  onPursuitEscaped,
  onBlockedByDistrict,
  onStaminaUpdate,
  onHeatDecay,
  teleportTargetRef,
  suspiciousPulseRef,
  remotePlayersRef,
  vehiclesRef,
  activeVehicleIdRef,
  currentUserId,
  localAvatarColor,
  initialPlayerPos,
  onPlayerMoveEmit,
  onVehicleToggle,
  onVehicleLocked,
  onVehicleMoveEmit,
  onTradeWithPlayer,
  onNearestMultiplayerChange,
  activeHouseSessionRef,
  activeHouseFurnitureRef,
  placementToolRef,
  placeBeforeMeTriggerRef,
  teleportInteriorFloorRef,
  onPlaceFurnitureAt,
  onMoveFurnitureAt,
  onRemoveFurnitureAt,
  onPlacementInvalid,
  inputMode = 'desktop',
  touchInputRef,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const modalOpenRef = useRef(isModalOpen);
  modalOpenRef.current = isModalOpen;
  const inputModeRef = useRef<ControlInputMode>(inputMode);
  inputModeRef.current = inputMode;
  const touchStatePropRef = useRef(touchInputRef);
  touchStatePropRef.current = touchInputRef;

  const callbacksRef = useRef({
    onHudUpdate,
    onInteract,
    onToggleTablet,
    onToggleInventory,
    onToggleMap,
    onToggleHud,
    onArrest,
    onPoliceSpotted,
    onPursuitEscaped,
    onBlockedByDistrict,
    onStaminaUpdate,
    onHeatDecay,
    onPlayerMoveEmit,
    onVehicleToggle,
    onVehicleLocked,
    onVehicleMoveEmit,
    onTradeWithPlayer,
    onNearestMultiplayerChange,
    onPlaceFurnitureAt,
    onMoveFurnitureAt,
    onRemoveFurnitureAt,
    onPlacementInvalid,
  });
  callbacksRef.current = {
    onHudUpdate,
    onInteract,
    onToggleTablet,
    onToggleInventory,
    onToggleMap,
    onToggleHud,
    onArrest,
    onPoliceSpotted,
    onPursuitEscaped,
    onBlockedByDistrict,
    onStaminaUpdate,
    onHeatDecay,
    onPlayerMoveEmit,
    onVehicleToggle,
    onVehicleLocked,
    onVehicleMoveEmit,
    onTradeWithPlayer,
    onNearestMultiplayerChange,
    onPlaceFurnitureAt,
    onMoveFurnitureAt,
    onRemoveFurnitureAt,
    onPlacementInvalid,
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. Software WebGL probe
    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = _fogSunset.clone();
    scene.fog = new THREE.FogExp2('#d97757', 0.0029);

    const camera = new THREE.PerspectiveCamera(
      62,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.25,
      760
    );

    // 2. Studio Environment Map via RoomEnvironment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const cityWorldGroup = new THREE.Group();
    scene.add(cityWorldGroup);

    const interiorWorldGroup = new THREE.Group();
    interiorWorldGroup.visible = false;
    scene.add(interiorWorldGroup);

    const furnitureGroup = new THREE.Group();
    interiorWorldGroup.add(furnitureGroup);

    // 3. Textures, Sky Dome & Harbor Water
    const textures = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());
    const { material: waterMat, uniforms: waterUniforms } = createHarborWaterMaterial();
    const { material: skyDomeMat, uniforms: skyUniforms } = createSkyDomeMaterial();
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(680, 32, 20), skyDomeMat);
    cityWorldGroup.add(skyDome);

    // Distant Pacific Northwest Mountain Ring
    cityWorldGroup.add(createMountainRing());

    // 4. Lighting Rig (Golden-hour sunset sun + violet twilight Hemisphere + night accents)
    const hemiLight = new THREE.HemisphereLight('#a78bfa', '#3b2d2b', 0.8);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#ffb347', 1.75);
    sunLight.position.set(-70, 24, -18);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    const shadowBound = 42;
    sunLight.shadow.camera.left = -shadowBound;
    sunLight.shadow.camera.right = shadowBound;
    sunLight.shadow.camera.top = shadowBound;
    sunLight.shadow.camera.bottom = -shadowBound;
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 165;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
    scene.add(sunLight);
    scene.add(sunLight.target);

    const nightAccentLight1 = new THREE.PointLight('#10b981', 0, 55, 1.5);
    nightAccentLight1.position.set(45, 10, -35);
    scene.add(nightAccentLight1);

    const nightAccentLight2 = new THREE.PointLight('#f59e0b', 0, 55, 1.5);
    nightAccentLight2.position.set(-45, 10, 45);
    scene.add(nightAccentLight2);

    // 5. Ground, Extended Perimeter, Harbor Ocean & District Pavements
    const outerTerrain = new THREE.Mesh(
      new THREE.PlaneGeometry(1350, 1350),
      new THREE.MeshToonMaterial({
        color: '#4ade80',
        gradientMap: textures.comicGradient,
        polygonOffset: true,
        polygonOffsetFactor: 4,
        polygonOffsetUnits: 4,
      })
    );
    outerTerrain.rotation.x = -Math.PI / 2;
    outerTerrain.position.y = -0.8;
    outerTerrain.receiveShadow = true;
    cityWorldGroup.add(outerTerrain);

    // Playable city concrete sidewalk base (560m x 560m)
    const cityFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_HALF_SIZE * 2, WORLD_HALF_SIZE * 2),
      new THREE.MeshStandardMaterial({
        map: textures.sidewalk,
        roughness: 0.88,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: 2,
        polygonOffsetUnits: 2,
      })
    );
    cityFloor.rotation.x = -Math.PI / 2;
    cityFloor.position.y = 0;
    cityFloor.receiveShadow = true;
    cityWorldGroup.add(cityFloor);

    // Harbor ocean water surrounding the South & West waterfront (vast open ocean)
    const waterSouth = new THREE.Mesh(new THREE.PlaneGeometry(1600, 550, 32, 16), waterMat);
    waterSouth.rotation.x = -Math.PI / 2;
    waterSouth.position.set(0, -0.35, WORLD_HALF_SIZE + 265);
    cityWorldGroup.add(waterSouth);

    const waterWest = new THREE.Mesh(new THREE.PlaneGeometry(550, 1400, 16, 24), waterMat);
    waterWest.rotation.x = -Math.PI / 2;
    waterWest.position.set(-WORLD_HALF_SIZE - 265, -0.35, 35);
    cityWorldGroup.add(waterWest);

    // Dock quay edge wall along harbor waterfront
    const quayMat = new THREE.MeshStandardMaterial({ color: '#44403c', roughness: 0.85, metalness: 0.1 });
    const quaySouth = new THREE.Mesh(new THREE.BoxGeometry(WORLD_HALF_SIZE * 2 + 4, 1.2, 1.8), quayMat);
    quaySouth.position.set(0, 0.1, WORLD_HALF_SIZE + 0.9);
    cityWorldGroup.add(quaySouth);

    // Non-overlapping Asphalt Roads & Clean Intersections (zero coplanar XZ overlap, merged into 2 draw calls)
    const roadLayout = buildNonOverlappingRoadLayout(ROADS, ROUNDABOUTS);
    const roadMat = new THREE.MeshStandardMaterial({
      map: textures.asphalt,
      roughness: 0.34,
      metalness: 0.15,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const plainAsphaltMat = new THREE.MeshStandardMaterial({
      map: textures.plainAsphalt,
      roughness: 0.34,
      metalness: 0.15,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const _rotXNeg90 = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
    const _rotYPos90 = new THREE.Matrix4().makeRotationY(Math.PI / 2);

    const straightRoadGeos: THREE.BufferGeometry[] = [];
    for (const seg of roadLayout.straightSegments) {
      const isEw = seg.axis === 'x';
      const len = isEw ? seg.w : seg.d;
      const width = isEw ? seg.d : seg.w;
      const geo = new THREE.PlaneGeometry(width, len);
      const uv = geo.attributes.uv;
      const repY = Math.max(0.5, len / 14);
      for (let i = 0; i < uv.count; i++) {
        uv.setY(i, uv.getY(i) * repY);
      }
      uv.needsUpdate = true;
      geo.applyMatrix4(_rotXNeg90);
      if (isEw) {
        geo.applyMatrix4(_rotYPos90);
      }
      geo.translate(seg.x, 0.03, seg.z);
      straightRoadGeos.push(geo);
    }
    if (straightRoadGeos.length > 0) {
      const mergedRoads = mergeGeometries(straightRoadGeos, false);
      for (const g of straightRoadGeos) g.dispose();
      if (mergedRoads) {
        const roadMesh = new THREE.Mesh(mergedRoads, roadMat);
        roadMesh.receiveShadow = true;
        cityWorldGroup.add(roadMesh);
      }
    }

    const intersectionGeos: THREE.BufferGeometry[] = [];
    for (const inter of roadLayout.intersections) {
      const geo = new THREE.PlaneGeometry(inter.w, inter.d);
      const uv = geo.attributes.uv;
      const repU = Math.max(0.5, inter.w / 14);
      const repV = Math.max(0.5, inter.d / 14);
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * repU, uv.getY(i) * repV);
      }
      uv.needsUpdate = true;
      geo.applyMatrix4(_rotXNeg90);
      geo.translate(inter.x, 0.03, inter.z);
      intersectionGeos.push(geo);
    }
    if (intersectionGeos.length > 0) {
      const mergedIntersections = mergeGeometries(intersectionGeos, false);
      for (const g of intersectionGeos) g.dispose();
      if (mergedIntersections) {
        const interMesh = new THREE.Mesh(mergedIntersections, plainAsphaltMat);
        interMesh.receiveShadow = true;
        cityWorldGroup.add(interMesh);
      }
    }

    // Raised Sidewalks, Granite Curbs & Dropped Crosswalk Ramps along ALL roads (zero overlap, merged into 3 draw calls)
    const sidewalkLayout = buildRaisedSidewalkLayout(ROADS, ROUNDABOUTS);
    const slabTileTex = textures.sidewalk.clone();
    slabTileTex.repeat.set(1, 1);
    slabTileTex.wrapS = THREE.RepeatWrapping;
    slabTileTex.wrapT = THREE.RepeatWrapping;
    slabTileTex.needsUpdate = true;

    const sidewalkSlabMat = new THREE.MeshStandardMaterial({
      map: slabTileTex,
      color: '#ded8ce',
      roughness: 0.90,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const slabGeos: THREE.BufferGeometry[] = [];
    for (const s of sidewalkLayout.slabs) {
      const sg = new THREE.BoxGeometry(s.w, 0.06, s.d);
      const uv = sg.attributes.uv;
      const repU = Math.max(0.5, s.w / 2.6);
      const repV = Math.max(0.5, s.d / 2.6);
      const norm = sg.attributes.normal;
      for (let i = 0; i < uv.count; i++) {
        if (Math.abs(norm.getY(i)) > 0.5) {
          uv.setXY(i, uv.getX(i) * repU, uv.getY(i) * repV);
        }
      }
      uv.needsUpdate = true;
      sg.translate(s.x, 0.03, s.z);
      slabGeos.push(sg);
    }
    if (slabGeos.length > 0) {
      const mergedSlabs = mergeGeometries(slabGeos, false);
      for (const g of slabGeos) g.dispose();
      if (mergedSlabs) {
        const slabMesh = new THREE.Mesh(mergedSlabs, sidewalkSlabMat);
        slabMesh.receiveShadow = true;
        cityWorldGroup.add(slabMesh);
      }
    }

    const curbMat = new THREE.MeshStandardMaterial({ color: '#78716c', roughness: 0.78, metalness: 0.06 });
    const curbGeos: THREE.BufferGeometry[] = [];
    for (const c of sidewalkLayout.curbs) {
      const cg = new THREE.BoxGeometry(c.w, 0.105, c.d);
      cg.translate(c.x, 0.0525, c.z);
      curbGeos.push(cg);
    }
    if (curbGeos.length > 0) {
      const mergedCurbs = mergeGeometries(curbGeos, false);
      for (const g of curbGeos) g.dispose();
      if (mergedCurbs) {
        const curbMesh = new THREE.Mesh(mergedCurbs, curbMat);
        curbMesh.receiveShadow = true;
        cityWorldGroup.add(curbMesh);
      }
    }

    const rampMat = new THREE.MeshStandardMaterial({ color: '#a8a29e', roughness: 0.82, metalness: 0.04 });
    const rampGeos: THREE.BufferGeometry[] = [];
    for (const r of sidewalkLayout.curbRamps) {
      const rg = new THREE.BoxGeometry(r.w, 0.048, r.d);
      rg.translate(r.x, 0.024, r.z);
      rampGeos.push(rg);
    }
    if (rampGeos.length > 0) {
      const mergedRamps = mergeGeometries(rampGeos, false);
      for (const g of rampGeos) g.dispose();
      if (mergedRamps) {
        const rampMesh = new THREE.Mesh(mergedRamps, rampMat);
        rampMesh.receiveShadow = true;
        cityWorldGroup.add(rampMesh);
      }
    }

    // Zebra Crosswalks & White Stop Lines at all major intersections (merged into 2 draw calls)
    const markings = buildStreetMarkingLayout(ROADS, ROUNDABOUTS);
    const cwMat = new THREE.MeshStandardMaterial({
      map: textures.crosswalk,
      transparent: true,
      roughness: 0.5,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const cwGeos: THREE.BufferGeometry[] = [];
    for (const cw of markings.crosswalks) {
      // Crosswalk canvas stripes elongate along V and repeat across U
      const isEwRoad = cw.axis === 'x';
      const g = isEwRoad ? new THREE.PlaneGeometry(cw.d, cw.w) : new THREE.PlaneGeometry(cw.w, cw.d);
      g.applyMatrix4(_rotXNeg90);
      if (isEwRoad) {
        g.applyMatrix4(_rotYPos90);
      }
      g.translate(cw.x, 0.048, cw.z);
      cwGeos.push(g);
    }
    if (cwGeos.length > 0) {
      const mergedCw = mergeGeometries(cwGeos, false);
      for (const g of cwGeos) g.dispose();
      if (mergedCw) {
        cityWorldGroup.add(new THREE.Mesh(mergedCw, cwMat));
      }
    }

    const stopLineMat = new THREE.MeshStandardMaterial({
      color: '#fefce8',
      roughness: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const stopGeos: THREE.BufferGeometry[] = [];
    for (const sl of markings.stopLines) {
      const g = new THREE.PlaneGeometry(sl.w, sl.d);
      g.applyMatrix4(_rotXNeg90);
      g.translate(sl.x, 0.047, sl.z);
      stopGeos.push(g);
    }
    if (stopGeos.length > 0) {
      const mergedStop = mergeGeometries(stopGeos, false);
      for (const g of stopGeos) g.dispose();
      if (mergedStop) {
        cityWorldGroup.add(new THREE.Mesh(mergedStop, stopLineMat));
      }
    }

    // 6. Buildings & Property Door Beacons
    const neonMeshes: THREE.Mesh[] = [];
    const archDetailGroups: { group: THREE.Group; x: number; z: number }[] = [];
    for (const b of ALL_BUILDINGS) {
      const built = createBuildingGroup(b, textures);
      cityWorldGroup.add(built.group);
      neonMeshes.push(...built.neonMeshes);
      archDetailGroups.push({ group: built.detailGroup, x: b.x, z: b.z });
    }

    const propertyRings: Record<string, THREE.Mesh> = {};
    for (const prop of PROPERTIES) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: prop.accentColor,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -5,
        polygonOffsetUnits: -5,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.35, 28), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(prop.doorPos.x, 0.058, prop.doorPos.z);
      cityWorldGroup.add(ring);
      propertyRings[prop.id] = ring;

      // Vertical glowing pillar so properties are easy to spot from streets
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 2.2, 10),
        new THREE.MeshBasicMaterial({ color: prop.accentColor, transparent: true, opacity: 0.45 })
      );
      pillar.position.set(prop.doorPos.x, 1.15, prop.doorPos.z);
      cityWorldGroup.add(pillar);
    }

    // 6b. Per-District Purchasable Houses (Exterior Architecture + ZU VERKAUFEN Signs)
    const houseExteriorRigs: Record<string, HouseExteriorRig> = {};
    for (const h of HOUSES) {
      const owned = Boolean(h.isStarterHouse || gameStateRef.current.houses?.[h.id]?.owned);
      const unlocked = isDistrictBusinessUnlocked(gameStateRef.current, h.district);
      const status: 'owned' | 'available' | 'locked' = owned ? 'owned' : unlocked ? 'available' : 'locked';
      const rig = createHouseExteriorGroup(h, textures, status);
      cityWorldGroup.add(rig.group);
      houseExteriorRigs[h.id] = rig;
      neonMeshes.push(...rig.glowMeshes);
      archDetailGroups.push({
        group: rig.detailGroup,
        x: h.buildingCenter.x,
        z: h.buildingCenter.z,
      });
    }

    // 6c. Specialized Shops (Möbelshop, Gartenshop, Samen-Shop)
    for (const shop of WORLD_SHOPS) {
      const rig = createShopExteriorGroup(shop, textures);
      cityWorldGroup.add(rig.group);
      neonMeshes.push(...rig.glowMeshes);
      archDetailGroups.push({ group: rig.detailGroup, x: shop.pos.x, z: shop.pos.z });
    }

    // Deduplicate emissive building materials once so shared glass/lamp materials update cleanly per frame
    const neonMaterialSet = new Set<THREE.MeshStandardMaterial | THREE.MeshToonMaterial>();
    for (let i = 0; i < neonMeshes.length; i++) {
      const mat = neonMeshes[i].material;
      if (mat && 'emissiveIntensity' in mat) {
        neonMaterialSet.add(mat as THREE.MeshStandardMaterial | THREE.MeshToonMaterial);
      }
    }
    const neonMaterials = Array.from(neonMaterialSet);
    let archLodTimer = 0.4;

    // Visible District Border Gates (barrier arm opens when adjacent districts unlock)
    const districtGates: { def: (typeof DISTRICT_GATES)[number]; rig: DistrictGateRig }[] =
      DISTRICT_GATES.map((g) => {
        const label = `${DISTRICTS[g.districtA].name} / ${DISTRICTS[g.districtB].name}`;
        const rig = createDistrictGate(g.x, g.z, g.rotY, label);
        cityWorldGroup.add(rig.group);
        return { def: g, rig };
      });
    const lastPropertyOwned = new Map<string, boolean>();
    const lastHouseStatus = new Map<string, 'owned' | 'available' | 'locked'>();
    const lastGateColor = new Map<string, string>();

    // 7. Landmark Water Towers, Utility Poles, Benches, Parked Cars, Containers, ATMs, Streetlamps & Pines
    cityWorldGroup.add(createWaterTower(-72, -88, textures.waterTower));
    cityWorldGroup.add(createWaterTower(86, 178, textures.waterTower));

    // Utility poles aligned cleanly along the curb-side strip so central walking lanes stay open
    const poleCoords: [number, number][] = [
      [-14, -40.95], [-26, -40.95], [-66, -40.95], [-80, -40.95],
      [-14, -51.05], [-26, -51.05], [-66, -51.05], [-80, -51.05],
      [14, -40.95], [28, -40.95], [66, -40.95], [116, -40.95],
      [-154, -40.95], [-170, -40.95], [-244, -40.95],
      [154, -40.95], [202, -40.95], [154, 40.95], [212, 40.95], [244, 40.95],
    ];
    for (const [px, pz] of poleCoords) {
      cityWorldGroup.add(createUtilityPole(px, pz));
    }
    cityWorldGroup.add(createPowerLines(poleCoords.slice(0, 4)));
    cityWorldGroup.add(createPowerLines(poleCoords.slice(4, 8)));

    // 7b. Realistic German Roundabouts (Kreisverkehre) from authoritative registry
    for (const rb of ROUNDABOUTS) {
      cityWorldGroup.add(createRoundabout(rb.x, rb.z, rb, textures, rb.monument));
    }

    const fountainJets: FountainJetRig[] = ROUNDABOUTS.filter((rb) => rb.monument === 'fountain').map((rb) =>
      createFountainJet(rb.x, rb.z)
    );
    for (const fj of fountainJets) {
      cityWorldGroup.add(fj.group);
    }

    // 7c. Lush Organic City Park in Vorstadt (Natural Pond, Walkways, Benches & Shrubbery)
    cityWorldGroup.add(createCityPark(-190, -104, 44, 44, textures, waterMat));

    // 7c-2. Colorful Comic Street Market Stalls (Downtown Plaza & Vorstadt Park edge)
    const marketStallSpecs: [number, number, number, string, string][] = [
      [-32, -57, 0, '#ef4444', '#fffbeb'],
      [-26, -57, 0, '#0ea5e9', '#fffbeb'],
      [-60, -34, Math.PI, '#f59e0b', '#fffbeb'],
      [-66, -34, Math.PI, '#10b981', '#fffbeb'],
      [-172, -80, -Math.PI / 2, '#ec4899', '#fffbeb'],
      [-172, -74, -Math.PI / 2, '#f97316', '#fffbeb'],
      [-10, 56, Math.PI, '#8b5cf6', '#fffbeb'],
    ];
    for (const [mx, mz, mRot, cA, cB] of marketStallSpecs) {
      cityWorldGroup.add(createMarketStall(mx, mz, mRot, cA, cB, textures.comicGradient));
    }

    // 7d. Dynamic Traffic Lights on sidewalk curb corners at standard non-roundabout crossings
    const trafficLights: TrafficLightRig[] = [
      createTrafficLight(7.2, -40.95, 0),
      createTrafficLight(-7.2, -51.05, Math.PI),
      createTrafficLight(-7.2, 40.95, Math.PI),
      createTrafficLight(7.2, 51.05, 0),
      createTrafficLight(101.05, -40.95, 0),
      createTrafficLight(-90.95, -40.95, 0),
    ];
    for (const tl of trafficLights) {
      cityWorldGroup.add(tl.group);
    }
    let trafficLightTimer = 0;

    // 7e. Modern Glass Bus Stops neatly against building edge along Avenues (walking lane clear)
    cityWorldGroup.add(createBusStop(-32, -38.85, 0));
    cityWorldGroup.add(createBusStop(-170, -38.85, 0));
    cityWorldGroup.add(createBusStop(-170, 53.05, Math.PI));
    cityWorldGroup.add(createBusStop(32, -38.85, 0));
    cityWorldGroup.add(createBusStop(-32, 53.05, Math.PI));
    cityWorldGroup.add(createBusStop(170, -38.85, 0));

    // 7f. Cast-Iron Municipal Fire Hydrants cleanly on curb edge
    cityWorldGroup.add(createFireHydrant(-28, -40.95));
    cityWorldGroup.add(createFireHydrant(-74, -40.95));
    cityWorldGroup.add(createFireHydrant(-112, -40.95));
    cityWorldGroup.add(createFireHydrant(28, -40.95));
    cityWorldGroup.add(createFireHydrant(74, -40.95));
    cityWorldGroup.add(createFireHydrant(-28, 51.05));
    cityWorldGroup.add(createFireHydrant(162, -40.95));
    cityWorldGroup.add(createFireHydrant(212, 51.05));

    // 7g. Street Electrical Utility Cabinets (Power Boxes) neatly against building edge
    cityWorldGroup.add(createPowerBox(-18, -38.75, 0));
    cityWorldGroup.add(createPowerBox(-82, -38.75, 0));
    cityWorldGroup.add(createPowerBox(18, -38.75, 0));
    cityWorldGroup.add(createPowerBox(-18, 53.1, Math.PI));
    cityWorldGroup.add(createPowerBox(164, 53.1, Math.PI));

    // 7h. Official Traffic Signs (50 km/h Speed Limit along curb edge)
    cityWorldGroup.add(createTrafficSign(-20, -40.95, 0, 'speed50', textures));
    cityWorldGroup.add(createTrafficSign(20, -40.95, 0, 'speed50', textures));
    cityWorldGroup.add(createTrafficSign(150, -40.95, 0, 'speed50', textures));
    cityWorldGroup.add(createTrafficSign(-150, -40.95, 0, 'speed50', textures));

    // 7i. Cast-Iron City Sewer Manhole Covers embedded in straight Asphalt stretches (clear of roundabouts)
    cityWorldGroup.add(createManhole(-72, -46, textures));
    cityWorldGroup.add(createManhole(-22, -46, textures));
    cityWorldGroup.add(createManhole(22, -46, textures));
    cityWorldGroup.add(createManhole(-96, -46, textures));
    cityWorldGroup.add(createManhole(0, -46, textures));
    cityWorldGroup.add(createManhole(-140, -46, textures));
    cityWorldGroup.add(createManhole(-164, -46, textures));
    cityWorldGroup.add(createManhole(164, 46, textures));

    // 7k. Fully Detailed 3D Harbor Waterfront (Cargo Ships, Container Stack Yards, Port Cranes & Tugboats)
    const ship1 = createCargoShipRig('#1d4ed8', '#f8fafc', ['#ef4444', '#f59e0b', '#10b981', '#38bdf8', '#8b5cf6'], textures.comicGradient);
    ship1.position.set(-60, 0, WORLD_HALF_SIZE + 48);
    ship1.rotation.y = 0.15;
    cityWorldGroup.add(ship1);

    const ship2 = createCargoShipRig('#047857', '#ffffff', ['#f97316', '#3b82f6', '#eab308', '#ec4899', '#06b6d4'], textures.comicGradient);
    ship2.position.set(70, 0, WORLD_HALF_SIZE + 52);
    ship2.rotation.y = -0.22;
    cityWorldGroup.add(ship2);

    const tug1 = createTugboatRig('#f59e0b', textures.comicGradient);
    tug1.position.set(-15, 0, WORLD_HALF_SIZE + 24);
    tug1.rotation.y = Math.PI / 2;
    cityWorldGroup.add(tug1);

    const tug2 = createTugboatRig('#0284c7', textures.comicGradient);
    tug2.position.set(28, 0, WORLD_HALF_SIZE + 26);
    tug2.rotation.y = -Math.PI / 3;
    cityWorldGroup.add(tug2);

    const crane1 = createPortCraneRig('#eab308', textures.comicGradient);
    crane1.position.set(-45, 0, WORLD_HALF_SIZE + 1.2);
    crane1.rotation.y = Math.PI;
    cityWorldGroup.add(crane1);

    const crane2 = createPortCraneRig('#ea580c', textures.comicGradient);
    crane2.position.set(55, 0, WORLD_HALF_SIZE + 1.2);
    crane2.rotation.y = Math.PI;
    cityWorldGroup.add(crane2);

    // Street Benches & Ribbed Trash Cans tucked neatly against building edge (clear walking lane)
    cityWorldGroup.add(createStreetBench(-20, -38.8, 0));
    cityWorldGroup.add(createTrashCan(-22.4, -38.8));
    cityWorldGroup.add(createStreetBench(-62, -53.0, Math.PI));
    cityWorldGroup.add(createTrashCan(-59.5, -53.0));
    cityWorldGroup.add(createStreetBench(-160, -38.8, 0));
    cityWorldGroup.add(createTrashCan(-162.5, -38.8));
    cityWorldGroup.add(createStreetBench(22, -38.8, 0));
    cityWorldGroup.add(createStreetBench(172, -38.8, 0));
    cityWorldGroup.add(createStreetBench(172, 53.0, Math.PI));
    cityWorldGroup.add(createTrashCan(174.5, 53.0));

    // Parked Civilian Sedans & Cartel Vehicles neatly along curb parking edges (well clear of roundabouts & sidewalks)
    cityWorldGroup.add(createParkedSedan(-72, -48.6, Math.PI / 2, '#1f2937', textures.contactShadow));
    cityWorldGroup.add(createParkedSedan(28, -42.8, -Math.PI / 2, '#7f1d1d', textures.contactShadow));
    cityWorldGroup.add(createParkedSedan(-38, 42.8, Math.PI / 2, '#334155', textures.contactShadow));
    cityWorldGroup.add(createParkedSedan(-210, -42.8, Math.PI / 2, '#166534', textures.contactShadow));
    cityWorldGroup.add(createParkedSedan(-210, 42.8, -Math.PI / 2, '#9a3412', textures.contactShadow));
    cityWorldGroup.add(createParkedSedan(180, -42.8, -Math.PI / 2, '#581c87', textures.contactShadow));
    cityWorldGroup.add(createParkedSedan(218, 48.6, -Math.PI / 2, '#450a0a', textures.contactShadow));

    for (const c of SHIPPING_CONTAINERS) {
      cityWorldGroup.add(createShippingContainer(c.x, c.z, c.rotY, c.color, textures.corrugated));
    }

    for (const atm of ATM_POINTS) {
      cityWorldGroup.add(createAtmTerminal(atm.x, atm.z));
    }

    const lampBulbs: THREE.MeshStandardMaterial[] = [];
    const lampHalos: THREE.SpriteMaterial[] = [];
    const lampCoords: [number, number][] = [
      [-7.0, -20], [7.0, -20], [-7.0, 20], [7.0, 20],
      [-7.0, -75], [7.0, -75], [-7.0, 75], [7.0, 75],
      [-7.0, -140], [7.0, -140], [-7.0, 140], [7.0, 140],
      [-7.0, -210], [7.0, -210], [-7.0, 210], [7.0, 210],
      [-26, -40.95], [-66, -40.95], [-84, -40.95], [-118, -40.95],
      [-40, 51.05], [40, 51.05], [86, -51.05], [86, 51.05],
      [-154, -40.95], [-212, -40.95], [-252, -40.95],
      [-154, 51.05], [-210, 51.05], [-252, 51.05],
      [154, -40.95], [210, -40.95], [252, -40.95],
      [154, 51.05], [212, 51.05], [252, 51.05],
      [-90.95, -158], [90.95, -158], [-90.95, 158], [90.95, 158],
    ];
    for (const rb of ROUNDABOUTS) {
      const diag = (rb.curbOuterRadius + 1.35) * 0.7071;
      lampCoords.push(
        [rb.x - diag, rb.z - diag],
        [rb.x + diag, rb.z - diag],
        [rb.x - diag, rb.z + diag],
        [rb.x + diag, rb.z + diag]
      );
    }
    for (const [lx, lz] of lampCoords) {
      const lamp = createStreetLamp(lx, lz, textures.sunHalo);
      cityWorldGroup.add(lamp.group);
      lampBulbs.push(lamp.bulbMat);
      lampHalos.push(lamp.haloMat);
    }

    // Instanced Evergreen Pine Trees framing avenues & outer perimeter ridges
    const treePositions: { x: number; z: number }[] = [];
    for (let i = -272; i <= 272; i += 16) {
      treePositions.push({ x: i, z: -288 });
      treePositions.push({ x: 288, z: i });
    }
    treePositions.push(
      { x: -34, z: -34 },
      { x: -34, z: -57 },
      { x: -58, z: -57 },
      { x: -84, z: -36 },
      { x: -86, z: -55 },
      { x: -104, z: -55 },
      { x: -128, z: -55 },
      { x: -16, z: -90 },
      { x: 16, z: -56 },
      { x: 56, z: -56 },
      { x: -158, z: -56 },
      { x: -206, z: -56 },
      { x: -246, z: -56 },
      { x: -182, z: -126 },
      { x: -230, z: -160 },
      { x: -156, z: 56 },
      { x: -206, z: 56 },
      { x: 158, z: -56 },
      { x: 204, z: -56 },
      { x: 248, z: -56 },
      { x: 182, z: -128 },
      { x: 158, z: 56 },
      { x: 204, z: 56 }
    );
    cityWorldGroup.add(createTreeInstances(treePositions));

    // Order Pickup Drop Beacon (repositioned to nearest active order)
    const orderBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.7, 3.2, 14, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#f59e0b',
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
      })
    );
    orderBeacon.position.set(0, 1.6, 0);
    orderBeacon.visible = false;
    cityWorldGroup.add(orderBeacon);

    // 8. Player Actor (scenic Altstadt golden-hour avenue spawn looking West toward sunset & water tower)
    const playerRig = createCharacterRig({
      shirtColor: localAvatarColor ?? '#111827',
      pantsColor: '#1e293b',
      hairColor: '#09090b',
      hasBackpack: true,
      hatColor: '#1f2937',
      contactShadowTex: textures.contactShadow,
    });
    const playerState = {
      x: initialPlayerPos?.x ?? -13,
      y: initialPlayerPos?.y ?? 0,
      z: initialPlayerPos?.z ?? -39.6,
      vy: 0,
      grounded: true,
      yaw: initialPlayerPos?.yaw ?? Math.PI / 2 - 0.04,
      pitch: 0.06,
      walkPhase: 0,
      cameraMode: 'third' as 'third' | 'first',
      carSpeed: 0,
    };
    playerRig.group.position.set(playerState.x, 0, playerState.z);
    scene.add(playerRig.group);

    // 8b. Multiplayer Remote Players & Shared Driveable Vehicles Maps
    const remoteRigMap = new Map<
      string,
      {
        rig: CharacterRig;
        x: number;
        y: number;
        z: number;
        yaw: number;
        walkPhase: number;
      }
    >();
    const vehicleRigMap = new Map<
      string,
      {
        rig: DetailedVehicleRig;
        x: number;
        z: number;
        yaw: number;
        color: string;
        model: string;
      }
    >();

    // 8c. Large Modern Comic-3D Apex Autohaus Showroom (Downtown Block x=-71, z=-258)
    const dealershipBuild = createDealershipBuildingGroup(textures.contactShadow);
    cityWorldGroup.add(dealershipBuild.group);

    // 9. Suppliers
    const supplierRigs: { id: string; rig: CharacterRig; x: number; z: number }[] = SUPPLIERS.map((s) => {
      const rig = createCharacterRig({
        shirtColor: s.shirtColor,
        pantsColor: '#18181b',
        hairColor: '#27272a',
        isSupplier: true,
        hatColor: s.hatColor,
        hasBackpack: true,
        contactShadowTex: textures.contactShadow,
      });
      rig.group.position.set(s.pos.x, 0, s.pos.z);
      cityWorldGroup.add(rig.group);
      return { id: s.id, rig, x: s.pos.x, z: s.pos.z };
    });

    // 10. NPC Customers with Daily Schedules
    interface NpcActor {
      def: (typeof NPC_CUSTOMERS)[number];
      rig: CharacterRig;
      x: number;
      z: number;
      yaw: number;
      walkPhase: number;
    }
    const npcActors: NpcActor[] = NPC_CUSTOMERS.map((def) => {
      const startSlot = getActiveScheduleSlot(def, gameStateRef.current.timeOfDay);
      const rig = createCharacterRig({
        shirtColor: def.shirtColor,
        pantsColor: def.pantsColor,
        hairColor: def.hairColor,
        contactShadowTex: textures.contactShadow,
      });
      rig.group.position.set(startSlot.x, 0, startSlot.z);
      cityWorldGroup.add(rig.group);
      return {
        def,
        rig,
        x: startSlot.x,
        z: startSlot.z,
        yaw: 0,
        walkPhase: Math.random() * Math.PI * 2,
      };
    });

    // 10b. Living-World Ambient Traffic Cars (comic-styled sedans, hatchbacks & vans)
    // All routes use German Rechtsverkehr right-hand lanes and compile smoothly through roundabouts
    // (1st exit 90°, 2nd exit 180°, 3rd exit 270°) with yielding right-of-way.
    interface AmbientCar {
      id: string;
      rig: TrafficCarRig;
      waypoints: CompiledWaypoint[];
      wpIdx: number;
      x: number;
      z: number;
      yaw: number;
      speed: number;
      waitTimer: number;
    }
    const ambientCarRoutes: {
      color: string;
      model: 'sedan' | 'hatch' | 'van';
      speed: number;
      waypoints: { x: number; z: number }[];
    }[] = [
      {
        color: '#ef4444',
        model: 'sedan',
        speed: 9.5,
        // Inner clockwise loop: Eastbound across rb_dt & rb_ges (2nd exit W->E)
        waypoints: [
          { x: -93.65, z: -43.65 },
          { x: 93.65, z: -43.65 },
          { x: 93.65, z: 43.65 },
          { x: -93.65, z: 43.65 },
        ],
      },
      {
        color: '#facc15',
        model: 'hatch',
        speed: 8.8,
        // Inner counter-clockwise loop: Westbound across rb_ges & rb_dt (2nd exit E->W)
        waypoints: [
          { x: 98.35, z: -48.35 },
          { x: -98.35, z: -48.35 },
          { x: -98.35, z: 48.35 },
          { x: 98.35, z: 48.35 },
        ],
      },
      {
        color: '#0ea5e9',
        model: 'van',
        speed: 7.4,
        // Vorstadt loop: enters rb_vor from W and takes 3rd exit (270° W->N)
        waypoints: [
          { x: -235.65, z: -43.65 },
          { x: -190, z: -46 },
          { x: -187.65, z: -165.65 },
          { x: -142.35, z: -165.65 },
          { x: -142.35, z: 43.65 },
          { x: -235.65, z: 43.65 },
        ],
      },
      {
        color: '#10b981',
        model: 'sedan',
        speed: 9.2,
        // Central N-S Boulevard Rechtsverkehr
        waypoints: [
          { x: -2.35, z: -220 },
          { x: -2.35, z: 215 },
          { x: 2.35, z: 215 },
          { x: 2.35, z: -220 },
        ],
      },
      {
        color: '#f97316',
        model: 'van',
        speed: 7.9,
        // North Midtown loop: takes 1st exit (90° N->W) at rb_ges and 1st exit (90° E->N) at rb_dt
        waypoints: [
          { x: -43.65, z: -165.65 },
          { x: 43.65, z: -165.65 },
          { x: 46, z: -46 },
          { x: -46, z: -46 },
        ],
      },
      {
        color: '#ec4899',
        model: 'hatch',
        speed: 8.6,
        // East & Benzie Plaza loop: enters rb_ben from E and takes 3rd exit (270° E->S)
        waypoints: [
          { x: 142.35, z: -43.65 },
          { x: 235.65, z: -43.65 },
          { x: 235.65, z: 43.65 },
          { x: 190, z: 46 },
          { x: 187.65, z: 165.65 },
          { x: 142.35, z: 165.65 },
        ],
      },
      {
        color: '#a855f7',
        model: 'sedan',
        speed: 9.8,
        // Upper Downtown/Geschäft loop: crosses rb_ges & rb_dt Westbound (2nd exit E->W)
        waypoints: [
          { x: -93.65, z: -165.65 },
          { x: 93.65, z: -165.65 },
          { x: 93.65, z: -48.35 },
          { x: -93.65, z: -48.35 },
        ],
      },
      {
        color: '#22c55e',
        model: 'hatch',
        speed: 8.2,
        // Vorstadt/Westside N-S loop: crosses rb_vor (2nd exit N->S)
        waypoints: [
          { x: -192.35, z: -170.35 },
          { x: -190, z: -46 },
          { x: -192.35, z: 170.35 },
          { x: -137.65, z: 170.35 },
          { x: -137.65, z: -170.35 },
        ],
      },
      {
        color: '#f43f5e',
        model: 'sedan',
        speed: 8.4,
        // South Midtown clockwise loop
        waypoints: [
          { x: -93.65, z: 48.35 },
          { x: 93.65, z: 48.35 },
          { x: 93.65, z: 165.65 },
          { x: -93.65, z: 165.65 },
        ],
      },
      {
        color: '#06b6d4',
        model: 'van',
        speed: 7.5,
        // Benzie/Luxus loop: crosses rb_ben Northbound (2nd exit S->N)
        waypoints: [
          { x: 192.35, z: 170.35 },
          { x: 190, z: 46 },
          { x: 192.35, z: -170.35 },
          { x: 137.65, z: -170.35 },
          { x: 137.65, z: 170.35 },
        ],
      },
      {
        color: '#eab308',
        model: 'sedan',
        speed: 8.5,
        // Vorstadt cross-avenue: enters rb_vor from E and takes 2nd exit (E->W) + returns via z=48.35
        waypoints: [
          { x: -142.35, z: -48.35 },
          { x: -238, z: -48.35 },
          { x: -240.35, z: 48.35 },
          { x: -137.65, z: 48.35 },
        ],
      },
      {
        color: '#3b82f6',
        model: 'hatch',
        speed: 8.9,
        // Benzie Plaza Eastbound crossing: enters rb_ben from W (2nd exit W->E)
        waypoints: [
          { x: 142.35, z: 48.35 },
          { x: 235.65, z: 48.35 },
          { x: 235.65, z: 165.65 },
          { x: 142.35, z: 165.65 },
        ],
      },
    ];
    const ambientCars: AmbientCar[] = ambientCarRoutes.map((route, idx) => {
      const compiled = compileRoundaboutRoute(route.waypoints);
      const startIdx = (idx * 3) % compiled.length;
      const start = compiled[startIdx];
      const next = compiled[(startIdx + 1) % compiled.length];
      const initYaw = Math.atan2(next.x - start.x, next.z - start.z);
      const rig = createTrafficCarRig(route.color, route.model, textures.contactShadow, textures.comicGradient);
      rig.group.position.set(start.x, 0, start.z);
      rig.group.rotation.y = initYaw;
      cityWorldGroup.add(rig.group);
      return {
        id: `ambient_${idx}`,
        rig,
        waypoints: compiled,
        wpIdx: (startIdx + 1) % compiled.length,
        x: start.x,
        z: start.z,
        yaw: initYaw,
        speed: route.speed,
        waitTimer: 0,
      };
    });

    // 10c. Living-World Strolling Sidewalk Pedestrians (split cleanly around roundabout plazas)
    interface AmbientPed {
      rig: CharacterRig;
      p1: { x: number; z: number };
      p2: { x: number; z: number };
      toP2: boolean;
      x: number;
      z: number;
      y: number;
      speed: number;
      walkPhase: number;
    }
    const pedSpecs: { x1: number; z1: number; x2: number; z2: number; y?: number; shirt: string; pants: string; hair: string }[] = [
      { x1: -12, z1: -39.6, x2: -32, z2: -39.6, y: 0.06, shirt: '#ef4444', pants: '#1e293b', hair: '#451a03' },
      { x1: -60, z1: -39.6, x2: -82, z2: -39.6, y: 0.06, shirt: '#06b6d4', pants: '#1e293b', hair: '#27272a' },
      { x1: -80, z1: -52.2, x2: -60, z2: -52.2, y: 0.06, shirt: '#0ea5e9', pants: '#334155', hair: '#09090b' },
      { x1: -32, z1: -52.2, x2: -14, z2: -52.2, y: 0.06, shirt: '#84cc16', pants: '#1e293b', hair: '#451a03' },
      { x1: 14, z1: -39.6, x2: 32, z2: -39.6, y: 0.06, shirt: '#f59e0b', pants: '#0f172a', hair: '#78350f' },
      { x1: 60, z1: -39.6, x2: 88, z2: -39.6, y: 0.06, shirt: '#ec4899', pants: '#1e293b', hair: '#09090b' },
      { x1: 88, z1: -52.2, x2: 60, z2: -52.2, y: 0.06, shirt: '#10b981', pants: '#1e293b', hair: '#27272a' },
      { x1: 32, z1: -52.2, x2: 14, z2: -52.2, y: 0.06, shirt: '#f97316', pants: '#0f172a', hair: '#78350f' },
      { x1: -156, z1: -39.6, x2: -175, z2: -39.6, y: 0.06, shirt: '#ec4899', pants: '#312e81', hair: '#713f12' },
      { x1: -205, z1: -39.6, x2: -228, z2: -39.6, y: 0.06, shirt: '#0ea5e9', pants: '#18181b', hair: '#09090b' },
      { x1: -228, z1: -52.2, x2: -205, z2: -52.2, y: 0.06, shirt: '#8b5cf6', pants: '#18181b', hair: '#09090b' },
      { x1: -175, z1: -52.2, x2: -156, z2: -52.2, y: 0.06, shirt: '#10b981', pants: '#1e293b', hair: '#451a03' },
      { x1: -156, z1: 39.6, x2: -182, z2: 39.6, y: 0.06, shirt: '#f97316', pants: '#1e293b', hair: '#451a03' },
      { x1: -198, z1: 39.6, x2: -228, z2: 39.6, y: 0.06, shirt: '#eab308', pants: '#1e293b', hair: '#451a03' },
      { x1: -14, z1: 39.6, x2: -38, z2: 39.6, y: 0.06, shirt: '#14b8a6', pants: '#0f172a', hair: '#1c1917' },
      { x1: -54, z1: 39.6, x2: -84, z2: 39.6, y: 0.06, shirt: '#38bdf8', pants: '#0f172a', hair: '#1c1917' },
      { x1: 156, z1: -39.6, x2: 182, z2: -39.6, y: 0.06, shirt: '#eab308', pants: '#1e293b', hair: '#3f2d21' },
      { x1: 198, z1: -39.6, x2: 230, z2: -39.6, y: 0.06, shirt: '#f59e0b', pants: '#1e293b', hair: '#3f2d21' },
      { x1: 230, z1: 39.6, x2: 205, z2: 39.6, y: 0.06, shirt: '#f43f5e', pants: '#18181b', hair: '#09090b' },
      { x1: 175, z1: 39.6, x2: 156, z2: 39.6, y: 0.06, shirt: '#a855f7', pants: '#0f172a', hair: '#27272a' },
      { x1: -8.2, z1: -12, x2: -8.2, z2: -38, y: 0.06, shirt: '#3b82f6', pants: '#1e293b', hair: '#78350f' },
      { x1: -8.2, z1: 12, x2: -8.2, z2: 38, y: 0.06, shirt: '#6366f1', pants: '#1e293b', hair: '#27272a' },
      { x1: 8.2, z1: 38, x2: 8.2, z2: 12, y: 0.06, shirt: '#22c55e', pants: '#0f172a', hair: '#27272a' },
      { x1: 8.2, z1: -12, x2: 8.2, z2: -38, y: 0.06, shirt: '#10b981', pants: '#0f172a', hair: '#451a03' },
      { x1: -206, z1: -92, x2: -174, z2: -92, y: 0, shirt: '#fb7185', pants: '#334155', hair: '#451a03' },
      { x1: -174, z1: -116, x2: -206, z2: -116, y: 0, shirt: '#38bdf8', pants: '#1e293b', hair: '#78350f' },
      { x1: -38, z1: 52.2, x2: -12, z2: 52.2, y: 0.06, shirt: '#c084fc', pants: '#18181b', hair: '#09090b' },
      { x1: 12, z1: 52.2, x2: 38, z2: 52.2, y: 0.06, shirt: '#f472b6', pants: '#18181b', hair: '#451a03' },
      { x1: 8.2, z1: -56, x2: 8.2, z2: -94, y: 0.06, shirt: '#fbbf24', pants: '#0f172a', hair: '#27272a' },
    ];
    const ambientPeds: AmbientPed[] = pedSpecs.map((sp, i) => {
      const rig = createCharacterRig({
        shirtColor: sp.shirt,
        pantsColor: sp.pants,
        hairColor: sp.hair,
        contactShadowTex: textures.contactShadow,
      });
      const t = (i * 0.27) % 1;
      const sx = THREE.MathUtils.lerp(sp.x1, sp.x2, t);
      const sz = THREE.MathUtils.lerp(sp.z1, sp.z2, t);
      const sy = sp.y ?? 0;
      rig.group.position.set(sx, sy, sz);
      cityWorldGroup.add(rig.group);
      return {
        rig,
        p1: { x: sp.x1, z: sp.z1 },
        p2: { x: sp.x2, z: sp.z2 },
        toP2: i % 2 === 0,
        x: sx,
        z: sz,
        y: sy,
        speed: 1.85 + (i % 4) * 0.25,
        walkPhase: Math.random() * Math.PI * 2,
      };
    });

    // 10d. Floating Stylized Comic Clouds
    const floatingClouds: { group: THREE.Group; speed: number; baseY: number; phase: number }[] = [];
    for (let i = 0; i < 14; i++) {
      const scale = 1.6 + (i % 4) * 0.55;
      const cGroup = createFloatingCloud(scale, textures.comicGradient);
      const baseY = 74 + (i % 5) * 8;
      cGroup.position.set(-280 + ((i * 73) % 560), baseY, -260 + ((i * 97) % 520));
      cityWorldGroup.add(cGroup);
      floatingClouds.push({
        group: cGroup,
        speed: 2.2 + (i % 4) * 0.7,
        baseY,
        phase: i * 1.1,
      });
    }

    // 10e. Soaring Seagulls over Vorstadt Park & Hafen Waterfront
    const seagulls: {
      rig: SeagullRig;
      cx: number;
      cz: number;
      r: number;
      y: number;
      angle: number;
      speed: number;
      flapSpeed: number;
    }[] = [];
    for (let i = 0; i < 10; i++) {
      const rig = createSeagullRig();
      const overPark = i < 4;
      const cx = overPark ? -190 : -110 + (i - 4) * 42;
      const cz = overPark ? -104 : 260;
      const r = overPark ? 16 + i * 3 : 22 + (i % 3) * 8;
      const y = overPark ? 18 + (i % 3) * 4 : 22 + (i % 4) * 5;
      cityWorldGroup.add(rig.group);
      seagulls.push({
        rig,
        cx,
        cz,
        r,
        y,
        angle: (i / 10) * Math.PI * 2,
        speed: 0.35 + (i % 3) * 0.1,
        flapSpeed: 5.5 + (i % 3) * 1.2,
      });
    }

    // 10f. Animated Harbor Boats cruising along South & West Ocean Waterfront
    const harborBoats: {
      group: THREE.Group;
      axis: 'x' | 'z';
      fixedCoord: number;
      minCoord: number;
      maxCoord: number;
      pos: number;
      dir: number;
      speed: number;
      phase: number;
    }[] = [
      {
        group: createHarborBoat('#ef4444', textures.comicGradient),
        axis: 'x',
        fixedCoord: WORLD_HALF_SIZE + 38,
        minCoord: -260,
        maxCoord: 260,
        pos: -80,
        dir: 1,
        speed: 8.5,
        phase: 0,
      },
      {
        group: createHarborBoat('#0ea5e9', textures.comicGradient),
        axis: 'z',
        fixedCoord: -WORLD_HALF_SIZE - 42,
        minCoord: -240,
        maxCoord: 240,
        pos: 60,
        dir: -1,
        speed: 7.2,
        phase: 1.7,
      },
    ];
    for (const hb of harborBoats) {
      cityWorldGroup.add(hb.group);
    }

    // 11. Police Patrols (Cars + Foot Officers with Line-of-Sight & Pursuit AI)
    interface PoliceUnit {
      id: string;
      isCar: boolean;
      waypoints: CompiledWaypoint[];
      wpIdx: number;
      x: number;
      z: number;
      yaw: number;
      walkPhase: number;
      waitTimer: number;
      mode: 'patrol' | 'investigate' | 'chase';
      chasing: boolean;
      hasLos: boolean;
      lastKnownX: number;
      lastKnownZ: number;
      searchTimer: number;
      carRig?: PoliceCarRig;
      footRig?: CharacterRig;
    }

    const policeUnits: PoliceUnit[] = POLICE_PATROL_ROUTES.map((route) => {
      const compiled: CompiledWaypoint[] = route.isCar
        ? compileRoundaboutRoute(route.waypoints)
        : route.waypoints.map((w) => ({ x: w.x, z: w.z, role: 'road' }));
      const start = compiled[0];
      const next = compiled[1 % compiled.length];
      const initYaw = Math.atan2(next.x - start.x, next.z - start.z);
      if (route.isCar) {
        const carRig = createPoliceCarRig(textures.contactShadow);
        carRig.group.position.set(start.x, 0, start.z);
        carRig.group.rotation.y = initYaw;
        cityWorldGroup.add(carRig.group);
        return {
          id: route.id,
          isCar: true,
          waypoints: compiled,
          wpIdx: 1 % compiled.length,
          x: start.x,
          z: start.z,
          yaw: initYaw,
          walkPhase: 0,
          waitTimer: 0,
          mode: 'patrol',
          chasing: false,
          hasLos: false,
          lastKnownX: start.x,
          lastKnownZ: start.z,
          searchTimer: 0,
          carRig,
        };
      }
      const footRig = createCharacterRig({
        shirtColor: '#1d4ed8',
        pantsColor: '#0f172a',
        hairColor: '#18181b',
        isPolice: true,
        contactShadowTex: textures.contactShadow,
      });
      footRig.group.position.set(start.x, 0, start.z);
      footRig.group.rotation.y = initYaw;
      cityWorldGroup.add(footRig.group);
      return {
        id: route.id,
        isCar: false,
        waypoints: compiled,
        wpIdx: 1 % compiled.length,
        x: start.x,
        z: start.z,
        yaw: initYaw,
        walkPhase: 0,
        waitTimer: 0,
        mode: 'patrol',
        chasing: false,
        hasLos: false,
        lastKnownX: start.x,
        lastKnownZ: start.z,
        searchTimer: 0,
        footRig,
      };
    });

    // 11b. Benzie Cartel NPCs (Story & Faction Representatives)
    const cartelActors = CARTEL_NPCS.map((def) => {
      const rig = createCharacterRig({
        shirtColor: def.coatColor,
        pantsColor: '#09090b',
        hairColor: '#18181b',
        isCartel: true,
        tieColor: def.tieColor,
        contactShadowTex: textures.contactShadow,
      });
      rig.group.position.set(def.pos.x, 0, def.pos.z);
      cityWorldGroup.add(rig.group);
      return { def, rig, x: def.pos.x, z: def.pos.z };
    });

    // 11c. Benzie Cartel SUV & Guard Patrols
    interface CartelPatrolUnit {
      id: string;
      isVehicle: boolean;
      waypoints: CompiledWaypoint[];
      wpIdx: number;
      x: number;
      z: number;
      yaw: number;
      walkPhase: number;
      waitTimer: number;
      suvRig?: CartelSuvRig;
      guardRig?: CharacterRig;
    }

    const cartelPatrols: CartelPatrolUnit[] = CARTEL_PATROL_ROUTES.map((route) => {
      const compiled: CompiledWaypoint[] = route.isVehicle
        ? compileRoundaboutRoute(route.waypoints)
        : route.waypoints.map((w) => ({ x: w.x, z: w.z, role: 'road' }));
      const start = compiled[0];
      const next = compiled[1 % compiled.length];
      const initYaw = Math.atan2(next.x - start.x, next.z - start.z);
      if (route.isVehicle) {
        const suvRig = createCartelSuvRig(textures.contactShadow);
        suvRig.group.position.set(start.x, 0, start.z);
        suvRig.group.rotation.y = initYaw;
        cityWorldGroup.add(suvRig.group);
        return {
          id: route.id,
          isVehicle: true,
          waypoints: compiled,
          wpIdx: 1 % compiled.length,
          x: start.x,
          z: start.z,
          yaw: initYaw,
          walkPhase: 0,
          waitTimer: 0,
          suvRig,
        };
      }
      const guardRig = createCharacterRig({
        shirtColor: '#7f1d1d',
        pantsColor: '#09090b',
        hairColor: '#18181b',
        isCartel: true,
        tieColor: '#facc15',
        contactShadowTex: textures.contactShadow,
      });
      guardRig.group.position.set(start.x, 0, start.z);
      guardRig.group.rotation.y = initYaw;
      cityWorldGroup.add(guardRig.group);
      return {
        id: route.id,
        isVehicle: false,
        waypoints: compiled,
        wpIdx: 1 % compiled.length,
        x: start.x,
        z: start.z,
        yaw: initYaw,
        walkPhase: Math.random() * Math.PI * 2,
        waitTimer: 0,
        guardRig,
      };
    });

    // Pre-allocated live vehicle registry updated every frame for roundabout yield & spacing AI
    const liveVehicles: LiveVehicleObstacle[] = [];

    // 11d. Interior World Runtime State (loaded dynamically when entering any house)
    let loadedHouseKey: string | null = null;
    let loadedHouseId: string | null = null;
    let interiorBuild: HouseInteriorBuild | null = null;
    let savedOutdoorPos: { x: number; y: number; z: number; yaw: number } | null = null;
    const furnitureMeshMap = new Map<
      string,
      {
        group: THREE.Group;
        itemId: string;
        x: number;
        y: number;
        z: number;
        rotY: number;
        hasPlant: boolean;
        plantedAt: number;
        soilItemId: string;
        stageIndex: number;
      }
    >();
    let lastPlantRefreshMs = 0;
    let placementGhost: { itemId: string; mesh: THREE.Group; isValid: boolean } | null = null;
    let ghostTargetPos = { x: 0, y: 0, z: 0, floor: 0 };
    const _potProjVec = new THREE.Vector3();
    let lastPlaceBeforeMeTrigger = placeBeforeMeTriggerRef?.current ?? 0;
    const interiorRaycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(0, 0);
    let hasHoverPointer = false;
    let downMousePos = { x: 0, y: 0 };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // 12. Input Listeners (WASD + PointerLock + Drag fallback + Shortcuts)
    const keys: Record<string, boolean> = {};
    let pointerLocked = false;
    let isDraggingLook = false;
    let lastMouseX = 0;
    let lastMouseY = 0;
    let currentNearest: InteractionTarget | null = null;

    let currentNearestVehicle: WorldVehicleState | null = null;
    let currentNearestPlayer: RemotePlayerPresence | null = null;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        e.preventDefault();
        if (document.pointerLockElement === renderer.domElement) {
          document.exitPointerLock();
        }
        callbacksRef.current.onToggleTablet();
        return;
      }
      if (modalOpenRef.current) return;
      if (e.code === 'KeyI' && !e.repeat) {
        if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
        callbacksRef.current.onToggleInventory();
        return;
      }
      if (e.code === 'KeyM' && !e.repeat) {
        if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
        callbacksRef.current.onToggleMap();
        return;
      }
      if (e.code === 'KeyH' && !e.repeat) {
        callbacksRef.current.onToggleHud();
        return;
      }
      if (e.code === 'KeyV' && !e.repeat) {
        playerState.cameraMode = playerState.cameraMode === 'third' ? 'first' : 'third';
        playerRig.group.visible = playerState.cameraMode === 'third' && !activeVehicleIdRef?.current;
        return;
      }
      if (e.code === 'KeyF' && !e.repeat) {
        const activeVehId = activeVehicleIdRef?.current ?? null;
        if (activeVehId) {
          const veh = vehiclesRef?.current?.find((v) => v.id === activeVehId);
          const dropX = veh ? veh.x + Math.cos(veh.yaw) * 2.2 : playerState.x;
          const dropZ = veh ? veh.z - Math.sin(veh.yaw) * 2.2 : playerState.z;
          playerState.x = dropX;
          playerState.z = dropZ;
          playerState.carSpeed = 0;
          callbacksRef.current.onVehicleToggle?.(null, dropX, dropZ);
        } else if (currentNearestVehicle && !currentNearestVehicle.driverUserId) {
          const viewerId = currentUserId || 'local';
          if (!isVehicleAccessAllowed(currentNearestVehicle, viewerId, Date.now())) {
            callbacksRef.current.onVehicleLocked?.(LOCKED_VEHICLE_MESSAGE);
          } else {
            playerState.carSpeed = 0;
            callbacksRef.current.onVehicleToggle?.(currentNearestVehicle.id);
          }
        }
        return;
      }
      if (e.code === 'KeyG' && !e.repeat && currentNearestPlayer && !activeVehicleIdRef?.current) {
        if (document.pointerLockElement === renderer.domElement) {
          document.exitPointerLock();
        }
        callbacksRef.current.onTradeWithPlayer?.(currentNearestPlayer);
        return;
      }
      if (e.code === 'KeyE' && !e.repeat && currentNearest) {
        if (document.pointerLockElement === renderer.domElement) {
          document.exitPointerLock();
        }
        callbacksRef.current.onInteract(currentNearest);
        return;
      }
      keys[e.code] = true;
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };

    const onMouseDown = (e: MouseEvent) => {
      if (inputModeRef.current === 'touch' || modalOpenRef.current) return;
      isDraggingLook = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      downMousePos = { x: e.clientX, y: e.clientY };

      const pTool = placementToolRef?.current;
      const inBuildMode = Boolean(
        activeHouseSessionRef?.current &&
          !activeHouseSessionRef.current.isPreviewOnly &&
          pTool &&
          (pTool.itemId || pTool.movingInstanceId || pTool.deleteMode)
      );
      if (
        !inBuildMode &&
        e.target === renderer.domElement &&
        document.pointerLockElement !== renderer.domElement
      ) {
        renderer.domElement.requestPointerLock?.();
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (inputModeRef.current === 'touch') {
        isDraggingLook = false;
        return;
      }
      const wasDragging = Math.hypot(e.clientX - downMousePos.x, e.clientY - downMousePos.y) > 6;
      isDraggingLook = false;

      if (modalOpenRef.current || wasDragging || e.button !== 0 || e.target !== renderer.domElement) {
        return;
      }
      const session = activeHouseSessionRef?.current;
      const pTool = placementToolRef?.current;
      if (!session || session.isPreviewOnly || !pTool) return;

      if (pTool.itemId) {
        const houseDef = HOUSE_BY_ID[session.houseId];
        if (houseDef) {
          const check = validateFurniturePlacement(
            houseDef,
            activeHouseFurnitureRef?.current ?? [],
            pTool.itemId,
            ghostTargetPos.x,
            ghostTargetPos.z,
            pTool.rotY,
            ghostTargetPos.floor
          );
          if (!check.valid) {
            soundEngine.playAlert();
            callbacksRef.current.onPlacementInvalid?.(
              check.reason ?? 'Hier kann das Objekt nicht platziert werden.'
            );
            return;
          }
        }
        callbacksRef.current.onPlaceFurnitureAt?.(
          pTool.itemId,
          ghostTargetPos.x,
          ghostTargetPos.y,
          ghostTargetPos.z,
          pTool.rotY,
          ghostTargetPos.floor
        );
      } else if (pTool.movingInstanceId) {
        const houseDef = HOUSE_BY_ID[session.houseId];
        const movingItems = activeHouseFurnitureRef?.current ?? [];
        const movingItem = movingItems.find((i) => i.instanceId === pTool.movingInstanceId);
        if (houseDef && movingItem) {
          const check = validateFurniturePlacement(
            houseDef,
            movingItems,
            movingItem.itemId,
            ghostTargetPos.x,
            ghostTargetPos.z,
            pTool.rotY,
            ghostTargetPos.floor,
            pTool.movingInstanceId
          );
          if (!check.valid) {
            soundEngine.playAlert();
            callbacksRef.current.onPlacementInvalid?.(
              check.reason ?? 'Hier kann das Objekt nicht verschoben werden.'
            );
            return;
          }
        }
        callbacksRef.current.onMoveFurnitureAt?.(
          pTool.movingInstanceId,
          ghostTargetPos.x,
          ghostTargetPos.y,
          ghostTargetPos.z,
          pTool.rotY,
          ghostTargetPos.floor
        );
      } else if (pTool.deleteMode) {
        // Remove nearest placed item near target spot
        const items = activeHouseFurnitureRef?.current ?? [];
        let bestId: string | null = null;
        let bestD = 2.6;
        for (const it of items) {
          if (it.floor !== ghostTargetPos.floor) continue;
          const d = Math.hypot(it.x - ghostTargetPos.x, it.z - ghostTargetPos.z);
          if (d < bestD) {
            bestD = d;
            bestId = it.instanceId;
          }
        }
        if (bestId) {
          callbacksRef.current.onRemoveFurnitureAt?.(bestId);
        }
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (inputModeRef.current === 'touch' || modalOpenRef.current) return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        hasHoverPointer = true;
      }
      if (document.pointerLockElement === renderer.domElement) {
        playerState.yaw -= e.movementX * 0.0026;
        playerState.pitch = THREE.MathUtils.clamp(playerState.pitch + e.movementY * 0.0022, -0.35, 1.05);
      } else if (isDraggingLook) {
        const dx = e.clientX - lastMouseX;
        const dy = e.clientY - lastMouseY;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        playerState.yaw -= dx * 0.0045;
        playerState.pitch = THREE.MathUtils.clamp(playerState.pitch + dy * 0.0038, -0.35, 1.05);
      }
    };

    const onPointerLockChange = () => {
      pointerLocked = document.pointerLockElement === renderer.domElement;
    };

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('resize', onResize);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    renderer.domElement.addEventListener('mousedown', onMouseDown);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    // 13. Main Animation & Simulation Loop
    let frameId = 0;
    let lastTime = performance.now();
    let hudEmitTimer = 0;
    let arrestCooldown = 0;
    let suspicionLevel = 0;
    let sirenTimer = 0;
    let spotNotifyCooldown = 0;
    let blockedNotifyCooldown = 0;
    let wasWanted = gameStateRef.current.wantedStars > 0;
    let fpsAccumulator = 0;
    let fpsFrames = 0;
    let measuredFps = 60;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const animateCharacterLimbs = (rig: CharacterRig, speedRatio: number, phase: number) => {
      const swing = Math.sin(phase) * 0.65 * speedRatio;
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
      rig.leftArm.rotation.x = -swing * 0.75;
      rig.rightArm.rotation.x = swing * 0.75;
    };

    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      fpsAccumulator += dt;
      fpsFrames += 1;
      if (fpsAccumulator >= 0.5) {
        measuredFps = Math.round(fpsFrames / fpsAccumulator);
        fpsAccumulator = 0;
        fpsFrames = 0;
      }

      if (arrestCooldown > 0) arrestCooldown -= dt;
      if (blockedNotifyCooldown > 0) blockedNotifyCooldown -= dt;
      waterUniforms.uTime.value += dt;
      const elapsed = waterUniforms.uTime.value;
      trafficLightTimer += dt;
      const cycleTime = trafficLightTimer % 14.0;
      for (let i = 0; i < trafficLights.length; i++) {
        const tl = trafficLights[i];
        const isPrimary = i % 2 === 0;
        const phase = isPrimary ? cycleTime : (cycleTime + 7.0) % 14.0;
        if (phase < 5.5) {
          tl.redLens.emissiveIntensity = 0.0;
          tl.yellowLens.emissiveIntensity = 0.0;
          tl.greenLens.emissiveIntensity = 2.4;
        } else if (phase < 7.0) {
          tl.redLens.emissiveIntensity = 0.0;
          tl.yellowLens.emissiveIntensity = 2.2;
          tl.greenLens.emissiveIntensity = 0.0;
        } else {
          tl.redLens.emissiveIntensity = 2.4;
          tl.yellowLens.emissiveIntensity = 0.0;
          tl.greenLens.emissiveIntensity = 0.0;
        }
      }

      // Check pending teleport (e.g. after arrest or fast travel)
      if (teleportTargetRef.current) {
        playerState.x = teleportTargetRef.current.x;
        playerState.z = teleportTargetRef.current.z;
        playerState.y = 0;
        playerState.vy = 0;
        teleportTargetRef.current = null;
      }

      const state = gameStateRef.current;

      // Refresh unlocked districts map for border & gate checks
      for (const did of Object.keys(_unlockedMap) as DistrictId[]) {
        _unlockedMap[did] = Boolean(state.territoryControl[did]?.unlocked);
      }

      // Check house enter/exit transition
      const activeHouseSession = activeHouseSessionRef?.current ?? null;
      const desiredHouseKey = activeHouseSession
        ? `${activeHouseSession.houseId}:${activeHouseSession.ownerUserId}`
        : null;

      if (desiredHouseKey && loadedHouseKey !== desiredHouseKey) {
        const houseDef = HOUSE_BY_ID[activeHouseSession!.houseId];
        if (houseDef) {
          if (!loadedHouseKey) {
            savedOutdoorPos = {
              x: playerState.x,
              y: playerState.y,
              z: playerState.z,
              yaw: playerState.yaw,
            };
          }
          if (interiorBuild) {
            interiorWorldGroup.remove(interiorBuild.group);
          }
          for (const entry of furnitureMeshMap.values()) {
            furnitureGroup.remove(entry.group);
          }
          furnitureMeshMap.clear();
          if (placementGhost) {
            interiorWorldGroup.remove(placementGhost.mesh);
            placementGhost = null;
          }

          interiorBuild = createHouseInteriorGroup(houseDef, textures);
          interiorWorldGroup.add(interiorBuild.group);
          loadedHouseKey = desiredHouseKey;
          loadedHouseId = houseDef.id;
          cityWorldGroup.visible = false;
          interiorWorldGroup.visible = true;

          playerState.x = houseDef.spawnLocal.x;
          playerState.z = houseDef.spawnLocal.z;
          playerState.y = 0;
          playerState.vy = 0;
          playerState.grounded = true;
          playerState.yaw = 0;
          playerState.carSpeed = 0;
        }
      } else if (!desiredHouseKey && loadedHouseKey) {
        cityWorldGroup.visible = true;
        interiorWorldGroup.visible = false;
        if (interiorBuild) {
          interiorWorldGroup.remove(interiorBuild.group);
          interiorBuild = null;
        }
        for (const entry of furnitureMeshMap.values()) {
          furnitureGroup.remove(entry.group);
        }
        furnitureMeshMap.clear();
        if (placementGhost) {
          interiorWorldGroup.remove(placementGhost.mesh);
          placementGhost = null;
        }
        const fallbackHouse = loadedHouseId ? HOUSE_BY_ID[loadedHouseId] : null;
        if (savedOutdoorPos) {
          playerState.x = savedOutdoorPos.x;
          playerState.y = 0;
          playerState.z = savedOutdoorPos.z;
          playerState.yaw = savedOutdoorPos.yaw;
        } else if (fallbackHouse) {
          playerState.x = fallbackHouse.doorPos.x;
          playerState.y = 0;
          playerState.z = fallbackHouse.doorPos.z;
        }
        savedOutdoorPos = null;
        loadedHouseKey = null;
        loadedHouseId = null;
      }

      const activeHouseDef =
        activeHouseSession && loadedHouseKey ? HOUSE_BY_ID[activeHouseSession.houseId] ?? null : null;

      // Touch & Adaptive Mode Integration (strictly separated from Desktop Mouse/Keyboard)
      const isTouchMode = inputModeRef.current === 'touch';
      const tInput = touchStatePropRef.current?.current;

      if (isTouchMode && document.pointerLockElement === renderer.domElement) {
        document.exitPointerLock();
      }

      if (!modalOpenRef.current && isTouchMode && tInput) {
        if (tInput.cameraDeltaYaw !== 0) {
          playerState.yaw -= tInput.cameraDeltaYaw;
          tInput.cameraDeltaYaw = 0;
        }
        if (tInput.cameraDeltaPitch !== 0) {
          const minPitch = playerState.cameraMode === 'third' ? -0.35 : -0.95;
          playerState.pitch = THREE.MathUtils.clamp(
            playerState.pitch + tInput.cameraDeltaPitch,
            minPitch,
            1.05
          );
          tInput.cameraDeltaPitch = 0;
        }
        if (tInput.cameraModeToggleQueued) {
          tInput.cameraModeToggleQueued = false;
          playerState.cameraMode = playerState.cameraMode === 'third' ? 'first' : 'third';
          if (playerState.cameraMode === 'third' && playerState.pitch < -0.35) {
            playerState.pitch = -0.35;
          }
          playerRig.group.visible = playerState.cameraMode === 'third' && !activeVehicleIdRef?.current;
        }
        if (tInput.vehicleToggleQueued) {
          tInput.vehicleToggleQueued = false;
          const activeVehIdTouch = activeVehicleIdRef?.current ?? null;
          if (activeVehIdTouch) {
            const veh = vehiclesRef?.current?.find((v) => v.id === activeVehIdTouch);
            const dropX = veh ? veh.x + Math.cos(veh.yaw) * 2.2 : playerState.x;
            const dropZ = veh ? veh.z - Math.sin(veh.yaw) * 2.2 : playerState.z;
            playerState.x = dropX;
            playerState.z = dropZ;
            playerState.carSpeed = 0;
            callbacksRef.current.onVehicleToggle?.(null, dropX, dropZ);
          } else if (currentNearestVehicle && !currentNearestVehicle.driverUserId) {
            const viewerId = currentUserId || 'local';
            if (!isVehicleAccessAllowed(currentNearestVehicle, viewerId, Date.now())) {
              callbacksRef.current.onVehicleLocked?.(LOCKED_VEHICLE_MESSAGE);
            } else {
              playerState.carSpeed = 0;
              callbacksRef.current.onVehicleToggle?.(currentNearestVehicle.id);
            }
          }
        }
      } else if (tInput) {
        tInput.jumpQueued = false;
        tInput.vehicleToggleQueued = false;
        tInput.cameraModeToggleQueued = false;
        tInput.cameraDeltaYaw = 0;
        tInput.cameraDeltaPitch = 0;
      }

      // Keyboard yaw rotation support (Q / E)
      if (!modalOpenRef.current) {
        if (keys['KeyQ']) playerState.yaw += 2.0 * dt;
        if (keys['KeyE'] && !currentNearest) playerState.yaw -= 2.0 * dt;
      }

      // Player Movement (Inside House OR On-Foot Outdoors OR Shared Vehicle Driving)
      let moveForward = 0;
      let moveRight = 0;
      if (!modalOpenRef.current) {
        if (keys['KeyW'] || keys['ArrowUp']) moveForward += 1;
        if (keys['KeyS'] || keys['ArrowDown']) moveForward -= 1;
        if (keys['KeyD'] || keys['ArrowRight']) moveRight += 1;
        if (keys['KeyA'] || keys['ArrowLeft']) moveRight -= 1;
        if (isTouchMode && tInput) {
          moveForward = THREE.MathUtils.clamp(moveForward + tInput.moveY, -1, 1);
          moveRight = THREE.MathUtils.clamp(moveRight + tInput.moveX, -1, 1);
        }
      }

      const activeVehId = activeHouseDef ? null : activeVehicleIdRef?.current ?? null;
      const activeVeh = activeVehId
        ? vehiclesRef?.current?.find((v) => v.id === activeVehId) ?? null
        : null;

      let isSprinting = false;
      let movingRatio = 0;
      let currentHouseFloor = 0;
      let currentHouseRoom = '';

      if (activeHouseDef && interiorBuild) {
        // Indoor Movement, Stairs, Wall Colliders & Camera
        playerRig.group.visible = playerState.cameraMode === 'third';

        if (
          teleportInteriorFloorRef &&
          teleportInteriorFloorRef.current !== null &&
          teleportInteriorFloorRef.current >= 0 &&
          teleportInteriorFloorRef.current < activeHouseDef.floors
        ) {
          const targetF = teleportInteriorFloorRef.current;
          teleportInteriorFloorRef.current = null;
          playerState.y = targetF * activeHouseDef.floorHeight;
          playerState.vy = 0;
          playerState.grounded = true;
          const targetRoom = activeHouseDef.rooms.find((r) => r.floor === targetF);
          if (targetRoom) {
            playerState.x = (targetRoom.minX + targetRoom.maxX) / 2;
            playerState.z = (targetRoom.minZ + targetRoom.maxZ) / 2;
          }
        }

        currentHouseFloor = Math.min(
          activeHouseDef.floors - 1,
          Math.max(0, Math.round(playerState.y / activeHouseDef.floorHeight))
        );

        const ausdauerRank = state.upgrades['ausdauer'] ?? 0;
        isSprinting =
          (keys['ShiftLeft'] || keys['ShiftRight'] || (isTouchMode && Boolean(tInput?.sprint))) &&
          (moveForward !== 0 || moveRight !== 0) &&
          state.stamina > 2;
        const baseSpeed = 6.8 * (1 + ausdauerRank * 0.08);
        const speed = isSprinting ? baseSpeed * 1.4 : baseSpeed;

        _forward.set(-Math.sin(playerState.yaw), 0, -Math.cos(playerState.yaw));
        _right.set(Math.cos(playerState.yaw), 0, -Math.sin(playerState.yaw));
        _move.set(0, 0, 0);
        _move.addScaledVector(_forward, moveForward);
        _move.addScaledVector(_right, moveRight);

        if (_move.lengthSq() > 0.001) {
          _move.normalize();
          let nx = playerState.x + _move.x * speed * dt;
          let nz = playerState.z + _move.z * speed * dt;
          const clamped = clampInsideHouse(activeHouseDef, nx, nz, 0.55);
          nx = clamped.x;
          nz = clamped.z;

          // Resolve interior wall colliders on current floor
          for (const wc of interiorBuild.wallColliders) {
            if (wc.floor !== currentHouseFloor) continue;
            const closestX = Math.max(wc.minX, Math.min(nx, wc.maxX));
            const closestZ = Math.max(wc.minZ, Math.min(nz, wc.maxZ));
            const dx = nx - closestX;
            const dz = nz - closestZ;
            const distSq = dx * dx + dz * dz;
            const r = 0.45;
            if (distSq < r * r) {
              const dist = Math.sqrt(distSq);
              if (dist > 0.0001) {
                const push = r - dist;
                nx += (dx / dist) * push;
                nz += (dz / dist) * push;
              } else {
                nx += r;
              }
            }
          }

          playerState.x = nx;
          playerState.z = nz;
          movingRatio = isSprinting ? 1.25 : 0.95;
          playerState.walkPhase += dt * (isSprinting ? 12 : 8.5);

          const targetRot = Math.atan2(_move.x, _move.z);
          let diff = targetRot - playerRig.group.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          playerRig.group.rotation.y += diff * Math.min(1, dt * 12);
        } else {
          playerRig.group.rotation.y +=
            (playerState.yaw + Math.PI - playerRig.group.rotation.y) * Math.min(1, dt * 4);
        }

        // Stairs smooth elevation interpolation across floors
        let onStair = false;
        for (const st of activeHouseDef.stairs) {
          if (
            Math.abs(playerState.x - st.x) <= st.width / 2 + 0.35 &&
            Math.abs(playerState.z - st.z) <= st.depth / 2 + 0.35
          ) {
            const minZ = st.z - st.depth / 2;
            const maxZ = st.z + st.depth / 2;
            const rawT = st.dir === 'n' ? (maxZ - playerState.z) / st.depth : (playerState.z - minZ) / st.depth;
            const t = THREE.MathUtils.clamp(rawT, 0, 1);
            const targetY = (st.fromFloor + t) * activeHouseDef.floorHeight;
            playerState.y = THREE.MathUtils.lerp(playerState.y, targetY, Math.min(1, dt * 14));
            onStair = true;
            break;
          }
        }
        if (!onStair) {
          const snappedFloor = Math.min(
            activeHouseDef.floors - 1,
            Math.max(0, Math.round(playerState.y / activeHouseDef.floorHeight))
          );
          playerState.y = THREE.MathUtils.lerp(
            playerState.y,
            snappedFloor * activeHouseDef.floorHeight,
            Math.min(1, dt * 12)
          );
        }

        currentHouseFloor = Math.min(
          activeHouseDef.floors - 1,
          Math.max(0, Math.round(playerState.y / activeHouseDef.floorHeight))
        );
        const rmMatch = activeHouseDef.rooms.find(
          (r) =>
            r.floor === currentHouseFloor &&
            playerState.x >= r.minX &&
            playerState.x <= r.maxX &&
            playerState.z >= r.minZ &&
            playerState.z <= r.maxZ
        );
        currentHouseRoom = rmMatch?.name ?? `${currentHouseFloor === 0 ? 'EG' : `${currentHouseFloor}. OG`}`;

        playerRig.group.position.set(playerState.x, playerState.y, playerState.z);
        animateCharacterLimbs(playerRig, movingRatio, playerState.walkPhase);

        if (playerState.cameraMode === 'third') {
          const camDist = 4.6;
          const camHeight = 2.1 + Math.sin(playerState.pitch) * 2.0;
          const horiz = Math.cos(playerState.pitch * 0.5) * camDist;
          _camPos.set(
            playerState.x + Math.sin(playerState.yaw) * horiz,
            Math.min(
              currentHouseFloor * activeHouseDef.floorHeight + activeHouseDef.floorHeight - 0.35,
              Math.max(playerState.y + 0.9, playerState.y + camHeight)
            ),
            playerState.z + Math.cos(playerState.yaw) * horiz
          );
          const clampedCam = clampInsideHouse(activeHouseDef, _camPos.x, _camPos.z, 0.35);
          clampInteriorCameraSegment(
            playerState.x,
            playerState.z,
            clampedCam.x,
            clampedCam.z,
            interiorBuild.wallColliders,
            currentHouseFloor,
            _intCamOut
          );
          _camPos.x = _intCamOut.x;
          _camPos.z = _intCamOut.z;
          camera.position.lerp(_camPos, Math.min(1, dt * 12));
          _camTarget.set(
            playerState.x - Math.sin(playerState.yaw) * 1.8,
            playerState.y + 1.45,
            playerState.z - Math.cos(playerState.yaw) * 1.8
          );
          camera.lookAt(_camTarget);
        } else {
          camera.position.set(playerState.x, playerState.y + 1.68, playerState.z);
          _camTarget.set(
            playerState.x - Math.sin(playerState.yaw) * 8,
            playerState.y + 1.68 - Math.sin(playerState.pitch) * 6,
            playerState.z - Math.cos(playerState.yaw) * 8
          );
          camera.lookAt(_camTarget);
        }

        // Sync placed 3D furniture & refresh live pot visuals on soil/stage transitions
        const activeItems = activeHouseFurnitureRef?.current ?? [];
        const activeIds = new Set<string>();
        const needPlantRefresh = now - lastPlantRefreshMs > 1000;
        if (needPlantRefresh) lastPlantRefreshMs = now;
        const wallClockNow = Date.now();

        for (const item of activeItems) {
          activeIds.add(item.instanceId);
          const existing = furnitureMeshMap.get(item.instanceId);
          const hasPlant = Boolean(item.plant);
          const plantedAt = item.plant?.plantedAt ?? 0;
          const soilItemId = item.soilItemId ?? '';
          const stageIndex = item.plant
            ? computePlantGrowthStatus(item.plant, wallClockNow).stageIndex
            : -1;

          if (
            !existing ||
            existing.itemId !== item.itemId ||
            existing.hasPlant !== hasPlant ||
            existing.plantedAt !== plantedAt ||
            existing.soilItemId !== soilItemId ||
            existing.stageIndex !== stageIndex ||
            (hasPlant && needPlantRefresh && existing.stageIndex !== stageIndex)
          ) {
            if (existing) {
              furnitureGroup.remove(existing.group);
            }
            const mesh = createFurnitureMesh(item.itemId, item.plant, item.soilItemId);
            mesh.position.set(item.x, item.y, item.z);
            mesh.rotation.y = item.rotY;
            furnitureGroup.add(mesh);
            furnitureMeshMap.set(item.instanceId, {
              group: mesh,
              itemId: item.itemId,
              x: item.x,
              y: item.y,
              z: item.z,
              rotY: item.rotY,
              hasPlant,
              plantedAt,
              soilItemId,
              stageIndex,
            });
          } else {
            existing.group.position.set(item.x, item.y, item.z);
            existing.group.rotation.y = item.rotY;
            existing.x = item.x;
            existing.y = item.y;
            existing.z = item.z;
            existing.rotY = item.rotY;
          }
        }
        for (const [fid, entry] of furnitureMeshMap.entries()) {
          if (!activeIds.has(fid)) {
            furnitureGroup.remove(entry.group);
            furnitureMeshMap.delete(fid);
          }
        }

        // Update placement ghost & "Place Before Me" button trigger
        const pTool = placementToolRef?.current;
        let ghostItemId: string | null = null;
        if (pTool && !activeHouseSession?.isPreviewOnly) {
          if (pTool.itemId) ghostItemId = pTool.itemId;
          else if (pTool.movingInstanceId) {
            ghostItemId = activeItems.find((i) => i.instanceId === pTool.movingInstanceId)?.itemId ?? null;
          }
        }

        if (ghostItemId) {
          let gx = playerState.x - Math.sin(playerState.yaw) * 2.2;
          let gz = playerState.z - Math.cos(playerState.yaw) * 2.2;
          if (!pointerLocked && hasHoverPointer) {
            interiorRaycaster.setFromCamera(pointerNdc, camera);
            const floorTargets = interiorBuild.floorMeshes.filter(
              (m) => m.userData?.floor === currentHouseFloor
            );
            const hits = interiorRaycaster.intersectObjects(floorTargets, false);
            if (hits.length > 0) {
              gx = hits[0].point.x;
              gz = hits[0].point.z;
            }
          }
          const snappedX = Math.round(gx * 4) / 4;
          const snappedZ = Math.round(gz * 4) / 4;
          const clampedG = clampInsideHouse(activeHouseDef, snappedX, snappedZ, 0.55);
          ghostTargetPos = {
            x: clampedG.x,
            y: currentHouseFloor * activeHouseDef.floorHeight,
            z: clampedG.z,
            floor: currentHouseFloor,
          };

          const ghostCheck = validateFurniturePlacement(
            activeHouseDef,
            activeItems,
            ghostItemId,
            ghostTargetPos.x,
            ghostTargetPos.z,
            pTool?.rotY ?? 0,
            ghostTargetPos.floor,
            pTool?.movingInstanceId ?? undefined
          );

          if (!placementGhost || placementGhost.itemId !== ghostItemId) {
            if (placementGhost) interiorWorldGroup.remove(placementGhost.mesh);
            const gMesh = createFurnitureMesh(ghostItemId);
            const tintColor = ghostCheck.valid ? '#22c55e' : '#ef4444';
            gMesh.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) {
                const m = ((obj as THREE.Mesh).material as THREE.MeshStandardMaterial).clone();
                m.transparent = true;
                m.opacity = 0.56;
                m.emissive = new THREE.Color(tintColor);
                m.emissiveIntensity = 0.5;
                (obj as THREE.Mesh).material = m;
              }
            });
            interiorWorldGroup.add(gMesh);
            placementGhost = { itemId: ghostItemId, mesh: gMesh, isValid: ghostCheck.valid };
          } else if (placementGhost.isValid !== ghostCheck.valid) {
            const tintColor = ghostCheck.valid ? '#22c55e' : '#ef4444';
            placementGhost.mesh.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) {
                const m = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
                m.emissive?.set(tintColor);
              }
            });
            placementGhost.isValid = ghostCheck.valid;
          }
          placementGhost.mesh.position.set(ghostTargetPos.x, ghostTargetPos.y, ghostTargetPos.z);
          placementGhost.mesh.rotation.y = pTool?.rotY ?? 0;
        } else {
          if (placementGhost) {
            interiorWorldGroup.remove(placementGhost.mesh);
            placementGhost = null;
          }
          const clampedG = clampInsideHouse(
            activeHouseDef,
            playerState.x - Math.sin(playerState.yaw) * 1.8,
            playerState.z - Math.cos(playerState.yaw) * 1.8,
            0.55
          );
          ghostTargetPos = {
            x: clampedG.x,
            y: currentHouseFloor * activeHouseDef.floorHeight,
            z: clampedG.z,
            floor: currentHouseFloor,
          };
        }

        if (placeBeforeMeTriggerRef && placeBeforeMeTriggerRef.current !== lastPlaceBeforeMeTrigger) {
          lastPlaceBeforeMeTrigger = placeBeforeMeTriggerRef.current;
          if (pTool && !activeHouseSession?.isPreviewOnly) {
            const frontPos = clampInsideHouse(
              activeHouseDef,
              Math.round((playerState.x - Math.sin(playerState.yaw) * 2.1) * 4) / 4,
              Math.round((playerState.z - Math.cos(playerState.yaw) * 2.1) * 4) / 4,
              0.55
            );
            const frontY = currentHouseFloor * activeHouseDef.floorHeight;
            if (pTool.itemId) {
              const check = validateFurniturePlacement(
                activeHouseDef,
                activeItems,
                pTool.itemId,
                frontPos.x,
                frontPos.z,
                pTool.rotY,
                currentHouseFloor
              );
              if (!check.valid) {
                soundEngine.playAlert();
                callbacksRef.current.onPlacementInvalid?.(
                  check.reason ?? 'Hier kann das Objekt nicht platziert werden.'
                );
              } else {
                callbacksRef.current.onPlaceFurnitureAt?.(
                  pTool.itemId,
                  frontPos.x,
                  frontY,
                  frontPos.z,
                  pTool.rotY,
                  currentHouseFloor
                );
              }
            } else if (pTool.movingInstanceId) {
              const movingItem = activeItems.find((i) => i.instanceId === pTool.movingInstanceId);
              if (movingItem) {
                const check = validateFurniturePlacement(
                  activeHouseDef,
                  activeItems,
                  movingItem.itemId,
                  frontPos.x,
                  frontPos.z,
                  pTool.rotY,
                  currentHouseFloor,
                  pTool.movingInstanceId
                );
                if (!check.valid) {
                  soundEngine.playAlert();
                  callbacksRef.current.onPlacementInvalid?.(
                    check.reason ?? 'Hier kann das Objekt nicht verschoben werden.'
                  );
                } else {
                  callbacksRef.current.onMoveFurnitureAt?.(
                    pTool.movingInstanceId,
                    frontPos.x,
                    frontY,
                    frontPos.z,
                    pTool.rotY,
                    currentHouseFloor
                  );
                }
              }
            }
          }
        }
      } else if (activeVeh) {
        // Vehicle Physics (using each vehicle's real catalog stats!)
        playerRig.group.visible = false;
        const vehStats = resolveVehicleStats(activeVeh.model);
        const topSpeed = activeVeh.topSpeed || vehStats.topSpeed;
        const accelRate = activeVeh.acceleration || vehStats.acceleration;
        const handlingRate = activeVeh.handling || vehStats.handling;
        const accel = moveForward > 0 ? accelRate : moveForward < 0 ? -(accelRate * 0.72) : 0;
        if (accel !== 0) {
          playerState.carSpeed = THREE.MathUtils.clamp(
            playerState.carSpeed + accel * dt,
            -Math.max(8, topSpeed * 0.45),
            topSpeed
          );
        } else {
          playerState.carSpeed *= Math.max(0, 1 - 3.4 * dt);
        }

        if (Math.abs(playerState.carSpeed) > 0.35) {
          const steerDir = playerState.carSpeed >= 0 ? -1 : 1;
          activeVeh.yaw += moveRight * steerDir * handlingRate * dt;
        }

        const nx = activeVeh.x + Math.sin(activeVeh.yaw) * playerState.carSpeed * dt;
        const nz = activeVeh.z + Math.cos(activeVeh.yaw) * playerState.carSpeed * dt;
        const resolved = resolvePlayerMovement(activeVeh.x, activeVeh.z, nx, nz, 1.45, _unlockedMap);
        if (resolved.hitRoundaboutIsland) {
          playerState.carSpeed *= 0.68;
        }
        if (resolved.blockedByDistrict && blockedNotifyCooldown <= 0) {
          blockedNotifyCooldown = 2.4;
          callbacksRef.current.onBlockedByDistrict(resolved.blockedByDistrict);
        }
        activeVeh.x = resolved.x;
        activeVeh.z = resolved.z;
        playerState.x = resolved.x;
        playerState.z = resolved.z;
        playerState.y = 0;

        const vRig = vehicleRigMap.get(activeVeh.id);
        if (vRig) {
          for (const w of vRig.rig.wheels) {
            w.rotation.x += playerState.carSpeed * dt * 2.2;
          }
        }

        // 3rd/1st Person Vehicle Camera (clamped against buildings & ground)
        const camDist = playerState.cameraMode === 'third' ? 8.6 : 0.4;
        const camHeight = playerState.cameraMode === 'third' ? 3.2 + Math.sin(playerState.pitch) * 3.0 : 1.35;
        if (playerState.cameraMode === 'third') {
          _camPos.set(
            activeVeh.x + Math.sin(playerState.yaw) * camDist,
            Math.max(1.4, camHeight),
            activeVeh.z + Math.cos(playerState.yaw) * camDist
          );
          clampCameraPosition(activeVeh.x, 1.4, activeVeh.z, _camPos.x, _camPos.y, _camPos.z, _camSafeOut);
          _camPos.set(_camSafeOut.x, Math.max(1.15, _camSafeOut.y), _camSafeOut.z);
          camera.position.lerp(_camPos, Math.min(1, dt * 10));
          _camTarget.set(activeVeh.x, 1.25, activeVeh.z);
          camera.lookAt(_camTarget);
        } else {
          camera.position.set(activeVeh.x, 1.45, activeVeh.z);
          _camTarget.set(
            activeVeh.x - Math.sin(playerState.yaw) * 10,
            1.45 - Math.sin(playerState.pitch) * 6,
            activeVeh.z - Math.cos(playerState.yaw) * 10
          );
          camera.lookAt(_camTarget);
        }
      } else {
        playerRig.group.visible = playerState.cameraMode === 'third';
        const ausdauerRank = state.upgrades['ausdauer'] ?? 0;
        isSprinting =
          (keys['ShiftLeft'] || keys['ShiftRight'] || (isTouchMode && Boolean(tInput?.sprint))) &&
          (moveForward !== 0 || moveRight !== 0) &&
          state.stamina > 2;

        const baseSpeed = 8.4 * (1 + ausdauerRank * 0.12);
        const speed = isSprinting ? baseSpeed * 1.52 : baseSpeed;

        if (isSprinting) {
          const nextStam = Math.max(0, state.stamina - 22 * dt);
          callbacksRef.current.onStaminaUpdate(nextStam);
        } else if (state.stamina < 100) {
          const nextStam = Math.min(100, state.stamina + (14 + ausdauerRank * 5) * dt);
          callbacksRef.current.onStaminaUpdate(nextStam);
        }

        _forward.set(-Math.sin(playerState.yaw), 0, -Math.cos(playerState.yaw));
        _right.set(Math.cos(playerState.yaw), 0, -Math.sin(playerState.yaw));
        _move.set(0, 0, 0);
        _move.addScaledVector(_forward, moveForward);
        _move.addScaledVector(_right, moveRight);

        if (_move.lengthSq() > 0.001) {
          _move.normalize();
          const resolved = resolvePlayerMovement(
            playerState.x,
            playerState.z,
            playerState.x + _move.x * speed * dt,
            playerState.z + _move.z * speed * dt,
            0.55,
            _unlockedMap
          );
          playerState.x = resolved.x;
          playerState.z = resolved.z;
          if (resolved.blockedByDistrict && blockedNotifyCooldown <= 0) {
            blockedNotifyCooldown = 2.4;
            callbacksRef.current.onBlockedByDistrict(resolved.blockedByDistrict);
          }
          movingRatio = isSprinting ? 1.35 : 1.0;
          playerState.walkPhase += dt * (isSprinting ? 13 : 9);

          const targetRot = Math.atan2(_move.x, _move.z);
          let diff = targetRot - playerRig.group.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          playerRig.group.rotation.y += diff * Math.min(1, dt * 12);
        } else {
          playerRig.group.rotation.y +=
            (playerState.yaw + Math.PI - playerRig.group.rotation.y) * Math.min(1, dt * 4);
        }

        const wantJump = keys['Space'] || (isTouchMode && Boolean(tInput?.jumpQueued));
        if (tInput) tInput.jumpQueued = false;
        if (!modalOpenRef.current && wantJump && playerState.grounded) {
          playerState.vy = 7.4;
          playerState.grounded = false;
        }
        if (!playerState.grounded) {
          playerState.vy -= 21 * dt;
          playerState.y += playerState.vy * dt;
          if (playerState.y <= 0) {
            playerState.y = 0;
            playerState.vy = 0;
            playerState.grounded = true;
          }
        }

        playerRig.group.position.set(playerState.x, playerState.y, playerState.z);
        animateCharacterLimbs(playerRig, movingRatio, playerState.walkPhase);

        if (playerState.cameraMode === 'third') {
          const camDist = 6.2;
          const camHeight = 2.6 + Math.sin(playerState.pitch) * 3.4;
          const horiz = Math.cos(playerState.pitch * 0.6) * camDist;
          _camPos.set(
            playerState.x + Math.sin(playerState.yaw) * horiz,
            Math.max(1.1, playerState.y + camHeight),
            playerState.z + Math.cos(playerState.yaw) * horiz
          );
          clampCameraPosition(
            playerState.x,
            playerState.y + 1.55,
            playerState.z,
            _camPos.x,
            _camPos.y,
            _camPos.z,
            _camSafeOut
          );
          _camPos.set(_camSafeOut.x, Math.max(playerState.y + 0.9, _camSafeOut.y), _camSafeOut.z);
          camera.position.lerp(_camPos, Math.min(1, dt * 12));
          _camTarget.set(
            playerState.x - Math.sin(playerState.yaw) * 2.0,
            playerState.y + 1.55,
            playerState.z - Math.cos(playerState.yaw) * 2.0
          );
          camera.lookAt(_camTarget);
        } else {
          camera.position.set(playerState.x, playerState.y + 1.72, playerState.z);
          _camTarget.set(
            playerState.x - Math.sin(playerState.yaw) * 10,
            playerState.y + 1.72 - Math.sin(playerState.pitch) * 8,
            playerState.z - Math.cos(playerState.yaw) * 10
          );
          camera.lookAt(_camTarget);
        }
      }
      if (tInput?.jumpQueued) tInput.jumpQueued = false;

      // Keep Sky Dome & Directional shadow frustum centered on player
      skyDome.position.set(playerState.x, 0, playerState.z);
      sunLight.target.position.set(playerState.x, 0, playerState.z);

      // Update Day-Night Atmosphere & Golden-Hour Sky Dome
      const hour = state.timeOfDay; // 0..24
      // Sun rises East (+X) at 6h, sets West (-X, slightly North -Z) around 18-19h
      const sunT = (hour - 6) / 13; // 0 at 6:00 -> 1 at 19:00
      const sunAngle = sunT * Math.PI;
      const sunElev = Math.max(0.08, Math.sin(Math.max(0.05, Math.min(Math.PI - 0.05, sunAngle))));
      const sunDirX = Math.cos(sunAngle);
      const sunDirZ = -0.18;
      _sunDirVec.set(sunDirX, sunElev * 0.82, sunDirZ).normalize();
      sunLight.position.set(
        playerState.x + _sunDirVec.x * 80,
        Math.max(12, _sunDirVec.y * 80),
        playerState.z + _sunDirVec.z * 80
      );

      let nightFactor = 0;
      if (hour >= 7 && hour < 16.5) {
        skyUniforms.uZenithColor.value.copy(_zenithDay);
        skyUniforms.uMidColor.value.copy(_midDay);
        skyUniforms.uHorizonColor.value.copy(_horDay);
        skyUniforms.uSunIntensity.value = 0.85;
        _skyCur.copy(_fogDay);
        _sunCur.copy(_sunColorDay);
        _hemiCur.copy(_hemiSkyDay);
        sunLight.intensity = 1.5;
        hemiLight.intensity = 0.78;
        nightFactor = 0;
      } else if (hour >= 16.5 && hour < 20.5) {
        const t = (hour - 16.5) / 4.0;
        if (t < 0.55) {
          const k = t / 0.55;
          skyUniforms.uZenithColor.value.copy(_zenithDay).lerp(_zenithSunset, k);
          skyUniforms.uMidColor.value.copy(_midDay).lerp(_midSunset, k);
          skyUniforms.uHorizonColor.value.copy(_horDay).lerp(_horSunset, k);
          _skyCur.copy(_fogDay).lerp(_fogSunset, k);
          _sunCur.copy(_sunColorDay).lerp(_sunColorSunset, k);
          _hemiCur.copy(_hemiSkyDay).lerp(_hemiSkySunset, k);
          skyUniforms.uSunIntensity.value = THREE.MathUtils.lerp(0.85, 1.25, k);
          sunLight.intensity = THREE.MathUtils.lerp(1.5, 1.85, k);
          hemiLight.intensity = THREE.MathUtils.lerp(0.78, 0.84, k);
        } else {
          const k = (t - 0.55) / 0.45;
          skyUniforms.uZenithColor.value.copy(_zenithSunset).lerp(_zenithNight, k);
          skyUniforms.uMidColor.value.copy(_midSunset).lerp(_midNight, k);
          skyUniforms.uHorizonColor.value.copy(_horSunset).lerp(_horNight, k);
          _skyCur.copy(_fogSunset).lerp(_fogNight, k);
          _sunCur.copy(_sunColorSunset).lerp(_sunColorNight, k);
          _hemiCur.copy(_hemiSkySunset).lerp(_hemiSkyNight, k);
          skyUniforms.uSunIntensity.value = THREE.MathUtils.lerp(1.25, 0.0, k);
          sunLight.intensity = THREE.MathUtils.lerp(1.85, 0.35, k);
          hemiLight.intensity = THREE.MathUtils.lerp(0.84, 0.32, k);
        }
        nightFactor = t;
      } else if (hour >= 4.5 && hour < 7) {
        const k = (hour - 4.5) / 2.5;
        skyUniforms.uZenithColor.value.copy(_zenithNight).lerp(_zenithDay, k);
        skyUniforms.uMidColor.value.copy(_midNight).lerp(_midDay, k);
        skyUniforms.uHorizonColor.value.copy(_horNight).lerp(_horDay, k);
        _skyCur.copy(_fogNight).lerp(_fogDay, k);
        _sunCur.copy(_sunColorNight).lerp(_sunColorDay, k);
        _hemiCur.copy(_hemiSkyNight).lerp(_hemiSkyDay, k);
        skyUniforms.uSunIntensity.value = k * 0.85;
        sunLight.intensity = THREE.MathUtils.lerp(0.35, 1.5, k);
        hemiLight.intensity = THREE.MathUtils.lerp(0.32, 0.78, k);
        nightFactor = 1 - k;
      } else {
        skyUniforms.uZenithColor.value.copy(_zenithNight);
        skyUniforms.uMidColor.value.copy(_midNight);
        skyUniforms.uHorizonColor.value.copy(_horNight);
        skyUniforms.uSunIntensity.value = 0.0;
        _skyCur.copy(_fogNight);
        _sunCur.copy(_sunColorNight);
        _hemiCur.copy(_hemiSkyNight);
        sunLight.intensity = 0.34;
        hemiLight.intensity = 0.3;
        nightFactor = 1;
      }

      skyUniforms.uSunDir.value.copy(_sunDirVec);
      (scene.background as THREE.Color).copy(_skyCur);
      (scene.fog as THREE.FogExp2).color.copy(_skyCur);
      sunLight.color.copy(_sunCur);
      hemiLight.color.copy(_hemiCur);
      nightAccentLight1.intensity = nightFactor * 2.2;
      nightAccentLight2.intensity = nightFactor * 1.8;

      for (let i = 0; i < lampBulbs.length; i++) {
        lampBulbs[i].emissiveIntensity = 0.35 + nightFactor * 1.85;
      }
      for (let i = 0; i < lampHalos.length; i++) {
        lampHalos[i].opacity = 0.25 + nightFactor * 0.55;
      }
      for (let i = 0; i < neonMaterials.length; i++) {
        neonMaterials[i].emissiveIntensity = 0.42 + nightFactor * 1.08;
      }

      // Lightweight distance LOD for architectural micro-details (shutters, flower boxes, mailboxes, downspouts)
      if (!activeHouseDef) {
        archLodTimer += dt;
        if (archLodTimer >= 0.4) {
          archLodTimer = 0;
          const px = playerState.x;
          const pz = playerState.z;
          const lodDistSq = 75 * 75;
          for (let i = 0; i < archDetailGroups.length; i++) {
            const entry = archDetailGroups[i];
            const dx = px - entry.x;
            const dz = pz - entry.z;
            entry.group.visible = dx * dx + dz * dz < lodDistSq;
          }
        }
      }

      // Update Property Ring Colors only when ownership changes
      for (const prop of PROPERTIES) {
        const owned = Boolean(state.properties[prop.id]?.owned);
        if (lastPropertyOwned.get(prop.id) === owned) continue;
        lastPropertyOwned.set(prop.id, owned);
        const ring = propertyRings[prop.id];
        if (!ring) continue;
        (ring.material as THREE.MeshBasicMaterial).color.set(owned ? '#10b981' : prop.accentColor);
      }

      // Update House Exterior Signs & Rings only when status changes
      for (const h of HOUSES) {
        const owned = Boolean(h.isStarterHouse || state.houses?.[h.id]?.owned);
        const unlocked = isDistrictBusinessUnlocked(state, h.district);
        const status: 'owned' | 'available' | 'locked' = owned ? 'owned' : unlocked ? 'available' : 'locked';
        if (lastHouseStatus.get(h.id) === status) continue;
        lastHouseStatus.set(h.id, status);
        const rig = houseExteriorRigs[h.id];
        if (!rig) continue;
        updateHouseExteriorRigStatus(rig, status);
      }

      if (activeHouseDef) {
        (scene.background as THREE.Color).set('#0b1120');
        (scene.fog as THREE.FogExp2).density = 0.0;
        sunLight.intensity = 0.65;
        hemiLight.intensity = 0.95;
      } else {
        (scene.fog as THREE.FogExp2).density = 0.0021;
      }

      // Update Active Order Drop Beacon
      const firstOrder = state.orders[0];
      if (firstOrder) {
        orderBeacon.visible = true;
        orderBeacon.position.set(firstOrder.pickupX, 1.6, firstOrder.pickupZ);
        orderBeacon.rotation.y += dt * 1.4;
      } else {
        orderBeacon.visible = false;
      }

      // Update Suppliers (face player when close)
      for (const sup of supplierRigs) {
        const dist = Math.hypot(playerState.x - sup.x, playerState.z - sup.z);
        if (dist < 10) {
          sup.rig.group.rotation.y = Math.atan2(playerState.x - sup.x, playerState.z - sup.z);
        }
      }

      // Keep all District Gates permanently open; mutate status materials only on color change
      for (const g of districtGates) {
        const targetArm = Math.PI * 0.44;
        if (Math.abs(targetArm - g.rig.armGroup.rotation.z) > 0.002) {
          g.rig.armGroup.rotation.z = THREE.MathUtils.lerp(
            g.rig.armGroup.rotation.z,
            targetArm,
            Math.min(1, dt * 6)
          );
        }
        const bothOpen = _unlockedMap[g.def.districtA] && _unlockedMap[g.def.districtB];
        const ownerB = state.territoryControl[g.def.districtB]?.dominantFaction ?? 'neutral';
        const borderColor = bothOpen ? FACTIONS[ownerB].color : '#f59e0b';
        if (lastGateColor.get(g.def.id) !== borderColor) {
          lastGateColor.set(g.def.id, borderColor);
          g.rig.statusStripMat.color.set(borderColor);
          g.rig.statusStripMat.emissive.set(borderColor);
          g.rig.roadLineMat.color.set(borderColor);
        }
      }

      // Update Benzie Cartel NPCs (face player)
      for (const cn of cartelActors) {
        const dist = Math.hypot(playerState.x - cn.x, playerState.z - cn.z);
        if (dist < 12) {
          cn.rig.group.rotation.y = Math.atan2(playerState.x - cn.x, playerState.z - cn.z);
        }
      }

      // Build live vehicle snapshot for roundabout right-of-way (Vorfahrt) & safe spacing
      liveVehicles.length = 0;
      for (let i = 0; i < ambientCars.length; i++) {
        const ac = ambientCars[i];
        liveVehicles.push({ id: ac.id, x: ac.x, z: ac.z, yaw: ac.yaw, speed: ac.speed });
      }
      for (let i = 0; i < cartelPatrols.length; i++) {
        const cp = cartelPatrols[i];
        if (cp.isVehicle) {
          liveVehicles.push({ id: cp.id, x: cp.x, z: cp.z, yaw: cp.yaw, speed: 6.8 });
        }
      }
      for (let i = 0; i < policeUnits.length; i++) {
        const pu = policeUnits[i];
        if (pu.isCar) {
          liveVehicles.push({ id: pu.id, x: pu.x, z: pu.z, yaw: pu.yaw, speed: 7.4 });
        }
      }
      const worldVehicles = vehiclesRef?.current;
      if (worldVehicles) {
        for (let i = 0; i < worldVehicles.length; i++) {
          const wv = worldVehicles[i];
          liveVehicles.push({
            id: `player_veh_${wv.id}`,
            x: wv.x,
            z: wv.z,
            yaw: wv.yaw,
            speed: activeVeh && activeVeh.id === wv.id ? Math.abs(playerState.carSpeed) : 0,
          });
        }
      }

      // Update Benzie Cartel SUVs & Foot Guards (with roundabout yielding & center-island avoidance)
      for (const cp of cartelPatrols) {
        const wp = cp.waypoints[cp.wpIdx];
        const dx = wp.x - cp.x;
        const dz = wp.z - cp.z;
        const dist = Math.hypot(dx, dz);
        const reachDist = cp.isVehicle && wp.role === 'rb_circle' ? 1.85 : 2.15;
        if (dist < reachDist) {
          cp.wpIdx = (cp.wpIdx + 1) % cp.waypoints.length;
        }
        if (dist > 0.3) {
          let moveScale = 1.0;
          if (cp.isVehicle) {
            moveScale = evaluateTrafficYieldFactor(cp.id, cp.x, cp.z, cp.yaw, wp, cp.waitTimer, liveVehicles);
            if (!activeVeh && Math.hypot(playerState.x - cp.x, playerState.z - cp.z) < 5.0) {
              moveScale = 0;
            }
            cp.waitTimer = moveScale < 0.12 ? cp.waitTimer + dt : 0;
          }
          const spd = (cp.isVehicle ? 6.8 : 2.3) * moveScale;
          if (spd > 0.05) {
            const res = resolveCircleCollisions(
              cp.x + (dx / dist) * spd * dt,
              cp.z + (dz / dist) * spd * dt,
              cp.isVehicle ? 1.5 : 0.45,
              WORLD_HALF_SIZE - 2
            );
            cp.x = res.x;
            cp.z = res.z;
          }
          const targetYaw = Math.atan2(dx, dz);
          let yawDiff = targetYaw - cp.yaw;
          while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
          while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
          cp.yaw += yawDiff * Math.min(1, dt * (cp.isVehicle ? 8.5 : 10));
        }
        if (cp.isVehicle && cp.suvRig) {
          cp.suvRig.group.position.set(cp.x, 0, cp.z);
          cp.suvRig.group.rotation.y = cp.yaw;
          const wheelScale = cp.waitTimer > 0.05 ? 0 : 1;
          for (const w of cp.suvRig.wheels) {
            w.rotation.x += dt * 9 * wheelScale;
          }
        } else if (cp.guardRig) {
          cp.guardRig.group.position.set(cp.x, 0, cp.z);
          cp.guardRig.group.rotation.y = cp.yaw;
          cp.walkPhase += dt * 6;
          animateCharacterLimbs(cp.guardRig, 0.8, cp.walkPhase);
        }
      }

      // Update NPCs with Daily Schedule Steering
      for (const npc of npcActors) {
        const slot = getActiveScheduleSlot(npc.def, hour);
        const dx = slot.x - npc.x;
        const dz = slot.z - npc.z;
        const distToSlot = Math.hypot(dx, dz);
        const distToPlayer = Math.hypot(playerState.x - npc.x, playerState.z - npc.z);

        if (distToPlayer < 4.5) {
          // Pause and turn toward player for dealing
          npc.rig.group.rotation.y = Math.atan2(playerState.x - npc.x, playerState.z - npc.z);
          animateCharacterLimbs(npc.rig, 0, npc.walkPhase);
        } else if (distToSlot > 1.2) {
          const npcSpeed = 2.6;
          const stepX = (dx / distToSlot) * npcSpeed * dt;
          const stepZ = (dz / distToSlot) * npcSpeed * dt;
          const res = resolveCircleCollisions(npc.x + stepX, npc.z + stepZ, 0.45, WORLD_HALF_SIZE - 2);
          npc.x = res.x;
          npc.z = res.z;
          npc.yaw = Math.atan2(dx, dz);
          npc.rig.group.position.set(npc.x, 0, npc.z);
          npc.rig.group.rotation.y = npc.yaw;
          npc.walkPhase += dt * 7.5;
          animateCharacterLimbs(npc.rig, 0.85, npc.walkPhase);
        } else {
          animateCharacterLimbs(npc.rig, 0, npc.walkPhase);
        }
      }

      // Update Living-World Ambient Traffic Cars (yielding at roundabout entries + CCW lane following)
      for (let i = 0; i < ambientCars.length; i++) {
        const car = ambientCars[i];
        const wp = car.waypoints[car.wpIdx];
        const dx = wp.x - car.x;
        const dz = wp.z - car.z;
        const dist = Math.hypot(dx, dz);
        const reachDist = wp.role === 'rb_circle' ? 1.85 : 2.1;
        if (dist < reachDist) {
          car.wpIdx = (car.wpIdx + 1) % car.waypoints.length;
        }
        const playerDist = !activeVeh ? Math.hypot(playerState.x - car.x, playerState.z - car.z) : 99;
        const playerScale = playerDist < 5.2 ? 0.0 : playerDist < 8.8 ? 0.45 : 1.0;
        const yieldScale = evaluateTrafficYieldFactor(
          car.id,
          car.x,
          car.z,
          car.yaw,
          wp,
          car.waitTimer,
          liveVehicles
        );
        const moveScale = Math.min(playerScale, yieldScale);
        car.waitTimer = moveScale < 0.12 ? car.waitTimer + dt : 0;

        if (dist > 0.25 && moveScale > 0.02) {
          const step = car.speed * moveScale * dt;
          const res = resolveCircleCollisions(
            car.x + (dx / dist) * step,
            car.z + (dz / dist) * step,
            1.35,
            WORLD_HALF_SIZE - 2
          );
          car.x = res.x;
          car.z = res.z;
          const targetYaw = Math.atan2(dx, dz);
          let yawDiff = targetYaw - car.yaw;
          while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
          while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
          car.yaw += yawDiff * Math.min(1, dt * 9.5);
          for (let w = 0; w < car.rig.wheels.length; w++) {
            car.rig.wheels[w].rotation.x += dt * 10 * moveScale;
          }
        }
        car.rig.group.position.set(car.x, 0, car.z);
        car.rig.group.rotation.y = car.yaw;
      }

      // Gently rotate the 8 Apex Autohaus showroom display cars on pedestals
      for (let i = 0; i < dealershipBuild.showroomCars.length; i++) {
        const sc = dealershipBuild.showroomCars[i];
        sc.pivot.rotation.y = sc.baseYaw + elapsed * 0.32;
      }
      const beaconPulse = 0.5 + 0.35 * Math.sin(elapsed * 3.0);
      (dealershipBuild.doorBeacon.material as THREE.MeshBasicMaterial).opacity = beaconPulse;
      (dealershipBuild.counterBeacon.material as THREE.MeshBasicMaterial).opacity = beaconPulse;
      dealershipBuild.salespersonRig.group.position.y = 0.18 + Math.sin(elapsed * 2.1) * 0.02;

      // Update Living-World Strolling Pedestrians
      for (let i = 0; i < ambientPeds.length; i++) {
        const ped = ambientPeds[i];
        const target = ped.toP2 ? ped.p2 : ped.p1;
        const dx = target.x - ped.x;
        const dz = target.z - ped.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.2) {
          ped.toP2 = !ped.toP2;
        } else {
          const pedRb = resolveRoundaboutObstacleCollisions(
            ped.x + (dx / dist) * ped.speed * dt,
            ped.z + (dz / dist) * ped.speed * dt,
            0.4
          );
          const pedRes = resolveCircleCollisions(pedRb.x, pedRb.z, 0.4);
          ped.x = pedRes.x;
          ped.z = pedRes.z;
          ped.rig.group.position.set(ped.x, ped.y, ped.z);
          ped.rig.group.rotation.y = Math.atan2(dx, dz);
          ped.walkPhase += dt * 6.5;
          animateCharacterLimbs(ped.rig, 0.72, ped.walkPhase);
        }
      }

      // Update Floating Comic Clouds
      for (let i = 0; i < floatingClouds.length; i++) {
        const cl = floatingClouds[i];
        cl.group.position.x += cl.speed * dt;
        if (cl.group.position.x > 360) cl.group.position.x = -360;
        cl.group.position.y = cl.baseY + Math.sin(elapsed * 0.35 + cl.phase) * 1.4;
      }

      // Update Soaring Seagulls
      for (let i = 0; i < seagulls.length; i++) {
        const sg = seagulls[i];
        sg.angle += sg.speed * dt;
        const sx = sg.cx + Math.cos(sg.angle) * sg.r;
        const sz = sg.cz + Math.sin(sg.angle) * sg.r;
        sg.rig.group.position.set(sx, sg.y + Math.sin(elapsed * 1.4 + i) * 1.2, sz);
        sg.rig.group.rotation.y = -sg.angle;
        const flap = Math.sin(elapsed * sg.flapSpeed + i) * 0.55;
        sg.rig.leftWing.rotation.z = flap;
        sg.rig.rightWing.rotation.z = -flap;
      }

      // Update Animated Harbor Boats
      for (let i = 0; i < harborBoats.length; i++) {
        const hb = harborBoats[i];
        hb.pos += hb.dir * hb.speed * dt;
        if (hb.pos > hb.maxCoord) {
          hb.pos = hb.maxCoord;
          hb.dir = -1;
        } else if (hb.pos < hb.minCoord) {
          hb.pos = hb.minCoord;
          hb.dir = 1;
        }
        const bobY = -0.35 + Math.sin(elapsed * 1.8 + hb.phase) * 0.22;
        if (hb.axis === 'x') {
          hb.group.position.set(hb.pos, bobY, hb.fixedCoord);
          hb.group.rotation.y = hb.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        } else {
          hb.group.position.set(hb.fixedCoord, bobY, hb.pos);
          hb.group.rotation.y = hb.dir > 0 ? 0 : Math.PI;
        }
        hb.group.rotation.z = Math.sin(elapsed * 1.3 + hb.phase) * 0.04;
      }

      // Update Animated Roundabout Fountain Jets
      for (let i = 0; i < fountainJets.length; i++) {
        const fj = fountainJets[i];
        fj.group.rotation.y += dt * 0.9;
        for (let j = 0; j < fj.jets.length; j++) {
          const pulse = 0.8 + Math.sin(elapsed * 5.2 + j * 1.1) * 0.25;
          fj.jets[j].scale.set(1, pulse, 1);
        }
        const ringPulse = 0.85 + ((elapsed * 0.9 + i * 0.5) % 1) * 0.9;
        fj.ring.scale.set(ringPulse, ringPulse, 1);
      }

      // Update Police Patrol, Vision Cones, Suspicion & Pursuit AI
      if (spotNotifyCooldown > 0) spotNotifyCooldown -= dt;
      if (sirenTimer > 0) sirenTimer -= dt;

      const wanted = state.wantedStars;
      const flashOn = Math.floor(now / 160) % 2 === 0;
      const illegalCarriedCount = Object.entries(state.backpack).reduce(
        (sum, [id, qty]) => sum + (qty > 0 && ITEMS[id]?.category === 'product' ? qty : 0),
        0
      );
      const isNightCurfew = hour >= 22 || hour < 5;
      const inOwnedSafehouse = PROPERTIES.some(
        (p) =>
          state.properties[p.id]?.owned &&
          Math.hypot(playerState.x - p.doorPos.x, playerState.z - p.doorPos.z) < 4.0
      );

      // Check recent suspicious action pulse (street deal / supplier / order drop)
      const pulse = suspiciousPulseRef.current;
      const hasRecentCrimePulse = Boolean(pulse && now - pulse.at < 2600);

      let anyUnitSeesPlayer = false;
      let anyUnitSuspicious = false;
      let anyPoliceChasing = false;
      let anyPoliceInvestigating = false;
      let chasingCount = 0;

      // Pass 1: Vision cone + Line-of-Sight check per unit
      for (const unit of policeUnits) {
        const dxP = playerState.x - unit.x;
        const dzP = playerState.z - unit.z;
        const distPlayer = Math.hypot(dxP, dzP);
        const visionRange = unit.isCar ? 25 : 19;
        const visionCos = unit.isCar ? Math.cos(Math.PI * 0.22) : Math.cos(Math.PI * 0.24);

        let inSight = false;
        if (!activeHouseDef && distPlayer < visionRange && distPlayer > 0.01) {
          const fwdX = Math.sin(unit.yaw);
          const fwdZ = Math.cos(unit.yaw);
          const dot = (fwdX * dxP + fwdZ * dzP) / distPlayer;
          const inCone = dot >= visionCos || distPlayer < 4.2;
          if (inCone && hasLineOfSight(unit.x, unit.z, playerState.x, playerState.z)) {
            inSight = true;
          }
        }

        unit.hasLos = inSight;
        if (inSight) {
          anyUnitSeesPlayer = true;
          unit.lastKnownX = playerState.x;
          unit.lastKnownZ = playerState.z;

          if (hasRecentCrimePulse && pulse && spotNotifyCooldown <= 0) {
            suspicionLevel = 100;
            spotNotifyCooldown = 3.0;
            suspiciousPulseRef.current = null;
            callbacksRef.current.onPoliceSpotted(pulse.severity, pulse.label);
          } else if (wanted > 0) {
            unit.mode = 'chase';
            unit.searchTimer = 9 + wanted * 2;
          } else if (!inOwnedSafehouse && (illegalCarriedCount > 0 || (isNightCurfew && isSprinting))) {
            anyUnitSuspicious = true;
            const distFactor = Math.max(0.4, 1.3 - distPlayer / visionRange);
            const rate = (isSprinting ? 48 : 26) * distFactor + Math.min(18, illegalCarriedCount * 3);
            suspicionLevel = Math.min(100, suspicionLevel + rate * dt);
            unit.mode = 'investigate';
            unit.searchTimer = 5.5;

            if (suspicionLevel >= 100 && spotNotifyCooldown <= 0) {
              spotNotifyCooldown = 3.5;
              callbacksRef.current.onPoliceSpotted(
                26,
                illegalCarriedCount > 0
                  ? 'Streife hat Schmuggelware erkannt — Verfolgung gestartet!'
                  : 'Verdächtiges Verhalten bei Nacht — Streife verfolgt dich!'
              );
            }
          }
        }
      }

      if (!anyUnitSuspicious && !hasRecentCrimePulse) {
        suspicionLevel = Math.max(0, suspicionLevel - 28 * dt);
      }

      // Pass 2: Radio dispatch & pursuit movement
      for (const unit of policeUnits) {
        const distPlayer = Math.hypot(playerState.x - unit.x, playerState.z - unit.z);
        const dispatchRange = wanted > 0 ? 28 + wanted * 13 : 0;

        if (wanted > 0) {
          if (unit.hasLos || (anyUnitSeesPlayer && distPlayer < dispatchRange)) {
            unit.mode = 'chase';
            unit.lastKnownX = playerState.x;
            unit.lastKnownZ = playerState.z;
            unit.searchTimer = 9 + wanted * 2;
          } else if (unit.mode === 'chase') {
            unit.searchTimer -= dt;
            if (unit.searchTimer <= 0) {
              unit.mode = 'investigate';
              unit.searchTimer = 4.0;
            }
          }
        } else if (unit.mode === 'chase') {
          unit.mode = 'patrol';
          unit.searchTimer = 0;
        }

        if (unit.mode === 'investigate' && !unit.hasLos) {
          unit.searchTimer -= dt;
          if (unit.searchTimer <= 0) {
            unit.mode = 'patrol';
          }
        }

        unit.chasing = unit.mode === 'chase';
        if (unit.mode === 'chase') {
          anyPoliceChasing = true;
          chasingCount += 1;
        } else if (unit.mode === 'investigate') {
          anyPoliceInvestigating = true;
        }

        const targetWp = unit.waypoints[unit.wpIdx];
        let targetX = targetWp.x;
        let targetZ = targetWp.z;
        if (unit.mode === 'chase' || unit.mode === 'investigate') {
          targetX = unit.lastKnownX;
          targetZ = unit.lastKnownZ;
        }

        const dx = targetX - unit.x;
        const dz = targetZ - unit.z;
        const distTarget = Math.hypot(dx, dz);
        const reachDist = unit.isCar && targetWp.role === 'rb_circle' ? 1.85 : 2.15;

        if (unit.mode === 'patrol' && distTarget < reachDist) {
          unit.wpIdx = (unit.wpIdx + 1) % unit.waypoints.length;
        } else if (unit.mode !== 'patrol' && distTarget < 1.6 && !unit.hasLos) {
          // Look around at last known position before search timer expires
          unit.yaw += dt * 1.8;
        }

        if (distTarget > 0.35) {
          let moveScale = 1.0;
          let dirX = dx / distTarget;
          let dirZ = dz / distTarget;

          if (unit.isCar) {
            if (unit.mode === 'patrol') {
              moveScale = evaluateTrafficYieldFactor(
                unit.id,
                unit.x,
                unit.z,
                unit.yaw,
                targetWp,
                unit.waitTimer,
                liveVehicles
              );
              unit.waitTimer = moveScale < 0.12 ? unit.waitTimer + dt : 0;
            } else {
              unit.waitTimer = 0;
              const steered = steerAroundRoundaboutIslands(unit.x, unit.z, targetX, targetZ, 1.45);
              dirX = steered.dirX;
              dirZ = steered.dirZ;
            }
          }

          const baseSpd = unit.isCar
            ? unit.mode === 'chase'
              ? 11.4 + wanted * 0.4
              : unit.mode === 'investigate'
                ? 8.5
                : 7.4
            : unit.mode === 'chase'
              ? 7.6 + wanted * 0.35
              : unit.mode === 'investigate'
                ? 4.6
                : 2.8;
          const spd = baseSpd * moveScale;
          if (spd > 0.05) {
            const res = resolveCircleCollisions(
              unit.x + dirX * spd * dt,
              unit.z + dirZ * spd * dt,
              unit.isCar ? 1.45 : 0.5,
              WORLD_HALF_SIZE - 2
            );
            unit.x = res.x;
            unit.z = res.z;
          }
          const targetYaw = Math.atan2(dirX, dirZ);
          let yawDiff = targetYaw - unit.yaw;
          while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
          while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
          unit.yaw += yawDiff * Math.min(1, dt * (unit.isCar ? 9.0 : 12.0));
        }

        // Visual feedback on Police Car / Officer + Vision Cone color
        const coneColor =
          unit.mode === 'chase' ? '#ef4444' : unit.mode === 'investigate' ? '#f59e0b' : '#38bdf8';
        const coneOpacity =
          unit.mode === 'chase' ? 0.28 : unit.mode === 'investigate' ? 0.22 : 0.12;

        if (unit.isCar && unit.carRig) {
          unit.carRig.group.position.set(unit.x, 0, unit.z);
          unit.carRig.group.rotation.y = unit.yaw;
          for (const w of unit.carRig.wheels) {
            w.rotation.x += dt * (unit.mode === 'chase' ? 16 : 9);
          }
          const redMat = unit.carRig.redBeacon.material as THREE.MeshStandardMaterial;
          const blueMat = unit.carRig.blueBeacon.material as THREE.MeshStandardMaterial;
          if (unit.mode === 'chase' || unit.mode === 'investigate' || nightFactor > 0.4) {
            redMat.emissiveIntensity = flashOn ? 2.6 : 0.25;
            blueMat.emissiveIntensity = flashOn ? 0.25 : 2.6;
          } else {
            redMat.emissiveIntensity = 0.2;
            blueMat.emissiveIntensity = 0.2;
          }
          const coneMat = unit.carRig.visionCone.material as THREE.MeshBasicMaterial;
          coneMat.color.set(coneColor);
          coneMat.opacity = coneOpacity;
        } else if (unit.footRig) {
          unit.footRig.group.position.set(unit.x, 0, unit.z);
          unit.footRig.group.rotation.y = unit.yaw;
          unit.walkPhase += dt * (unit.mode === 'chase' ? 12.5 : unit.mode === 'investigate' ? 8.5 : 6.2);
          animateCharacterLimbs(
            unit.footRig,
            unit.mode === 'chase' ? 1.25 : unit.mode === 'investigate' ? 1.0 : 0.8,
            unit.walkPhase
          );
          const ringMat = unit.footRig.markerRing.material as THREE.MeshBasicMaterial;
          ringMat.color.set(coneColor);
          ringMat.opacity = unit.mode === 'patrol' ? 0 : 0.85;
          if (unit.footRig.visionCone) {
            const coneMat = unit.footRig.visionCone.material as THREE.MeshBasicMaterial;
            coneMat.color.set(coneColor);
            coneMat.opacity = coneOpacity;
          }
        }

        // Check Arrest! (Safe while inside any house)
        if (!activeHouseDef && wanted > 0 && arrestCooldown <= 0 && !modalOpenRef.current) {
          const arrestRadius = unit.isCar ? 2.9 : 1.95;
          if (distPlayer < arrestRadius) {
            arrestCooldown = 4.0;
            suspicionLevel = 0;
            wasWanted = false;
            for (const u of policeUnits) {
              u.mode = 'patrol';
              u.chasing = false;
            }
            if (document.pointerLockElement === renderer.domElement) {
              document.exitPointerLock();
            }
            callbacksRef.current.onArrest();
            break;
          }
        }
      }

      // Siren pulse sound when actively pursued
      if (anyPoliceChasing && sirenTimer <= 0 && !modalOpenRef.current) {
        sirenTimer = 2.6;
        soundEngine.playSirenPulse();
      }

      // Heat Decay when out of police Line-of-Sight (faster near owned safehouse or controlled territory)
      const currentDistrict = getDistrictAt(playerState.x, playerState.z);
      const controlsCurrentDistrict =
        state.territoryControl[currentDistrict]?.dominantFaction === 'player';
      if (state.heat > 0 && !anyUnitSeesPlayer) {
        const scannerBonus = (state.upgrades['scanner'] ?? 0) * 2.5;
        const safehouseBonus = inOwnedSafehouse ? 6.0 : 0;
        const territoryBonus = controlsCurrentDistrict ? 1.4 : 0;
        const decay = (2.8 + scannerBonus + safehouseBonus + territoryBonus) * dt;
        callbacksRef.current.onHeatDecay(Math.max(0, state.heat - decay));
      }

      // Detect pursuit escape reward
      if (wasWanted && wanted === 0 && state.heat <= 1) {
        wasWanted = false;
        callbacksRef.current.onPursuitEscaped();
      } else if (wanted > 0) {
        wasWanted = true;
      }

      // Proximity Interaction Detection (Indoor House vs Outdoor City)
      let best: InteractionTarget | null = null;
      let bestDist = activeHouseDef ? 2.8 : 4.6;

      if (activeHouseDef) {
        if (currentHouseFloor === 0) {
          const dExit = Math.hypot(
            playerState.x - activeHouseDef.exitDoorLocal.x,
            playerState.z - activeHouseDef.exitDoorLocal.z
          );
          if (dExit < bestDist) {
            bestDist = dExit;
            best = {
              kind: 'house_exit',
              id: activeHouseDef.id,
              label: 'Haus verlassen',
              sublabel: 'Zurück in die Stadt',
              x: activeHouseDef.exitDoorLocal.x,
              z: activeHouseDef.exitDoorLocal.z,
              distance: dExit,
            };
          }
        }
        if (!activeHouseSession?.isPreviewOnly) {
          const items = activeHouseFurnitureRef?.current ?? [];
          for (const it of items) {
            if (it.floor !== currentHouseFloor) continue;
            const def = FURNITURE_CATALOG[it.itemId];
            if (!def || (!def.isPot && !def.isMixer)) continue;
            const d = Math.hypot(playerState.x - it.x, playerState.z - it.z);
            if (d < bestDist) {
              bestDist = d;
              if (def.isPot) {
                const status = it.plant ? computePlantGrowthStatus(it.plant, Date.now()) : null;
                best = {
                  kind: 'house_pot',
                  id: it.instanceId,
                  label: status?.seedCfg?.plantName ?? def.name,
                  sublabel: status
                    ? status.ready
                      ? 'Ausgewachsen – Ernte bereit [E]'
                      : `${status.pct}% · ${status.stageLabel} · ${status.remainingText}`
                    : it.soilItemId
                      ? 'Samen einpflanzen [E]'
                      : 'Erde einfüllen [E]',
                  x: it.x,
                  z: it.z,
                  distance: d,
                };
              } else if (def.isMixer) {
                best = {
                  kind: 'house_mixer',
                  id: it.instanceId,
                  label: def.name,
                  sublabel: 'Sorten & Zusätze mischen [E]',
                  x: it.x,
                  z: it.z,
                  distance: d,
                };
              }
            }
          }
        }
      } else {
        for (const cn of cartelActors) {
          const d = Math.hypot(playerState.x - cn.x, playerState.z - cn.z);
          if (d < bestDist) {
            bestDist = d;
            best = {
              kind: 'cartel_npc',
              id: cn.def.id,
              label: cn.def.name,
              sublabel: cn.def.role,
              x: cn.x,
              z: cn.z,
              distance: d,
            };
          }
        }

        for (const npc of npcActors) {
          const d = Math.hypot(playerState.x - npc.x, playerState.z - npc.z);
          if (d < bestDist) {
            bestDist = d;
            best = {
              kind: 'npc',
              id: npc.def.id,
              label: `${npc.def.name} (${npc.def.role})`,
              sublabel: 'Straßendeal verhandeln',
              x: npc.x,
              z: npc.z,
              distance: d,
            };
          }
        }

        for (const sup of SUPPLIERS) {
          const d = Math.hypot(playerState.x - sup.pos.x, playerState.z - sup.pos.z);
          if (d < bestDist) {
            bestDist = d;
            best = {
              kind: 'supplier',
              id: sup.id,
              label: sup.name,
              sublabel: `${sup.alias} · Rohstoffe kaufen`,
              x: sup.pos.x,
              z: sup.pos.z,
              distance: d,
            };
          }
        }

        for (const prop of PROPERTIES) {
          const d = Math.hypot(playerState.x - prop.doorPos.x, playerState.z - prop.doorPos.z);
          if (d < bestDist) {
            bestDist = d;
            const owned = state.properties[prop.id]?.owned;
            best = {
              kind: 'property',
              id: prop.id,
              label: prop.name,
              sublabel: owned ? 'Werkbank, Lager & Verwaltung öffnen' : `Geschäft kaufen ($${prop.price.toLocaleString('de-DE')})`,
              x: prop.doorPos.x,
              z: prop.doorPos.z,
              distance: d,
            };
          }
        }

        for (const h of HOUSES) {
          const dDoor = Math.hypot(playerState.x - h.doorPos.x, playerState.z - h.doorPos.z);
          const dSign = h.isStarterHouse
            ? Infinity
            : Math.hypot(playerState.x - h.signPos.x, playerState.z - h.signPos.z);
          const d = Math.min(dDoor, dSign);
          if (d < bestDist) {
            bestDist = d;
            const owned = Boolean(h.isStarterHouse || state.houses?.[h.id]?.owned);
            const unlocked = isDistrictBusinessUnlocked(state, h.district);
            best = {
              kind: 'house',
              id: h.id,
              label: h.isStarterHouse ? `${h.name} (Dein Zuhause)` : h.name,
              sublabel: h.isStarterHouse
                ? 'Dein Haus · Direkt betreten & einrichten'
                : owned
                  ? 'Mein Haus · Betreten & Einrichten'
                  : unlocked
                    ? `Zu verkaufen ($${h.price.toLocaleString('de-DE')}) · 3D-Vorschau`
                    : `Haus-Vorschau & Kauf-Info ($${h.price.toLocaleString('de-DE')})`,
              x: h.doorPos.x,
              z: h.doorPos.z,
              distance: d,
            };
          }
        }

        for (const shop of WORLD_SHOPS) {
          const d = Math.hypot(playerState.x - shop.doorPos.x, playerState.z - shop.doorPos.z);
          if (d < bestDist) {
            bestDist = d;
            best = {
              kind: 'shop',
              id: shop.id,
              label: shop.name,
              sublabel: `Fachgeschäft betreten · Verkäufer: ${shop.vendorName} [E]`,
              x: shop.doorPos.x,
              z: shop.doorPos.z,
              distance: d,
            };
          }
        }

        // Apex Autohaus (interaction at both front entrance beacon & NPC salesperson counter)
        {
          const dDoor = Math.hypot(
            playerState.x - DEALERSHIP_CONFIG.doorPos.x,
            playerState.z - DEALERSHIP_CONFIG.doorPos.z
          );
          const dSeller = Math.hypot(
            playerState.x - DEALERSHIP_CONFIG.salespersonPos.x,
            playerState.z - (DEALERSHIP_CONFIG.salespersonPos.z + 2.4)
          );
          const dDealership = Math.min(dDoor, dSeller);
          if (dDealership < bestDist + 0.8) {
            bestDist = dDealership;
            best = {
              kind: 'dealership',
              id: DEALERSHIP_CONFIG.id,
              label: DEALERSHIP_CONFIG.name,
              sublabel: `Autohaus öffnen · Verkäufer: ${DEALERSHIP_CONFIG.salespersonName} [E]`,
              x: DEALERSHIP_CONFIG.salespersonPos.x,
              z: DEALERSHIP_CONFIG.salespersonPos.z,
              distance: dDealership,
            };
          }
        }

        for (const atm of ATM_POINTS) {
          const d = Math.hypot(playerState.x - atm.x, playerState.z - atm.z);
          if (d < bestDist) {
            bestDist = d;
            best = {
              kind: 'atm',
              id: atm.id,
              label: atm.name,
              sublabel: 'Bargeld einzahlen oder abheben',
              x: atm.x,
              z: atm.z,
              distance: d,
            };
          }
        }

        for (const ord of state.orders) {
          const d = Math.hypot(playerState.x - ord.pickupX, playerState.z - ord.pickupZ);
          if (d < bestDist) {
            bestDist = d;
            best = {
              kind: 'order_drop',
              id: ord.id,
              label: `Lieferung für ${ord.npcName}`,
              sublabel: `${ord.quantity}x übergeben (+$${ord.offerTotal})`,
              x: ord.pickupX,
              z: ord.pickupZ,
              distance: d,
            };
          }
        }
      }

      currentNearest = best;

      // Sync Multiplayer Remote Players & Driveable Vehicles in 3D
      const remoteList = remotePlayersRef?.current ?? [];
      const activeRemoteIds = new Set<string>();
      let bestRemotePlayer: RemotePlayerPresence | null = null;
      let bestRemoteDist = 4.5;

      for (const rp of remoteList) {
        if (currentUserId && rp.userId === currentUserId) continue;
        activeRemoteIds.add(rp.userId);

        let entry = remoteRigMap.get(rp.userId);
        if (!entry) {
          const rig = createCharacterRig({
            shirtColor: rp.avatarColor || '#10b981',
            pantsColor: '#18181b',
            hairColor: '#09090b',
            hasBackpack: true,
            hatColor: rp.role === 'besitzer' ? '#f59e0b' : '#27272a',
            contactShadowTex: textures.contactShadow,
          });
          const sprite = createNameplateSprite(rp.displayName, rp.avatarColor || '#10b981');
          rig.group.add(sprite);
          rig.group.position.set(rp.x, rp.y, rp.z);
          scene.add(rig.group);
          entry = { rig, x: rp.x, y: rp.y, z: rp.z, yaw: rp.yaw, walkPhase: 0 };
          remoteRigMap.set(rp.userId, entry);
        }

        const sameHouseInstance = Boolean(
          activeHouseSession &&
            rp.houseSession &&
            rp.houseSession.houseId === activeHouseSession.houseId &&
            rp.houseSession.ownerUserId === activeHouseSession.ownerUserId
        );
        const visibleInCurrentSpace = activeHouseSession
          ? sameHouseInstance
          : !rp.houseSession && !rp.vehicleId;

        entry.rig.group.visible = visibleInCurrentSpace;
        entry.x = THREE.MathUtils.lerp(entry.x, rp.x, Math.min(1, dt * 12));
        entry.y = THREE.MathUtils.lerp(entry.y, rp.y, Math.min(1, dt * 12));
        entry.z = THREE.MathUtils.lerp(entry.z, rp.z, Math.min(1, dt * 12));
        entry.rig.group.position.set(entry.x, entry.y, entry.z);
        entry.rig.group.rotation.y = rp.yaw + Math.PI;
        if (rp.moving) {
          entry.walkPhase += dt * 10;
          animateCharacterLimbs(entry.rig, 1.0, entry.walkPhase);
        } else {
          animateCharacterLimbs(entry.rig, 0, entry.walkPhase);
        }

        const d = Math.hypot(playerState.x - rp.x, playerState.z - rp.z);
        if (visibleInCurrentSpace && d < bestRemoteDist && !rp.vehicleId) {
          bestRemoteDist = d;
          bestRemotePlayer = rp;
        }
      }
      for (const [uid, entry] of remoteRigMap.entries()) {
        if (!activeRemoteIds.has(uid)) {
          scene.remove(entry.rig.group);
          remoteRigMap.delete(uid);
        }
      }
      currentNearestPlayer = bestRemotePlayer;

      const sharedVehicles = vehiclesRef?.current ?? [];
      const activeVehIds = new Set<string>();
      let bestVeh: WorldVehicleState | null = null;
      let bestVehDist = 4.6;

      for (const veh of sharedVehicles) {
        activeVehIds.add(veh.id);
        let entry = vehicleRigMap.get(veh.id);
        const viewerId = currentUserId || 'local';
        const hasAccess = isVehicleAccessAllowed(veh, viewerId, Date.now());
        if (!entry || entry.model !== veh.model) {
          if (entry) cityWorldGroup.remove(entry.rig.group);
          const rig = createDetailedVehicleRig(
            veh.model,
            veh.color,
            `${veh.name} (${veh.plate || veh.ownerName})`,
            textures.contactShadow,
            {
              showNameplate: true,
              accentColor: hasAccess ? '#22c55e' : '#ef4444',
              plateText: veh.plate,
            }
          );
          rig.spawnScale = 0.08;
          rig.group.scale.setScalar(0.08);
          rig.group.position.set(veh.x, 0, veh.z);
          rig.group.rotation.y = veh.yaw;
          cityWorldGroup.add(rig.group);
          entry = { rig, x: veh.x, z: veh.z, yaw: veh.yaw, color: veh.color, model: veh.model };
          vehicleRigMap.set(veh.id, entry);
        }

        // Smooth pop-in spawn animation
        if (entry.rig.spawnScale < 1) {
          entry.rig.spawnScale = Math.min(1, entry.rig.spawnScale + dt * 4.5);
          const ease = 1 - Math.pow(1 - entry.rig.spawnScale, 3);
          entry.rig.group.scale.setScalar(ease);
        }

        // Instant repaint synchronization
        if (entry.color !== veh.color) {
          entry.color = veh.color;
          for (const mat of entry.rig.paintMaterials) {
            mat.color.set(veh.color);
          }
        }

        if (activeVeh && activeVeh.id === veh.id) {
          entry.x = veh.x;
          entry.z = veh.z;
          entry.yaw = veh.yaw;
        } else {
          entry.x = THREE.MathUtils.lerp(entry.x, veh.x, Math.min(1, dt * 12));
          entry.z = THREE.MathUtils.lerp(entry.z, veh.z, Math.min(1, dt * 12));
          entry.yaw = veh.yaw;
        }
        entry.rig.group.position.set(entry.x, 0, entry.z);
        entry.rig.group.rotation.y = entry.yaw;

        const d = Math.hypot(playerState.x - veh.x, playerState.z - veh.z);
        if (!activeHouseDef && d < bestVehDist) {
          bestVehDist = d;
          bestVeh = veh;
        }
      }
      for (const [vid, entry] of vehicleRigMap.entries()) {
        if (!activeVehIds.has(vid)) {
          cityWorldGroup.remove(entry.rig.group);
          vehicleRigMap.delete(vid);
        }
      }
      currentNearestVehicle = bestVeh;

      // Throttle React HUD + Network Position Emission (~10Hz) so React never bottlenecks 60fps WebGL
      hudEmitTimer += dt;
      if (hudEmitTimer >= 0.1) {
        hudEmitTimer = 0;

        callbacksRef.current.onPlayerMoveEmit?.({
          x: playerState.x,
          y: playerState.y,
          z: playerState.z,
          yaw: playerState.yaw,
          stamina: state.stamina,
          moving: movingRatio > 0.05,
        });
        if (activeVeh) {
          callbacksRef.current.onVehicleMoveEmit?.({
            vehicleId: activeVeh.id,
            x: activeVeh.x,
            z: activeVeh.z,
            yaw: activeVeh.yaw,
          });
        }
        callbacksRef.current.onNearestMultiplayerChange?.({
          nearestVehicle: bestVeh,
          nearestPlayer: bestRemotePlayer,
        });

        const minimapEntities: MinimapEntity[] = [
          ...npcActors.map((n) => ({
            x: n.x,
            z: n.z,
            type: 'npc' as const,
            label: n.def.name,
          })),
          ...remoteList
            .filter((rp) => !currentUserId || rp.userId !== currentUserId)
            .map((rp) => ({
              x: rp.x,
              z: rp.z,
              type: 'player_other' as const,
              label: rp.displayName,
            })),
          ...sharedVehicles.map((v) => ({
            x: v.x,
            z: v.z,
            type: 'vehicle' as const,
            label: v.name,
          })),
          ...cartelActors.map((cn) => ({
            x: cn.x,
            z: cn.z,
            type: 'cartel' as const,
            label: cn.def.name,
          })),
          ...cartelPatrols.map((cp) => ({
            x: cp.x,
            z: cp.z,
            type: 'cartel' as const,
          })),
          ...policeUnits.map((p) => ({
            x: p.x,
            z: p.z,
            type: 'police' as const,
            chasing: p.mode === 'chase',
            investigating: p.mode === 'investigate',
            yaw: p.yaw,
          })),
          ...SUPPLIERS.map((s) => ({
            x: s.pos.x,
            z: s.pos.z,
            type: 'supplier' as const,
            label: s.name,
          })),
          ...PROPERTIES.map((p) => ({
            x: p.doorPos.x,
            z: p.doorPos.z,
            type: 'property' as const,
            label: p.name,
            owned: Boolean(state.properties[p.id]?.owned),
          })),
          ...HOUSES.map((h) => ({
            x: h.doorPos.x,
            z: h.doorPos.z,
            type: 'house' as const,
            label: h.isStarterHouse ? 'Dein Zuhause' : h.name,
            owned: Boolean(h.isStarterHouse || state.houses?.[h.id]?.owned),
            houseUnlocked: isDistrictBusinessUnlocked(state, h.district),
          })),
          ...state.orders.map((o) => ({
            x: o.pickupX,
            z: o.pickupZ,
            type: 'order' as const,
            label: o.npcName,
          })),
          ...ATM_POINTS.map((a) => ({
            x: a.x,
            z: a.z,
            type: 'atm' as const,
          })),
          {
            x: DEALERSHIP_CONFIG.center.x,
            z: DEALERSHIP_CONFIG.doorPos.z,
            type: 'dealership' as const,
            label: DEALERSHIP_CONFIG.name,
          },
        ];

        const policeState: RuntimeHudSnapshot['policeState'] = anyPoliceChasing
          ? 'chase'
          : anyPoliceInvestigating
            ? 'investigate'
            : 'patrol';

        const worldPlayerX = activeHouseDef ? activeHouseDef.doorPos.x : playerState.x;
        const worldPlayerZ = activeHouseDef ? activeHouseDef.doorPos.z : playerState.z;

        // Project overhead proximity growth overlay above nearest pot inside house
        let nearbyPotOverlay: NearbyPotOverlay | null = null;
        if (activeHouseDef && !activeHouseSession?.isPreviewOnly) {
          const items = activeHouseFurnitureRef?.current ?? [];
          let closestPot: PlacedFurnitureItem | null = null;
          let closestPotDist = 4.2;
          for (const it of items) {
            if (it.floor !== currentHouseFloor) continue;
            const def = FURNITURE_CATALOG[it.itemId];
            if (!def?.isPot) continue;
            const d = Math.hypot(playerState.x - it.x, playerState.z - it.z);
            if (d < closestPotDist) {
              closestPotDist = d;
              closestPot = it;
            }
          }
          if (closestPot) {
            const pDef = FURNITURE_CATALOG[closestPot.itemId];
            const anchorY = closestPot.y + (closestPot.plant ? 1.55 : 0.95);
            _potProjVec.set(closestPot.x, anchorY, closestPot.z);
            _potProjVec.project(camera);
            if (_potProjVec.z >= -1 && _potProjVec.z <= 1) {
              const rectW = renderer.domElement.clientWidth || window.innerWidth;
              const rectH = renderer.domElement.clientHeight || window.innerHeight;
              const sx = ((_potProjVec.x + 1) * 0.5) * rectW;
              const sy = ((-_potProjVec.y + 1) * 0.5) * rectH;
              if (sx >= 24 && sx <= rectW - 24 && sy >= 24 && sy <= rectH - 24) {
                const st = closestPot.plant
                  ? computePlantGrowthStatus(closestPot.plant, Date.now())
                  : null;
                const isHouseOwner = Boolean(
                  !activeHouseSession?.isPreviewOnly &&
                    (activeHouseSession?.ownerUserId === 'solo' ||
                      (Boolean(currentUserId) && activeHouseSession?.ownerUserId === currentUserId))
                );
                nearbyPotOverlay = {
                  instanceId: closestPot.instanceId,
                  potName: pDef?.name ?? 'Blumentopf',
                  screenX: Math.round(sx),
                  screenY: Math.round(sy),
                  hasSoil: Boolean(closestPot.soilItemId),
                  soilName: closestPot.soilItemId
                    ? ITEMS[closestPot.soilItemId]?.name ?? 'Erde'
                    : undefined,
                  hasPlant: Boolean(closestPot.plant),
                  plantName: st?.seedCfg?.plantName,
                  fruitName: st?.seedCfg?.fruitName,
                  yieldQty: closestPot.plant?.yieldQty ?? 0,
                  pct: st?.pct ?? 0,
                  stageLabel: st?.stageLabel ?? '',
                  remainingSec: st?.remainingSec ?? 0,
                  remainingText: st?.remainingText ?? '',
                  ready: st?.ready ?? false,
                  isOwner: isHouseOwner,
                  growDurationSec: st?.growDurationSec ?? 0,
                };
              }
            }
          }
        }

        callbacksRef.current.onHudUpdate({
          playerX: worldPlayerX,
          playerZ: worldPlayerZ,
          playerYaw: playerState.yaw,
          district: activeHouseDef ? activeHouseDef.district : getDistrictAt(playerState.x, playerState.z),
          pointerLocked,
          cameraMode: playerState.cameraMode,
          nearestInteraction: best,
          policeAlerted: anyPoliceChasing,
          policeState,
          spottedByPolice: anyUnitSeesPlayer,
          suspicionLevel: Math.round(suspicionLevel),
          chasingCount,
          minimapEntities,
          fps: measuredFps,
          houseFloor: activeHouseDef ? currentHouseFloor : undefined,
          houseRoom: activeHouseDef ? currentHouseRoom : undefined,
          nearbyPotOverlay,
        });
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      renderer.domElement.removeEventListener('mousedown', onMouseDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      if (document.pointerLockElement === renderer.domElement) {
        document.exitPointerLock();
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [gameStateRef, teleportTargetRef]);

  return <div ref={mountRef} data-testid="game-world-canvas" className="h-full w-full touch-none select-none cursor-crosshair" />;
};
