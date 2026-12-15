import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ALL_BUILDINGS,
  ATM_POINTS,
  CARTEL_PATROL_ROUTES,
  DISTRICT_GATES,
  POLICE_PATROL_ROUTES,
  ROADS,
  SHIPPING_CONTAINERS,
  hasLineOfSight,
  resolveCircleCollisions,
  resolvePlayerMovement,
} from './cityLayout';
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
import { getActiveScheduleSlot } from './gameLogic';
import { createHarborWaterMaterial, createProceduralTextures, createSkyDomeMaterial } from './materials';
import {
  CartelSuvRig,
  CharacterRig,
  DistrictGateRig,
  DriveableVehicleRig,
  PoliceCarRig,
  TrafficLightRig,
  createAtmTerminal,
  createBuildingGroup,
  createBusStop,
  createCartelSuvRig,
  createCharacterRig,
  createCityPark,
  createDistrictGate,
  createDiverseTrees,
  createDriveableVehicleRig,
  createFireHydrant,
  createManhole,
  createMountainRing,
  createNameplateSprite,
  createParkedSedan,
  createPoliceCarRig,
  createPowerBox,
  createPowerLines,
  createRoundabout,
  createShippingContainer,
  createStreetBench,
  createStreetLamp,
  createTrafficLight,
  createTrafficSign,
  createTrashCan,
  createTreeInstances,
  createUtilityPole,
  createWaterTower,
} from './models';
import type { RemotePlayerPresence, WorldVehicleState } from './multiplayerTypes';
import { DistrictId, GameState, InteractionTarget, MinimapEntity, RuntimeHudSnapshot } from './types';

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
  onVehicleMoveEmit?: (payload: { vehicleId: string; x: number; z: number; yaw: number }) => void;
  onTradeWithPlayer?: (player: RemotePlayerPresence) => void;
  onNearestMultiplayerChange?: (info: {
    nearestVehicle: WorldVehicleState | null;
    nearestPlayer: RemotePlayerPresence | null;
  }) => void;
}

