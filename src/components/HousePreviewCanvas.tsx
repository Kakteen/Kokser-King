import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { HouseDef } from '../game/housesData';
import {
  createFurnitureMesh,
  createHouseExteriorGroup,
  createHouseInteriorGroup,
} from '../game/houseModels';
import { createProceduralTextures } from '../game/materials';
import type { PlacedFurnitureItem } from '../game/types';

interface HousePreviewCanvasProps {
  house: HouseDef;
  viewMode: 'exterior' | 'interior';
  status: 'owned' | 'available' | 'locked';
  furniture?: PlacedFurnitureItem[];
}

export const HousePreviewCanvas: React.FC<HousePreviewCanvasProps> = ({
  house,
  viewMode,
  status,
  furniture = [],
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = Math.max(240, container.clientWidth);
    const height = Math.max(180, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(viewMode === 'exterior' ? '#1e293b' : '#0b1120');

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.2, 320);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const hemi = new THREE.HemisphereLight('#e2e8f0', '#334155', 0.95);
    scene.add(hemi);
    const dir = new THREE.DirectionalLight('#fffbeb', 1.45);
    dir.position.set(18, 28, 22);
    scene.add(dir);

    const textures = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.minDistance = 6;
    controls.maxDistance = 65;

    if (viewMode === 'exterior') {
      // Ground pad centered around building
      const pad = new THREE.Mesh(
        new THREE.PlaneGeometry(46, 46),
        new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.92 })
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.y = -0.02;
      scene.add(pad);

      const rig = createHouseExteriorGroup(house, textures, status);
      rig.group.position.set(-house.buildingCenter.x, 0, -house.buildingCenter.z);
      scene.add(rig.group);

      const span = Math.max(house.buildingSize.w, house.buildingSize.d, house.buildingSize.h);
      const dist = span * 1.45;
      const frontAngle =
        house.frontDir === 'e'
          ? { x: dist * 0.85, z: dist * 0.65 }
          : house.frontDir === 'w'
            ? { x: -dist * 0.85, z: dist * 0.65 }
            : { x: dist * 0.65, z: dist * 0.85 };
      camera.position.set(frontAngle.x, span * 0.72 + 2.5, frontAngle.z);
      controls.target.set(0, house.buildingSize.h * 0.36, 0);
    } else {
      const built = createHouseInteriorGroup(house, textures);
      // Cutaway top ceiling & outer north/south walls slightly translucent so user sees inside every floor
      built.group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (!mesh.userData?.isInteriorFloor && mesh.position.y > house.floors * house.floorHeight - 0.15) {
            mesh.visible = false;
          }
        }
      });
      scene.add(built.group);

      for (const item of furniture) {
        const fMesh = createFurnitureMesh(item.itemId, item.plant);
        fMesh.position.set(item.x, item.y, item.z);
        fMesh.rotation.y = item.rotY;
        scene.add(fMesh);
      }

      const span = Math.max(
        house.interiorBounds.maxX - house.interiorBounds.minX,
        house.interiorBounds.maxZ - house.interiorBounds.minZ
      );
      camera.position.set(span * 0.72, house.floors * house.floorHeight + span * 0.65, span * 0.85);
      controls.target.set(0, house.floors * house.floorHeight * 0.35, 0);
    }

    controls.update();

    let animId = 0;
    const renderLoop = () => {
      controls.update();
      renderer.render(scene, camera);
      if (!isSoftwareGl) {
        animId = requestAnimationFrame(renderLoop);
      }
    };
    renderLoop();

    const onResize = () => {
      if (!container) return;
      const w = Math.max(200, container.clientWidth);
      const h = Math.max(160, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [house, viewMode, status, furniture]);

  return (
    <div
      ref={mountRef}
      className="relative h-full w-full overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950"
    />
  );
};