// Pre-allocated math helpers outside the render loop (zero GC)
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _sunDirVec = new THREE.Vector3();
const _zenithDay = new THREE.Color('#1d4ed8');
const _zenithSunset = new THREE.Color('#3b285c');
const _zenithNight = new THREE.Color('#050814');
const _midDay = new THREE.Color('#60a5fa');
const _midSunset = new THREE.Color('#c85a6f');
const _midNight = new THREE.Color('#0f172a');
const _horDay = new THREE.Color('#bae6fd');
const _horSunset = new THREE.Color('#fb923c');
const _horNight = new THREE.Color('#1e293b');
const _fogDay = new THREE.Color('#93c5fd');
const _fogSunset = new THREE.Color('#d97757');
const _fogNight = new THREE.Color('#090d16');
const _skyCur = new THREE.Color();
const _sunColorDay = new THREE.Color('#fffbeb');
const _sunColorSunset = new THREE.Color('#ffb347');
const _sunColorNight = new THREE.Color('#60a5fa');
const _sunCur = new THREE.Color();
const _hemiSkyDay = new THREE.Color('#bae6fd');
const _hemiSkySunset = new THREE.Color('#a78bfa');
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
  onVehicleMoveEmit,
  onTradeWithPlayer,
  onNearestMultiplayerChange,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const modalOpenRef = useRef(isModalOpen);
  modalOpenRef.current = isModalOpen;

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
    onVehicleMoveEmit,
    onTradeWithPlayer,
    onNearestMultiplayerChange,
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
    onVehicleMoveEmit,
    onTradeWithPlayer,
    onNearestMultiplayerChange,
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
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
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
      0.15,
      920
    );

    // 2. Studio Environment Map via RoomEnvironment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // 3. Textures, Sky Dome & Harbor Water
    const textures = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());
    const { material: waterMat, uniforms: waterUniforms } = createHarborWaterMaterial();
    const { material: skyDomeMat, uniforms: skyUniforms } = createSkyDomeMaterial();
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(760, 32, 20), skyDomeMat);
    scene.add(skyDome);

    // Distant Pacific Northwest Mountain Ring
    scene.add(createMountainRing());

    // 4. Lighting Rig (Golden-hour sunset sun + violet twilight Hemisphere + night accents)
    const hemiLight = new THREE.HemisphereLight('#a78bfa', '#3b2d2b', 0.8);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#ffb347', 1.75);
    sunLight.position.set(-70, 24, -18);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    const shadowBound = 55;
    sunLight.shadow.camera.left = -shadowBound;
    sunLight.shadow.camera.right = shadowBound;
    sunLight.shadow.camera.top = shadowBound;
    sunLight.shadow.camera.bottom = -shadowBound;
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 190;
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
      new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.96, metalness: 0.0 })
    );
    outerTerrain.rotation.x = -Math.PI / 2;
    outerTerrain.position.y = -0.06;
    outerTerrain.receiveShadow = true;
    scene.add(outerTerrain);

    // Playable city concrete sidewalk base (560m x 560m)
    const cityFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_HALF_SIZE * 2, WORLD_HALF_SIZE * 2),
      new THREE.MeshStandardMaterial({
        map: textures.sidewalk,
        roughness: 0.88,
        metalness: 0.04,
      })
    );
    cityFloor.rotation.x = -Math.PI / 2;
    cityFloor.position.y = 0;
    cityFloor.receiveShadow = true;
    scene.add(cityFloor);

    // Harbor ocean water surrounding the South & West waterfront
    const waterSouth = new THREE.Mesh(new THREE.PlaneGeometry(1250, 260, 32, 16), waterMat);
    waterSouth.rotation.x = -Math.PI / 2;
    waterSouth.position.set(0, -0.35, WORLD_HALF_SIZE + 130);
    scene.add(waterSouth);

    const waterWest = new THREE.Mesh(new THREE.PlaneGeometry(260, 760, 16, 24), waterMat);
    waterWest.rotation.x = -Math.PI / 2;
    waterWest.position.set(-WORLD_HALF_SIZE - 130, -0.35, 35);
    scene.add(waterWest);

    // Dock quay edge wall along harbor waterfront
    const quayMat = new THREE.MeshStandardMaterial({ color: '#44403c', roughness: 0.85, metalness: 0.1 });
    const quaySouth = new THREE.Mesh(new THREE.BoxGeometry(WORLD_HALF_SIZE * 2 + 4, 0.9, 1.8), quayMat);
    quaySouth.position.set(0, 0.25, WORLD_HALF_SIZE + 0.9);
    scene.add(quaySouth);

    // Asphalt Roads (glossy/specular sunset sheen, elevated slightly by +0.025 to prevent Z-fighting)
    for (const r of ROADS) {
      const roadTex = textures.asphalt.clone();
      roadTex.needsUpdate = true;
      roadTex.repeat.set(1, Math.max(2, Math.round(Math.max(r.w, r.d) / 14)));
      const roadMat = new THREE.MeshStandardMaterial({
        map: roadTex,
        roughness: 0.32,
        metalness: 0.16,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.d), roadMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(r.x, 0.025, r.z);
      if (r.axis === 'x') {
        mesh.rotation.z = Math.PI / 2;
        mesh.geometry.dispose();
        mesh.geometry = new THREE.PlaneGeometry(r.d, r.w);
      }
      mesh.receiveShadow = true;
      scene.add(mesh);
    }

    // Raised Sidewalk Curbs along the primary avenues
    const curbMat = new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.85, metalness: 0.05 });
    for (const cz of [-41.4, -50.6, 41.4, 50.6, -99.4, -108.6, 99.4, 108.6]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(544, 0.14, 0.35), curbMat);
      curb.position.set(0, 0.07, cz);
      curb.receiveShadow = true;
      scene.add(curb);
    }

    // Zebra Crosswalks at key intersections & Altstadt avenue
    const cwMat = new THREE.MeshStandardMaterial({
      map: textures.crosswalk,
      transparent: true,
      roughness: 0.5,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const crosswalkSpots: { x: number; z: number; w: number; d: number; rotY: number }[] = [
      { x: -34, z: -46, w: 3.4, d: 8.6, rotY: 0 },
      { x: -52, z: -46, w: 3.4, d: 8.6, rotY: 0 },
      { x: -7, z: -46, w: 3.4, d: 8.6, rotY: 0 },
      { x: 7, z: -46, w: 3.4, d: 8.6, rotY: 0 },
      { x: -133, z: -46, w: 3.4, d: 8.6, rotY: 0 },
      { x: 133, z: -46, w: 3.4, d: 8.6, rotY: 0 },
      { x: 0, z: -7.5, w: 11.4, d: 3.4, rotY: 0 },
      { x: 0, z: 7.5, w: 11.4, d: 3.4, rotY: 0 },
      { x: -140, z: -7.5, w: 9.4, d: 3.4, rotY: 0 },
      { x: 140, z: 7.5, w: 9.4, d: 3.4, rotY: 0 },
    ];
    for (const cw of crosswalkSpots) {
      const cwMesh = new THREE.Mesh(new THREE.PlaneGeometry(cw.w, cw.d), cwMat);
      cwMesh.rotation.x = -Math.PI / 2;
      cwMesh.rotation.z = cw.rotY;
      cwMesh.position.set(cw.x, 0.04, cw.z);
      scene.add(cwMesh);
    }

    // 6. Buildings & Property Door Beacons
    const neonMeshes: THREE.Mesh[] = [];
    for (const b of ALL_BUILDINGS) {
      const built = createBuildingGroup(b, textures);
      scene.add(built.group);
      neonMeshes.push(...built.neonMeshes);
    }

    const propertyRings: Record<string, THREE.Mesh> = {};
    for (const prop of PROPERTIES) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: prop.accentColor,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.35, 28), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(prop.doorPos.x, 0.04, prop.doorPos.z);
      scene.add(ring);
      propertyRings[prop.id] = ring;

      // Vertical glowing pillar so properties are easy to spot from streets
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 2.2, 10),
        new THREE.MeshBasicMaterial({ color: prop.accentColor, transparent: true, opacity: 0.45 })
      );
      pillar.position.set(prop.doorPos.x, 1.15, prop.doorPos.z);
      scene.add(pillar);
    }

    // Visible District Border Gates (barrier arm opens when adjacent districts unlock)
    const districtGates: { def: (typeof DISTRICT_GATES)[number]; rig: DistrictGateRig }[] =
      DISTRICT_GATES.map((g) => {
        const label = `${DISTRICTS[g.districtA].name} / ${DISTRICTS[g.districtB].name}`;
        const rig = createDistrictGate(g.x, g.z, g.rotY, label);
        scene.add(rig.group);
        return { def: g, rig };
      });

    // 7. Landmark Water Towers, Utility Poles, Benches, Parked Cars, Containers, ATMs, Streetlamps & Pines
    scene.add(createWaterTower(-72, -88, textures.waterTower));
    scene.add(createWaterTower(86, 178, textures.waterTower));

    const poleCoords: [number, number][] = [
      [-12, -41.2], [-34, -41.2], [-56, -41.2], [-78, -41.2],
      [-12, -50.8], [-34, -50.8], [-56, -50.8], [-78, -50.8],
      [14, -41.2], [36, -41.2], [58, -41.2], [116, -41.2],
      [-154, -41.2], [-198, -41.2], [-244, -41.2],
      [154, -41.2], [202, -41.2], [154, 41.2], [202, 41.2], [244, 41.2],
    ];
    for (const [px, pz] of poleCoords) {
      scene.add(createUtilityPole(px, pz));
    }
    scene.add(createPowerLines(poleCoords.slice(0, 4)));
    scene.add(createPowerLines(poleCoords.slice(4, 8)));

    // 7b. European Roundabouts at Major Intersections (Kreisverkehre)
    scene.add(createRoundabout(-46, -46, 6.8, textures, 'fountain')); // Downtown Plaza
    scene.add(createRoundabout(46, -46, 6.8, textures, 'obelisk'));   // Financial Hub
    scene.add(createRoundabout(-190, -46, 6.8, textures, 'garden'));  // Vorstadt Green
    scene.add(createRoundabout(190, 46, 6.8, textures, 'fountain'));   // Benzie Plaza

    // 7c. Lush Organic City Park in Vorstadt (Natural Pond, Walkways, Benches & Shrubbery)
    scene.add(createCityPark(-190, -104, 44, 44, textures, waterMat));

    // 7d. Dynamic Traffic Lights with Overhead Gantries at Main Crossings
    const trafficLights: TrafficLightRig[] = [
      createTrafficLight(-46, -40, 0),
      createTrafficLight(-46, -52, Math.PI),
      createTrafficLight(-52, -46, Math.PI / 2),
      createTrafficLight(-40, -46, -Math.PI / 2),
      createTrafficLight(46, -40, 0),
      createTrafficLight(46, -52, Math.PI),
      createTrafficLight(0, -40, 0),
      createTrafficLight(0, 40, Math.PI),
    ];
    for (const tl of trafficLights) {
      scene.add(tl.group);
    }
    let trafficLightTimer = 0;

    // 7e. Modern Glass Bus Stops along Avenues
    scene.add(createBusStop(-32, -40.6, 0));
    scene.add(createBusStop(-170, -40.6, 0));
    scene.add(createBusStop(-170, 51.4, Math.PI));
    scene.add(createBusStop(32, -40.6, 0));
    scene.add(createBusStop(-32, 51.4, Math.PI));
    scene.add(createBusStop(170, -40.6, 0));

    // 7f. Cast-Iron Municipal Fire Hydrants
    scene.add(createFireHydrant(-28, -41.2));
    scene.add(createFireHydrant(-74, -41.2));
    scene.add(createFireHydrant(-112, -41.2));
    scene.add(createFireHydrant(28, -41.2));
    scene.add(createFireHydrant(74, -41.2));
    scene.add(createFireHydrant(-28, 50.8));
    scene.add(createFireHydrant(162, -41.2));
    scene.add(createFireHydrant(212, 50.8));

    // 7g. Street Electrical Utility Cabinets (Power Boxes)
    scene.add(createPowerBox(-18, -41.4, 0));
    scene.add(createPowerBox(-82, -41.4, 0));
    scene.add(createPowerBox(18, -41.4, 0));
    scene.add(createPowerBox(-18, 51.2, Math.PI));
    scene.add(createPowerBox(164, 51.2, Math.PI));

    // 7h. Official Traffic Signs (STOP & 50 km/h Speed Limit)
    scene.add(createTrafficSign(-42, -40.5, 0, 'stop', textures));
    scene.add(createTrafficSign(-50, -51.5, Math.PI, 'stop', textures));
    scene.add(createTrafficSign(42, -40.5, 0, 'stop', textures));
    scene.add(createTrafficSign(-20, -41.2, 0, 'speed50', textures));
    scene.add(createTrafficSign(20, -41.2, 0, 'speed50', textures));
    scene.add(createTrafficSign(150, -41.2, 0, 'speed50', textures));
    scene.add(createTrafficSign(-150, -41.2, 0, 'speed50', textures));

    // 7i. Cast-Iron City Sewer Manhole Covers embedded in Asphalt
    scene.add(createManhole(-46, -42, textures));
    scene.add(createManhole(-46, -50, textures));
    scene.add(createManhole(46, -42, textures));
    scene.add(createManhole(-96, -46, textures));
    scene.add(createManhole(0, -46, textures));
    scene.add(createManhole(-140, -46, textures));
    scene.add(createManhole(-190, -46, textures));
    scene.add(createManhole(190, 46, textures));

    // 7j. Diverse Organic Trees (Broadleaf Oaks, White Birches, Mediterranean Palms)
    scene.add(
      createDiverseTrees([
        // Downtown & Vorstadt Avenues (Oaks & Birches)
        { x: -38, z: -38, type: 'oak' },
        { x: -58, z: -38, type: 'birch' },
        { x: -78, z: -38, type: 'oak' },
        { x: -160, z: -38, type: 'oak' },
        { x: -176, z: -38, type: 'birch' },
        { x: -220, z: -38, type: 'oak' },
        { x: -176, z: -94, type: 'birch' },
        { x: -204, z: -94, type: 'oak' },
        { x: -176, z: -114, type: 'oak' },
        { x: -204, z: -114, type: 'birch' },
        // Luxusviertel Coastal & Villa Palm Trees
        { x: 154, z: -38, type: 'palm' },
        { x: 172, z: -38, type: 'palm' },
        { x: 194, z: -38, type: 'palm' },
        { x: 218, z: -38, type: 'palm' },
        { x: 242, z: -38, type: 'palm' },
        { x: 172, z: -94, type: 'palm' },
        { x: 218, z: -94, type: 'palm' },
        // Benzie Plaza & Westside Accents
        { x: 174, z: 38, type: 'oak' },
        { x: 206, z: 38, type: 'oak' },
        { x: -160, z: 38, type: 'birch' },
        { x: -220, z: 38, type: 'oak' },
      ])
    );

    // Street Benches & Ribbed Trash Cans along avenues across all districts
    scene.add(createStreetBench(-20, -40.2, 0));
    scene.add(createTrashCan(-22.4, -40.2));
    scene.add(createStreetBench(-62, -51.6, Math.PI));
    scene.add(createTrashCan(-59.5, -51.6));
    scene.add(createStreetBench(-160, -40.2, 0));
    scene.add(createTrashCan(-162.5, -40.2));
    scene.add(createStreetBench(22, -40.2, 0));
    scene.add(createStreetBench(172, -40.2, 0));
    scene.add(createStreetBench(172, 51.6, Math.PI));
    scene.add(createTrashCan(174.5, 51.6));

    // Parked Civilian Sedans & Cartel Vehicles along curbs
    scene.add(createParkedSedan(-54, -48.6, Math.PI / 2, '#1f2937', textures.contactShadow));
    scene.add(createParkedSedan(28, -42.6, -Math.PI / 2, '#7f1d1d', textures.contactShadow));
    scene.add(createParkedSedan(-38, 42.6, Math.PI / 2, '#334155', textures.contactShadow));
    scene.add(createParkedSedan(-210, -42.6, Math.PI / 2, '#166534', textures.contactShadow));
    scene.add(createParkedSedan(-210, 42.6, -Math.PI / 2, '#9a3412', textures.contactShadow));
    scene.add(createParkedSedan(180, -42.6, -Math.PI / 2, '#581c87', textures.contactShadow));
    scene.add(createParkedSedan(218, 52.6, -Math.PI / 2, '#450a0a', textures.contactShadow));

    for (const c of SHIPPING_CONTAINERS) {
      scene.add(createShippingContainer(c.x, c.z, c.rotY, c.color, textures.corrugated));
    }

    for (const atm of ATM_POINTS) {
      scene.add(createAtmTerminal(atm.x, atm.z));
    }

    const lampBulbs: THREE.MeshStandardMaterial[] = [];
    const lampHalos: THREE.SpriteMaterial[] = [];
    const lampCoords = [
      [-7, -20], [7, -20], [-7, 20], [7, 20],
      [-7, -75], [7, -75], [-7, 75], [7, 75],
      [-7, -140], [7, -140], [-7, 140], [7, 140],
      [-7, -210], [7, -210], [-7, 210], [7, 210],
      [-26, -41.5], [-40, -41.5], [-60, -41.5], [-84, -41.5], [-118, -41.5],
      [-40, 52], [40, -52], [40, 52], [86, -52], [86, 52],
      [-154, -41.5], [-210, -41.5], [-252, -41.5],
      [-154, 52], [-210, 52], [-252, 52],
      [154, -41.5], [210, -41.5], [252, -41.5],
      [154, 52], [210, 52], [252, 52],
      [-96, -158], [96, -158], [-96, 158], [96, 158],
    ];
    for (const [lx, lz] of lampCoords) {
      const lamp = createStreetLamp(lx, lz, textures.sunHalo);
      scene.add(lamp.group);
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
      { x: -37, z: -36 },
      { x: -38, z: -55 },
      { x: -53, z: -55 },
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
    scene.add(createTreeInstances(treePositions));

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
    scene.add(orderBeacon);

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
        rig: DriveableVehicleRig;
        x: number;
        z: number;
        yaw: number;
      }
    >();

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
      scene.add(rig.group);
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
      scene.add(rig.group);
      return {
        def,
        rig,
        x: startSlot.x,
        z: startSlot.z,
        yaw: 0,
        walkPhase: Math.random() * Math.PI * 2,
      };
    });

    // 11. Police Patrols (Cars + Foot Officers with Line-of-Sight & Pursuit AI)
    interface PoliceUnit {
      id: string;
      isCar: boolean;
      waypoints: { x: number; z: number }[];
      wpIdx: number;
      x: number;
      z: number;
      yaw: number;
      walkPhase: number;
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
      const start = route.waypoints[0];
      if (route.isCar) {
        const carRig = createPoliceCarRig(textures.contactShadow);
        carRig.group.position.set(start.x, 0, start.z);
        scene.add(carRig.group);
        return {
          id: route.id,
          isCar: true,
          waypoints: route.waypoints,
          wpIdx: 1,
          x: start.x,
          z: start.z,
          yaw: 0,
          walkPhase: 0,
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
      scene.add(footRig.group);
      return {
        id: route.id,
        isCar: false,
        waypoints: route.waypoints,
        wpIdx: 1,
        x: start.x,
        z: start.z,
        yaw: 0,
        walkPhase: 0,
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
      scene.add(rig.group);
      return { def, rig, x: def.pos.x, z: def.pos.z };
    });

    // 11c. Benzie Cartel SUV & Guard Patrols
    interface CartelPatrolUnit {
      id: string;
      isVehicle: boolean;
      waypoints: { x: number; z: number }[];
      wpIdx: number;
      x: number;
      z: number;
      yaw: number;
      walkPhase: number;
      suvRig?: CartelSuvRig;
      guardRig?: CharacterRig;
    }

    const cartelPatrols: CartelPatrolUnit[] = CARTEL_PATROL_ROUTES.map((route) => {
      const start = route.waypoints[0];
      if (route.isVehicle) {
        const suvRig = createCartelSuvRig(textures.contactShadow);
        suvRig.group.position.set(start.x, 0, start.z);
        scene.add(suvRig.group);
        return {
          id: route.id,
          isVehicle: true,
          waypoints: route.waypoints,
          wpIdx: 1,
          x: start.x,
          z: start.z,
          yaw: 0,
          walkPhase: 0,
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
      scene.add(guardRig.group);
      return {
        id: route.id,
        isVehicle: false,
        waypoints: route.waypoints,
        wpIdx: 1,
        x: start.x,
        z: start.z,
        yaw: 0,
        walkPhase: Math.random() * Math.PI * 2,
        guardRig,
      };
    });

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
          playerState.carSpeed = 0;
          callbacksRef.current.onVehicleToggle?.(currentNearestVehicle.id);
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
      if (modalOpenRef.current) return;
      isDraggingLook = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      if (e.target === renderer.domElement && document.pointerLockElement !== renderer.domElement) {
        renderer.domElement.requestPointerLock?.();
      }
    };

    const onMouseUp = () => {
      isDraggingLook = false;
    };

    const onMouseMove = (e: MouseEvent) => {
      if (modalOpenRef.current) return;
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

      // Keyboard yaw rotation support (Q / E)
      if (!modalOpenRef.current) {
        if (keys['KeyQ']) playerState.yaw += 2.0 * dt;
        if (keys['KeyE'] && !currentNearest) playerState.yaw -= 2.0 * dt;
      }

      // Player Movement (On-Foot OR Shared Vehicle Driving)
      let moveForward = 0;
      let moveRight = 0;
      if (!modalOpenRef.current) {
        if (keys['KeyW'] || keys['ArrowUp']) moveForward += 1;
        if (keys['KeyS'] || keys['ArrowDown']) moveForward -= 1;
        if (keys['KeyD'] || keys['ArrowRight']) moveRight += 1;
        if (keys['KeyA'] || keys['ArrowLeft']) moveRight -= 1;
      }

      const activeVehId = activeVehicleIdRef?.current ?? null;
      const activeVeh = activeVehId
        ? vehiclesRef?.current?.find((v) => v.id === activeVehId) ?? null
        : null;

      let isSprinting = false;
      let movingRatio = 0;

      if (activeVeh) {
        // Vehicle Physics
        playerRig.group.visible = false;
        const accel = moveForward > 0 ? 22 : moveForward < 0 ? -16 : 0;
        if (accel !== 0) {
          playerState.carSpeed = THREE.MathUtils.clamp(playerState.carSpeed + accel * dt, -9.5, 19.5);
        } else {
          playerState.carSpeed *= Math.max(0, 1 - 3.6 * dt);
        }

        if (Math.abs(playerState.carSpeed) > 0.35) {
          const steerDir = playerState.carSpeed >= 0 ? -1 : 1;
          activeVeh.yaw += moveRight * steerDir * 2.1 * dt;
        }

        const nx = activeVeh.x + Math.sin(activeVeh.yaw) * playerState.carSpeed * dt;
        const nz = activeVeh.z + Math.cos(activeVeh.yaw) * playerState.carSpeed * dt;
        const resolved = resolvePlayerMovement(activeVeh.x, activeVeh.z, nx, nz, 1.45, _unlockedMap);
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

        // 3rd/1st Person Vehicle Camera
        const camDist = playerState.cameraMode === 'third' ? 8.6 : 0.4;
        const camHeight = playerState.cameraMode === 'third' ? 3.2 + Math.sin(playerState.pitch) * 3.0 : 1.35;
        if (playerState.cameraMode === 'third') {
          _camPos.set(
            activeVeh.x + Math.sin(playerState.yaw) * camDist,
            Math.max(1.4, camHeight),
            activeVeh.z + Math.cos(playerState.yaw) * camDist
          );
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
          (keys['ShiftLeft'] || keys['ShiftRight']) &&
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

        if (!modalOpenRef.current && keys['Space'] && playerState.grounded) {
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
      for (let i = 0; i < neonMeshes.length; i++) {
        const mat = neonMeshes[i].material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = 0.55 + nightFactor * 1.05;
      }

      // Update Property Ring Colors (green if owned, amber if available)
      for (const prop of PROPERTIES) {
        const ring = propertyRings[prop.id];
        if (!ring) continue;
        const owned = state.properties[prop.id]?.owned;
        (ring.material as THREE.MeshBasicMaterial).color.set(owned ? '#10b981' : prop.accentColor);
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

      // Update District Barrier Gates (open/closed & dominant faction color)
      for (const g of districtGates) {
        const bothOpen = _unlockedMap[g.def.districtA] && _unlockedMap[g.def.districtB];
        const targetArmRot = bothOpen ? Math.PI * 0.44 : 0;
        g.rig.armGroup.rotation.z = THREE.MathUtils.lerp(
          g.rig.armGroup.rotation.z,
          targetArmRot,
          Math.min(1, dt * 6)
        );
        const ownerB = state.territoryControl[g.def.districtB]?.dominantFaction ?? 'neutral';
        const borderColor = bothOpen ? FACTIONS[ownerB].color : '#ef4444';
        g.rig.statusStripMat.color.set(borderColor);
        g.rig.statusStripMat.emissive.set(borderColor);
        g.rig.roadLineMat.color.set(borderColor);
      }

      // Update Benzie Cartel NPCs (face player)
      for (const cn of cartelActors) {
        const dist = Math.hypot(playerState.x - cn.x, playerState.z - cn.z);
        if (dist < 12) {
          cn.rig.group.rotation.y = Math.atan2(playerState.x - cn.x, playerState.z - cn.z);
        }
      }

      // Update Benzie Cartel SUVs & Foot Guards
      for (const cp of cartelPatrols) {
        const wp = cp.waypoints[cp.wpIdx];
        const dx = wp.x - cp.x;
        const dz = wp.z - cp.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 2.2) {
          cp.wpIdx = (cp.wpIdx + 1) % cp.waypoints.length;
        }
        if (dist > 0.3) {
          const spd = cp.isVehicle ? 6.8 : 2.3;
          const res = resolveCircleCollisions(
            cp.x + (dx / dist) * spd * dt,
            cp.z + (dz / dist) * spd * dt,
            cp.isVehicle ? 1.5 : 0.45,
            WORLD_HALF_SIZE - 2
          );
          cp.x = res.x;
          cp.z = res.z;
          cp.yaw = Math.atan2(dx, dz);
        }
        if (cp.isVehicle && cp.suvRig) {
          cp.suvRig.group.position.set(cp.x, 0, cp.z);
          cp.suvRig.group.rotation.y = cp.yaw;
          for (const w of cp.suvRig.wheels) {
            w.rotation.x += dt * 9;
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
        if (distPlayer < visionRange && distPlayer > 0.01) {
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

        let targetX = unit.waypoints[unit.wpIdx].x;
        let targetZ = unit.waypoints[unit.wpIdx].z;
        if (unit.mode === 'chase' || unit.mode === 'investigate') {
          targetX = unit.lastKnownX;
          targetZ = unit.lastKnownZ;
        }

        const dx = targetX - unit.x;
        const dz = targetZ - unit.z;
        const distTarget = Math.hypot(dx, dz);

        if (unit.mode === 'patrol' && distTarget < 2.2) {
          unit.wpIdx = (unit.wpIdx + 1) % unit.waypoints.length;
        } else if (unit.mode !== 'patrol' && distTarget < 1.6 && !unit.hasLos) {
          // Look around at last known position before search timer expires
          unit.yaw += dt * 1.8;
        }

        if (distTarget > 0.35) {
          const spd = unit.isCar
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
          const res = resolveCircleCollisions(
            unit.x + (dx / distTarget) * spd * dt,
            unit.z + (dz / distTarget) * spd * dt,
            unit.isCar ? 1.4 : 0.5,
            WORLD_HALF_SIZE - 2
          );
          unit.x = res.x;
          unit.z = res.z;
          unit.yaw = Math.atan2(dx, dz);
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

        // Check Arrest!
        if (wanted > 0 && arrestCooldown <= 0 && !modalOpenRef.current) {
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

      // Proximity Interaction Detection
      let best: InteractionTarget | null = null;
      let bestDist = 4.6;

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

        entry.rig.group.visible = !rp.vehicleId;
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
        if (d < bestRemoteDist && !rp.vehicleId) {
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
        if (!entry) {
          const rig = createDriveableVehicleRig(veh.model, veh.color, veh.name, textures.contactShadow);
          rig.group.position.set(veh.x, 0, veh.z);
          rig.group.rotation.y = veh.yaw;
          scene.add(rig.group);
          entry = { rig, x: veh.x, z: veh.z, yaw: veh.yaw };
          vehicleRigMap.set(veh.id, entry);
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
        if (d < bestVehDist) {
          bestVehDist = d;
          bestVeh = veh;
        }
      }
      for (const [vid, entry] of vehicleRigMap.entries()) {
        if (!activeVehIds.has(vid)) {
          scene.remove(entry.rig.group);
          vehicleRigMap.delete(vid);
        }
      }
      currentNearestVehicle = bestVeh;

      // Throttle React HUD + Network Position Emission (~15Hz) so React never bottlenecks 60fps WebGL
      hudEmitTimer += dt;
      if (hudEmitTimer >= 0.066) {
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
        ];

        const policeState: RuntimeHudSnapshot['policeState'] = anyPoliceChasing
          ? 'chase'
          : anyPoliceInvestigating
            ? 'investigate'
            : 'patrol';

        callbacksRef.current.onHudUpdate({
          playerX: playerState.x,
          playerZ: playerState.z,
          playerYaw: playerState.yaw,
          district: getDistrictAt(playerState.x, playerState.z),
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

  return <div ref={mountRef} className="w-full h-full cursor-crosshair" />;
};
